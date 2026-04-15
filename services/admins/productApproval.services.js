// services/admin/productApproval.services.js
const mongoose = require('mongoose')
const { isEmpty } = require('lodash')

const Product = require('../../models/product.model')
const Variant = require('../../models/variant.model')
const Merchant = require('../../models/merchant.model')

const { responseData } = require('../../helpers/responseData')
const { handleListRequest } = require('../../helpers/helper')

// const IMAGE_BASE = process.env.IMAGE_PATH || '' // ensure trailing slash in env if needed
const IMAGE_BASE = ''

// helpers
const isAbsoluteUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u)
const addBaseIfNeeded = (file) => {
  if (!file) return ''
  if (isAbsoluteUrl(file)) return file
  // return IMAGE_BASE + file
  return file
}
const ensureArray = (v) => (Array.isArray(v) ? v : [])

const normalizeVariantImages = (v) => {
  const out = { ...v }
  if (Array.isArray(out.images)) {
    out.images = out.images.map((f) => (f ? addBaseIfNeeded(f) : ''))
  } else out.images = []
  return out
}

// Convert a doc (product row) deeply to ensure all file fields have full URLs
const normalizeProductRowImages = (r) => {
  const out = { ...r }

  // images & metaImages
  out.images = ensureArray(out.images).map((f) => (f ? addBaseIfNeeded(f) : ''))
  out.metaImages = ensureArray(out.metaImages).map((f) =>
    f ? addBaseIfNeeded(f) : ''
  )

  // storeImage (if present as scalar)
  if (out.storeImage !== undefined)
    out.storeImage = out.storeImage ? addBaseIfNeeded(out.storeImage) : ''

  // merchant.store.* (object)
  if (out.merchant && out.merchant.store) {
    out.merchant.store = { ...out.merchant.store }
    if (out.merchant.store.storeLogo)
      out.merchant.store.storeLogo = addBaseIfNeeded(
        out.merchant.store.storeLogo
      )
    if (out.merchant.store.storeBanner)
      out.merchant.store.storeBanner = addBaseIfNeeded(
        out.merchant.store.storeBanner
      )
    if (Array.isArray(out.merchant.store.additionalDocuments)) {
      out.merchant.store.additionalDocuments =
        out.merchant.store.additionalDocuments.map((f) =>
          f ? addBaseIfNeeded(f) : ''
        )
    }
  }

  // kycDocuments array of objects {file,...}
  if (Array.isArray(out.kycDocuments)) {
    out.kycDocuments = out.kycDocuments.map((d) => ({
      ...d,
      file: d && d.file ? addBaseIfNeeded(d.file) : ''
    }))
  }

  // tax.taxDocs
  if (out.tax && Array.isArray(out.tax.taxDocs)) {
    out.tax = { ...out.tax }
    out.tax.taxDocs = out.tax.taxDocs.map((d) => ({
      ...d,
      file: d && d.file ? addBaseIfNeeded(d.file) : ''
    }))
  }

  // bankDetails.cancelledCheque
  if (out.bankDetails && out.bankDetails.cancelledCheque) {
    out.bankDetails = { ...out.bankDetails }
    out.bankDetails.cancelledCheque = out.bankDetails.cancelledCheque
      ? addBaseIfNeeded(out.bankDetails.cancelledCheque)
      : ''
  }

  return out
}

