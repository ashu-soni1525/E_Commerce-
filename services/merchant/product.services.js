const mongoose = require('mongoose')
const Product = require('../../models/product.model')
const Category = require('../../models/category.model')
const Brand = require('../../models/brand.model')
const Attribute = require('../../models/attribute.model')

const { responseData } = require('../../helpers/responseData')

const {
  handleListRequest,
  filterByStatus,
  createObjectFromParameter
} = require('../../helpers/helper')
const { isEmpty } = require('lodash')

const generateUniqueSlug = async (title) => {
  const baseSlug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  let slug = baseSlug
  let exists = await Product.findOne({ slug })

  while (exists) {
    const token = Math.floor(1000 + Math.random() * 9000)
    slug = `${baseSlug}-${token}`
    exists = await Product.findOne({ slug })
  }
  return slug
}

const ensureImagePath = (img) => {
  if (!img) return ''
  if (img.startsWith('http')) return img // Cloudinary
  return (process.env.IMAGE_PATH || '') + img // legacy local
}

function parseJsonField(value) {
  if (value === undefined || value === null || value === '') return null

  // If already an object/array (e.g. when using JSON body instead of form-data), just return it
  if (typeof value === 'object') return value

  try {
    return JSON.parse(value)
  } catch (e) {
    return null // or throw if you want to force valid JSON
  }
}

const toBool = (v, defaultVal = true) => {
  if (v === undefined || v === null || v === '') return defaultVal
  if (typeof v === 'boolean') return v
  const s = String(v).toLowerCase()
  if (['true', 'yes', '1'].includes(s)) return true
  if (['false', 'no', '0'].includes(s)) return false
  return defaultVal
}

