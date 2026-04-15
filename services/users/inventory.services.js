const mongoose = require('mongoose')
const ObjectId = mongoose.Types.ObjectId

const Cart = require('../../models/cart.model')
const Order = require('../../models/order.model')
const SavedAddress = require('../../models/address.model')
const Warehouse = require('../../models/warehouse.model')
const WarehouseStock = require('../../models/warehouseStock.model')

const Variant = require('../../models/variant.model')
const Product = require('../../models/product.model')
const Merchant = require('../../models/merchant.model')

const StockLog = require('../../models/stockLog.model')

const { responseData } = require('../../helpers/responseData')
const { isEmpty } = require('lodash')
const logger = require('../../core/logger')

const DEFAULT_LOW_STOCK_THRESHOLD =
  parseInt(process.env.DEFAULT_LOW_STOCK_THRESHOLD, 10) || 5


const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? ObjectId(id) : null)

async function createStockLog(payload = {}, session = null) {
  try {
    const doc = {
      variantId: toObjectId(payload.variantId),
      productId: toObjectId(payload.productId),
      merchantId: toObjectId(payload.merchantId),
      type: payload.type || 'unknown',
      quantity: payload.qty || 0,
      previousStock: payload.prevStock,
      newStock: payload.newStock,
      source: payload.source || 'system',
      referenceId: payload.referenceId || null,
      meta: payload.meta || {},
      createdAt: new Date()
    }

    if (session) return await StockLog.create([doc], { session })
    return await StockLog.create(doc)
  } catch (err) {
    // Log but do not fail primary flow for logging errors
    logger && logger.error('StockLog Error (ignored)', err.message || err)
  }
}

async function syncVariantStock(variantId, session = null) {
  // recalc totals from WarehouseStock
  const agg = await WarehouseStock.aggregate([
    { $match: { variantId: toObjectId(variantId) } },
    {
      $group: {
        _id: '$variantId',
        totalStock: { $sum: '$stock' },
        totalReserved: { $sum: '$reservedStock' }
      }
    }
  ])

  const totals = agg[0] || { totalStock: 0, totalReserved: 0 }

  // update variant with session if provided
  return Variant.updateOne(
    { _id: variantId },
    {
      $set: {
        stock: totals.totalStock,
        reservedStock: totals.totalReserved,
        lastUpdate: new Date()
      }
    }
  ).session(session)
}

async function _withSession(maybeSession, callback) {
  if (maybeSession) {
    // use caller's session
    return callback(maybeSession)
  }
  const session = await mongoose.startSession()
  try {
    session.startTransaction()
    const r = await callback(session)
    await session.commitTransaction()
    return r
  } catch (err) {
    await session.abortTransaction()
    throw err
  } finally {
    session.endSession()
  }
}

async function adjustReservedStock(wsDoc, delta, opts = {}) {
  const {
    session = null,
    source = 'system',
    meta = {},
    typeLog = 'adjust_reserved'
  } = opts
  const prevReserved = Number(wsDoc.reservedStock || 0)
  const prevStock = Number(wsDoc.stock || 0)
  let newReserved = prevReserved + delta

  // never allow reservedStock < 0
  if (newReserved < 0) newReserved = 0

  wsDoc.reservedStock = newReserved
  wsDoc.lastUpdated = new Date()
  await wsDoc.save({ session })

  // sync variant aggregate
  try {
    if (wsDoc.variantId) await syncVariantStock(wsDoc.variantId, session)
  } catch (e) {
    logger && logger.error('syncVariantStock error', e)
  }

  // write log
  await createStockLog(
    {
      variantId: wsDoc.variantId,
      productId: wsDoc.productId,
      merchantId: wsDoc.merchantId,
      type: typeLog,
      qty: Math.abs(delta),
      prevStock,
      newStock: wsDoc.stock,
      source,
      referenceId: meta.referenceId || null,
      meta
    },
    session
  )
}