// Aggregation stage that converts fields inside Mongo pipeline (kept for safety/optimization)
const makeImageConversionStage = () => ({
  $addFields: {
    images: {
      $map: {
        input: { $ifNull: ['$images', []] },
        as: 'img',
        in: {
          $cond: [
            { $or: [{ $eq: ['$$img', null] }, { $eq: ['$$img', ''] }] },
            '',
            { $concat: [IMAGE_BASE, '$$img'] }
          ]
        }
      }
    },
    metaImages: {
      $map: {
        input: { $ifNull: ['$metaImages', []] },
        as: 'm',
        in: {
          $cond: [
            { $or: [{ $eq: ['$$m', null] }, { $eq: ['$$m', ''] }] },
            '',
            { $concat: [IMAGE_BASE, '$$m'] }
          ]
        }
      }
    },
    storeImage: {
      $cond: [
        { $or: [{ $eq: ['$storeImage', null] }, { $eq: ['$storeImage', ''] }] },
        '',
        { $concat: [IMAGE_BASE, '$storeImage'] }
      ]
    },
    'merchant.store.storeLogo': {
      $cond: [
        {
          $or: [
            { $eq: ['$merchant.store.storeLogo', null] },
            { $eq: ['$merchant.store.storeLogo', ''] }
          ]
        },
        '',
        { $concat: [IMAGE_BASE, '$merchant.store.storeLogo'] }
      ]
    },
    'merchant.store.storeBanner': {
      $cond: [
        {
          $or: [
            { $eq: ['$merchant.store.storeBanner', null] },
            { $eq: ['$merchant.store.storeBanner', ''] }
          ]
        },
        '',
        { $concat: [IMAGE_BASE, '$merchant.store.storeBanner'] }
      ]
    },
    kycDocuments: {
      $map: {
        input: { $ifNull: ['$kycDocuments', []] },
        as: 'doc',
        in: {
          $mergeObjects: [
            '$$doc',
            {
              file: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$$doc.file', null] },
                      { $eq: ['$$doc.file', ''] }
                    ]
                  },
                  '',
                  { $concat: [IMAGE_BASE, '$$doc.file'] }
                ]
              }
            }
          ]
        }
      }
    },
    'tax.taxDocs': {
      $map: {
        input: { $ifNull: ['$tax.taxDocs', []] },
        as: 'doc',
        in: {
          $mergeObjects: [
            '$$doc',
            {
              file: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$$doc.file', null] },
                      { $eq: ['$$doc.file', ''] }
                    ]
                  },
                  '',
                  { $concat: [IMAGE_BASE, '$$doc.file'] }
                ]
              }
            }
          ]
        }
      }
    },
    'bankDetails.cancelledCheque': {
      $cond: [
        {
          $or: [
            { $eq: ['$bankDetails.cancelledCheque', null] },
            { $eq: ['$bankDetails.cancelledCheque', ''] }
          ]
        },
        '',
        { $concat: [IMAGE_BASE, '$bankDetails.cancelledCheque'] }
      ]
    }
  }
})

