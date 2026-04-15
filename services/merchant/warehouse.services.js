const mongoose = require('mongoose')
const { responseData } = require('../../helpers/responseData')
const {
  filterByTitle,
  filterByStatus,
  filterByDateRange,
  sortData
} = require('../../helpers/helper')

const Warehouse = require('../../models/warehouse.model')
const WarehouseStock = require('../../models/warehouseStock.model')
const Variant = require('../../models/variant.model')
const Product = require('../../models/product.model')
const StockLog = require('../../models/stockLog.model')

const ObjectId = mongoose.Types.ObjectId

const isValidId = (id) => ObjectId.isValid(id)

const createStockLog = async (payload) => {
  try {
    await StockLog.create(payload)
    console.log('PAYl', payload)
  } catch (err) {
    console.log('StockLog Error:', err.message)
  }
}

const recalcVariantAndProduct = async (variantId) => {
  const agg = await WarehouseStock.aggregate([
    { $match: { variantId: ObjectId(variantId), deletedAt: null } },
    {
      $group: {
        _id: '$variantId',
        totalStock: { $sum: '$stock' },
        totalReserved: { $sum: '$reservedStock' }
      }
    }
  ])

  const totals = agg[0] || { totalStock: 0, totalReserved: 0 }

  // Update Variant
  await Variant.updateOne(
    { _id: variantId },
    {
      $set: {
        stock: totals.totalStock,
        reservedStock: totals.totalReserved,
        lastUpdate: new Date()
      }
    }
  )

  // Update Product Using Variants Sum
  const variant = await Variant.findById(variantId).lean()
  if (variant && variant.productId) {
    const agg2 = await Variant.aggregate([
      { $match: { productId: ObjectId(variant.productId), deletedAt: null } },
      {
        $group: {
          _id: '$productId',
          totalStock: { $sum: '$stock' }
        }
      }
    ])
    await Product.updateOne(
      { _id: variant.productId },
      { $set: { stock: agg2[0] ? agg2[0].totalStock : 0 } }
    )
  }
}