async function confirmOrderStock(ctx = {}, payload = {}, opts = {}) {
  const { req } = ctx
  const { orderId } = payload
  const { session: externalSession } = opts

  if (!orderId) {
    return { ok: false, message: 'ORDER_ID_REQUIRED' }
  }

  try {
    return await _withSession(externalSession, async (session) => {
      const order = await Order.findById(toObjectId(orderId)).lean()
      if (!order) {
        return responseData('ORDER_NOT_FOUND', {}, req, false)
      }

      // Gather items from order and its suborders
      // If parent order -> iterate its items. If you want to confirm suborders separately, you can call per suborder
      const items =
        Array.isArray(order.items) && order.items.length > 0 ? order.items : []

      // If parent order has subOrders and items are empty, collect from suborders
      if (
        (!items || items.length === 0) &&
        Array.isArray(order.subOrders) &&
        order.subOrders.length > 0
      ) {
        const subs = await Order.find({ _id: { $in: order.subOrders } }).lean()
        for (const s of subs) {
          if (Array.isArray(s.items)) items.push(...s.items)
        }
      }

      const confirmed = []

      for (const it of items) {
        try {
          const variantId = it.variantId ? toObjectId(it.variantId) : null
          const productId = it.productId ? toObjectId(it.productId) : null
          const warehouseId = it.warehouseId ? toObjectId(it.warehouseId) : null
          const qty = Number(it.quantity || it.qty || it.Qty || 0)
          if (!qty || qty <= 0) continue

          // find WarehouseStock entry (prefer variantId)
          const q = { warehouseId, deletedAt: null }
          if (variantId) q.variantId = variantId
          else q.productId = productId
          // also ensure merchant if present
          if (it.merchantId) q.merchantId = toObjectId(it.merchantId)

          const ws = await WarehouseStock.findOne(q).session(session)
          if (!ws) {
            // nothing to do, log and continue
            logger &&
              logger.warn(
                'confirmOrderStock: WarehouseStock not found for item',
                { item: it }
              )
            continue
          }

          const toConsume = Math.min(Number(ws.reservedStock || 0), qty)
          if (toConsume <= 0) {
            // no reserved quantity to consume
            continue
          }

          ws.reservedStock = Math.max(0, (ws.reservedStock || 0) - toConsume)

          ws.allocatedStock = (ws.allocatedStock || 0) + toConsume


          ws.lastUpdated = new Date()
          await ws.save({ session })

          if (ws.variantId) {
            await syncVariantStock(ws.variantId, session)
          }

          await createStockLog(
            {
              variantId: ws.variantId,
              productId: ws.productId,
              merchantId: ws.merchantId,
              type: 'order_confirmed',
              qty: toConsume,
              prevStock: ws.stock,
              newStock: ws.stock,
              source: 'payment_flow',
              referenceId: String(orderId),
              meta: { orderId: String(orderId) }
            },
            session
          )

          confirmed.push({
            productId: productId ? productId.toString() : null,
            variantId: variantId ? variantId.toString() : null,
            warehouseId: warehouseId ? warehouseId.toString() : null,
            qty: toConsume
          })
        } catch (innerErr) {
          logger && logger.error('confirmOrderStock inner error', innerErr)
        }
      }

      // return responseData('STOCK_CONFIRMED', { confirmed }, req, true)
      return { ok: true, confirmed }
    })
  } catch (err) {
    logger && logger.error('confirmOrderStock error', err)
    // return responseData('ERROR_OCCUR', {}, req, false)
    return { ok: false, message: 'ERROR_OCCUR' }
  }
}