module.exports = {
  //   list: async (req, res) => {
  //     try {
  //       // accept from body or query (backwards-friendly)
  //       const payload = { ...(req.body || {}), ...(req.query || {}) }
  //       const {
  //         page,
  //         pageSize,
  //         keyword,
  //         status,
  //         merchantId,
  //         categoryId,
  //         startDate,
  //         endDate,
  //         sortKey = 'createdAt',
  //         sortType = 'desc'
  //       } = payload

  //       // basic filters
  //       const whereStmt = { deletedAt: null }

  //       if (keyword && keyword.toString().trim()) {
  //         const k = keyword.toString().trim()
  //         whereStmt.$or = [
  //           { title: { $regex: k, $options: 'i' } },
  //           { shortDescription: { $regex: k, $options: 'i' } },
  //           { description: { $regex: k, $options: 'i' } },
  //           { sellerSKU: { $regex: k, $options: 'i' } },
  //           { barcode: { $regex: k, $options: 'i' } }
  //         ]
  //       }

  //       if (
  //         status &&
  //         ['pending', 'active', 'inactive', 'rejected'].includes(status)
  //       ) {
  //         whereStmt.status = status
  //       }

  //       if (merchantId) {
  //         if (!mongoose.Types.ObjectId.isValid(merchantId))
  //           return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
  //         whereStmt.merchantId = mongoose.Types.ObjectId(merchantId)
  //       }

  //       if (categoryId) {
  //         if (!mongoose.Types.ObjectId.isValid(categoryId))
  //           return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
  //         whereStmt.categoryId = mongoose.Types.ObjectId(categoryId)
  //       }

  //       // try to get pipeline from helper
  //       let pipeline = []
  //       try {
  //         pipeline = await handleListRequest({
  //           page,
  //           pageSize,
  //           keyword,
  //           status,
  //           startDate,
  //           endDate,
  //           sortKey,
  //           sortType
  //         })
  //         if (!Array.isArray(pipeline)) pipeline = []
  //       } catch (err) {
  //         // fallback minimal pipeline
  //         pipeline = [
  //           { $match: {} },
  //           { $sort: { [sortKey]: sortType === 'asc' ? 1 : -1 } },
  //           {
  //             $facet: {
  //               docs: [
  //                 {
  //                   $skip: (parseInt(page, 10) - 1) * parseInt(pageSize, 10) || 0
  //                 },
  //                 { $limit: parseInt(pageSize, 10) || 10 }
  //               ],
  //               totalDocs: [{ $count: 'count' }]
  //             }
  //           }
  //         ]
  //       }

  //       // inject match
  //       if (pipeline[0] && pipeline[0].$match) {
  //         pipeline[0].$match = { ...pipeline[0].$match, ...whereStmt }
  //       } else {
  //         pipeline.unshift({ $match: whereStmt })
  //       }

  //       // find facet stage
  //       let facetIndex = pipeline.findIndex((s) => s.$facet)
  //       if (facetIndex === -1) {
  //         // fallback: create facet
  //         const pageNum = parseInt(page, 10) || 1
  //         const limit = parseInt(pageSize, 10) || 10
  //         pipeline.push({
  //           $facet: {
  //             docs: [{ $skip: (pageNum - 1) * limit }, { $limit: limit }],
  //             totalDocs: [{ $count: 'count' }]
  //           }
  //         })
  //         facetIndex = pipeline.length - 1
  //       }

  //       // Add brand lookup before project
  //       pipeline.splice(
  //         facetIndex,
  //         0,
  //         {
  //           $lookup: {
  //             from: 'brands', // your collection name
  //             localField: 'brandId',
  //             foreignField: '_id',
  //             as: 'brand'
  //           }
  //         },
  //         {
  //           $unwind: {
  //             path: '$brand',
  //             preserveNullAndEmptyArrays: true
  //           }
  //         }
  //       )

  //       pipeline.splice(facetIndex + 2, 0, {
  //         $project: {
  //           _id: 1,
  //           title: 1,
  //           price: 1,
  //           stock: 1,
  //           status: 1,
  //           images: 1,
  //           brandName: '$brand.name' // ← fetch brand name
  //         }
  //       })

  //       // run aggregation
  //       const results = await Product.aggregate(pipeline)

  //       console.log("DATA--", results)

  //       // extract docs and total
  // //       const docs = results?.[0]?.docs || []
  // // const totalCount = results?.[0]?.totalDocs?.[0]?.count ?? results?.[0]?.totalDocs ?? 0

  //       // POST-PROCESS: ensure images are full URLs — this fixes the case when aggregation didn't convert them
  //       const normalizedRows = docs.map((r) => normalizeProductRowImages(r))

  //       return res.json(
  //         responseData(
  //           'MERCHANT_PRODUCT_LIST',
  //           {
  //             page: parseInt(page, 10) || 1,
  //             pageSize: parseInt(pageSize, 10) || 10,
  //             total: totalCount,
  //             rows: normalizedRows
  //           },
  //           req,
  //           true
  //         )
  //       )
  //     } catch (error) {
  //       console.error('Error admin product list =>', error)
  //       return res.json(responseData('ERROR_OCCUR', {}, req, false))
  //     }
  //   },

  list: async (req, res) => {
    try {
      const payload = { ...(req.body || {}), ...(req.query || {}) }

      const {
        page,
        pageSize,
        keyword,
        status,
        merchantId,
        categoryId,
        startDate,
        endDate,
        sortKey = 'createdAt',
        sortType = 'desc'
      } = payload

      const pageNum = parseInt(page, 10) || 1
      const limitNum = parseInt(pageSize, 10) || 10

      // ---------------- FILTERS ----------------
      const whereStmt = { deletedAt: null }

      if (keyword?.trim()) {
        const k = keyword.trim()
        whereStmt.$or = [
          { title: { $regex: k, $options: 'i' } },
          { shortDescription: { $regex: k, $options: 'i' } },
          { description: { $regex: k, $options: 'i' } },
          { sellerSKU: { $regex: k, $options: 'i' } },
          { barcode: { $regex: k, $options: 'i' } }
        ]
      }

      if (
        status &&
        ['pending', 'active', 'inactive', 'rejected'].includes(status)
      ) {
        whereStmt.status = status
      }

      if (merchantId) {
        if (!mongoose.Types.ObjectId.isValid(merchantId))
          return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
        whereStmt.merchantId = mongoose.Types.ObjectId(merchantId)
      }

      if (categoryId) {
        if (!mongoose.Types.ObjectId.isValid(categoryId))
          return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
        whereStmt.categoryId = mongoose.Types.ObjectId(categoryId)
      }

      // ------------- PIPELINE FROM HELPER ---------------
      let pipeline = await handleListRequest({
        page: pageNum,
        pageSize: limitNum,
        keyword,
        status,
        startDate,
        endDate,
        sortKey,
        sortType
      })

      if (!Array.isArray(pipeline)) pipeline = []

      // Inject filters
      if (pipeline[0]?.$match) {
        pipeline[0].$match = { ...pipeline[0].$match, ...whereStmt }
      } else {
        pipeline.unshift({ $match: whereStmt })
      }

      // Find facet index
      let facetIndex = pipeline.findIndex((s) => s.$facet)

      if (facetIndex === -1) {
        pipeline.push({
          $facet: {
            docs: [{ $skip: (pageNum - 1) * limitNum }, { $limit: limitNum }],
            totalDocs: [{ $count: 'count' }]
          }
        })
        facetIndex = pipeline.length - 1
      }

      // Insert brand lookup BEFORE facet
      pipeline.splice(
        facetIndex,
        0,
        {
          $lookup: {
            from: 'brands',
            localField: 'brandId',
            foreignField: '_id',
            as: 'brand'
          }
        },
        {
          $unwind: { path: '$brand', preserveNullAndEmptyArrays: true }
        },
        {
          $project: {
            _id: 1,
            title: 1,
            price: 1,
            stock: 1,
            status: 1,
            images: 1,
            brandName: '$brand.name'
          }
        }
      )

      const result = await Product.aggregate(pipeline)
      const row = result[0] || {}

      // ----------- FIX TOTAL (supports both formats) -----------
      let totalDocs = 0
      if (Array.isArray(row.totalDocs)) {
        totalDocs = row.totalDocs?.[0]?.count || 0
      } else if (typeof row.totalDocs === 'number') {
        totalDocs = row.totalDocs
      }

      // Normalize images
      let docs = row.docs || []
      docs = docs.map((r) => normalizeProductRowImages(r))

      // BRAND-STYLE FINAL RESPONSE
      const finalResponse = {
        docs,
        totalDocs,
        limit: limitNum,
        page: pageNum,
        totalPages: Math.ceil(totalDocs / limitNum)
      }

      return res.json(
        responseData('MERCHANT_PRODUCT_LIST', finalResponse, req, true)
      )
    } catch (error) {
      console.error('Error admin product list =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },
  // (kept same as before but ensure formatting when returning)
  details: async (req, res) => {
    try {
      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      const product = await Product.findById(id).lean()
      if (!product || product.deletedAt) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      let merchant = null
      if (product.merchantId) {
        merchant = await Merchant.findById(product.merchantId)
          .select('businessName email _id store mobile ownerName')
          .lean()
      }

      const variants = await Variant.find({
        productId: product._id,
        deletedAt: null
      }).lean()

      const mappedVariants = (variants || []).map((v) => ({
        ...v,
        images: Array.isArray(v.images)
          ? v.images.map((f) => addBaseIfNeeded(f))
          : []
      }))

      const out = {
        ...product,
        images: Array.isArray(product.images)
          ? product.images.map((f) => addBaseIfNeeded(f))
          : [],
        metaImages: Array.isArray(product.metaImages)
          ? product.metaImages.map((f) => addBaseIfNeeded(f))
          : [],
        merchant: merchant || null,
        variants: mappedVariants
      }

      // normalize nested docs as well
      const normalized = normalizeProductRowImages(out)

      return res.json(responseData('PRODUCT_DETAILS', normalized, req, true))
    } catch (error) {
      console.error('Error Product Details =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  approveProduct: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      console.log("USER--", adminId)

      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      const product = await Product.findById(id)
      if (!product || product.deletedAt) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      if (product.status === 'active') {
        return res.json(
          responseData('PRODUCT_ALREADY_APPROVED', {}, req, false)
        )
      }

      if (product.merchantId) {
        const merchant = await Merchant.findById(product.merchantId).lean()
        if (!merchant || merchant.deletedAt) {
          return res.json(
            responseData('PRODUCT_OWNER_NOT_FOUND', {}, req, false)
          )
        }
        if (merchant.status !== 'active') {
          return res.json(
            responseData('PRODUCT_OWNER_NOT_ACTIVE', {}, req, false)
          )
        }
      }

      product.status = 'active'
      product.approvedBy = mongoose.Types.ObjectId(adminId)
      product.approvedAt = new Date()
      product.lastUpdate = new Date()
      await product.save()

      // await Variant.updateMany(
      //   { productId: product._id, deletedAt: null },
      //   {
      //     $set: {
      //       status: 'active',
      //       approvedBy: mongoose.Types.ObjectId(adminId),
      //       approvedAt: new Date()
      //     }
      //   }
      // )

      const formatted = normalizeProductRowImages(product.toObject())

      // 🔔 DOMAIN EVENT (after DB success)
      productApprovalEvents.productApproved({
        productId: product._id,
        merchantId: product.merchantId,
        approvedBy: adminId
      })

      return res.json(responseData('PRODUCT_APPROVED', formatted, req, true))
    } catch (error) {
      console.error('Error approveProduct =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  rejectProduct: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { id } = req.params
      const { reason } = req.body

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }
      if (!reason || !reason.toString().trim()) {
        return res.json(
          responseData('REJECTION_REASON_REQUIRED', {}, req, false)
        )
      }

      const product = await Product.findById(id)
      if (!product || product.deletedAt) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      product.status = 'rejected'
      product.rejectionReason = reason.toString().trim()
      product.approvedBy = mongoose.Types.ObjectId(adminId)
      product.approvedAt = new Date()
      product.lastUpdate = new Date()
      await product.save()

      // await Variant.updateMany(
      //   { productId: product._id, deletedAt: null },
      //   { $set: { status: 'rejected' } }
      // )

      productApprovalEvents.productRejected({
        productId: product._id,
        merchantId: product.merchantId,
        reason: product.rejectionReason
      })

      return res.json(
        responseData(
          'PRODUCT_REJECTED',
          normalizeProductRowImages(product.toObject()),
          req,
          true
        )
      )
    } catch (error) {
      console.error('Error rejectProduct =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changeStatus: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { id } = req.params
      const { status, reason } = req.body

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }
      if (!['active', 'inactive', 'rejected'].includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      const product = await Product.findById(id)
      if (!product || product.deletedAt) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      product.status = status
      product.rejectionReason = status === 'rejected' ? reason || '' : ''
      product.approvedBy = mongoose.Types.ObjectId(adminId)
      product.approvedAt = new Date()
      product.lastUpdate = new Date()
      await product.save()

      // await Variant.updateMany(
      //   { productId: product._id, deletedAt: null },
      //   { $set: { status } }
      // )

      return res.json(
        responseData(
          'PRODUCT_STATUS_CHANGED',
          normalizeProductRowImages(product.toObject()),
          req,
          true
        )
      )
    } catch (error) {
      console.error('Error change product status =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  bulkApprove: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { ids } = req.body
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.json(responseData('INVALID_IDS', {}, req, false))
      }

      const objectIds = []
      for (const id of ids) {
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return res.json(
            responseData('INVALID_PRODUCT_ID_IN_LIST', { id }, req, false)
          )
        }
        objectIds.push(mongoose.Types.ObjectId(id))
      }

      session.startTransaction()

      const products = await Product.find({
        _id: { $in: objectIds },
        deletedAt: null
      }).session(session)
      if (!products || products.length === 0) {
        await session.abortTransaction()
        session.endSession()
        return res.json(responseData('PRODUCTS_NOT_FOUND', {}, req, false))
      }

      for (const p of products) {
        if (p.merchantId) {
          const merchant = await Merchant.findById(p.merchantId).session(
            session
          )
          if (!merchant || merchant.deletedAt) {
            await session.abortTransaction()
            session.endSession()
            return res.json(
              responseData(
                'PRODUCT_OWNER_NOT_FOUND',
                { productId: p._id },
                req,
                false
              )
            )
          }
          if (merchant.status !== 'active') {
            await session.abortTransaction()
            session.endSession()
            return res.json(
              responseData(
                'PRODUCT_OWNER_NOT_ACTIVE',
                { productId: p._id },
                req,
                false
              )
            )
          }
        }
      }

      const now = new Date()
      await Product.updateMany(
        { _id: { $in: objectIds } },
        {
          $set: {
            status: 'active',
            approvedBy: mongoose.Types.ObjectId(adminId),
            approvedAt: now,
            lastUpdate: now
          }
        }
      ).session(session)

      // await Variant.updateMany(
      //   { productId: { $in: objectIds }, deletedAt: null },
      //   {
      //     $set: {
      //       status: 'active',
      //       approvedBy: mongoose.Types.ObjectId(adminId),
      //       approvedAt: now
      //     }
      //   }
      // ).session(session)

      await session.commitTransaction()
      session.endSession()

      productApprovalEvents.bulkProductsApproved({
        productIds: objectIds,
        approvedBy: adminId
      })

      return res.json(
        responseData(
          'PRODUCTS_BULK_APPROVED',
          { count: objectIds.length },
          req,
          true
        )
      )
    } catch (error) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('Error bulkApprove =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  // ---------- Variant approval helpers & APIs (append to services/admin/productApproval.services.js) ----------

  /**
   * Normalizes variant row images (uses IMAGE_BASE)
   * Accepts variant doc (plain object) and returns normalized object
   */
  approveVariant: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))

      session.startTransaction()

      const variant = await Variant.findById(id).session(session)
      if (!variant || variant.deletedAt) {
        await session.abortTransaction()
        session.endSession()
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      }

      // If already active
      if (variant.status === 'active') {
        await session.abortTransaction()
        session.endSession()
        return res.json(
          responseData('VARIANT_ALREADY_APPROVED', {}, req, false)
        )
      }

      // Ensure parent product exists and is not deleted
      const product = await Product.findById(variant.productId).session(session)
      if (!product || product.deletedAt) {
        await session.abortTransaction()
        session.endSession()
        return res.json(
          responseData('PARENT_PRODUCT_NOT_FOUND', {}, req, false)
        )
      }

      // If variant has merchant, check merchant active
      if (variant.merchantId) {
        const merchant = await Merchant.findById(variant.merchantId).session(
          session
        )
        if (!merchant || merchant.deletedAt) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData('VARIANT_OWNER_NOT_FOUND', {}, req, false)
          )
        }
        if (merchant.status !== 'active') {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData('VARIANT_OWNER_NOT_ACTIVE', {}, req, false)
          )
        }
      }

      // Basic field validations (images/title/price) — non exhaustive but typical enterprise checks
      if (!variant.sku || !variant.sku.toString().trim()) {
        // you might still approve in some flows; here return warning as rejection requirement
        // Choosing to reject approve if SKU missing
        await session.abortTransaction()
        session.endSession()
        return res.json(responseData('VARIANT_SKU_REQUIRED', {}, req, false))
      }

      // approve
      variant.status = 'active'
      variant.approvedBy = mongoose.Types.ObjectId(adminId)
      variant.approvedAt = new Date()
      variant.lastUpdate = new Date()
      await variant.save({ session })

      // optional: if product status is not active, keep it unchanged (don't force activate product)
      // optional hooks: send notification to merchant (non-blocking)
      // await handleNotification(...)

      await session.commitTransaction()
      session.endSession()

      productApprovalEvents.variantApproved({
        variantId: variant._id,
        productId: variant.productId,
        merchantId: variant.merchantId
      })

      const out = normalizeVariantImages(variant.toObject())
      return res.json(responseData('VARIANT_APPROVED', out, req, true))
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('approveVariant error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  rejectVariant: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { id } = req.params
      const { reason } = req.body

      if (!reason || !reason.toString().trim())
        return res.json(
          responseData('REJECTION_REASON_REQUIRED', {}, req, false)
        )

      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))

      session.startTransaction()

      const variant = await Variant.findById(id).session(session)
      if (!variant || variant.deletedAt) {
        await session.abortTransaction()
        session.endSession()
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      }

      variant.status = 'rejected'
      variant.rejectionReason = reason.toString().trim()
      variant.approvedBy = mongoose.Types.ObjectId(adminId)
      variant.approvedAt = new Date()
      variant.lastUpdate = new Date()
      await variant.save({ session })

      // Optionally mark product state or notify merchant (non-blocking)
      await session.commitTransaction()
      session.endSession()

      const out = normalizeVariantImages(variant.toObject())
      return res.json(responseData('VARIANT_REJECTED', out, req, true))
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('rejectVariant error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changeVariantStatus: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { id } = req.params
      const { status, reason } = req.body

      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))

      if (!['active', 'inactive', 'rejected'].includes(status))
        return res.json(responseData('INVALID_STATUS', {}, req, false))

      const variant = await Variant.findById(id)
      if (!variant || variant.deletedAt)
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))

      // If moving to rejected, require a reason
      if (status === 'rejected' && (!reason || !reason.toString().trim()))
        return res.json(
          responseData('REJECTION_REASON_REQUIRED', {}, req, false)
        )

      variant.status = status
      variant.rejectionReason = status === 'rejected' ? reason || '' : ''
      variant.approvedBy = mongoose.Types.ObjectId(adminId)
      variant.approvedAt = new Date()
      variant.lastUpdate = new Date()
      await variant.save()

      const out = normalizeVariantImages(variant.toObject())
      return res.json(responseData('VARIANT_STATUS_CHANGED', out, req, true))
    } catch (err) {
      console.error('changeVariantStatus error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /**
   * variantList - admin listing for variants (supports pagination/filters)
   * Query params/body:
   *  - page, pageSize, keyword, status, productId, merchantId, sortKey, sortType, startDate, endDate
   */
  variantList: async (req, res) => {
    try {
      const payload = { ...(req.body || {}), ...(req.query || {}) }
      const {
        page,
        pageSize,
        keyword,
        status,
        productId,
        merchantId,
        startDate,
        endDate,
        sortKey = 'createdAt',
        sortType = 'desc'
      } = payload

      const pageNum = parseInt(page, 10) || 1
      const limitNum = parseInt(pageSize, 10) || 10

      // filters
      const whereStmt = { deletedAt: null }
      if (keyword && keyword.toString().trim()) {
        const k = keyword.toString().trim()
        whereStmt.$or = [
          { sku: { $regex: k, $options: 'i' } },
          { 'attributes.value': { $regex: k, $options: 'i' } },
          { barcode: { $regex: k, $options: 'i' } }
        ]
      }

      if (
        status &&
        ['pending', 'active', 'inactive', 'rejected'].includes(status)
      )
        whereStmt.status = status

      if (productId) {
        if (!mongoose.Types.ObjectId.isValid(productId))
          return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
        whereStmt.productId = mongoose.Types.ObjectId(productId)
      }

      if (merchantId) {
        if (!mongoose.Types.ObjectId.isValid(merchantId))
          return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
        whereStmt.merchantId = mongoose.Types.ObjectId(merchantId)
      }

      // build base pipeline via helper (it returns facet + pagination)
      let pipeline = await handleListRequest({
        page: pageNum,
        pageSize: limitNum,
        keyword,
        status,
        startDate,
        endDate,
        sortKey,
        sortType
      })
      if (!Array.isArray(pipeline)) pipeline = []

      // ensure the first stage is a $match we can merge into
      if (pipeline[0] && pipeline[0].$match) {
        pipeline[0].$match = { ...pipeline[0].$match, ...whereStmt }
      } else {
        pipeline.unshift({ $match: whereStmt })
      }

      // find facet index and ensure lookup to product and merchant BEFORE facet so docs include product/merchant
      let facetIndex = pipeline.findIndex((s) => s.$facet)
      if (facetIndex === -1) {
        pipeline.push({
          $facet: {
            docs: [{ $skip: (pageNum - 1) * limitNum }, { $limit: limitNum }],
            totalDocs: [{ $count: 'count' }]
          }
        })
        facetIndex = pipeline.length - 1
      }

      // insert lookups before facetIndex
      pipeline.splice(
        facetIndex,
        0,
        {
          $lookup: {
            from: 'products',
            localField: 'productId',
            foreignField: '_id',
            as: 'product'
          }
        },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'merchants',
            localField: 'merchantId',
            foreignField: '_id',
            as: 'merchant'
          }
        },
        { $unwind: { path: '$merchant', preserveNullAndEmptyArrays: true } }
      )

      // project only useful fields for admin list (lightweight)
      pipeline.splice(facetIndex + 4, 0, {
        $project: {
          _id: 1,
          sku: 1,
          price: 1,
          mrp: 1,
          discountPercent: 1,
          status: 1,
          approvedAt: 1,
          approvedBy: 1,
          createdAt: 1,
          updatedAt: 1,
          images: 1,
          attributes: 1,
          productTitle: '$product.title',
          productId: '$product._id',
          merchantName: '$merchant.businessName',
          merchantId: '$merchant._id'
        }
      })

      const aggResult = await Variant.aggregate(pipeline)
      const row = aggResult[0] || {}
      let totalDocs = 0
      if (Array.isArray(row.totalDocs)) {
        totalDocs = row.totalDocs?.[0]?.count || 0
      } else if (typeof row.totalDocs === 'number') {
        totalDocs = row.totalDocs
      }

      let docs = row.docs || []
      docs = docs.map((d) => normalizeVariantImages(d))

      const finalResponse = {
        docs,
        totalDocs,
        limit: limitNum,
        page: pageNum,
        totalPages: Math.ceil(totalDocs / limitNum)
      }

      return res.json(responseData('VARIANT_LIST', finalResponse, req, true))
    } catch (err) {
      console.error('variantList error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  variantBulkApprove: async (req, res) => {
    const session = await mongoose.startSession()

    try {
      const adminId = req.user && req.user._id
      if (!adminId) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      const { ids } = req.body
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.json(responseData('INVALID_IDS', {}, req, false))
      }

      const objectIds = []
      for (const id of ids) {
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return res.json(
            responseData('INVALID_VARIANT_ID_IN_LIST', { id }, req, false)
          )
        }
        objectIds.push(mongoose.Types.ObjectId(id))
      }

      session.startTransaction()

      // fetch variants
      const variants = await Variant.find({
        _id: { $in: objectIds },
        deletedAt: null
      }).session(session)

      if (!variants.length) {
        await session.abortTransaction()
        session.endSession()
        return res.json(responseData('VARIANTS_NOT_FOUND', {}, req, false))
      }

      // Validate each variant
      for (const v of variants) {
        // 1) Check parent product exists and active
        const product = await Product.findById(v.productId).session(session)
        if (!product || product.deletedAt) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData(
              'PARENT_PRODUCT_NOT_FOUND',
              { variantId: v._id },
              req,
              false
            )
          )
        }

        // 2) Validate merchant
        if (v.merchantId) {
          const merchant = await Merchant.findById(v.merchantId).session(
            session
          )
          if (!merchant || merchant.deletedAt) {
            await session.abortTransaction()
            session.endSession()
            return res.json(
              responseData(
                'VARIANT_OWNER_NOT_FOUND',
                { variantId: v._id },
                req,
                false
              )
            )
          }
          if (merchant.status !== 'active') {
            await session.abortTransaction()
            session.endSession()
            return res.json(
              responseData(
                'VARIANT_OWNER_NOT_ACTIVE',
                { variantId: v._id },
                req,
                false
              )
            )
          }
        }

        // 3) Basic validations
        if (!v.sku || !v.sku.toString().trim()) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData(
              'VARIANT_SKU_REQUIRED',
              { variantId: v._id },
              req,
              false
            )
          )
        }

        if (!v.images || v.images.length === 0) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData(
              'VARIANT_IMAGES_REQUIRED',
              { variantId: v._id },
              req,
              false
            )
          )
        }

        if (typeof v.price !== 'number' || isNaN(v.price)) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData(
              'VARIANT_PRICE_REQUIRED',
              { variantId: v._id },
              req,
              false
            )
          )
        }
      }

      // Approve all variants
      const now = new Date()

      await Variant.updateMany(
        { _id: { $in: objectIds } },
        {
          $set: {
            status: 'active',
            approvedBy: mongoose.Types.ObjectId(adminId),
            approvedAt: now,
            lastUpdate: now
          }
        }
      ).session(session)

      await session.commitTransaction()
      session.endSession()

      return res.json(
        responseData(
          'VARIANTS_BULK_APPROVED',
          { count: objectIds.length },
          req,
          true
        )
      )
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('variantBulkApprove error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  variantDetails: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))
      }

      const variant = await Variant.findById(id).lean()
      if (!variant || variant.deletedAt) {
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      }

      // Fetch parent product
      const product = await Product.findById(variant.productId).lean()
      if (!product || product.deletedAt) {
        return res.json(
          responseData('PARENT_PRODUCT_NOT_FOUND', {}, req, false)
        )
      }

      // Fetch merchant
      let merchant = null
      if (variant.merchantId) {
        merchant = await Merchant.findById(variant.merchantId)
          .select('businessName email _id store mobile ownerName')
          .lean()
      }

      // Normalize variant images
      const variantOut = normalizeVariantImages(variant)

      const final = {
        ...variantOut,
        product: normalizeProductRowImages(product),
        merchant: merchant ? normalizeProductRowImages(merchant) : null
      }

      return res.json(responseData('VARIANT_DETAILS', final, req, true))
    } catch (err) {
      console.error('variantDetails error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
