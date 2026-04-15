// services/merchant/variants.services.js
const mongoose = require('mongoose')
const Variant = require('../../models/variant.model')
const Product = require('../../models/product.model')
const Attribute = require('../../models/attribute.model')
const { isEmpty } = require('lodash')
const { responseData } = require('../../helpers/responseData')
const { handleListRequest, filterByStatus } = require('../../helpers/helper')
const { categoryList } = require('../../controllers/users/user.controller')

// const ensureImagePath = (img) => {
//   if (!img || img === '') return ''
//   return (process.env.IMAGE_PATH || '') + img
// }

const ensureImagePath = (img) => {
  if (!img) return ''

  if (typeof img === 'string' && /^https?:\/\//.test(img)) {
    return img // cloudinary / absolute
  }

  return (process.env.IMAGE_PATH || '') + img
}

const normalizeAttrValue = (v) => (v || '').toString().trim()

module.exports = {
  createVariant: async (req, res) => {
    try {
      let {
        productId,
        attributes,
        sku,
        skuType,
        barcode,
        price,
        mrp,
        stock,
        maxOrderQty,
        isReturnable,
        isReplaceable,
        procurementSLA,
        colorHexCode,
        weight,
        packageWeight,
        dimensions,
        packageDimensions,
        countryOfOrigin,
        hsnCode,
        gstPercent,
        // status,
        packOf,
        unitCount,
        unitName,
        fragile,
        temperatureControlled,
        expiryDate,
        manufacturedDate,
        batchNumber,
        modelNumber,
        serialNumber,
        capacity,
        material,
        flavor,
        scent
      } = req.body

      const merchantId = req.user?._id
      if (!merchantId) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      // parse JSON strings commonly sent in form-data
      try {
        if (typeof attributes === 'string') attributes = JSON.parse(attributes)
        if (typeof dimensions === 'string') dimensions = JSON.parse(dimensions)
        if (typeof packageDimensions === 'string')
          packageDimensions = JSON.parse(packageDimensions)
      } catch (err) {
        return res.json(responseData('INVALID_JSON_FORMAT', {}, req, false))
      }

      if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      const product = await Product.findById(productId).lean()
      if (!product || product.deletedAt) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      if (product.merchantId.toString() !== merchantId.toString()) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      if (!Array.isArray(attributes) || attributes.length === 0) {
        return res.json(responseData('ATTRIBUTES_REQUIRED', {}, req, false))
      }

      for (const item of attributes) {
        if (
          !item ||
          !item.attributeId ||
          !mongoose.Types.ObjectId.isValid(item.attributeId) ||
          item.value === undefined ||
          item.value === null ||
          item.value.toString().trim() === ''
        ) {
          return res.json(
            responseData('INVALID_ATTRIBUTE_DATA', {}, req, false)
          )
        }

        const attr = await Attribute.findById(item.attributeId).lean()
        if (!attr || attr.deletedAt) {
          return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))
        }
        if (attr.status !== 'active') {
          return res.json(responseData('ATTRIBUTE_INACTIVE', {}, req, false))
        }

        if (Array.isArray(attr.values) && attr.values.length > 0) {
          const allowed = attr.values.map((v) =>
            (v.value || '').toString().toLowerCase()
          )
          if (
            allowed.length &&
            !allowed.includes(item.value.toString().toLowerCase())
          ) {
            return res.json(
              responseData('INVALID_ATTRIBUTE_VALUE', {}, req, false)
            )
          }
        }
      }

      let images = []
      if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        images = req.files.map((f) => f.path || f.key)
      }

      // if (req.files) {
      //   if (req.files.images) {
      //     images = req.files.images.map((f) => f.filename)
      //   }

      //   if (req.files.videos) {
      //     videos = req.files.videos.map((f) => f.filename)
      //   }
      // }

      console.log('IMGGG--', req.files)
      console.log('IMG--', images)
      console.log('IGG', req.file)

      // const attrMatchArray = attributes.map((a) => ({
      //   $elemMatch: {
      //     attributeId: mongoose.Types.ObjectId(a.attributeId),
      //     value: normalizeAttrValue(a.value).toLowerCase()
      //   }
      // }))

      // const existing = await Variant.findOne({
      //   productId: mongoose.Types.ObjectId(productId),
      //   attributes: { $all: attrMatchArray },
      //   deletedAt: null
      // })

      // if (existing) {
      //   return res.json(responseData('VARIANT_ALREADY_EXISTS', {}, req, false))
      // }

      // ----------------------
      // RECOMMENDED DUPLICATE CHECK
      // ----------------------
      let normalizedAttrs = attributes.map((a) => ({
        attributeId: mongoose.Types.ObjectId(a.attributeId),
        value: normalizeAttrValue(a.value).toLowerCase()
      }))

      // Sort attributes (VERY IMPORTANT)
      normalizedAttrs.sort((a, b) =>
        a.attributeId.toString().localeCompare(b.attributeId.toString())
      )

      // Check exact match
      const existing = await Variant.findOne({
        productId: mongoose.Types.ObjectId(productId),
        deletedAt: null,
        // attributes: normalizedAttrs // exact array match
        attributes: {
          $size: normalizedAttrs.length,
          $all: normalizedAttrs.map((a) => ({
            $elemMatch: {
              attributeId: a.attributeId,
              value: a.value
            }
          }))
        }
      })

      if (existing) {
        return res.json(responseData('VARIANT_ALREADY_EXISTS', {}, req, false))
      }

      if (sku) {
        const skuDup = await Variant.findOne({
          sku: sku.trim(),
          deletedAt: null
        })
        if (skuDup) {
          return res.json(responseData('SKU_ALREADY_EXISTS', {}, req, false))
        }
      }

      stock = stock !== undefined ? Number(stock) : 0
      price = price !== undefined ? Number(price) : 0
      mrp = mrp !== undefined ? Number(mrp) : 0
      maxOrderQty = maxOrderQty !== undefined ? Number(maxOrderQty) : undefined
      gstPercent = gstPercent !== undefined ? Number(gstPercent) : undefined
      procurementSLA =
        procurementSLA !== undefined ? Number(procurementSLA) : undefined
      weight = weight !== undefined ? Number(weight) : 0
      packageWeight = packageWeight !== undefined ? Number(packageWeight) : 0

      if (isNaN(stock) || stock < 0)
        return res.json(responseData('INVALID_STOCK', {}, req, false))
      if (isNaN(price) || price <= 0)
        return res.json(responseData('INVALID_PRICE', {}, req, false))
      if (isNaN(mrp) || mrp <= 0)
        return res.json(responseData('INVALID_MRP', {}, req, false))
      if (price > mrp)
        return res.json(responseData('PRICE_GREATER_THAN_MRP', {}, req, false))
      if (maxOrderQty !== undefined && (isNaN(maxOrderQty) || maxOrderQty < 1))
        return res.json(responseData('INVALID_MAX_ORDER_QTY', {}, req, false))
      if (gstPercent !== undefined && (isNaN(gstPercent) || gstPercent < 0))
        return res.json(responseData('INVALID_GST_PERCENT', {}, req, false))
      if (
        procurementSLA !== undefined &&
        (isNaN(procurementSLA) || procurementSLA < 0)
      )
        return res.json(responseData('INVALID_PROCUREMENT_SLA', {}, req, false))

      // discount calculation
      const discountPercent = mrp ? Math.round(((mrp - price) / mrp) * 100) : 0

      // build payload
      const payload = {
        productId: mongoose.Types.ObjectId(productId),
        merchantId: mongoose.Types.ObjectId(merchantId),
        attributes: attributes.map((a) => ({
          attributeId: mongoose.Types.ObjectId(a.attributeId),
          value: normalizeAttrValue(a.value)
        })),
        sku: sku ? sku.toString().trim() : undefined,
        skuType: skuType || 'seller',
        barcode: barcode || null,

        price,
        mrp,
        discountPercent,

        stock,
        maxOrderQty: maxOrderQty || 1,

        isReturnable:
          isReturnable === undefined
            ? true
            : isReturnable === true || isReturnable === 'true',
        isReplaceable:
          isReplaceable === undefined
            ? true
            : isReplaceable === true || isReplaceable === 'true',
        returnWindow: req.body.returnWindow
          ? Number(req.body.returnWindow)
          : undefined,
        procurementSLA: procurementSLA || 1,

        colorHexCode: colorHexCode || null,
        images: images || [],

        weight: weight || 0,
        packageWeight: packageWeight || 0,
        dimensions: dimensions || {},
        packageDimensions: packageDimensions || {},

        countryOfOrigin: countryOfOrigin || product.countryOfOrigin || null,
        hsnCode: hsnCode || null,
        gstPercent: gstPercent || 12,

        packOf: packOf || 1,
        unitCount: unitCount || 1,
        unitName: unitName || 'piece',

        fragile: fragile === true || fragile === 'true' ? true : false,
        temperatureControlled:
          temperatureControlled === true || temperatureControlled === 'true'
            ? true
            : false,

        expiryDate: expiryDate || null,
        manufacturedDate: manufacturedDate || null,
        batchNumber: batchNumber || null,

        modelNumber: modelNumber || null,
        serialNumber: serialNumber || null,
        capacity: capacity || null,
        material: material || null,
        flavor: flavor || null,
        scent: scent || null,

        // status:
        //   status && ['active', 'inactive'].includes(status) ? status : 'active',
        status: 'pending',

        deletedAt: null,
        deletedBy: null
      }

      const created = await Variant.create(payload)
      const createdObj = created.toObject()
      createdObj.images = (createdObj.images || []).map(ensureImagePath)

      return res.json(responseData('VARIANT_CREATED', createdObj, req, true))
    } catch (error) {
      console.log('Error createVariant =>', error.message)
      // handle duplicate index error caused by old indexes (guard)
      if (error?.code === 11000) {
        return res.json(responseData('DUPLICATE_RECORD', {}, req, false))
      }
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  updateVariant: async (req, res) => {
    try {
      console.log('IN SERVIC')
      const { id } = req.params
      const merchantId = req.user?._id
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))
      }

      let variant = await Variant.findById(id).lean()
      if (!variant)
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      if (variant.deletedAt)
        return res.json(responseData('VARIANT_ALREADY_DELETED', {}, req, false))

      const product = await Product.findById(variant.productId).lean()
      if (!product)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      if (product.merchantId.toString() !== merchantId.toString()) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      let {
        attributes,
        sku,
        skuType,
        barcode,
        price,
        mrp,
        stock,
        maxOrderQty,
        isReturnable,
        isReplaceable,
        procurementSLA,
        colorHexCode,
        weight,
        packageWeight,
        dimensions,
        packageDimensions,
        countryOfOrigin,
        hsnCode,
        gstPercent,
        status,
        packOf,
        unitCount,
        unitName,
        fragile,
        temperatureControlled,
        expiryDate,
        manufacturedDate,
        batchNumber,
        modelNumber,
        serialNumber,
        capacity,
        material,
        flavor,
        scent
      } = req.body

      console.log(
        'VAR--',
        attributes,
        sku,
        skuType,
        barcode,
        price,
        mrp,
        stock,
        maxOrderQty,
        isReturnable,
        isReplaceable,
        procurementSLA,
        colorHexCode,
        weight,
        packageWeight,
        dimensions,
        packageDimensions,
        countryOfOrigin,
        hsnCode,
        gstPercent,
        status,
        packOf,
        unitCount,
        unitName,
        fragile,
        temperatureControlled,
        expiryDate,
        manufacturedDate,
        batchNumber,
        modelNumber,
        serialNumber,
        capacity,
        material,
        flavor,
        scent
      )

      try {
        if (typeof attributes === 'string') attributes = JSON.parse(attributes)
        if (typeof dimensions === 'string') dimensions = JSON.parse(dimensions)
        if (typeof packageDimensions === 'string')
          packageDimensions = JSON.parse(packageDimensions)
      } catch (err) {
        return res.json(responseData('INVALID_JSON_FORMAT', {}, req, false))
      }

      const updateObj = {}

      if (req.files && Array.isArray(req.files) && req.files.length > 0) {
        const newImgs = req.files.map((f) => f.path || f.key)
        updateObj.images = Array.isArray(variant.images)
          ? [...variant.images, ...newImgs]
          : newImgs
      }

      if (attributes !== undefined) {
        if (!Array.isArray(attributes) || attributes.length === 0) {
          return res.json(responseData('ATTRIBUTES_REQUIRED', {}, req, false))
        }

        for (const item of attributes) {
          if (
            !item ||
            !item.attributeId ||
            !mongoose.Types.ObjectId.isValid(item.attributeId) ||
            item.value === undefined ||
            item.value === null ||
            item.value.toString().trim() === ''
          ) {
            return res.json(
              responseData('INVALID_ATTRIBUTE_DATA', {}, req, false)
            )
          }

          const attr = await Attribute.findById(item.attributeId).lean()
          if (!attr || attr.deletedAt)
            return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))
          if (attr.status !== 'active')
            return res.json(responseData('ATTRIBUTE_INACTIVE', {}, req, false))

          if (Array.isArray(attr.values) && attr.values.length > 0) {
            const allowed = attr.values.map((v) =>
              (v.value || '').toString().toLowerCase()
            )
            if (
              allowed.length &&
              !allowed.includes(item.value.toString().toLowerCase())
            ) {
              return res.json(
                responseData('INVALID_ATTRIBUTE_VALUE', {}, req, false)
              )
            }
          }
        }

        const attrMatchArray = attributes.map((a) => ({
          $elemMatch: {
            attributeId: mongoose.Types.ObjectId(a.attributeId),
            value: normalizeAttrValue(a.value).toLowerCase()
          }
        }))

        const duplicate = await Variant.findOne({
          productId: mongoose.Types.ObjectId(variant.productId),
          attributes: { $all: attrMatchArray },
          _id: { $ne: mongoose.Types.ObjectId(id) },
          deletedAt: null
        })

        if (duplicate)
          return res.json(
            responseData('VARIANT_ALREADY_EXISTS', {}, req, false)
          )

        updateObj.attributes = attributes.map((a) => ({
          attributeId: mongoose.Types.ObjectId(a.attributeId),
          value: normalizeAttrValue(a.value)
        }))
      }

      if (sku !== undefined) {
        if (sku && sku.toString().trim().length > 0) {
          const skuDup = await Variant.findOne({
            sku: sku.toString().trim(),
            productId: variant.productId,
            _id: { $ne: mongoose.Types.ObjectId(id) },
            deletedAt: null
          })
          if (skuDup)
            return res.json(responseData('SKU_ALREADY_EXISTS', {}, req, false))
          updateObj.sku = sku.toString().trim()
        } else {
          updateObj.sku = ''
        }
      }

      if (skuType !== undefined) updateObj.skuType = skuType
      if (barcode !== undefined) updateObj.barcode = barcode

      if (price !== undefined) {
        price = Number(price)
        if (isNaN(price) || price <= 0)
          return res.json(responseData('INVALID_PRICE', {}, req, false))
        updateObj.price = price
      }
      if (mrp !== undefined) {
        mrp = Number(mrp)
        if (isNaN(mrp) || mrp <= 0)
          return res.json(responseData('INVALID_MRP', {}, req, false))
        updateObj.mrp = mrp
      }
      if (updateObj.price !== undefined || updateObj.mrp !== undefined) {
        const finalPrice =
          updateObj.price !== undefined ? updateObj.price : variant.price
        const finalMrp =
          updateObj.mrp !== undefined ? updateObj.mrp : variant.mrp
        if (finalPrice > finalMrp)
          return res.json(
            responseData('PRICE_GREATER_THAN_MRP', {}, req, false)
          )
        updateObj.discountPercent = finalMrp
          ? Math.round(((finalMrp - finalPrice) / finalMrp) * 100)
          : 0
      }

      if (stock !== undefined) {
        stock = Number(stock)
        if (isNaN(stock) || stock < 0)
          return res.json(responseData('INVALID_STOCK', {}, req, false))
        updateObj.stock = stock
      }

      if (maxOrderQty !== undefined) {
        maxOrderQty = Number(maxOrderQty)
        if (isNaN(maxOrderQty) || maxOrderQty < 1)
          return res.json(responseData('INVALID_MAX_ORDER_QTY', {}, req, false))
        updateObj.maxOrderQty = maxOrderQty
      }

      if (isReturnable !== undefined)
        updateObj.isReturnable =
          isReturnable === true || isReturnable === 'true'
      if (isReplaceable !== undefined)
        updateObj.isReplaceable =
          isReplaceable === true || isReplaceable === 'true'
      if (procurementSLA !== undefined) {
        procurementSLA = Number(procurementSLA)
        if (isNaN(procurementSLA) || procurementSLA < 0)
          return res.json(
            responseData('INVALID_PROCUREMENT_SLA', {}, req, false)
          )
        updateObj.procurementSLA = procurementSLA
      }

      if (gstPercent !== undefined) {
        gstPercent = Number(gstPercent)
        if (isNaN(gstPercent) || gstPercent < 0)
          return res.json(responseData('INVALID_GST_PERCENT', {}, req, false))
        updateObj.gstPercent = gstPercent
      }

      if (weight !== undefined) updateObj.weight = Number(weight) || 0
      if (packageWeight !== undefined)
        updateObj.packageWeight = Number(packageWeight) || 0
      if (dimensions !== undefined) updateObj.dimensions = dimensions
      if (packageDimensions !== undefined)
        updateObj.packageDimensions = packageDimensions

      if (countryOfOrigin !== undefined)
        updateObj.countryOfOrigin = countryOfOrigin
      if (hsnCode !== undefined) updateObj.hsnCode = hsnCode
      if (barcode !== undefined) updateObj.barcode = barcode

      // additional fields
      if (packOf !== undefined) updateObj.packOf = Number(packOf) || 1
      if (unitCount !== undefined) updateObj.unitCount = Number(unitCount) || 1
      if (unitName !== undefined) updateObj.unitName = unitName
      if (fragile !== undefined)
        updateObj.fragile = fragile === true || fragile === 'true'
      if (temperatureControlled !== undefined)
        updateObj.temperatureControlled =
          temperatureControlled === true || temperatureControlled === 'true'
      if (expiryDate !== undefined) updateObj.expiryDate = expiryDate
      if (manufacturedDate !== undefined)
        updateObj.manufacturedDate = manufacturedDate
      if (batchNumber !== undefined) updateObj.batchNumber = batchNumber
      if (modelNumber !== undefined) updateObj.modelNumber = modelNumber
      if (serialNumber !== undefined) updateObj.serialNumber = serialNumber
      if (capacity !== undefined) updateObj.capacity = capacity
      if (material !== undefined) updateObj.material = material
      if (flavor !== undefined) updateObj.flavor = flavor
      if (scent !== undefined) updateObj.scent = scent

      if (status !== undefined) updateObj.status = status

      // 🔁 RESET APPROVAL IF MERCHANT UPDATES APPROVED VARIANT
      const needsReApprovalFields = [
        'attributes',
        'price',
        'mrp',
        'stock',
        'images',
        'sku',
        'barcode',
        'dimensions',
        'packageDimensions',
        'weight',
        'packageWeight',
        'countryOfOrigin',
        'hsnCode',
        'gstPercent',
        'packOf',
        'unitCount',
        'unitName',
        'material',
        'flavor',
        'scent',
        'expiryDate'
      ]

      const isMeaningfulUpdate = needsReApprovalFields.some((f) =>
        updateObj.hasOwnProperty(f)
      )

      // merchant update → require re-approval
      if (variant.status === 'active' && isMeaningfulUpdate) {
        updateObj.status = 'pending'
        updateObj.approvedBy = null
        updateObj.approvedAt = null
      }

      // persist update
      const updated = await Variant.findByIdAndUpdate(id, updateObj, {
        new: true
      })
      if (!updated)
        return res.json(responseData('VARIANT_UPDATE_FAILED', {}, req, false))

      const updatedObj = updated.toObject()
      updatedObj.images = (updatedObj.images || []).map(ensureImagePath)

      const messageKey =
        variant.status === 'active' && updated.status === 'pending'
          ? 'VARIANT_UPDATE_SENT_FOR_APPROVAL'
          : 'VARIANT_UPDATED'

      return res.json(responseData(messageKey, updatedObj, req, true))
    } catch (error) {
      console.log('Error updateVariant =>', error.message)
      if (error?.code === 11000) {
        return res.json(responseData('DUPLICATE_RECORD', {}, req, false))
      }
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteVariant: async (req, res) => {
    try {
      const { id } = req.params
      const merchantId = req.user?._id
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))
      }

      const variant = await Variant.findById(id).lean()
      if (!variant)
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      if (variant.deletedAt)
        return res.json(responseData('VARIANT_ALREADY_DELETED', {}, req, false))

      const product = await Product.findById(variant.productId).lean()
      if (!product)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      if (product.merchantId.toString() !== merchantId.toString())
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      await Variant.findByIdAndUpdate(id, {
        status: 'inactive',
        deletedBy: merchantId,
        deletedAt: new Date()
      })

      return res.json(responseData('VARIANT_DELETED', {}, req, true))
    } catch (error) {
      console.log('Error deleteVariant =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  variantList: async (req, res) => {
    try {
      const {
        page = 1,
        pageSize = 10,
        keyword,
        status,
        productId,
        startDate,
        endDate
      } = req.query

      const merchantId = req.user._id

      // only variants for merchant's products
      const merchantProducts = await Product.find({ merchantId })
        .select('_id')
        .lean()
      const allowedProductIds = merchantProducts.map((p) => p._id)

      const matchStage = {
        deletedAt: null,
        productId: { $in: allowedProductIds }
      }

      if (keyword) {
        matchStage.$or = [
          { sku: { $regex: keyword.trim(), $options: 'i' } },
          { barcode: { $regex: keyword.trim(), $options: 'i' } }
        ]
      }

      if (productId && mongoose.Types.ObjectId.isValid(productId)) {
        matchStage.productId = mongoose.Types.ObjectId(productId)
      }

      if (status) matchStage.status = status

      /* DATE FILTER (createdAt) */
      if (startDate || endDate) {
        matchStage.createdAt = {}

        if (startDate) {
          matchStage.createdAt.$gte = new Date(startDate)
        }

        if (endDate) {
          matchStage.createdAt.$lte = new Date(endDate)
        }
      }

      const skip = (Number(page) - 1) * Number(pageSize)

      const pipeline = [
        { $match: matchStage },

        // join product info
        {
          $lookup: {
            from: 'products',
            localField: 'productId',
            foreignField: '_id',
            as: 'productInfo'
          }
        },
        { $unwind: { path: '$productInfo', preserveNullAndEmptyArrays: true } },

        // join attribute master data
        {
          $lookup: {
            from: 'attributes',
            localField: 'attributes.attributeId',
            foreignField: '_id',
            as: 'attributeMaster'
          }
        },

        // map attributes with attributeInfo
        {
          $addFields: {
            attributesDetailed: {
              $map: {
                input: '$attributes',
                as: 'a',
                in: {
                  attributeId: '$$a.attributeId',
                  value: '$$a.value',
                  attributeInfo: {
                    $arrayElemAt: [
                      {
                        $filter: {
                          input: '$attributeMaster',
                          as: 'am',
                          cond: { $eq: ['$$am._id', '$$a.attributeId'] }
                        }
                      },
                      0
                    ]
                  }
                }
              }
            }
          }
        },

        {
          $addFields: {
            images: {
              $cond: [
                { $or: [{ $eq: ['$images', null] }, { $eq: ['$images', []] }] },
                [],
                // {
                //   $map: {
                //     input: '$images',
                //     as: 'i',
                //     in: { $concat: [process.env.IMAGE_PATH, '$$i'] }
                //   }
                // }
                {
                  $map: {
                    input: '$images',
                    as: 'i',
                    in: {
                      $cond: [
                        {
                          $regexMatch: { input: '$$i', regex: /^https?:\/\// }
                        },
                        '$$i',
                        { $concat: [process.env.IMAGE_PATH, '$$i'] }
                      ]
                    }
                  }
                }
              ]
            },
            'productInfo.images': {
              $cond: [
                {
                  $or: [
                    { $eq: ['$productInfo.images', null] },
                    { $eq: ['$productInfo.images', []] }
                  ]
                },
                [],
                {
                  $map: {
                    input: '$productInfo.images',
                    as: 'pi',
                    in: { $concat: [process.env.IMAGE_PATH, '$$pi'] }
                  }
                }
              ]
            }
          }
        },

        { $project: { attributeMaster: 0 } },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: Number(pageSize) }
      ]

      const variants = await Variant.aggregate(pipeline)
      const totalCount = await Variant.countDocuments(matchStage)

      return res.json(
        responseData(
          'VARIANT_LIST',
          {
            docs: variants,
            totalDocs: totalCount,
            page: Number(page),
            limit: Number(pageSize),
            totalPages: Math.ceil(totalCount / Number(pageSize))
          },
          req,
          true
        )
      )
    } catch (error) {
      console.log('Error variantList =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  variantDetails: async (req, res) => {
    try {
      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))

      const variant = await Variant.findById(id).lean()
      if (!variant)
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      if (variant.deletedAt)
        return res.json(responseData('VARIANT_ALREADY_DELETED', {}, req, false))

      const product = await Product.findById(variant.productId).lean()
      if (!product)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      if (product.merchantId.toString() !== req.user._id.toString())
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      // populate attribute infos
      const attributeIds = (variant.attributes || []).map((a) => a.attributeId)
      const attributeRecords = await Attribute.find({
        _id: { $in: attributeIds }
      }).lean()

      variant.attributesDetailed = (variant.attributes || []).map((a) => {
        const info = attributeRecords.find(
          (r) => r._id.toString() === a.attributeId.toString()
        )
        return {
          attributeId: a.attributeId,
          value: a.value,
          attributeInfo: info || null
        }
      })

      variant.images = (variant.images || []).map(ensureImagePath)
      variant.productInfo = {
        _id: product._id,
        title: product.title,
        slug: product.slug,
        categoryId: product.categoryId,
        images: (product.images || []).map(ensureImagePath)
      }

      return res.json(responseData('VARIANT_DETAILS', variant, req, true))
    } catch (error) {
      console.log('Error variantDetails =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changeStatus: async (req, res) => {
    try {
      const { id } = req.params
      const { status } = req.body
      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))
      if (!['active', 'inactive'].includes(status))
        return res.json(responseData('INVALID_STATUS', {}, req, false))

      const variant = await Variant.findById(id).lean()
      if (!variant)
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))
      if (variant.deletedAt)
        return res.json(responseData('VARIANT_ALREADY_DELETED', {}, req, false))

      const product = await Product.findById(variant.productId).lean()
      if (!product)
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      if (product.merchantId.toString() !== req.user._id.toString())
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const updated = await Variant.findByIdAndUpdate(
        id,
        { status },
        { new: true }
      )
      return res.json(
        responseData('VARIANT_STATUS_CHANGED', updated, req, true)
      )
    } catch (error) {
      console.log('Error changeStatus =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
