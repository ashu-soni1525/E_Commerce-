const mongoose = require('mongoose')
const Order = require('../../models/order.model')
const WarehouseStock = require('../../models/warehouseStock.model')
const { responseData } = require('../../helpers/responseData')
const orderEvents = require('../../events/order.events')

/* -------------------------------------------------
   STATUS TRANSITION MAP (ORDER LEVEL)
-------------------------------------------------- */
const ALLOWED_TRANSITIONS = {
  created: ['confirmed', 'processing', 'packed'],
  confirmed: ['processing', 'packed'],
  processing: ['packed', 'shipped'],
  packed: ['shipped'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: [],
  returned: []
}

/* -------------------------------------------------
   INTERNAL: APPLY STOCK TRANSITION (ITEM LEVEL)
-------------------------------------------------- */
async function applyStockTransition({ item, fromStatus, toStatus, session }) {
  const qty = Number(item.quantity || item.qty || 0)
  if (!qty || qty <= 0) return

  const q = {
    warehouseId: mongoose.Types.ObjectId(item.warehouseId),
    merchantId: mongoose.Types.ObjectId(item.merchantId),
    deletedAt: null
  }

  if (item.variantId) q.variantId = mongoose.Types.ObjectId(item.variantId)
  else q.productId = mongoose.Types.ObjectId(item.productId)

  const ws = await WarehouseStock.findOne(q).session(session)
  if (!ws) return

  /* -------------------------------
     STATUS-BASED STOCK MOVEMENT
  -------------------------------- */

  // confirmed / created → packed
  if (
    ['created', 'confirmed', 'processing'].includes(fromStatus) &&
    toStatus === 'packed'
  ) {
    const move = Math.min(ws.reservedStock || 0, qty)
    ws.reservedStock -= move
    ws.allocatedStock = (ws.allocatedStock || 0) + move
  }

  // packed → shipped
  else if (fromStatus === 'packed' && toStatus === 'shipped') {
    const move = Math.min(ws.allocatedStock || 0, qty)
    ws.allocatedStock -= move
    ws.outgoingStock = (ws.outgoingStock || 0) + move
    ws.stock = Math.max(0, (ws.stock || 0) - move)
  }

  // shipped → delivered
  else if (
    ['shipped', 'out_for_delivery'].includes(fromStatus) &&
    toStatus === 'delivered'
  ) {
    const move = Math.min(ws.outgoingStock || 0, qty)
    ws.outgoingStock -= move
  }

  // delivered → returned
  else if (fromStatus === 'delivered' && toStatus === 'returned') {
    ws.stock = (ws.stock || 0) + qty
  }

  // cancel before packed
  else if (
    toStatus === 'cancelled' &&
    ['created', 'confirmed', 'processing'].includes(fromStatus)
  ) {
    const move = Math.min(ws.reservedStock || 0, qty)
    ws.reservedStock -= move
  }

  // cancel after packed is NOT allowed
  else if (
    toStatus === 'cancelled' &&
    ['packed', 'shipped', 'delivered'].includes(fromStatus)
  ) {
    throw new Error('ITEM_CANNOT_BE_CANCELLED_AT_THIS_STAGE')
  }

  ws.lastUpdated = new Date()
  await ws.save({ session })
}

/* -------------------------------------------------
   UPDATE ORDER STATUS (MERCHANT SIDE)
-------------------------------------------------- */
const updateStatus = async (req, res) => {
  const session = await mongoose.startSession()

  try {
    const merchantId = req.user?._id
    const orderId = req.params?.id
    const { status: newStatus, comment } = req.body

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
    }

    const order = await Order.findOne({
      _id: orderId,
      merchantId
    }).session(session)

    if (!order) {
      return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
    }

    const currentStatus = order.status

    if (!ALLOWED_TRANSITIONS[currentStatus]?.includes(newStatus)) {
      return res.json(
        responseData(
          'INVALID_STATUS_TRANSITION',
          { from: currentStatus, to: newStatus },
          req,
          false
        )
      )
    }

    session.startTransaction()

    /* ----------------------------------
       APPLY STOCK TRANSITIONS (ITEM LEVEL)
    ----------------------------------- */
    for (const item of order.items) {
      await applyStockTransition({
        item,
        fromStatus: item.status || currentStatus,
        toStatus: newStatus,
        session
      })

      // update item status
      item.status = newStatus
      item.updatedAt = new Date()
    }

    /* ----------------------------------
       UPDATE ORDER LEVEL STATUS
    ----------------------------------- */
    order.status = newStatus

    if (newStatus === 'delivered') {
      order.shippingStatus = 'delivered'
      order.deliveredAt = new Date()
    }

    order.statusHistory.push({
      status: newStatus,
      comment: comment || '',
      updatedAt: new Date()
    })

    await order.save({ session })

    await session.commitTransaction()
    session.endSession()

    /* ----------------------------------
       EVENTS (AFTER COMMIT)
    ----------------------------------- */
    try {
      orderEvents.orderStatusUpdated({
        userId: order.userId,
        merchantId: order.merchantId,
        order,
        status: newStatus
      })
    } catch (e) {
      console.error('Order event emit failed:', e.message)
    }

    return res.json(responseData('STATUS_UPDATED', order, req, true))
  } catch (error) {
    try {
      await session.abortTransaction()
    } catch (e) {}
    session.endSession()

    return res.json(responseData('ERROR_OCCUR', error.message, req, false))
  }
}

