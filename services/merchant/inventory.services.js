const mongoose = require('mongoose')
const ObjectId = mongoose.Types.ObjectId

const Product = require('../../models/product.model')
const Variant = require('../../models/variant.model')
const Merchant = require('../../models/merchant.model')

const StockLog = require('../../models/stockLog.model') // optional - create if not exists
const WarehouseStock = require('../../models/warehouseStock.model') // optional - create if not exists

const { responseData } = require('../../helpers/responseData')
const { handleNotification } =
  require('../../helpers/helper') || (async () => {})
const DEFAULT_LOW_STOCK_THRESHOLD =
  parseInt(process.env.DEFAULT_LOW_STOCK_THRESHOLD, 10) || 5

// Utilities
const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? ObjectId(id) : null)

// create stock log (best-effort, won't throw)
async function _createStockLog(payload = {}, session = null) {
  try {
    if (!StockLog || !StockLog.create) return
    const doc = {
      variantId: payload.variantId ? toObjectId(payload.variantId) : null,
      productId: payload.productId ? toObjectId(payload.productId) : null,
      merchantId: payload.merchantId ? toObjectId(payload.merchantId) : null,
      type: payload.type || 'unknown',
      quantity: payload.qty || 0,
      previousStock: payload.prevStock,
      newStock: payload.newStock,
      source: payload.source || 'system',
      referenceId: payload.referenceId ? payload.referenceId : null,
      meta: payload.meta || {},
      createdAt: new Date()
    }

    if (session) {
      await StockLog.create([doc], { session })
    } else {
      await StockLog.create(doc)
    }
  } catch (err) {
    console.error('StockLog.create failed (non-blocking):', err.message)
  }
}

/**
 * Aggregate variant stock across warehouses (if warehouse model exists).
 * Returns { variant, stock, reservedStock }
 */
async function _getVariantStockSummary(variantId) {
  const variant = await Variant.findById(variantId).lean()
  if (!variant) return null

  if (WarehouseStock && WarehouseStock.aggregate) {
    const agg = await WarehouseStock.aggregate([
      { $match: { variantId: toObjectId(variantId) } },
      {
        $group: {
          _id: '$variantId',
          totalStock: { $sum: { $ifNull: ['$stock', 0] } },
          totalReserved: { $sum: { $ifNull: ['$reservedStock', 0] } }
        }
      }
    ])
    if (agg && agg[0]) {
      return {
        variant,
        stock: agg[0].totalStock,
        reservedStock: agg[0].totalReserved
      }
    }
  }

  return {
    variant,
    stock: typeof variant.stock === 'number' ? variant.stock : 0,
    reservedStock:
      typeof variant.reservedStock === 'number' ? variant.reservedStock : 0
  }
}

/**
 * Recompute product stock from its variants (denormalized field).
 */
async function _syncProductStock(productId, session = null) {
  try {
    const agg = await Variant.aggregate([
      { $match: { productId: toObjectId(productId), deletedAt: null } },
      {
        $group: {
          _id: '$productId',
          totalStock: { $sum: { $ifNull: ['$stock', 0] } }
        }
      }
    ])
    const total = agg && agg[0] ? agg[0].totalStock : 0
    const update = { stock: total, lastUpdate: new Date() }
    if (session) {
      await Product.updateOne({ _id: productId }, { $set: update }).session(
        session
      )
    } else {
      await Product.updateOne({ _id: productId }, { $set: update })
    }
  } catch (err) {
    console.error('_syncProductStock error (non-blocking):', err.message)
  }
}

/**
 * mark out-of-stock flag on variant when stock <= 0
 */
async function _markVariantOos(variantId, session = null) {
  try {
    const summary = await _getVariantStockSummary(variantId)
    if (!summary) return
    const s = summary.stock || 0
    const newStatus = s <= 0 ? 'out_of_stock' : 'active'
    const update = { status: newStatus, lastUpdate: new Date() }
    if (session) {
      await Variant.updateOne({ _id: variantId }, { $set: update }).session(
        session
      )
    } else {
      await Variant.updateOne({ _id: variantId }, { $set: update })
    }
  } catch (err) {
    console.error('_markVariantOos error:', err.message)
  }
}

/**
 * Low-stock notify (best-effort)
 */
async function _notifyLowStockIfNeeded(variantDoc, currStock) {
  try {
    const threshold =
      variantDoc && variantDoc.lowStockThreshold
        ? parseInt(variantDoc.lowStockThreshold, 10)
        : DEFAULT_LOW_STOCK_THRESHOLD
    if (currStock <= threshold) {
      await handleNotification({
        type: 'low-stock',
        merchantId: variantDoc.merchantId,
        variantId: variantDoc._id,
        currentStock: currStock,
        threshold
      })
    }
  } catch (err) {
    console.error('_notifyLowStockIfNeeded error (non-blocking):', err.message)
  }
}

/**
 * Internal helper to update a single item's stock (supports:
 *  - NEW: simple products via productId
 *  - existing: variant via variantId
 *
 * Rules:
 *  - If variantId is provided ⇒ use existing variant-based logic (unchanged).
 *  - NEW: If NO variantId but productId is provided ⇒ treat as SIMPLE product.
 *  - If neither productId nor variantId ⇒ error.
 */