module.exports = {
  createWarehouse: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const {
        name,
        address,
        city,
        state,
        country,
        pincode,
        latitude,
        longitude,
        managerName,
        managerPhone,
        isDefault
      } = req.body

      if (!name)
        return res.json(responseData('WAREHOUSE_NAME_REQUIRED', {}, req, false))

      if (isDefault === true) {
        await Warehouse.updateMany(
          { merchantId },
          { $set: { isDefault: false } }
        )
      }

      const wh = await Warehouse.create({
        merchantId,
        name,
        address,
        city,
        state,
        pincode,
        country,
        managerPhone,
        managerName,
        isDefault: !!isDefault,

        latitude: latitude || null,
        longitude: longitude || null,

        location:
          latitude && longitude
            ? {
                type: 'Point',
                coordinates: [Number(longitude), Number(latitude)]
              }
            : null
      })

      return res.json(responseData('WAREHOUSE_CREATED', wh, req, true))
    } catch (error) {
      console.log('createWarehouse error =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  warehouseList: async (req, res) => {
    try {
      const merchantId = new ObjectId(req.user._id)

      let {
        page = 1,
        pageSize = 10,
        keyword,
        status,
        startDate,
        endDate,
        sortKey = 'createdAt',
        sortType = 'desc'
      } = req.query

      page = parseInt(page)
      pageSize = parseInt(pageSize)

      // Base where
      const where = { merchantId, deletedAt: null }

      // --------- FIX: Custom Keyword Search (title removed) ---------
      if (keyword && keyword.trim()) {
        const search = keyword.trim()
        where.$or = [
          { name: { $regex: search, $options: 'i' } },
          { address: { $regex: search, $options: 'i' } },
          { city: { $regex: search, $options: 'i' } },
          { country: { $regex: search, $options: 'i' } },
          { pincode: { $regex: search, $options: 'i' } }
        ]
      }

      // Status filter
      filterByStatus(where, status)

      // Date range filter
      const dateCondition = {}
      filterByDateRange(dateCondition, startDate, endDate)

      const finalQuery = { ...where, ...dateCondition }

      // Sorting
      const sortPattern = { createdAt: -1 }
      sortData(sortPattern, sortKey, sortType)

      // Count
      const totalDocs = await Warehouse.countDocuments(finalQuery)

      // Pagination
      const skip = (page - 1) * pageSize

      const docs = await Warehouse.aggregate([
        { $match: finalQuery },
        { $sort: sortPattern },
        { $skip: skip },
        { $limit: pageSize },
        {
          $project: {
            name: 1,
            country: 1,
            pincode: 1,
            city: 1,
            state: 1,
            managerName: 1,
            managerPhone: 1,
            status: 1,
            createdAt: 1
          }
        }
      ])

      const totalPages = Math.ceil(totalDocs / pageSize)

      return res.json(
        responseData(
          'WAREHOUSE_LIST',
          {
            docs,
            totalDocs,
            limit: pageSize,
            page,
            totalPages
          },
          req,
          true
        )
      )
    } catch (error) {
      console.log('warehouseList error:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  editWarehouse: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { id } = req.params

      // validate BEFORE converting
      if (!isValidId(id)) {
        return res.json(responseData('INVALID_WAREHOUSE_ID', {}, req, false))
      }

      const wsId = new ObjectId(id)

      const warehouse = await Warehouse.findOne({
        _id: wsId,
        merchantId,
        deletedAt: null
      })

      if (!warehouse) {
        return res.json(responseData('WAREHOUSE_NOT_FOUND', {}, req, false))
      }

      const fields = [
        'name',
        'address',
        'city',
        'state',
        'country',
        'pincode',
        'managerPhone',
        'managerName'
      ]

      const updateData = {}

      fields.forEach((f) => {
        if (req.body[f]) updateData[f] = req.body[f]
      })

      // Geo fields
      if (req.body.latitude && req.body.longitude) {
        updateData.latitude = Number(req.body.latitude)
        updateData.longitude = Number(req.body.longitude)
        updateData.location = {
          type: 'Point',
          coordinates: [Number(req.body.longitude), Number(req.body.latitude)]
        }
      }

      if (req.body.isDefault === true) {
        await Warehouse.updateMany(
          { merchantId },
          { $set: { isDefault: false } }
        )
        updateData.isDefault = true
      }

      await Warehouse.updateOne({ _id: wsId }, { $set: updateData })

      return res.json(responseData('WAREHOUSE_UPDATED', {}, req, true))
    } catch (error) {
      console.log('editWarehouse error:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteWarehouse: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { id } = req.params

      if (!isValidId(id))
        return res.json(responseData('INVALID_WAREHOUSE_ID', {}, req, false))

      const warehouse = await Warehouse.findOne({
        _id: id,
        merchantId,
        deletedAt: null
      })

      if (!warehouse)
        return res.json(responseData('WAREHOUSE_NOT_FOUND', {}, req, false))

      // Check if stock exists
      const stockExists = await WarehouseStock.findOne({
        warehouseId: id,
        stock: { $gt: 0 }
      })

      if (stockExists) {
        return res.json(
          responseData('CANNOT_DELETE_WAREHOUSE_STOCK_PRESENT', {}, req, false)
        )
      }

      await Warehouse.updateOne(
        { _id: id },
        { $set: { deletedAt: new Date(), deletedBy: merchantId } }
      )

      return res.json(responseData('WAREHOUSE_DELETED', {}, req, true))
    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  restoreWarehouse: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { id } = req.params

      if (!isValidId(id))
        return res.json(responseData('INVALID_WAREHOUSE_ID', {}, req, false))

      const warehouse = await Warehouse.findOne({
        _id: id,
        merchantId,
        deletedAt: { $ne: null }
      })

      if (!warehouse)
        return res.json(responseData('WAREHOUSE_NOT_FOUND', {}, req, false))

      await Warehouse.updateOne(
        { _id: id },
        { $set: { deletedAt: null, deletedBy: null } }
      )

      return res.json(responseData('WAREHOUSE_RESTORED', {}, req, true))
    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  updateWarehouseStock: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { variantId, warehouseId, quantity, operation } = req.body

      if (!isValidId(variantId))
        return res.json(responseData('INVALID_VARIANT_ID', {}, req, false))

      if (!isValidId(warehouseId))
        return res.json(responseData('INVALID_WAREHOUSE_ID', {}, req, false))

      const variant = await Variant.findOne({
        _id: variantId,
        deletedAt: null
      })

      if (!variant)
        return res.json(responseData('VARIANT_NOT_FOUND', {}, req, false))

      if (variant.merchantId.toString() !== merchantId.toString())
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      let ws = await WarehouseStock.findOne({ variantId, warehouseId })

      if (!ws) {
        ws = await WarehouseStock.create({
          variantId,
          warehouseId,
          productId: variant.productId,
          merchantId,
          stock: 0,
          reservedStock: 0
        })
      }

      const qty = Number(quantity)
      if (qty <= 0)
        return res.json(responseData('INVALID_QUANTITY', {}, req, false))

      const prev = ws.stock
      let newStock = prev

      if (operation === 'increase') newStock = prev + qty
      else if (operation === 'decrease') newStock = Math.max(0, prev - qty)
      else if (operation === 'set') newStock = qty
      else return res.json(responseData('INVALID_OPERATION', {}, req, false))

      ws.stock = newStock
      ws.lastUpdated = new Date()
      await ws.save()

      await createStockLog({
        variantId,
        productId: variant.productId,
        merchantId,
        type: `warehouse_${operation}`,
        quantity: qty,
        previousStock: prev,
        newStock
      })

      await recalcVariantAndProduct(variantId)

      return res.json(
        responseData(
          'WAREHOUSE_STOCK_UPDATED',
          { variantId, warehouseId, newStock, prev },
          req,
          true
        )
      )
    } catch (error) {
      console.log('updateWarehouseStock error =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  warehouseStockList: async (req, res) => {
    try {
      const merchantId = new mongoose.Types.ObjectId(req.user._id)

      let {
        page = 1,
        pageSize = 10,
        keyword = '',
        warehouseId = '',
        productType = '',
        sortKey = 'createdAt',
        sortType = 'desc',
        startDate,
        endDate
      } = req.query

      page = parseInt(page)
      pageSize = parseInt(pageSize)

      const matchStage = {
        merchantId,
        deletedAt: null
      }

      if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
        matchStage.warehouseId = new mongoose.Types.ObjectId(warehouseId)
      }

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

      const sortStage = {}
      sortStage[sortKey] = sortType === 'asc' ? 1 : -1

      const pipeline = [
        { $match: matchStage },

        // 🔹 Join Warehouse
        {
          $lookup: {
            from: 'warehouses',
            localField: 'warehouseId',
            foreignField: '_id',
            as: 'warehouse'
          }
        },
        { $unwind: '$warehouse' },

        // 🔹 Join Variant (Optional for simple products)
        {
          $lookup: {
            from: 'variants',
            localField: 'variantId',
            foreignField: '_id',
            as: 'variant'
          }
        },
        {
          $unwind: {
            path: '$variant',
            preserveNullAndEmptyArrays: true
          }
        },

        // 🔹 Join Product (Main Master)
        {
          $lookup: {
            from: 'products',
            localField: 'productId',
            foreignField: '_id',
            as: 'product'
          }
        },
        { $unwind: '$product' },

        //  Only Logged-in Merchant Products
        {
          $match: {
            'product.merchantId': merchantId
          }
        }
      ]

      //  Product Type Filter (simple / variable)
      if (productType) {
        pipeline.push({
          $match: { 'product.type': productType }
        })
      }

      //  Search (Product Name, SKU, Warehouse)
      if (keyword) {
        pipeline.push({
          $match: {
            $or: [
              { 'product.title': { $regex: keyword, $options: 'i' } },
              { 'variant.sku': { $regex: keyword, $options: 'i' } },
              { 'warehouse.name': { $regex: keyword, $options: 'i' } }
            ]
          }
        })
      }

      //  COUNT FOR PAGINATION
      const totalDocsAgg = await WarehouseStock.aggregate([
        ...pipeline,
        { $count: 'total' }
      ])

      const totalDocs = totalDocsAgg[0]?.total || 0
      const totalPages = Math.ceil(totalDocs / pageSize)

      //  FINAL DATA QUERY
      const docs = await WarehouseStock.aggregate([
        ...pipeline,
        { $sort: sortStage },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },

        {
          $project: {
            warehouseId: '$warehouse._id',
            warehouseName: '$warehouse.name',

            productId: '$product._id',
            productName: '$product.title',
            productType: '$product.type',

            variantId: '$variant._id',
            variantSku: '$variant.sku',

            stock: 1,
            reservedStock: 1,
            allocatedStock: 1,
            incomingStock: 1,
            outgoingStock: 1,

            availableStock: {
              $subtract: [
                '$stock',
                {
                  $add: ['$reservedStock', '$allocatedStock', '$outgoingStock']
                }
              ]
            },

            batchNumber: 1,
            expiryDate: 1,
            lastUpdated: 1,
            createdAt: 1
          }
        }
      ])

      return res.json(
        responseData(
          'WAREHOUSE_STOCK_LIST',
          {
            docs,
            totalDocs,
            limit: pageSize,
            page,
            totalPages
          },
          req,
          true
        )
      )
    } catch (error) {
      console.log('warehouseStockList error:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  warehouseDetails: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { id } = req.params

      if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_WAREHOUSE_ID', {}, req, false))
      }

      const warehouse = await Warehouse.findOne({
        _id: id,
        merchantId,
        deletedAt: null
      }).lean()

      if (!warehouse) {
        return res.json(responseData('WAREHOUSE_NOT_FOUND', {}, req, false))
      }

      return res.json(responseData('WAREHOUSE_DETAILS', warehouse, req, true))
    } catch (error) {
      console.log('warehouseDetails error:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changeWarehouseStatus: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { id } = req.params
      const { status } = req.body

      if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_WAREHOUSE_ID', {}, req, false))
      }

      if (!status || !['active', 'inactive'].includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      const warehouse = await Warehouse.findOne({
        _id: id,
        merchantId,
        deletedAt: null
      })

      if (!warehouse) {
        return res.json(responseData('WAREHOUSE_NOT_FOUND', {}, req, false))
      }

      if (status === 'inactive') {
        const stockExists = await WarehouseStock.findOne({
          warehouseId: id,
          stock: { $gt: 0 }
        })

        if (stockExists) {
          return res.json(
            responseData(
              'CANNOT_DEACTIVATE_WAREHOUSE_WITH_STOCK',
              {},
              req,
              false
            )
          )
        }
      }

      warehouse.status = status
      await warehouse.save()

      return res.json(
        responseData('WAREHOUSE_STATUS_UPDATED', { status }, req, true)
      )
    } catch (error) {
      console.log('changeWarehouseStatus error:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