const list = async (req, res) => {
  try {
    const merchantId = req.user._id

    /* ---------------------------
       PAGINATION WITH ALLOWED LIMITS
    ---------------------------- */
    const allowedPageSizes = [5, 10, 20, 50, 100, 200]

    // let limit = Number(req.query.limit) || 10
    let limit = Number(req.query.limit || req.query.pageSize) || 10
    let page = Number(req.query.page) || 1

    if (!allowedPageSizes.includes(limit)) {
      limit = allowedPageSizes.reduce((prev, curr) =>
        Math.abs(curr - limit) < Math.abs(prev - limit) ? curr : prev
      )
    }

    const skip = (page - 1) * limit

    /* ---------------------------
       STATUS & KEYWORD & DATE FILTERS
    ---------------------------- */
    const status = req.query.status
    const keyword = req.query.keyword?.trim() || ''
    const startDate = req.query.startDate
    const endDate = req.query.endDate

    const allowed = {
      created: ['confirmed', 'processing', 'packed'],
      confirmed: ['processing', 'packed'],
      processing: ['packed', 'shipped'],
      packed: ['shipped'],
      shipped: ['out_for_delivery', 'delivered'],
      out_for_delivery: ['delivered'],
      delivered: [],
      cancelled: [],
      returned: []
    }
    const allowedStatuses = Object.keys(allowed)

    const merchantObjectId = mongoose.Types.ObjectId.isValid(merchantId)
      ? new mongoose.Types.ObjectId(merchantId)
      : merchantId

    let query = {
      merchantId: merchantObjectId,
      orderType: 'suborder',
      status: { $in: allowedStatuses }
    }

    /* STATUS FILTER */
    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }
      query.status = status
    } else {
      query.status = { $in: allowedStatuses }
    }

    /* ---------------------------
       KEYWORD SEARCH LOGIC
    ---------------------------- */
    if (keyword) {
      const regex = new RegExp(keyword, 'i')

      const keywordSearch = [
        { 'shippingAddress.fullName': regex },
        { 'shippingAddress.email': regex },
        { 'shippingAddress.phone': regex },
        { 'shippingAddress.line1': regex },
        { 'shippingAddress.line2': regex },
        { 'shippingAddress.landmark': regex },
        { 'shippingAddress.city': regex },
        { 'shippingAddress.state': regex },
        { 'shippingAddress.postalCode': regex },

        { orderNumber: regex },
        { trackingNumber: regex },
        { courierName: regex }
      ]

      // Valid ObjectId search
      if (mongoose.Types.ObjectId.isValid(keyword)) {
        keywordSearch.push({ _id: keyword })
      }

      query.$or = keywordSearch
    }

    /* ---------------------------
       DATE RANGE FILTER (CREATED AT)
    ---------------------------- */
    if (startDate || endDate) {
      query.createdAt = {}
      if (startDate)
        query.createdAt.$gte = new Date(startDate + 'T00:00:00.000Z')
      if (endDate) query.createdAt.$lte = new Date(endDate + 'T23:59:59.999Z')
    }

    const debugOrders = await Order.find({})

    // const basePath = process.env.IMAGE_PATH || ''
    const toUrl = (img) => img || ''
    // const thumbnail = toUrl(rawImage)


    /* ---------------------------
       FETCH PAGINATED ORDERS
    ---------------------------- */
    const orders = await Order.find(query)
      .populate('items.productId', 'name images')
      .populate('items.variantId', 'name images price salePrice')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()


    const total = await Order.countDocuments(query)


    /* ---------------------------
       FORMAT ITEMS WITH THUMBNAILS
    ---------------------------- */
    const formatted = orders.map((order) => {
      order.items = order.items.map((item) => {
        const prod = item.productId || {}
        const variant = item.variantId || {}

        // let rawImage =
        //   variant.images?.[0] || prod.images?.[0] || item.image || '' // snapshot fallback

        // const thumbnail = rawImage ? basePath + rawImage : ''

        let rawImage =
          variant.images?.[0] || prod.images?.[0] || item.image || ''

        return {
          ...item,
          productName: item.productName || prod.name || '',
          variantName: variant.name || '',
          price: variant.salePrice || variant.price || item.price,
          // thumbnail
          thumbnail: toUrl(rawImage)
        }
      })

      return order
    })

    /* ---------------------------
       SEND FINAL RESPONSE
    ---------------------------- */
    return res.json(
      responseData(
        'GET_LIST',
        {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          results: formatted
        },
        req,
        true
      )
    )
  } catch (error) {
    return res.json(responseData('ERROR_OCCUR', error.message, req, false))
  }
}

const details = async (req, res) => {
  try {
    const orderId = req.params.id
    const merchantId = req.user._id

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
    }

    // Fetch order with product + variant details
    const order = await Order.findOne({ _id: orderId, merchantId })
      .populate('items.productId', 'name images')
      .populate('items.variantId', 'name images price salePrice')
      .lean()

    if (!order) {
      return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
    }

    // const basePath = process.env.IMAGE_PATH || ''

    const toUrl = (img) => img || ''
    // const thumbnail = toUrl(rawImage)

    // Format each item with image, prices, etc.
    order.items = order.items.map((item) => {
      const prod = item.productId || {}
      const variant = item.variantId || {}

      // Prefer: variant image → product image → snapshot → blank
      // let rawImage = variant.images?.[0] || prod.images?.[0] || item.image || ''

      // const thumbnail = rawImage ? basePath + rawImage : ''

      let rawImage = variant.images?.[0] || prod.images?.[0] || item.image || ''
      const thumbnail = toUrl(rawImage)

      return {
        ...item,
        productName: item.productName || prod.name || '',
        variantName: variant.name || '',
        price: variant.salePrice || variant.price || item.price,
        // thumbnail
        thumbnail: toUrl(rawImage)
      }
    })

    return res.json(responseData('GET_DATA', order, req, true))
  } catch (error) {
    return res.json(responseData('ERROR_OCCUR', error.message, req, false))
  }
}

module.exports = {
  updateStatus,
  details,
  list
}