module.exports = {
  createProduct: async (req, res) => {
    try {
      const merchantId = req.user?._id
      if (!merchantId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      let {
        title,
        description,
        shortDescription,
        categoryId,
        brandId,

        type,

        price,
        mrp,

        stockType,
        stock,

        hsnCode,
        gstPercent,
        countryOfOrigin,

        attributes,

        sellerSKU,
        barcode,

        videoUrl,

        warranty,
        manufacturerDetails,

        tags,
        keyFeatures,

        material,
        ingredients,
        expiryDate,

        safetyWarning,
        careInstructions,

        weight,
        packageWeight,

        dimensions,
        packageDimensions,

        procurementSLA,
        returnable,
        replaceable,
        returnWindow,

        // status,

        metaTitle,
        metaDescription,
        metaKeywords
      } = req.body

      if (!title?.trim())
        return res.json(responseData('PRODUCT_TITLE_REQUIRED', {}, req, false))

      if (!description?.trim())
        return res.json(
          responseData('PRODUCT_DESCRIPTION_REQUIRED', {}, req, false)
        )

      if (!categoryId)
        return res.json(responseData('CATEGORY_REQUIRED', {}, req, false))

      if (!brandId)
        return res.json(responseData('BRAND_REQUIRED', {}, req, false))

      // if (price === undefined || mrp === undefined)
      //   return res.json(responseData('PRICE_MRP_REQUIRED', {}, req, false))

      price = Number(price)
      mrp = Number(mrp)

      let discountPercent

      // CONDITIONAL VALIDATION FOR SIMPLE vs VARIABLE
      if (type === 'simple') {
        // Fields REQUIRED only for SIMPLE
        if (!price)
          return res.json(responseData('PRICE_REQUIRED', {}, req, false))
        if (!mrp) return res.json(responseData('MRP_REQUIRED', {}, req, false))

        if (isNaN(price) || isNaN(mrp))
          return res.json(responseData('PRICE_MRP_NUMERIC', {}, req, false))

        if (price < 0 || mrp < 0)
          return res.json(responseData('INVALID_PRICE_MRP', {}, req, false))

        if (price > mrp)
          return res.json(
            responseData('PRICE_GREATER_THAN_MRP', {}, req, false)
          )

        if (!hsnCode)
          return res.json(responseData('HSN_REQUIRED', {}, req, false))
        if (!countryOfOrigin)
          return res.json(responseData('ORIGIN_REQUIRED', {}, req, false))

        if (!sellerSKU)
          return res.json(responseData('SKU_REQUIRED', {}, req, false))

        if (!packageWeight)
          return res.json(
            responseData('PACKAGE_WEIGHT_REQUIRED', {}, req, false)
          )

        if (!packageDimensions || !packageDimensions.length)
          return res.json(
            responseData('PACKAGE_DIMENSIONS_REQUIRED', {}, req, false)
          )

        if (!weight)
          return res.json(responseData('WEIGHT_REQUIRED', {}, req, false))
      } else if (type === 'variable') {
        price = null
        mrp = null
        stock = null
        stockType = 'count'
        sellerSKU = null

        if (price > 0 && mrp > 0) {
          discountPercent = Math.round(((mrp - price) / mrp) * 100)
        } else {
          discountPercent = 0
        }

        // Optional for variable
        weight = weight || 0
        packageWeight = packageWeight || 0
        dimensions = dimensions || {}
        packageDimensions = packageDimensions || {}
      }

      if (!mongoose.Types.ObjectId.isValid(categoryId))
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))

      const category = await Category.findOne({
        _id: categoryId,
        deletedAt: null
      })

      if (!category)
        return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))

      if (!mongoose.Types.ObjectId.isValid(brandId))
        return res.json(responseData('INVALID_BRAND_ID', {}, req, false))

      const brand = await Brand.findOne({
        _id: brandId,
        deletedAt: null
      })

      if (!brand)
        return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))

      // attributes = parseJsonField(attributes) || []

      // dimensions = parseJsonField(dimensions) || {}
      // packageDimensions = parseJsonField(packageDimensions) || {}

      // warranty = parseJsonField(warranty) || null
      // manufacturerDetails = parseJsonField(manufacturerDetails) || null

      // tags = parseJsonField(tags) || []
      // keyFeatures = parseJsonField(keyFeatures) || []

      // KEEP parsing only real JSON fields
      attributes = parseJsonField(attributes) || []

      dimensions = parseJsonField(dimensions) || {}
      packageDimensions = parseJsonField(packageDimensions) || {}

      tags = parseJsonField(tags) || []
      keyFeatures = parseJsonField(keyFeatures) || []

      warranty = parseJsonField(warranty) || null
      manufacturerDetails = parseJsonField(manufacturerDetails) || null

      if (attributes && !Array.isArray(attributes))
        return res.json(
          responseData('ATTRIBUTES_MUST_BE_ARRAY', {}, req, false)
        )

      for (const attr of attributes) {
        if (
          !attr.attributeId ||
          !mongoose.Types.ObjectId.isValid(attr.attributeId) ||
          !attr.value
        )
          return res.json(
            responseData('ATTRIBUTE_INVALID_ITEM', {}, req, false)
          )

        const attrRec = await Attribute.findOne({
          _id: attr.attributeId,
          deletedAt: null,
          status: 'active'
        })

        if (!attrRec)
          return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))

        const allowedValues = attrRec.values.map((v) => v.value.toLowerCase())

        if (
          allowedValues.length &&
          !allowedValues.includes(attr.value.toLowerCase())
        )
          return res.json(
            responseData('INVALID_ATTRIBUTE_VALUE', {}, req, false)
          )
      }

      let images = []
      let videos = []

      if (req.files) {
        if (req.files.images) {
          images = req.files.images.map((f) => f.path)
        }

        if (req.files.videos) {
          videos = req.files.videos.map((f) => f.path)
        }
      }

      const slug = await generateUniqueSlug(title)

      // discountPercent = Math.round(((mrp - price) / mrp) * 100)

      const payload = {
        merchantId,
        title: title.trim(),
        slug,
        description,
        shortDescription: shortDescription || '',
        categoryId,
        brandId,

        type: type || 'simple',

        images,

        price,
        mrp,
        discountPercent,

        stockType: stockType || 'count',
        stock: Number(stock) || 0,

        hsnCode: hsnCode || '',
        gstPercent: gstPercent || 12,
        countryOfOrigin: countryOfOrigin || '',

        attributes,

        sellerSKU: sellerSKU || null,
        barcode: barcode || null,

        videoUrl: videoUrl || null,

        warranty: warranty || null,
        manufacturerDetails: manufacturerDetails || null,

        tags,
        keyFeatures,

        material: material || '',
        ingredients: ingredients || '',
        expiryDate: expiryDate || null,

        safetyWarning: safetyWarning || '',
        careInstructions: careInstructions || '',

        weight: Number(weight) || 0,
        packageWeight: Number(packageWeight) || 0,

        dimensions,
        packageDimensions,

        procurementSLA: procurementSLA || 1,
        // returnable: returnable ?? true,
        // replaceable: replaceable ?? true,
        returnable: toBool(returnable, true),
        replaceable: toBool(replaceable, true),
        returnWindow: returnWindow || 7,

        // status: status || 'active',
        status: 'pending',

        metaTitle,
        metaDescription,
        metaKeywords,

        approvedBy: null,
        approvedAt: null,

        deletedAt: null,
        deletedBy: null
      }

      const created = await Product.create(payload)

      const out = created.toObject()
      out.images = (out.images || []).map(ensureImagePath)

      return res.json(responseData('PRODUCT_CREATED', out, req, true))
    } catch (err) {
      console.log('Error createProduct =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },
  updateProduct: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))

      const product = await Product.findById(id)
      if (!product || product.deletedAt)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))

      const requester = req.user
      const isMerchant = requester.role === 'merchant'

      if (
        isMerchant &&
        product.merchantId.toString() !== requester._id.toString()
      )
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const fieldsAllowed = [
        'title',
        'description',
        'shortDescription',

        'categoryId',
        'brandId',

        'price',
        'mrp',

        'stockType',
        'stock',

        'hsnCode',
        'gstPercent',
        'countryOfOrigin',

        'attributes',
        'sellerSKU',
        'barcode',

        'videoUrl',

        'warranty',
        'manufacturerDetails',

        'tags',
        'keyFeatures',

        'material',
        'ingredients',
        'expiryDate',

        'safetyWarning',
        'careInstructions',

        'weight',
        'packageWeight',

        'dimensions',
        'packageDimensions',

        'procurementSLA',
        'returnable',
        'replaceable',
        'returnWindow',

        'status',
        'metaTitle',
        'metaDescription',
        'metaKeywords'
      ]

      let updateObj = createObjectFromParameter(req, fieldsAllowed)

      let jsonFields = [
        'attributes',
        'warranty',
        'manufacturerDetails',
        'tags',
        'keyFeatures',
        'dimensions',
        'packageDimensions'
      ]

      // jsonFields.forEach((f) => {
      //   if (updateObj[f]) {
      //     const parsed = parseJsonField(updateObj[f])
      //     if (parsed === null)
      //       return res.json(responseData('INVALID_JSON_FORMAT', {}, req, false))
      //     updateObj[f] = parsed
      //   }
      // })

      jsonFields.forEach((f) => {
        if (updateObj.hasOwnProperty(f)) {
          const parsed = parseJsonField(updateObj[f])
          if (parsed === null)
            return res.json(responseData('INVALID_JSON_FORMAT', {}, req, false))

          updateObj[f] = parsed
        }
      })

      // if (updateObj.price !== undefined) {
      //   updateObj.price = Number(updateObj.price)
      //   if (isNaN(updateObj.price) || updateObj.price < 0)
      //     return res.json(responseData('INVALID_PRICE', {}, req, false))
      // }

      // if (updateObj.mrp !== undefined) {
      //   updateObj.mrp = Number(updateObj.mrp)
      //   if (isNaN(updateObj.mrp) || updateObj.mrp < 0)
      //     return res.json(responseData('INVALID_MRP', {}, req, false))
      // }

      if (updateObj.price !== undefined) {
        updateObj.price = Number(updateObj.price)
        if (isNaN(updateObj.price) || updateObj.price < 0)
          return res.json(responseData('INVALID_PRICE', {}, req, false))
      }

      if (updateObj.mrp !== undefined) {
        updateObj.mrp = Number(updateObj.mrp)
        if (isNaN(updateObj.mrp) || updateObj.mrp < 0)
          return res.json(responseData('INVALID_MRP', {}, req, false))
      }

      // let price = updateObj.price ?? product.price
      // let mrp = updateObj.mrp ?? product.mrp

      // if (price > mrp)
      //   return res.json(responseData('PRICE_GREATER_THAN_MRP', {}, req, false))

      // Skip discount for variable products
      if (product.type === 'variable') {
        delete updateObj.price
        delete updateObj.mrp
        updateObj.discountPercent = 0
      } else {
        // SIMPLE PRODUCT DISCOUNT CALCULATION
        let price =
          updateObj.price !== undefined
            ? Number(updateObj.price)
            : Number(product.price)

        let mrp =
          updateObj.mrp !== undefined
            ? Number(updateObj.mrp)
            : Number(product.mrp)

        if (!isNaN(price) && !isNaN(mrp)) {
          if (price > mrp)
            return res.json(
              responseData('PRICE_GREATER_THAN_MRP', {}, req, false)
            )

          updateObj.discountPercent =
            mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0
        }
      }

      if (updateObj.categoryId) {
        if (!mongoose.Types.ObjectId.isValid(updateObj.categoryId))
          return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))

        const category = await Category.findOne({
          _id: updateObj.categoryId,
          deletedAt: null
        })

        if (!category)
          return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))
      }

      if (updateObj.brandId) {
        if (!mongoose.Types.ObjectId.isValid(updateObj.brandId))
          return res.json(responseData('INVALID_BRAND_ID', {}, req, false))

        const brand = await Brand.findOne({
          _id: updateObj.brandId,
          deletedAt: null
        })

        if (!brand)
          return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))
      }

      if (updateObj.attributes) {
        if (!Array.isArray(updateObj.attributes))
          return res.json(
            responseData('ATTRIBUTES_MUST_BE_ARRAY', {}, req, false)
          )

        for (const at of updateObj.attributes) {
          if (
            !at.attributeId ||
            !mongoose.Types.ObjectId.isValid(at.attributeId) ||
            !at.value
          )
            return res.json(
              responseData('ATTRIBUTE_INVALID_ITEM', {}, req, false)
            )

          const attrRec = await Attribute.findOne({
            _id: at.attributeId,
            deletedAt: null,
            status: 'active'
          })

          if (!attrRec)
            return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))

          const allowedValues = attrRec.values.map((v) => v.value.toLowerCase())

          if (
            allowedValues.length &&
            !allowedValues.includes(at.value.toLowerCase())
          )
            return res.json(
              responseData('INVALID_ATTRIBUTE_VALUE', {}, req, false)
            )
        }
      }

      let newImages = []

      if (req.files && req.files.length > 0) {
        newImages = req.files.map((f) => f.path)
      }

      if (newImages.length > 0) {
        updateObj.$push = { images: { $each: newImages } }
      }

      if (updateObj.title) {
        updateObj.title = updateObj.title.trim()
        updateObj.slug = await generateUniqueSlug(updateObj.title)
      }

      // updated ---
      // 👇 RESET APPROVAL IF MERCHANT UPDATES PRODUCT
      if (isMerchant) {
        const needsReApprovalFields = [
          'title',
          'description',
          'shortDescription',
          'price',
          'mrp',
          'stock',
          'stockType',
          'categoryId',
          'brandId',
          'attributes',
          'images',
          'videoUrl',
          'warranty',
          'manufacturerDetails',
          'tags',
          'keyFeatures',
          'material',
          'ingredients',
          'dimensions',
          'packageDimensions'
        ]

        const isMeaningfulUpdate = needsReApprovalFields.some((f) =>
          updateObj.hasOwnProperty(f)
        )

        // If product was already approved & merchant changes important fields
        if (product.status === 'active' && isMeaningfulUpdate) {
          updateObj.status = 'pending'
          updateObj.approvedBy = null
          updateObj.approvedAt = null
        }
      }
      // ----

      let updated

      if (updateObj.$push) {
        const push = updateObj.$push
        delete updateObj.$push

        updated = await Product.findByIdAndUpdate(
          id,
          { $set: updateObj, $push: push },
          { new: true }
        )
      } else {
        updated = await Product.findByIdAndUpdate(id, updateObj, {
          new: true
        })
      }

      if (!updated)
        return res.json(responseData('PRODUCT_UPDATE_FAILED', {}, req, false))

      const out = updated.toObject()
      out.images = (out.images || []).map(ensureImagePath)

      const messageKey =
        isMerchant && updated.status === 'pending'
          ? 'PRODUCT_UPDATE_SENT_FOR_APPROVAL'
          : 'PRODUCT_UPDATED'

      return res.json(responseData(messageKey, out, req, true))
    } catch (err) {
      console.log('Error updateProduct =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteProduct: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))

      const product = await Product.findById(id)

      if (!product || product.deletedAt)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))

      const requester = req.user
      const isMerchant = requester.role === 'merchant'

      if (
        isMerchant &&
        product.merchantId.toString() !== requester._id.toString()
      )
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      await Product.findByIdAndUpdate(id, {
        status: 'inactive',
        deletedAt: new Date(),
        deletedBy: requester._id
      })

      return res.json(responseData('PRODUCT_DELETED', {}, req, true))
    } catch (err) {
      console.log('Error deleteProduct =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  productList: async (req, res) => {
    try {
      const {
        page,
        pageSize,
        keyword,
        status,
        categoryId,
        brandId,
        startDate,
        endDate
      } = req.query

      const whereStmt = { deletedAt: null }

      const requester = req.user
      const isMerchant = requester.role === 'merchant'

      if (isMerchant) {
        whereStmt.merchantId = mongoose.Types.ObjectId(requester._id)
      } else if (
        req.query.merchantId &&
        mongoose.Types.ObjectId.isValid(req.query.merchantId)
      ) {
        whereStmt.merchantId = mongoose.Types.ObjectId(req.query.merchantId)
      }

      if (keyword) {
        const key = keyword.trim()
        whereStmt.$or = [
          { title: { $regex: key, $options: 'i' } },
          { slug: { $regex: key, $options: 'i' } }
        ]
      }

      if (categoryId && mongoose.Types.ObjectId.isValid(categoryId))
        whereStmt.categoryId = mongoose.Types.ObjectId(categoryId)

      if (brandId && mongoose.Types.ObjectId.isValid(brandId))
        whereStmt.brandId = mongoose.Types.ObjectId(brandId)

      filterByStatus(whereStmt, status)

      /* DATE FILTER (createdAt) */
      if (startDate || endDate) {
        whereStmt.createdAt = {}

        if (startDate) {
          whereStmt.createdAt.$gte = new Date(startDate)
        }

        if (endDate) {
          whereStmt.createdAt.$lte = new Date(endDate)
        }
      }

      const pipeline = await handleListRequest({
        page,
        pageSize,
        keyword,
        status,
        sortKey: 'createdAt',
        sortType: 'desc'
      })

      const matchStage = pipeline[0]?.$match || {}
      pipeline[0].$match = { ...matchStage, ...whereStmt }

      pipeline.push({
        $addFields: {
          docs: {
            $map: {
              input: '$docs',
              as: 'p',
              in: {
                $mergeObjects: [
                  '$$p',
                  {
                    images: {
                      $cond: [
                        {
                          $or: [
                            { $eq: ['$$p.images', null] },
                            { $eq: ['$$p.images', []] }
                          ]
                        },
                        [],
                        {
                          // $map: {
                          //   input: '$$p.images',
                          //   as: 'img',
                          //   in: { $concat: [process.env.IMAGE_PATH, '$$img'] }
                          // }
                          $map: {
                            input: '$$p.images',
                            as: 'img',
                            in: {
                              $cond: [
                                {
                                  $regexMatch: {
                                    input: '$$img',
                                    regex: /^https?:\/\//
                                  }
                                }, // Cloudinary
                                '$$img',
                                { $concat: [process.env.IMAGE_PATH, '$$img'] } // legacy local
                              ]
                            }
                          }
                        }
                      ]
                    }
                  }
                ]
              }
            }
          }
        }
      })

      const result = await Product.aggregate(pipeline)
      const final = result[0] || { docs: [], totalDocs: 0, page: 1, limit: 10 }

      return res.json(responseData('PRODUCT_LIST', final, req, true))
    } catch (err) {
      console.log('Error productList =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changeStatus: async (req, res) => {
    try {
      const { id } = req.params
      const { status } = req.body
      const merchantId = req.user?._id

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      const ALLOWED_STATUS = ['active', 'inactive']
      if (!ALLOWED_STATUS.includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      const product = await Product.findOne({ _id: id, isDeleted: false })
      if (isEmpty(product)) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      if (String(product.merchantId) !== String(merchantId)) {
        return res.json(responseData('NO_PERMISSION', {}, req, false))
      }

      if (product.status == 'pending') {
        return res.json(
          responseData(
            'PRODUCT_NOT_APPROVED',
            { status: product.status },
            req,
            false
          )
        )
      }

      // const BLOCKED = ["pending_review", "draft", "rejected"];
      // if (BLOCKED.includes(product.status)) {
      //   return res.json(
      //     responseData(
      //       'STATUS_CHANGE_NOT_ALLOWED',
      //       { status: product.status },
      //       req,
      //       false
      //     )
      //   );
      // }

      if (product.status === status) {
        return res.json(
          responseData('STATUS_ALREADY_SET', { status }, req, false)
        )
      }

      product.status = status
      const updated = await product.save()

      // const obj = attachImagePathsToDoc(updated.toObject());

      return res.json(responseData('PRODUCT_STATUS_CHANGED', {}, req, true))
    } catch (error) {
      console.log('Error changeStatus =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },
  productDetails: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))

      const product = await Product.findById(id).lean()

      if (!product || product.deletedAt)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))

      const requester = req.user
      const isMerchant = requester.role === 'merchant'

      if (
        isMerchant &&
        product.merchantId.toString() !== requester._id.toString()
      )
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      product.images = (product.images || []).map(ensureImagePath)

      return res.json(responseData('PRODUCT_DETAILS', product, req, true))
    } catch (err) {
      console.log('Error productDetails =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getAllBrands: async (req, res) => {
    try {
      const { keyword = '' } = req.query

      const match = {
        deletedAt: null,
        status: 'active'
      }

      if (keyword) {
        match.name = { $regex: keyword, $options: 'i' }
      }

      const brands = await Brand.aggregate([
        { $match: match },
        { $sort: { name: 1 } },
        {
          $project: {
            _id: 1,
            name: 1
          }
        }
      ])

      return res.json(
        responseData(
          'BRAND_LIST_FETCHED',
          { docs: brands, totalDocs: brands.length },
          req,
          true
        )
      )
    } catch (error) {
      console.log('getAllBrands error:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getAllLeafCategories: async (req, res) => {
    try {
      const categories = await Category.find({
        deletedAt: null,
        status: 'active'
      }).lean()

      // make a map of categoryId → category
      const map = {}
      categories.forEach((cat) => {
        map[cat._id] = cat
      })

      // find parentIds
      const parentIds = new Set(
        categories
          .filter((c) => c.parentId !== null)
          .map((c) => c.parentId.toString())
      )

      // leaf = categories whose _id is NOT IN parentIds
      const leafCategories = categories.filter(
        (c) => !parentIds.has(c._id.toString())
      )

      // build full path
      const buildPath = (cat) => {
        const names = [cat.name]
        let current = cat

        while (current.parentId) {
          const parent = map[current.parentId.toString()]
          if (!parent) break
          names.unshift(parent.name)
          current = parent
        }

        return names.join(' > ')
      }

      const docs = leafCategories.map((cat) => ({
        _id: cat._id,
        name: cat.name,
        level: cat.level,
        fullPath: buildPath(cat)
      }))

      return res.json(
        responseData(
          'CATEGORY_LIST_FETCHED',
          { docs, totalDocs: docs.length },
          req,
          true
        )
      )
    } catch (err) {
      console.log('getAllLeafCategories error:', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getAttributesByCategory: async (req, res) => {
    try {
      const categoryId = req.params.categoryId

      if (!mongoose.Types.ObjectId.isValid(categoryId)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }

      // Fetch matching attributes
      let attributes = await Attribute.aggregate([
        {
          $match: {
            status: 'active',
            deletedAt: null,
            $or: [
              { scope: 'global' },
              { categories: new mongoose.Types.ObjectId(categoryId) }
            ]
          }
        },
        { $sort: { name: 1 } }
      ])

      // Clean response
      const cleanAttributes = attributes.map((a) => ({
        id: a._id,
        name: a.name,
        inputType: a.inputType,
        type: a.type,
        values: a.values || [],
        validation: {
          required: a.validation?.required || false,
          min: a.validation?.min || null,
          max: a.validation?.max || null,
          minLength: a.validation?.minLength || null,
          maxLength: a.validation?.maxLength || null,
          dimensionFields: a.validation?.dimensionFields || [],
          allowedUnits: a.validation?.allowedUnits || []
        }
      }))

      // Split into product/variant
      const productAttributes = cleanAttributes.filter(
        (a) => a.type !== 'variant'
      )
      const variantAttributes = cleanAttributes.filter(
        (a) => a.type === 'variant'
      )

      return res.json(
        responseData(
          'ATTRIBUTE_LIST_FETCHED',
          {
            productAttributes,
            variantAttributes,
            total: cleanAttributes.length
          },
          req,
          true
        )
      )
    } catch (err) {
      console.log('getAttributesByCategory error:', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