async function _updateSingleStock(
  {
    productId, // NEW: simple product support
    variantId,
    quantity,
    operation = 'set',
    warehouseId = null,
    source = 'merchant',
    reason = ''
  },
  session = null,
  ctxReq = null
) {
  // -----------------------------
  // NEW: basic validation: must have variantId OR productId
  // -----------------------------
  if (!variantId && !productId) {
    return {
      error: responseData(
        'PRODUCT_OR_VARIANT_REQUIRED',
        {},
        ctxReq || {},
        false
      )
    }
  }

  const q = Number(quantity)
  if (Number.isNaN(q) || q < 0) {
    return { error: responseData('INVALID_QUANTITY', {}, ctxReq || {}, false) }
  }

  // ========================================================================
  // 1) EXISTING FLOW: VARIANT-BASED STOCK (UNCHANGED LOGIC)
  // ========================================================================
  if (variantId) {
    if (!isValidId(variantId)) {
      return {
        error: responseData('INVALID_VARIANT_ID', {}, ctxReq || {}, false)
      }
    }

    const variant = await Variant.findById(variantId).session(session)
    if (!variant || variant.deletedAt) {
      return {
        error: responseData('VARIANT_NOT_FOUND', {}, ctxReq || {}, false)
      }
    }

    // If using warehouses (variant level)
    if (warehouseId && WarehouseStock && WarehouseStock.findOne) {
      const warehouseObjId = toObjectId(warehouseId)
      if (!warehouseObjId) {
        return {
          error: responseData('INVALID_WAREHOUSE_ID', {}, ctxReq || {}, false)
        }
      }

      let ws = await WarehouseStock.findOne({
        variantId: variant._id,
        merchantId: variant.merchantId,
        warehouseId: warehouseObjId
      }).session(session)

      if (!ws) {
        const baseDoc = {
          warehouseId: warehouseObjId,
          merchantId: variant ? variant.merchantId : simpleProduct.merchantId,
          stock: 0,
          reservedStock: 0,
          allocatedStock: 0,
          incomingStock: 0,
          outgoingStock: 0,
          lastUpdated: new Date()
        }

        if (variant) {
          baseDoc.variantId = variant._id
          baseDoc.productId = variant.productId
        } else {
          baseDoc.productId = simpleProduct._id
        }

        ws = await WarehouseStock.create([baseDoc], { session })
        ws = Array.isArray(ws) ? ws[0] : ws
      }

      const prev = ws.stock || 0
      let newStock

      if (operation === 'set') newStock = q
      else if (operation === 'increase') newStock = prev + q
      else if (operation === 'decrease') newStock = Math.max(0, prev - q)
      else {
        return {
          error: responseData('INVALID_OPERATION', {}, ctxReq || {}, false)
        }
      }

      await WarehouseStock.updateOne(
        { _id: ws._id },
        { $set: { stock: newStock, lastUpdated: new Date() } }
      ).session(session)

      // recompute totals and update variant denormalized fields
      const agg = await WarehouseStock.aggregate([
        { $match: { variantId: variant._id } },
        {
          $group: {
            _id: '$variantId',
            totalStock: { $sum: { $ifNull: ['$stock', 0] } },
            totalReserved: { $sum: { $ifNull: ['$reservedStock', 0] } }
          }
        }
      ]).session(session)

      const totals =
        agg && agg[0] ? agg[0] : { totalStock: 0, totalReserved: 0 }

      await Variant.updateOne(
        { _id: variant._id },
        {
          $set: {
            stock: totals.totalStock,
            reservedStock: totals.totalReserved,
            lastUpdate: new Date()
          }
        }
      ).session(session)

      // log
      await _createStockLog(
        {
          variantId: variant._id,
          productId: variant.productId,
          merchantId: variant.merchantId,
          type: `warehouse_${operation}`,
          qty: q,
          prevStock: prev,
          newStock,
          source,
          referenceId: warehouseId,
          meta: { reason }
        },
        session
      )

      // housekeeping
      await _markVariantOos(variant._id, session)
      const freshVariant = await Variant.findById(variant._id).session(session)
      await _notifyLowStockIfNeeded(freshVariant, freshVariant.stock)

      return { ok: true, variantId: variant._id }
    }

    // -----------------------------
    // EXISTING: No warehouses - operate on variant.stock directly
    // -----------------------------
    let prev = typeof variant.stock === 'number' ? variant.stock : 0
    let newStock

    if (operation === 'decrease') {
      if (prev <= 0) {
        return {
          error: responseData(
            'WAREHOUSE_OUT_OF_STOCK',
            { warehouseId, prev },
            ctxReq,
            false
          )
        }
      }
      if (q > prev) {
        return {
          error: responseData(
            'WAREHOUSE_DECREASE_LIMIT_EXCEEDED',
            { warehouseId, available: prev, requested: q },
            ctxReq,
            false
          )
        }
      }
    }

    if (operation === 'set') newStock = q
    else if (operation === 'increase') newStock = prev + q
    else if (operation === 'decrease') newStock = Math.max(0, prev - q)
    else {
      return {
        error: responseData('INVALID_OPERATION', {}, ctxReq || {}, false)
      }
    }

    await Variant.updateOne(
      { _id: variant._id },
      { $set: { stock: newStock, lastUpdate: new Date() } }
    ).session(session)

    await _createStockLog(
      {
        variantId: variant._id,
        productId: variant.productId,
        merchantId: variant.merchantId,
        type: `variant_${operation}`,
        qty: q,
        prevStock: prev,
        newStock,
        source,
        meta: { reason }
      },
      session
    )

    // sync product denorm
    await _syncProductStock(variant.productId, session)

    await _markVariantOos(variant._id, session)
    const freshVariant = await Variant.findById(variant._id).session(session)
    await _notifyLowStockIfNeeded(freshVariant, freshVariant.stock)

    return { ok: true, variantId: variant._id }
  }

  // ========================================================================
  // 2) NEW FLOW: SIMPLE PRODUCT (NO VARIANT) STOCK
  // ========================================================================
  // At this point: variantId is falsy, productId is provided (validated above)
  if (!isValidId(productId)) {
    return {
      error: responseData('INVALID_PRODUCT_ID', {}, ctxReq || {}, false)
    }
  }

  const product = await Product.findById(productId).session(session)
  if (!product || product.deletedAt) {
    return {
      error: responseData('PRODUCT_NOT_FOUND', {}, ctxReq || {}, false)
    }
  }

  // Enforce: simple products only use this path
  if (product.type && product.type !== 'simple') {
    // For variable product, variantId is required
    return {
      error: responseData(
        'VARIANT_REQUIRED_FOR_PRODUCT',
        { productId },
        ctxReq || {},
        false
      )
    }
  }

  // If using warehouses ⇒ warehouse-based stock per simple product
  if (warehouseId && WarehouseStock && WarehouseStock.findOne) {
    const warehouseObjId = toObjectId(warehouseId)
    if (!warehouseObjId) {
      return {
        error: responseData('INVALID_WAREHOUSE_ID', {}, ctxReq || {}, false)
      }
    }

    let ws = await WarehouseStock.findOne({
      productId: product._id,
      variantId: null, // NEW: simple product row
      merchantId: product.merchantId,
      warehouseId: warehouseObjId
    }).session(session)

    if (!ws) {
      ws = await WarehouseStock.create(
        [
          {
            productId: product._id,
            variantId: null,
            merchantId: product.merchantId,
            warehouseId: warehouseObjId,
            stock: 0,
            reservedStock: 0
          }
        ],
        { session }
      )
      ws = Array.isArray(ws) ? ws[0] : ws
    }

    const prev = ws.stock || 0
    let newStock

    if (operation === 'set') newStock = q
    else if (operation === 'increase') newStock = prev + q
    else if (operation === 'decrease') newStock = Math.max(0, prev - q)
    else {
      return {
        error: responseData('INVALID_OPERATION', {}, ctxReq || {}, false)
      }
    }

    await WarehouseStock.updateOne(
      { _id: ws._id },
      { $set: { stock: newStock, lastUpdated: new Date() } }
    ).session(session)

    // NEW: recompute total product stock across all warehouses (simple only)
    const agg = await WarehouseStock.aggregate([
      {
        $match: {
          productId: product._id,
          variantId: null, // only simple rows
          deletedAt: null
        }
      },
      {
        $group: {
          _id: '$productId',
          totalStock: { $sum: { $ifNull: ['$stock', 0] } }
        }
      }
    ]).session(session)

    const totalStock = agg && agg[0] ? agg[0].totalStock : 0

    await Product.updateOne(
      { _id: product._id },
      {
        $set: {
          stock: totalStock,
          lastUpdate: new Date()
        }
      }
    ).session(session)

    // NEW: log for simple product
    await _createStockLog(
      {
        variantId: null,
        productId: product._id,
        merchantId: product.merchantId,
        type: `warehouse_${operation}`,
        qty: q,
        prevStock: prev,
        newStock,
        source,
        referenceId: warehouseId,
        meta: { reason }
      },
      session
    )

    // (Optional: product-level low-stock notification, if you introduce that later)

    return { ok: true, productId: product._id }
  }

  // -----------------------------
  // NEW: No warehouses — operate directly on product.stock
  // -----------------------------
  let prev = typeof product.stock === 'number' ? product.stock : 0
  let newStock

  if (operation === 'decrease') {
    if (prev <= 0) {
      return {
        error: responseData(
          'WAREHOUSE_OUT_OF_STOCK',
          { warehouseId, prev },
          ctxReq,
          false
        )
      }
    }
    if (q > prev) {
      return {
        error: responseData(
          'WAREHOUSE_DECREASE_LIMIT_EXCEEDED',
          { warehouseId, available: prev, requested: q },
          ctxReq,
          false
        )
      }
    }
  }

  if (operation === 'set') newStock = q
  else if (operation === 'increase') newStock = prev + q
  else if (operation === 'decrease') newStock = Math.max(0, prev - q)
  else {
    return { error: responseData('INVALID_OPERATION', {}, ctxReq || {}, false) }
  }

  await Product.updateOne(
    { _id: product._id },
    { $set: { stock: newStock, lastUpdate: new Date() } }
  ).session(session)

  await _createStockLog(
    {
      variantId: null,
      productId: product._id,
      merchantId: product.merchantId,
      type: `product_${operation}`,
      qty: q,
      prevStock: prev,
      newStock,
      source,
      meta: { reason }
    },
    session
  )

  // (Optional) if you later add product-level OOS status toggle, handle here.

  return { ok: true, productId: product._id }
}