async function releaseOrderStock(ctx = {}, payload = {}, opts = {}) {
  const { req } = ctx
  const { orderId } = payload
  const { session: externalSession } = opts

  if (!orderId) {
    return { ok: false, message: 'ORDER_ID_REQUIRED' }
  }

  try {
    return await _withSession(externalSession, async (session) => {
      const order = await Order.findById(toObjectId(orderId)).lean()
      if (!order) {
        return { ok: false, message: 'ORDER_NOT_FOUND' }
      }

      const items =
        Array.isArray(order.items) && order.items.length > 0 ? order.items : []

      if (
        (!items || items.length === 0) &&
        Array.isArray(order.subOrders) &&
        order.subOrders.length > 0
      ) {
        const subs = await Order.find({ _id: { $in: order.subOrders } }).lean()
        for (const s of subs) {
          if (Array.isArray(s.items)) items.push(...s.items)
        }
      }

      const released = []

      for (const it of items) {
        try {
          const variantId = it.variantId ? toObjectId(it.variantId) : null
          const productId = it.productId ? toObjectId(it.productId) : null
          const warehouseId = it.warehouseId ? toObjectId(it.warehouseId) : null
          const qty = Number(it.quantity || it.qty || 0)
          if (!qty || qty <= 0) continue

          const q = { warehouseId, deletedAt: null }
          if (variantId) q.variantId = variantId
          else q.productId = productId
          if (it.merchantId) q.merchantId = toObjectId(it.merchantId)

          const ws = await WarehouseStock.findOne(q).session(session)
          if (!ws) continue

          const toRelease = Math.min(Number(ws.reservedStock || 0), qty)
          if (toRelease <= 0) continue

          ws.reservedStock = Math.max(0, ws.reservedStock - toRelease)
          ws.lastUpdated = new Date()
          await ws.save({ session })

          if (ws.variantId) {
            await syncVariantStock(ws.variantId, session)
          }

          await createStockLog(
            {
              variantId: ws.variantId,
              productId: ws.productId,
              merchantId: ws.merchantId,
              type: 'order_released',
              qty: toRelease,
              prevStock: ws.stock,
              newStock: ws.stock,
              source: 'payment_flow',
              referenceId: String(orderId),
              meta: { orderId: String(orderId) }
            },
            session
          )

          released.push({
            productId: productId?.toString() || null,
            variantId: variantId?.toString() || null,
            warehouseId: warehouseId?.toString() || null,
            qty: toRelease
          })
        } catch (innerErr) {
          logger && logger.error('releaseOrderStock inner error', innerErr)
        }
      }

      return { ok: true, released }
    })
  } catch (err) {
    logger && logger.error('releaseOrderStock error', err)
    return { ok: false, message: 'ERROR_OCCUR' }
  }
}

async function releaseProductStock(ctx = {}, payload = {}, opts = {}) {
  const { req } = ctx
  let { orderId, productId, variantId } = payload
  const { session: externalSession } = opts

  if (!orderId) {
    return { ok: false, message: 'ORDER_ID_REQUIRED' }
  }

  if (!productId) {
    return { ok: false, message: 'PRODUCT_ID_REQUIRED' }
  }

  if (!variantId) {
    variantId = null
  }

  try {
    return await _withSession(externalSession, async (session) => {
      const order = await Order.findOne(
        {
        parentOrderId: new mongoose.Types.ObjectId(orderId),
        items: {
          $elemMatch: {
            productId: new mongoose.Types.ObjectId(productId),
            variantId: variantId
          }
        }
      },
      { 
        "items.$": 1,
        status: 1,
      }).lean()

      if (!order) {
        return { ok: false, message: 'ORDER_NOT_FOUND' }
      }

      const it = order

        try {
          const warehouseId = toObjectId(it.items[0].warehouseId)
          const qty = Number(it.items[0].quantity || it.qty || 0)

          if (qty <= 0) return { ok: false, message: 'INVALID_QUANTITY' }
          const q = { 
            warehouseId, 
            productId: new mongoose.Types.ObjectId(productId),
            variantId: variantId ? new mongoose.Types.ObjectId(variantId) : null,
            deletedAt: null 
          };

          const ws = await WarehouseStock.findOne(q).session(session)
          if (!ws) return { ok: false, message: 'WAREHOUSE_STOCK_NOT_FOUND' }

          let prevStock = ws.stock || 0;

          if (it.status === 'created') {
            const release = Math.min(ws.reservedStock || 0, qty)
            ws.reservedStock -= release
          }

          else if (['confirmed', 'packed'].includes(it.status)) {
            const release = Math.min(ws.allocatedStock || 0, qty)
            ws.allocatedStock -= release
          }

          ws.lastUpdated = new Date()
          await ws.save({ session })

          if (ws.variantId) {
            await syncVariantStock(ws.variantId, session)
          }

          await createStockLog(
            {
              variantId: ws.variantId,
              productId: ws.productId,
              merchantId: ws.merchantId,
              type: 'item_cancelled',
              qty,
              prevStock: prevStock,
              newStock: ws.stock,
              source: 'user_cancel',
              referenceId: String(orderId),
              meta: { 
                orderId: String(orderId),
                itemStatusBeforeCancel: it.status
               }
            },
            session
          )

          return {
            productId: productId?.toString() || null,
            variantId: variantId?.toString() || null,
            warehouseId: warehouseId?.toString() || null,
            qty
          }
        } catch (innerErr) {
          logger && logger.error('releaseOrderStock inner error', innerErr)
        }

      return { ok: true, released }
    })
  } catch (err) {
    logger && logger.error('releaseOrderStock error', err)
    return { ok: false, message: 'ERROR_OCCUR' }
  }
}