/**
 * Exported service methods
 */
module.exports = {
  async updateStock(ctx = {}, payload = {}) {
    const { req } = ctx

    try {
      const result = await _updateSingleStock(payload, null, req)

      if (result && result.error) {
        return result.error
      }

      return responseData(
        'STOCK_UPDATED',
        { variantId: result.variantId },
        req,
        true
      )
    } catch (err) {
      console.error('updateStock error =>', err)
      return responseData('ERROR_OCCUR', {}, req, false)
    }
  },

  async bulkUpdateStock(ctx = {}, items = []) {
    const { req } = ctx

    if (!Array.isArray(items) || items.length === 0) {
      return responseData('INVALID_INPUT', {}, req, false)
    }

    const results = []

    for (const it of items) {
      try {
        let variant = null
        let product = null

        // -------------------------
        // CASE 1: variantId provided
        // -------------------------
        if (it.variantId) {
          if (!isValidId(it.variantId)) {
            return responseData(
              'INVALID_VARIANT_ID_IN_LIST',
              { variantId: it.variantId },
              req,
              false
            )
          }

          variant = await Variant.findById(it.variantId)
          if (!variant || variant.deletedAt) {
            return responseData(
              'VARIANT_NOT_FOUND_IN_LIST',
              { identifier: it.variantId },
              req,
              false
            )
          }
        }

        // -------------------------
        // CASE 2: SKU provided
        // -------------------------
        else if (it.sku) {
          variant = await Variant.findOne({
            sku: it.sku,
            deletedAt: null
          })

          if (!variant) {
            return responseData(
              'VARIANT_NOT_FOUND_IN_LIST',
              { identifier: it.sku },
              req,
              false
            )
          }
        }

        // -------------------------
        // CASE 3: SIMPLE PRODUCT (productId provided)
        // -------------------------
        else if (it.productId) {
          if (!isValidId(it.productId)) {
            return responseData(
              'INVALID_PRODUCT_ID_IN_LIST',
              { productId: it.productId },
              req,
              false
            )
          }

          product = await Product.findById(it.productId)

          if (!product || product.deletedAt) {
            return responseData(
              'PRODUCT_NOT_FOUND_IN_LIST',
              { productId: it.productId },
              req,
              false
            )
          }

          if (product.type !== 'simple') {
            return responseData(
              'PRODUCT_VARIANT_REQUIRED',
              { productId: it.productId },
              req,
              false
            )
          }
        }

        // -------------------------
        // Call unified handler for both simple & variant
        // -------------------------
        const r = await _updateSingleStock(
          {
            variantId: variant ? variant._id : null,
            productId: product ? product._id : null,
            quantity: it.quantity,
            operation: it.operation || 'set',
            warehouseId: it.warehouseId || null,
            source: it.source || 'bulk',
            reason: it.reason || 'bulk update'
          },
          null, // ❗ NO SESSION
          req
        )

        if (r && r.error) {
          return r.error
        }

        results.push({
          variantId: variant ? variant._id : null,
          productId: product ? product._id : null,
          ok: true
        })
      } catch (err) {
        console.error('bulkUpdateStock item error:', err)
        return responseData('ERROR_OCCUR', {}, req, false)
      }
    }

    // Log bulk operation (non-blocking, no session)
    await _createStockLog({
      type: 'bulk_update',
      qty: items.length,
      source: 'bulk',
      meta: { itemsCount: items.length }
    })

    return responseData(
      'BULK_STOCK_UPDATED',
      { updated: results.length },
      req,
      true
    )
  },

  /**
   * reserveStock(ctx, payload)
   * payload: { variantId, qty, orderId, warehouseId }
   */
  async reserveStock(ctx = {}, payload = {}) {
    const { req } = ctx
    const session = await mongoose.startSession()
    try {
      const { variantId, qty, orderId = null, warehouseId = null } = payload
      const quantity = Number(qty)
      if (
        !variantId ||
        !isValidId(variantId) ||
        Number.isNaN(quantity) ||
        quantity <= 0
      ) {
        return responseData('INVALID_RESERVE_PARAMS', {}, req || {}, false)
      }

      session.startTransaction()

      const variant = await Variant.findById(variantId).session(session)
      if (!variant || variant.deletedAt) {
        await session.abortTranskklklklklklklaction()
        session.endSession()
        return responseData('VARIANT_NOT_FOUND', {}, req || {}, false)
      }

      // merchant checks
      if (variant.merchantId) {
        const merchant = await Merchant.findById(variant.merchantId).session(
          session
        )
        if (!merchant || merchant.deletedAt) {
          await session.abortTransaction()
          session.endSession()
          return responseData('PRODUCT_OWNER_NOT_FOUND', {}, req || {}, false)
        }
        if (merchant.status !== 'active') {
          await session.abortTransaction()
          session.endSession()
          return responseData('PRODUCT_OWNER_NOT_ACTIVE', {}, req || {}, false)
        }
      }

      if (warehouseId && WarehouseStock) {
        // reserve from warehouse
        const ws = await WarehouseStock.findOne({
          variantId: variant._id,
          warehouseId: toObjectId(warehouseId)
        }).session(session)
        if (!ws || (ws.stock || 0) - (ws.reservedStock || 0) < quantity) {
          await session.abortTransaction()
          session.endSession()
          return responseData(
            'INSUFFICIENT_WAREHOUSE_STOCK',
            {},
            req || {},
            false
          )
        }
        const prev = ws.stock
        ws.stock = prev - quantity
        ws.reservedStock = (ws.reservedStock || 0) + quantity
        ws.lastUpdated = new Date()
        await ws.save({ session })

        // sync variant totals
        const agg = await WarehouseStock.aggregate([
          { $match: { variantId: variant._id } },
          {
            $group: {
              _id: '$variantId',
              totalStock: { $sum: { $ifNull: ['$stock', 0] } },
              totalReserved: { $sum: { $ifNull: ['$reservedStock', 0] } }
            }
          }
        ]).session(session)

        const totals =
          agg && agg[0] ? agg[0] : { totalStock: 0, totalReserved: 0 }
        await Variant.updateOne(
          { _id: variant._id },
          {
            $set: {
              stock: totals.totalStock,
              reservedStock: totals.totalReserved,
              lastUpdate: new Date()
            }
          }
        ).session(session)

        await _createStockLog(
          {
            variantId: variant._id,
            productId: variant.productId,
            merchantId: variant.merchantId,
            type: 'order_reserved',
            qty: quantity,
            prevStock: prev,
            newStock: ws.stock,
            source: 'order',
            referenceId: orderId,
            meta: { warehouseId }
          },
          session
        )
      } else {
        // single-stock model
        const available = (variant.stock || 0) - (variant.reservedStock || 0)
        if (available < quantity) {
          await session.abortTransaction()
          session.endSession()
          return responseData(
            'INSUFFICIENT_STOCK',
            { available },
            req || {},
            false
          )
        }

        const prev = variant.stock || 0
        variant.stock = Math.max(0, (variant.stock || 0) - quantity)
        variant.reservedStock = (variant.reservedStock || 0) + quantity
        variant.lastUpdate = new Date()
        await variant.save({ session })

        await _createStockLog(
          {
            variantId: variant._id,
            productId: variant.productId,
            merchantId: variant.merchantId,
            type: 'order_reserved',
            qty: quantity,
            prevStock: prev,
            newStock: variant.stock,
            source: 'order',
            referenceId: orderId
          },
          session
        )

        // sync product
        await _syncProductStock(variant.productId, session)
      }

      // housekeeping
      await _markVariantOos(variant._id, session)
      const fresh = await Variant.findById(variant._id).session(session)
      await _notifyLowStockIfNeeded(fresh, fresh.stock)

      await session.commitTransaction()
      session.endSession()
      return responseData(
        'STOCK_RESERVED',
        { variantId: variant._id, qty: quantity, orderId },
        req || {},
        true
      )
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('reserveStock error =>', err)
      return responseData('ERROR_OCCUR', {}, req || {}, false)
    }
  },

  /**
   * releaseStock(ctx, payload)
   * payload: { variantId, qty, orderId, warehouseId, reason }
   */
  async releaseStock(ctx = {}, payload = {}) {
    const { req } = ctx
    const session = await mongoose.startSession()
    try {
      const {
        variantId,
        qty,
        orderId = null,
        warehouseId = null,
        reason = 'release'
      } = payload
      const quantity = Number(qty)
      if (
        !variantId ||
        !isValidId(variantId) ||
        Number.isNaN(quantity) ||
        quantity <= 0
      ) {
        return responseData('INVALID_RELEASE_PARAMS', {}, req || {}, false)
      }

      session.startTransaction()

      const variant = await Variant.findById(variantId).session(session)
      if (!variant || variant.deletedAt) {
        await session.abortTransaction()
        session.endSession()
        return responseData('VARIANT_NOT_FOUND', {}, req || {}, false)
      }

      if (warehouseId && WarehouseStock) {
        const ws = await WarehouseStock.findOne({
          variantId: variant._id,
          warehouseId: toObjectId(warehouseId)
        }).session(session)
        if (!ws) {
          await session.abortTransaction()
          session.endSession()
          return responseData('WAREHOUSE_ENTRY_NOT_FOUND', {}, req || {}, false)
        }

        const prevReserved = ws.reservedStock || 0
        const releaseQty = Math.min(prevReserved, quantity)
        ws.reservedStock = prevReserved - releaseQty
        ws.stock = (ws.stock || 0) + releaseQty
        ws.lastUpdated = new Date()
        await ws.save({ session })

        // sync variant totals
        const agg = await WarehouseStock.aggregate([
          { $match: { variantId: variant._id } },
          {
            $group: {
              _id: '$variantId',
              totalStock: { $sum: { $ifNull: ['$stock', 0] } },
              totalReserved: { $sum: { $ifNull: ['$reservedStock', 0] } }
            }
          }
        ]).session(session)
        const totals =
          agg && agg[0] ? agg[0] : { totalStock: 0, totalReserved: 0 }
        await Variant.updateOne(
          { _id: variant._id },
          {
            $set: {
              stock: totals.totalStock,
              reservedStock: totals.totalReserved,
              lastUpdate: new Date()
            }
          }
        ).session(session)

        await _createStockLog(
          {
            variantId: variant._id,
            productId: variant.productId,
            merchantId: variant.merchantId,
            type: 'order_released',
            qty: releaseQty,
            prevStock: ws.stock - releaseQty,
            newStock: ws.stock,
            source: 'order',
            referenceId: orderId,
            meta: { warehouseId, reason }
          },
          session
        )
      } else {
        const prevReserved = variant.reservedStock || 0
        const releaseQty = Math.min(prevReserved, quantity)
        variant.reservedStock = prevReserved - releaseQty
        variant.stock = (variant.stock || 0) + releaseQty
        variant.lastUpdate = new Date()
        await variant.save({ session })

        await _createStockLog(
          {
            variantId: variant._id,
            productId: variant.productId,
            merchantId: variant.merchantId,
            type: 'order_released',
            qty: releaseQty,
            prevStock: variant.stock - releaseQty,
            newStock: variant.stock,
            source: 'order',
            referenceId: orderId,
            meta: { reason }
          },
          session
        )

        // sync product
        await _syncProductStock(variant.productId, session)
      }

      await _markVariantOos(variant._id, session)
      const fresh = await Variant.findById(variant._id).session(session)
      await _notifyLowStockIfNeeded(fresh, fresh.stock)

      await session.commitTransaction()
      session.endSession()
      return responseData(
        'STOCK_RELEASED',
        { variantId: variant._id, qty: quantity, orderId },
        req || {},
        true
      )
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('releaseStock error =>', err)
      return responseData('ERROR_OCCUR', {}, req || {}, false)
    }
  },

  /**
   * confirmStock(ctx, payload)
   * payload: { variantId, qty, orderId, warehouseId }
   * Reduces reservedStock (stock was already reduced on reserve)
   */
  async confirmStock(ctx = {}, payload = {}) {
    const { req } = ctx
    const session = await mongoose.startSession()
    try {
      const { variantId, qty, orderId = null, warehouseId = null } = payload
      const quantity = Number(qty)
      if (
        !variantId ||
        !isValidId(variantId) ||
        Number.isNaN(quantity) ||
        quantity <= 0
      ) {
        return responseData('INVALID_CONFIRM_PARAMS', {}, req || {}, false)
      }

      session.startTransaction()

      const variant = await Variant.findById(variantId).session(session)
      if (!variant || variant.deletedAt) {
        await session.abortTransaction()
        session.endSession()
        return responseData('VARIANT_NOT_FOUND', {}, req || {}, false)
      }

      if (warehouseId && WarehouseStock) {
        const ws = await WarehouseStock.findOne({
          variantId: variant._id,
          warehouseId: toObjectId(warehouseId)
        }).session(session)
        if (!ws) {
          await session.abortTransaction()
          session.endSession()
          return responseData('WAREHOUSE_ENTRY_NOT_FOUND', {}, req || {}, false)
        }
        const prevReserved = ws.reservedStock || 0
        const confirmQty = Math.min(prevReserved, quantity)
        ws.reservedStock = prevReserved - confirmQty
        ws.lastUpdated = new Date()
        await ws.save({ session })

        // sync variant totals
        const agg = await WarehouseStock.aggregate([
          { $match: { variantId: variant._id } },
          {
            $group: {
              _id: '$variantId',
              totalStock: { $sum: { $ifNull: ['$stock', 0] } },
              totalReserved: { $sum: { $ifNull: ['$reservedStock', 0] } }
            }
          }
        ]).session(session)
        const totals =
          agg && agg[0] ? agg[0] : { totalStock: 0, totalReserved: 0 }
        await Variant.updateOne(
          { _id: variant._id },
          {
            $set: {
              stock: totals.totalStock,
              reservedStock: totals.totalReserved,
              lastUpdate: new Date()
            }
          }
        ).session(session)

        await _createStockLog(
          {
            variantId: variant._id,
            productId: variant.productId,
            merchantId: variant.merchantId,
            type: 'order_confirmed',
            qty: confirmQty,
            prevStock: ws.stock,
            newStock: ws.stock,
            source: 'order',
            referenceId: orderId,
            meta: { warehouseId }
          },
          session
        )
      } else {
        const prevReserved = variant.reservedStock || 0
        const confirmQty = Math.min(prevReserved, quantity)
        variant.reservedStock = prevReserved - confirmQty
        variant.lastUpdate = new Date()
        await variant.save({ session })

        await _createStockLog(
          {
            variantId: variant._id,
            productId: variant.productId,
            merchantId: variant.merchantId,
            type: 'order_confirmed',
            qty: confirmQty,
            prevStock: variant.stock,
            newStock: variant.stock,
            source: 'order',
            referenceId: orderId
          },
          session
        )

        // sync product
        await _syncProductStock(variant.productId, session)
      }

      await _markVariantOos(variant._id, session)
      const fresh = await Variant.findById(variant._id).session(session)
      await _notifyLowStockIfNeeded(fresh, fresh.stock)

      await session.commitTransaction()
      session.endSession()
      return responseData(
        'STOCK_CONFIRMED',
        { variantId: variant._id, qty: quantity, orderId },
        req || {},
        true
      )
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('confirmStock error =>', err)
      return responseData('ERROR_OCCUR', {}, req || {}, false)
    }
  },

  async getStockLog(ctx = {}, query = {}) {
    const { req } = ctx
    try {
      const {
        variantId,
        merchantId,
        page = 1,
        pageSize = 20,
        startDate,
        endDate,
        type
      } = query
      const where = {}
      if (variantId && isValidId(variantId))
        where.variantId = toObjectId(variantId)
      if (merchantId && isValidId(merchantId))
        where.merchantId = toObjectId(merchantId)
      if (type) where.type = type
      if (startDate || endDate) where.createdAt = {}
      if (startDate) where.createdAt.$gte = new Date(startDate)
      if (endDate) where.createdAt.$lte = new Date(endDate)

      const skip = (parseInt(page, 10) - 1) * parseInt(pageSize, 10)
      const total = await (StockLog && StockLog.countDocuments
        ? StockLog.countDocuments(where)
        : 0)
      const rows = await (StockLog && StockLog.find
        ? StockLog.find(where)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(pageSize, 10))
            .lean()
        : [])
      return responseData(
        'STOCK_LOG',
        {
          page: parseInt(page, 10),
          pageSize: parseInt(pageSize, 10),
          total,
          rows
        },
        req || {},
        true
      )
    } catch (err) {
      console.error('getStockLog error =>', err)
      return responseData('ERROR_OCCUR', {}, req || {}, false)
    }
  },

  /**
   * lowStockAlerts(ctx, filter)
   */
  async lowStockAlerts(ctx = {}, filter = {}) {
    const { req } = ctx
    try {
      const {
        merchantId = null,
        threshold = DEFAULT_LOW_STOCK_THRESHOLD,
        notify = true
      } = filter
      const q = { deletedAt: null }
      if (merchantId && isValidId(merchantId))
        q.merchantId = toObjectId(merchantId)

      const variants = await Variant.find(q).lean()
      const low = []
      for (const v of variants) {
        const available = (v.stock || 0) - (v.reservedStock || 0)
        if (available <= Number(threshold)) {
          low.push({
            variantId: v._id,
            sku: v.sku,
            title: v.title || '',
            available,
            threshold: Number(threshold),
            merchantId: v.merchantId
          })
          if (notify) {
            await handleNotification({
              type: 'low-stock',
              variantId: v._id,
              merchantId: v.merchantId,
              available,
              threshold: Number(threshold)
            })
          }
        }
      }

      return responseData(
        'LOW_STOCK_LIST',
        { count: low.length, items: low },
        req || {},
        true
      )
    } catch (err) {
      console.error('lowStockAlerts error =>', err)
      return responseData('ERROR_OCCUR', {}, req || {}, false)
    }
  },

  /**
   * adjustWarehouseStock - transfer/adjust stock between warehouses
   * payload: { fromWarehouseId, toWarehouseId, variantId, qty, operation='transfer' }
   */
  //   async adjustWarehouseStock(ctx = {}, payload = {}) {
  //     const { req } = ctx
  //     const session = await mongoose.startSession()
  //     try {
  //       const {
  //         fromWarehouseId = null,
  //         toWarehouseId = null,
  //         variantId,
  //         qty = 0,
  //         operation = 'transfer'
  //       } = payload
  //       if (!variantId || !isValidId(variantId))
  //         return responseData('INVALID_VARIANT_ID', {}, req || {}, false)
  //       if (!WarehouseStock)
  //         return responseData(
  //           'WAREHOUSE_MODULE_NOT_AVAILABLE',
  //           {},
  //           req || {},
  //           false
  //         )

  //       session.startTransaction()
  //       if (operation === 'transfer') {
  //         if (!fromWarehouseId || !toWarehouseId) {
  //           await session.abortTransaction()
  //           session.endSession()
  //           return responseData('INVALID_WAREHOUSE_IDS', {}, req || {}, false)
  //         }
  //         const fromWS = await WarehouseStock.findOne({
  //           variantId: toObjectId(variantId),
  //           warehouseId: toObjectId(fromWarehouseId)
  //         }).session(session)
  //         if (!fromWS || (fromWS.stock || 0) < qty) {
  //           await session.abortTransaction()
  //           session.endSession()
  //           return responseData(
  //             'INSUFFICIENT_WAREHOUSE_STOCK',
  //             {},
  //             req || {},
  //             false
  //           )
  //         }
  //         fromWS.stock -= qty
  //         fromWS.lastUpdated = new Date()
  //         await fromWS.save({ session })

  //         let toWS = await WarehouseStock.findOne({
  //           variantId: toObjectId(variantId),
  //           warehouseId: toObjectId(toWarehouseId)
  //         }).session(session)
  //         if (!toWS) {
  //           toWS = await WarehouseStock.create(
  //             [
  //               {
  //                 variantId: toObjectId(variantId),
  //                 warehouseId: toObjectId(toWarehouseId),
  //                 stock: qty,
  //                 reservedStock: 0
  //               }
  //             ],
  //             { session }
  //           )
  //           toWS = Array.isArray(toWS) ? toWS[0] : toWS
  //         } else {
  //           toWS.stock = (toWS.stock || 0) + qty
  //           toWS.lastUpdated = new Date()
  //           await toWS.save({ session })
  //         }

  //         // aggregate totals -> update variant
  //         const agg = await WarehouseStock.aggregate([
  //           { $match: { variantId: toObjectId(variantId) } },
  //           {
  //             $group: {
  //               _id: '$variantId',
  //               totalStock: { $sum: { $ifNull: ['$stock', 0] } },
  //               totalReserved: { $sum: { $ifNull: ['$reservedStock', 0] } }
  //             }
  //           }
  //         ]).session(session)
  //         const totals =
  //           agg && agg[0] ? agg[0] : { totalStock: 0, totalReserved: 0 }
  //         await Variant.updateOne(
  //           { _id: variantId },
  //           {
  //             $set: {
  //               stock: totals.totalStock,
  //               reservedStock: totals.totalReserved,
  //               lastUpdate: new Date()
  //             }
  //           }
  //         ).session(session)

  //         await _createStockLog(
  //           {
  //             variantId,
  //             type: 'warehouse_transfer',
  //             qty,
  //             prevStock: null,
  //             newStock: null,
  //             source: 'admin',
  //             meta: { fromWarehouseId, toWarehouseId }
  //           },
  //           session
  //         )
  //       } else {
  //         await session.abortTransaction()
  //         session.endSession()
  //         return responseData('INVALID_OPERATION', {}, req || {}, false)
  //       }

  //       await session.commitTransaction()
  //       session.endSession()
  //       return responseData('WAREHOUSE_TRANSFER_SUCCESS', {}, req || {}, true)
  //     } catch (err) {
  //       try {
  //         await session.abortTransaction()
  //       } catch (e) {}
  //       session.endSession()
  //       console.error('adjustWarehouseStock error =>', err)
  //       return responseData('ERROR_OCCUR', {}, req || {}, false)
  //     }
  //   }
  async adjustWarehouseStock(ctx = {}, payload = {}) {
    const { req } = ctx
    const session = await mongoose.startSession()

    try {
      const {
        fromWarehouseId,
        toWarehouseId,
        variantId,
        qty = 0,
        operation = 'transfer'
      } = payload

      if (!variantId || !isValidId(variantId))
        return responseData('INVALID_VARIANT_ID', {}, req, false)

      if (!WarehouseStock || !WarehouseStock.findOne)
        return responseData('WAREHOUSE_MODULE_NOT_AVAILABLE', {}, req, false)

      if (qty <= 0) return responseData('INVALID_QTY', {}, req, false)

      const merchantId = req.user?._id

      // Variant check
      const variant = await Variant.findById(variantId).lean()
      if (!variant) return responseData('VARIANT_NOT_FOUND', {}, req, false)

      if (variant.merchantId.toString() !== merchantId.toString())
        return responseData('UNAUTHORIZED_ACTION', {}, req, false)

      // Start Transaction
      session.startTransaction()

      if (operation !== 'transfer') {
        await session.abortTransaction()
        session.endSession()
        return responseData('INVALID_OPERATION', {}, req, false)
      }

      // -------------------------
      // FROM Warehouse
      // -------------------------
      const fromWS = await WarehouseStock.findOne({
        variantId,
        warehouseId: fromWarehouseId,
        merchantId,
        deletedAt: null
      }).session(session)

      if (!fromWS)
        return responseData('SOURCE_WAREHOUSE_ENTRY_NOT_FOUND', {}, req, false)

      if (fromWS.availableStock < qty) {
        return responseData(
          'INSUFFICIENT_STOCK',
          {
            available: fromWS.availableStock
          },
          req,
          false
        )
      }

      // Reduce actual stock
      fromWS.stock -= qty
      fromWS.outgoingStock += qty
      fromWS.lastUpdated = new Date()
      await fromWS.save({ session })

      // -------------------------
      // TO Warehouse
      // -------------------------
      let toWS = await WarehouseStock.findOne({
        variantId,
        warehouseId: toWarehouseId,
        merchantId,
        deletedAt: null
      }).session(session)

      if (!toWS) {
        toWS = await WarehouseStock.create(
          [
            {
              variantId,
              warehouseId: toWarehouseId,
              productId: variant.productId,
              merchantId,
              stock: qty,
              reservedStock: 0,
              allocatedStock: 0,
              incomingStock: 0,
              outgoingStock: 0
            }
          ],
          { session }
        )

        toWS = Array.isArray(toWS) ? toWS[0] : toWS
      } else {
        toWS.incomingStock += qty
        toWS.stock += qty
        toWS.lastUpdated = new Date()
        await toWS.save({ session })
      }

      // -------------------------
      // Update variant & product totals
      // -------------------------
      const totals = await WarehouseStock.aggregate([
        { $match: { variantId: new ObjectId(variantId), deletedAt: null } },
        {
          $group: {
            _id: '$variantId',
            totalStock: { $sum: '$stock' },
            totalReserved: { $sum: '$reservedStock' }
          }
        }
      ]).session(session)

      const variantTotals = totals[0] || { totalStock: 0, totalReserved: 0 }

      await Variant.updateOne(
        { _id: variantId },
        {
          $set: {
            stock: variantTotals.totalStock,
            reservedStock: variantTotals.totalReserved,
            lastUpdate: new Date()
          }
        }
      ).session(session)

      await _createStockLog(
        {
          variantId,
          productId: variant.productId,
          merchantId,
          type: 'warehouse_transfer',
          quantity: qty,
          previousStock: fromWS.stock + qty,
          newStock: fromWS.stock,
          source: 'admin',
          meta: { fromWarehouseId, toWarehouseId }
        },
        session
      )

      await session.commitTransaction()
      session.endSession()

      return responseData(
        'WAREHOUSE_TRANSFER_SUCCESS',
        {
          variantId,
          fromWarehouseId,
          toWarehouseId,
          qty
        },
        req,
        true
      )
    } catch (err) {
      await session.abortTransaction()
      session.endSession()
      console.error('adjustWarehouseStock error =>', err)
      return responseData('ERROR_OCCUR', {}, req, false)
    }
  }
}