const reserveStockBulk = async (ctx = {}, payload = {}, opts = {}) => {
  const { items } = payload
  const { session: externalSession, userId, orderId } = opts

  if (!Array.isArray(items) || items.length === 0) {
    return responseData('INVALID_RESERVE_PARAMS', {}, ctx?.req || {}, false)
  }

  try {
    return await _withSession(externalSession, async (session) => {
      const reservations = []
      for (const item of items) {
        const variantId = item.variantId ? toObjectId(item.variantId) : null
        const warehouseId = toObjectId(item.warehouseId)
        const qty = Number(item.qty || item.quantity || 0)
        if (!qty || qty <= 0) {
          throw new Error('INVALID_RESERVE_PARAMS')
        }

        // find WarehouseStock
        const q = { warehouseId, deletedAt: null }
        if (variantId) q.variantId = variantId
        else q.productId = toObjectId(item.productId)

        const ws = await WarehouseStock.findOne(q).session(session)
        if (!ws) throw new Error('WAREHOUSE_ENTRY_NOT_FOUND')

        const available = Math.max(
          0,
          (ws.stock || 0) - (ws.reservedStock || 0) - (ws.allocatedStock || 0)
        )
        if (available < qty) throw new Error('INSUFFICIENT_WAREHOUSE_STOCK')

        // update reservedStock
        ws.reservedStock = (ws.reservedStock || 0) + qty
        ws.lastUpdated = new Date()
        await ws.save({ session })

        // create log
        await createStockLog(
          {
            variantId: ws.variantId,
            productId: ws.productId,
            merchantId: ws.merchantId,
            type: 'order_reserved',
            qty,
            prevStock: ws.stock,
            newStock: ws.stock,
            source: 'reserveBulk',
            referenceId: orderId ? String(orderId) : null,
            meta: { userId: userId ? String(userId) : null }
          },
          session
        )

        reservations.push({
          variantId: ws.variantId ? ws.variantId.toString() : null,
          productId: ws.productId ? ws.productId.toString() : null,
          warehouseId: ws.warehouseId ? ws.warehouseId.toString() : null,
          qty
        })

        // sync variant
        try {
          if (ws.variantId) await syncVariantStock(ws.variantId, session)
        } catch (e) {
          logger && logger.error('syncVariantStock error reserveBulk', e)
        }
      }

      return responseData(
        'STOCK_RESERVED',
        { reservations },
        ctx?.req || {},
        true
      )
    })
  } catch (err) {
    logger && logger.error('reserveStockBulk error', err)
    const codeMap = {
      INVALID_RESERVE_PARAMS: 'INVALID_RESERVE_PARAMS',
      WAREHOUSE_ENTRY_NOT_FOUND: 'WAREHOUSE_ENTRY_NOT_FOUND',
      INSUFFICIENT_WAREHOUSE_STOCK: 'INSUFFICIENT_WAREHOUSE_STOCK'
    }
    return responseData(
      codeMap[err.message] || 'ERROR_OCCUR',
      {},
      ctx?.req || {},
      false
    )
  }
}

const confirmReservations = async (ctx = {}, payload = {}, opts = {}) => {
  const { reservations, orderId } = payload
  // If orderId provided, delegate to confirmOrderStock
  if (orderId) {
    return confirmOrderStock(ctx, { orderId }, opts)
  }
  // else process reservation list
  if (!Array.isArray(reservations) || reservations.length === 0) {
    return responseData('INVALID_CONFIRM_PARAMS', {}, ctx?.req || {}, false)
  }

  try {
    return await _withSession(opts.session, async (session) => {
      const confirmed = []
      for (const r of reservations) {
        const variantId = r.variantId ? toObjectId(r.variantId) : null
        const warehouseId = r.warehouseId ? toObjectId(r.warehouseId) : null
        const productId = r.productId ? toObjectId(r.productId) : null
        const qty = Number(r.qty || 0)
        if (!qty || qty <= 0) continue

        const q = { warehouseId, deletedAt: null }
        if (variantId) q.variantId = variantId
        else q.productId = productId

        const ws = await WarehouseStock.findOne(q).session(session)
        if (!ws) continue

        const toConsume = Math.min(Number(ws.reservedStock || 0), qty)
        if (toConsume <= 0) continue

        // await adjustReservedStock(ws, -toConsume, {
        //   session,
        //   source: 'payment_flow',
        //   meta: { reservationRef: r.reservationId || null },
        //   typeLog: 'reservation_confirmed'
        // })

        ws.reservedStock = Math.max(0, (ws.reservedStock || 0) - toConsume)

        ws.allocatedStock = (ws.allocatedStock || 0) + toConsume

        ws.lastUpdated = new Date()
        await ws.save({ session })

        if (ws.variantId) {
          await syncVariantStock(ws.variantId, session)
        }

        await createStockLog(
          {
            variantId: ws.variantId,
            productId: ws.productId,
            merchantId: ws.merchantId,
            type: 'order_confirmed',
            qty: toConsume,
            prevStock: ws.stock,
            newStock: ws.stock,
            source: 'payment_flow',
            referenceId: String(orderId),
            meta: { orderId: String(orderId) }
          },
          session
        )

        confirmed.push({
          variantId: variantId ? variantId.toString() : null,
          warehouseId: warehouseId ? warehouseId.toString() : null,
          qty: toConsume
        })
      }

      return responseData(
        'STOCK_CONFIRMED',
        { confirmed },
        ctx?.req || {},
        true
      )
    })
  } catch (err) {
    logger && logger.error('confirmReservations error', err)
    return responseData('ERROR_OCCUR', {}, ctx?.req || {}, false)
  }
}

const releaseReservations = async (ctx = {}, payload = {}, opts = {}) => {
  const { reservations, orderId } = payload
  if (orderId) {
    return releaseOrderStock(ctx, { orderId }, opts)
  }

  if (!Array.isArray(reservations) || reservations.length === 0) {
    return responseData('INVALID_RELEASE_PARAMS', {}, ctx?.req || {}, false)
  }

  try {
    return await _withSession(opts.session, async (session) => {
      const released = []
      for (const r of reservations) {
        const variantId = r.variantId ? toObjectId(r.variantId) : null
        const warehouseId = r.warehouseId ? toObjectId(r.warehouseId) : null
        const productId = r.productId ? toObjectId(r.productId) : null
        const qty = Number(r.qty || 0)
        if (!qty || qty <= 0) continue

        const q = { warehouseId, deletedAt: null }
        if (variantId) q.variantId = variantId
        else q.productId = productId

        const ws = await WarehouseStock.findOne(q).session(session)
        if (!ws) continue

        const toRelease = Math.min(Number(ws.reservedStock || 0), qty)
        if (toRelease <= 0) continue

        await adjustReservedStock(ws, -toRelease, {
          session,
          source: 'payment_flow',
          meta: { reservationRef: r.reservationId || null },
          typeLog: 'reservation_released'
        })

        released.push({
          variantId: variantId ? variantId.toString() : null,
          warehouseId: warehouseId ? warehouseId.toString() : null,
          qty: toRelease
        })
      }

      return responseData('STOCK_RELEASED', { released }, ctx?.req || {}, true)
    })
  } catch (err) {
    logger && logger.error('releaseReservations error', err)
    return responseData('ERROR_OCCUR', {}, ctx?.req || {}, false)
  }
}


module.exports = {
  confirmOrderStock, // confirm by orderId (payment success)
  releaseOrderStock, // release by orderId (payment failed / cancelled)
  releaseProductStock, // release a single product called by user

  // Generic operations
  confirmReservations,
  releaseReservations,

  // Legacy-style / fallback
  reserveStockBulk,
  // Single-item wrappers for backward compatibility (if needed)
  reserveStock: async (ctx = {}, payload = {}) => {
    // wrapper for compatibility with callers that pass (ctx, { variantId, qty, warehouseId })
    const items = [
      {
        variantId: payload.variantId,
        qty: payload.qty,
        warehouseId: payload.warehouseId
      }
    ]
    return reserveStockBulk(
      ctx,
      { items },
      {
        session: payload.session,
        userId: payload.userId,
        orderId: payload.orderId
      }
    )
  },
  // If you still had confirmStock/releaseStock used anywhere, keep wrappers:
  confirmStock: async (ctx = {}, payload = {}) =>
    confirmReservations(
      ctx,
      {
        reservations: [
          {
            variantId: payload.variantId,
            warehouseId: payload.warehouseId,
            qty: payload.qty
          }
        ]
      },
      { session: payload.session }
    ),
  releaseStock: async (ctx = {}, payload = {}) =>
    releaseReservations(
      ctx,
      {
        reservations: [
          {
            variantId: payload.variantId,
            warehouseId: payload.warehouseId,
            qty: payload.qty
          }
        ]
      },
      { session: payload.session }
    )
}
