const mongoose = require('mongoose')
const { isEmpty } = require('lodash')

const Product = require('../../models/product.model')
const Variant = require('../../models/variant.model')
const Cart = require('../../models/cart.model')
const Order = require('../../models/order.model')
const Coupon = require('../../models/coupon.model')
const Address = require('../../models/address.model')
const WarehouseStock = require('../../models/warehouseStock.model')
const StockLog = require('../../models/stockLog.model')

const socketEmitter = require('../../sockets/socket.emitter')

const { responseData } = require('../../helpers/responseData')

const ObjectId = mongoose.Types.ObjectId
const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? new ObjectId(id) : null)

/* -------------------------
   Coupon helpers (copied/adapted from your earlier functions)
   We keep them local so this file is self-contained.
   ------------------------- */
async function computeDiscountFromCoupon(coupon, payload, userId) {
  if (!coupon) return { ok: false, message: 'COUPON_NOT_FOUND' }

  const now = new Date()
  if (coupon.status !== 'active')
    return { ok: false, message: 'COUPON_INACTIVE' }
  if (coupon.startsAt && now < coupon.startsAt)
    return { ok: false, message: 'COUPON_NOT_STARTED' }
  if (coupon.endsAt && now > coupon.endsAt)
    return { ok: false, message: 'COUPON_EXPIRED' }

  const subTotal = Number(payload.subTotal || 0)
  const shippingAmount = Number(payload.shippingAmount || 0)
  const items = Array.isArray(payload.items) ? payload.items : []

  if (subTotal < (coupon.minOrderValue || 0)) {
    return {
      ok: false,
      message: 'MIN_ORDER_VALUE_NOT_MET',
      minOrderValue: coupon.minOrderValue || 0
    }
  }

  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    return { ok: false, message: 'COUPON_USAGE_LIMIT_REACHED' }
  }

  if (
    coupon.perUserLimit !== null &&
    coupon.perUserLimit !== undefined &&
    userId
  ) {
    const entry = (coupon.usedBy || []).find(
      (u) => u.userId && String(u.userId) === String(userId)
    )
    if (entry && entry.count >= coupon.perUserLimit) {
      return { ok: false, message: 'COUPON_PER_USER_LIMIT_REACHED' }
    }
  }

  // Determine eligibleAmount based on scope
  let eligibleAmount = 0
  if (coupon.appliesTo === 'all') eligibleAmount = subTotal
  else if (coupon.appliesTo === 'merchant') {
    if (!payload.merchantId)
      return { ok: false, message: 'COUPON_NOT_APPLICABLE' }
    if (
      !coupon.merchantId ||
      String(coupon.merchantId) !== String(payload.merchantId)
    ) {
      return { ok: false, message: 'COUPON_NOT_APPLICABLE_TO_MERCHANT' }
    }
    eligibleAmount = subTotal
  } else if (coupon.appliesTo === 'products') {
    const set = new Set((coupon.productIds || []).map(String))
    eligibleAmount = items.reduce((acc, it) => {
      if (it.productId && set.has(String(it.productId))) {
        const ln = Number(it.price || 0) * Number(it.quantity || 1)
        return acc + ln
      }
      return acc
    }, 0)
  } else if (coupon.appliesTo === 'categories') {
    const set = new Set((coupon.categoryIds || []).map(String))
    eligibleAmount = items.reduce((acc, it) => {
      if (it.categoryId && set.has(String(it.categoryId))) {
        const ln = Number(it.price || 0) * Number(it.quantity || 1)
        return acc + ln
      }
      return acc
    }, 0)
  }

  if (eligibleAmount <= 0 && coupon.type !== 'free_shipping') {
    return { ok: false, message: 'NO_ELIGIBLE_ITEMS_FOR_COUPON' }
  }

  let discount = 0
  if (coupon.type === 'fixed') {
    discount = Number(coupon.value || 0)
    if (discount > eligibleAmount) discount = eligibleAmount
  } else if (coupon.type === 'percentage') {
    const perc = Number(coupon.value || 0)
    discount = (perc / 100) * eligibleAmount
    if (
      coupon.maxDiscountAmount !== null &&
      coupon.maxDiscountAmount !== undefined &&
      discount > Number(coupon.maxDiscountAmount)
    ) {
      discount = Number(coupon.maxDiscountAmount)
    }
  } else if (coupon.type === 'free_shipping') {
    const cap = Number(
      coupon.value !== undefined && coupon.value !== null
        ? coupon.value
        : shippingAmount
    )
    discount = Math.min(shippingAmount, cap)
  }

  const maxPossible = subTotal + shippingAmount
  if (discount > maxPossible) discount = maxPossible

  return {
    ok: true,
    discount: Number(discount.toFixed(2)),
    breakdown: {
      eligibleAmount,
      type: coupon.type,
      code: coupon.code,
      appliesTo: coupon.appliesTo
    }
  }
}

async function incrementCouponUsage(couponId, userId, session) {
  if (!couponId) return
  const couponFilter = { _id: couponId }

  if (!userId) {
    await Coupon.updateOne(couponFilter, { $inc: { usedCount: 1 } }).session(
      session
    )
    return
  }

  const userObjId = toObjectId(userId)
  const res = await Coupon.updateOne(
    { _id: couponId, 'usedBy.userId': userObjId },
    { $inc: { usedCount: 1, 'usedBy.$.count': 1 } }
  ).session(session)

  if (res.matchedCount && res.matchedCount > 0) return

  await Coupon.updateOne(couponFilter, {
    $inc: { usedCount: 1 },
    $push: { usedBy: { userId: userObjId, count: 1 } }
  }).session(session)
}

async function findWarehouseStockForItem({ product, variant, warehouseId }) {
  // product: product document
  // variant: variant document (may be null)
  const q = { warehouseId: toObjectId(warehouseId), deletedAt: null }
  if (product && product.type === 'simple') {
    q.productId = toObjectId(product._id)
  } else {
    // variable product => variant is required (variant._id)
    if (!variant || !variant._id) return null
    q.variantId = toObjectId(variant._id)
  }

  // also ensure merchant matches
  if (product && product.merchantId)
    q.merchantId = toObjectId(product.merchantId)

  return WarehouseStock.findOne(q).lean()
}

async function resolveWarehouseForMerchant({ merchantId, items }) {
  let eligibleWarehouses = null

  for (const it of items) {
    const q = {
      merchantId: toObjectId(merchantId),
      deletedAt: null
    }

    if (it.product.type === 'simple') {
      q.productId = toObjectId(it.product._id)
    } else {
      q.variantId = toObjectId(it.variant._id)
    }

    const stocks = await WarehouseStock.find(q).lean()
    if (!stocks.length) return null

    const validForItem = new Set()

    for (const s of stocks) {
      const available =
        (s.stock || 0) -
        (s.reservedStock || 0) -
        (s.allocatedStock || 0) -
        (s.outgoingStock || 0)

      if (available >= it.qty) {
        validForItem.add(String(s.warehouseId))
      }
    }

    if (validForItem.size === 0) return null

    // INTERSECTION: warehouse must satisfy ALL items
    if (eligibleWarehouses === null) {
      eligibleWarehouses = validForItem
    } else {
      eligibleWarehouses = new Set(
        [...eligibleWarehouses].filter((w) => validForItem.has(w))
      )
    }

    if (eligibleWarehouses.size === 0) return null
  }

  // pick any (or apply scoring if needed)
  return eligibleWarehouses.values().next().value
}

module.exports = {
  createCheckoutOrder: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const userId = req.user?._id
      if (!userId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      // Accept couponCode and shippingAmount from request-level; items are from user's cart
      const {
        addressId,
        couponCode,
        shippingAmount: reqShippingAmount = 0
      } = req.body || {}

      // Basic validation
      if (!addressId || !isValidId(addressId)) {
        return res.json(responseData('ADDRESS_ID_REQUIRED', {}, req, false))
      }

      // Fetch & validate address
      const address = await Address.findOne({
        _id: addressId,
        userId: userId,
        deletedAt: null
      }).lean()
      if (!address)
        return res.json(responseData('ADDRESS_NOT_FOUND', {}, req, false))

      // Fetch cart
      // Fetch cart
      const cart = await Cart.findOne({ userId }).lean()
      if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) {
        return res.json(responseData('CART_EMPTY', {}, req, false))
      }

      // Required client-side checkout items
      const clientItems = req.body.items
      if (!Array.isArray(clientItems) || clientItems.length === 0) {
        return res.json(responseData('CHECKOUT_ITEMS_REQUIRED', {}, req, false))
      }

      // Validate client-side items only (warehouseId comes ONLY from client)
      for (const ci of clientItems) {
        if (!ci.productId || !isValidId(ci.productId)) {
          return res.json(
            responseData(
              'INVALID_PRODUCT_ID',
              { productId: ci.productId },
              req,
              false
            )
          )
        }

        const qty = Number(ci.quantity || 0)
        if (!Number.isInteger(qty) || qty <= 0) {
          return res.json(
            responseData(
              'INVALID_QUANTITY',
              { productId: ci.productId },
              req,
              false
            )
          )
        }
      }

      const mergedItems = [] // final items we will process

      for (const ci of clientItems) {
        // find matching cart item (match product + variant if provided)
        const cartItem = cart.items.find(
          (c) =>
            String(c.productId) === String(ci.productId) &&
            String(c.variantId || '') === String(ci.variantId || '')
        )

        if (!cartItem) {
          // return immediately from parent function (prevents "headers already sent")
          return res.json(
            responseData(
              'ITEM_NOT_FOUND_IN_CART',
              { productId: ci.productId, variantId: ci.variantId || null },
              req,
              false
            )
          )
        }

        // Build normalized merged item
        mergedItems.push({
          productId: String(ci.productId),
          variantId: ci.variantId ? String(ci.variantId) : null,
          // warehouseId: String(ci.warehouseId),
          quantity: Number(ci.quantity || 0),
          // prefer cart snapshot price; fallback to client price (if trusted), else 0
          price:
            typeof cartItem.price !== 'undefined'
              ? Number(cartItem.price)
              : ci.price
              ? Number(ci.price)
              : 0
        })
      }

      // ----- BULK FETCH PRODUCTS & VARIANTS USING mergedItems (NOT cartItems) -----
      // Unique product ids
      const productIds = [
        ...new Set(mergedItems.map((i) => String(i.productId)).filter(Boolean))
      ].map((id) => toObjectId(id))

      const products = productIds.length
        ? await Product.find({ _id: { $in: productIds } }).lean()
        : []

      const productMap = {}
      products.forEach((p) => {
        productMap[String(p._id)] = p
      })

      // Collect unique variant ids (only those present in mergedItems)
      const variantIds = [
        ...new Set(
          mergedItems
            .map((i) => i.variantId)
            .filter(Boolean)
            .map(String)
        )
      ].map((id) => toObjectId(id))

      const variants = variantIds.length
        ? await Variant.find({ _id: { $in: variantIds } }).lean()
        : []

      const variantMap = {}
      variants.forEach((v) => {
        variantMap[String(v._id)] = v
      })

      // Prepare grouping by merchant
      const merchantGroups = {} // merchantId -> { items: [], subTotal, shippingAmount, couponCode? }
      // We'll also keep a flat items array with resolved fields for easy reservation later
      const preparedItems = [] // { cartIndex, product, variant, qty, price, warehouseId, merchantId, productSnapshot... }

      // Validate each cart item (product existence, status, variant rules, price)
      for (let idx = 0; idx < mergedItems.length; idx++) {
        const it = mergedItems[idx]

        const prod = productMap[String(it.productId)]
        if (!prod) {
          return res.json(
            responseData(
              'PRODUCT_NOT_FOUND_IN_CART',
              { productId: it.productId },
              req,
              false
            )
          )
        }
        if (prod.deletedAt) {
          return res.json(
            responseData(
              'PRODUCT_ALREADY_DELETED',
              { productId: prod._id },
              req,
              false
            )
          )
        }
        if (prod.status && prod.status !== 'active') {
          return res.json(
            responseData(
              'PRODUCT_INACTIVE',
              { productId: prod._id },
              req,
              false
            )
          )
        }

        const qty = Number(it.quantity || 1)
        if (qty <= 0) {
          return res.json(
            responseData(
              'INVALID_QUANTITY',
              { productId: prod._id },
              req,
              false
            )
          )
        }

        let variant = null
        if (prod.type === 'variable') {
          // variant is required for variable products
          if (!it.variantId || !isValidId(it.variantId)) {
            return res.json(
              responseData(
                'VARIANT_REQUIRED_FOR_STOCK',
                { productId: prod._id },
                req,
                false
              )
            )
          }
          variant = variantMap[String(it.variantId)]
          if (!variant || variant.deletedAt) {
            return res.json(
              responseData(
                'VARIANT_NOT_FOUND',
                { variantId: it.variantId },
                req,
                false
              )
            )
          }
          // ensure variant belongs to product
          if (String(variant.productId) !== String(prod._id)) {
            return res.json(
              responseData(
                'VARIANT_PRODUCT_MISMATCH',
                { variantId: variant._id },
                req,
                false
              )
            )
          }
        } else {
          // simple product - variantId should be null/undefined
          if (it.variantId) {
            // we tolerate a variant passed accidentally, but we ignore it and require simple product handling
            variant = null
          }
        }

        // Price determination: prefer item.price (cart snapshot) -> variant.price -> product.price
        const price = Number(
          it.price ?? (variant ? variant.price : prod.price) ?? 0
        )
        if (isNaN(price) || price < 0) {
          return res.json(
            responseData(
              'INVALID_PRICE_IN_CART',
              { productId: prod._id },
              req,
              false
            )
          )
        }

        const merchantId = prod.merchantId ? String(prod.merchantId) : null
        const prepared = {
          cartIndex: idx,
          product: prod,
          variant,
          qty,
          price,
          // warehouseId: String(warehouseId),
          // warehouseId: String(merchantGroups[mKey].warehouseId),
          warehouseId: null,
          merchantId
        }

        preparedItems.push(prepared)

        const mKey = merchantId || 'platform' // fallback platform merchant
        if (!merchantGroups[mKey]) {
          merchantGroups[mKey] = {
            items: [],
            subTotal: 0,
            shippingAmount: 0,
            couponCode: null
          }
        }
        merchantGroups[mKey].items.push(prepared)
        merchantGroups[mKey].subTotal += price * qty
      }

      for (const mKey of Object.keys(merchantGroups)) {
        const group = merchantGroups[mKey]

        for (const it of group.items) {
          const resolvedWarehouseId = await resolveWarehouseForMerchant({
            merchantId: mKey === 'platform' ? null : mKey,
            items: [it] // 🔥 SINGLE ITEM
          })

          if (!resolvedWarehouseId) {
            return res.json(
              responseData(
                'WAREHOUSE_NOT_AVAILABLE',
                { merchantId: mKey, productId: it.product._id },
                req,
                false
              )
            )
          }

          it.warehouseId = String(resolvedWarehouseId)
        }
      }

      // If couponCode provided, validate per merchant (coupon might apply to merchant or global)
      const couponCodeNormalized =
        couponCode && couponCode.toString().trim()
          ? couponCode.toString().trim().toUpperCase()
          : null
      const couponDoc = couponCodeNormalized
        ? await Coupon.findOne({
            code: couponCodeNormalized,
            deletedAt: null,
            status: { $ne: 'deleted' }
          }).lean()
        : null

      // We will compute discounts per merchant using computeDiscountFromCoupon
      const merchantDiscounts = {} // merchantKey -> { discountAmount, breakdown }

      // ✅ DEFAULT VALUES (NO COUPON CASE)
      for (const mKey of Object.keys(merchantGroups)) {
        const group = merchantGroups[mKey]
        group.discountAmount = 0
        group.finalAmount = Number(group.subTotal.toFixed(2))
      }

      if (couponDoc) {
        for (const mKey of Object.keys(merchantGroups)) {
          const group = merchantGroups[mKey]
          // build items payload shape required by computeDiscountFromCoupon
          const itemsPayload = group.items.map((it) => ({
            productId: it.product._id,
            categoryId: it.product.categoryId,
            price: it.price,
            quantity: it.qty
          }))
          const discountResult = await computeDiscountFromCoupon(
            couponDoc,
            {
              subTotal: group.subTotal,
              shippingAmount: 0, // per-merchant shipping handled later
              items: itemsPayload,
              merchantId: mKey === 'platform' ? null : mKey
            },
            userId
          )

          console.log('DISCOUNT_RESULT__', discountResult)

          if (!discountResult.ok) {
            // if coupon not applicable to this merchant group, set zero discount (do not fail whole checkout)
            merchantDiscounts[mKey] = {
              discountAmount: 0,
              breakdown: null,
              applicable: false,
              reason: discountResult.message
            }
          } else {
            merchantDiscounts[mKey] = {
              discountAmount: discountResult.discount,
              breakdown: discountResult.breakdown,
              applicable: true
            }
            // assign coupon for this merchant group
            merchantGroups[mKey].couponCode = couponDoc.code
            merchantGroups[mKey].couponId = couponDoc._id
          }
        }

        // ✅ APPLY COUPON DISCOUNT TO MERCHANT GROUP TOTALS
        for (const mKey of Object.keys(merchantGroups)) {
          const group = merchantGroups[mKey]
          const discount = merchantDiscounts[mKey]?.discountAmount || 0

          group.discountAmount = Number(discount.toFixed(2))
          group.finalAmount = Math.max(
            0,
            Number((group.subTotal - group.discountAmount).toFixed(2))
          )
        }
      }

      const totalSub = Object.values(merchantGroups).reduce(
        (s, g) => s + g.subTotal,
        0
      )
      const totalShipping =
        Number(reqShippingAmount) > 0 ? Number(reqShippingAmount) : 0
      for (const mKey of Object.keys(merchantGroups)) {
        const g = merchantGroups[mKey]
        // proportional split (if totalSub=0, give zero)
        g.shippingAmount =
          totalSub > 0
            ? Number(((g.subTotal / totalSub) * totalShipping).toFixed(2))
            : 0
      }

      for (const it of preparedItems) {
        const product = it.product
        const variant = it.variant
        const warehouseId = it.warehouseId
        let stockRecord = null

        stockRecord = await findWarehouseStockForItem({
          product,
          variant,
          warehouseId
        })

        if (!stockRecord) {
          return res.json(
            responseData(
              'WAREHOUSE_STOCK_NOT_FOUND',
              {
                productId: product._id,
                variantId: variant ? variant._id : null,
                warehouseId
              },
              req,
              false
            )
          )
        }

        if (!stockRecord) {
          return res.json(
            responseData(
              'WAREHOUSE_STOCK_NOT_FOUND',
              {
                productId: product._id,
                variantId: variant ? variant._id : null,
                warehouseId
              },
              req,
              false
            )
          )
        }

        // ensure availableStock virtual exists — if not, compute
        const available =
          typeof stockRecord.availableStock === 'number'
            ? stockRecord.availableStock
            : Math.max(
                0,
                (stockRecord.stock || 0) -
                  (stockRecord.reservedStock || 0) -
                  (stockRecord.allocatedStock || 0) -
                  (stockRecord.outgoingStock || 0)
              )

        if (available < it.qty) {
          return res.json(
            responseData(
              'INSUFFICIENT_STOCK',
              {
                productId: product._id,
                variantId: variant ? variant._id : null,
                available
              },
              req,
              false
            )
          )
        }
      }

      // ----------- All pre-checks passed. Start transaction for reservation and order creation -----------
      session.startTransaction()

      try {
        // We'll create sub-orders per merchant; then a parent order referencing them.
        const createdSubOrders = []

        // Reserve stock & build sub-orders
        for (const mKey of Object.keys(merchantGroups)) {
          const group = merchantGroups[mKey]
          const merchantIdObj = mKey === 'platform' ? null : toObjectId(mKey)

          // Reserve stock for each item in this group
          for (const it of group.items) {
            const product = it.product
            const variant = it.variant
            const warehouseId = toObjectId(it.warehouseId)
            // find stock doc inside transaction (for update)
            const q = {
              warehouseId,
              deletedAt: null,
              merchantId: toObjectId(product.merchantId)
            }
            if (product.type === 'simple') q.productId = toObjectId(product._id)
            else q.variantId = toObjectId(variant._id)

            const stockDoc = await WarehouseStock.findOne(q).session(session)
            if (!stockDoc) {
              await session.abortTransaction()
              return res.json(
                responseData(
                  'WAREHOUSE_STOCK_NOT_FOUND',
                  {
                    productId: product._id,
                    variantId: variant ? variant._id : null,
                    warehouseId
                  },
                  req,
                  false
                )
              )
            }

            // compute available using document fields
            const availableStock = Math.max(
              0,
              (stockDoc.stock || 0) -
                (stockDoc.reservedStock || 0) -
                (stockDoc.allocatedStock || 0) -
                (stockDoc.outgoingStock || 0)
            )
            if (availableStock < it.qty) {
              await session.abortTransaction()
              return res.json(
                responseData(
                  'INSUFFICIENT_STOCK',
                  {
                    productId: product._id,
                    variantId: variant ? variant._id : null,
                    available: availableStock
                  },
                  req,
                  false
                )
              )
            }

            // Reserve: increment reservedStock (do NOT decrement stock here to keep source of truth)
            stockDoc.reservedStock = (stockDoc.reservedStock || 0) + it.qty
            stockDoc.lastUpdated = new Date()
            await stockDoc.save({ session })

            await StockLog.create(
              [
                {
                  productId: product.type === 'simple' ? product._id : null,
                  variantId: product.type === 'variable' ? variant._id : null,
                  merchantId: product.merchantId,
                  type: 'reserve',
                  quantity: it.qty,
                  previousStock: stockDoc.stock,
                  newStock: stockDoc.stock, // unchanged
                  source: 'checkout',
                  referenceId: createdSubOrders.length
                    ? createdSubOrders[createdSubOrders.length - 1]._id
                    : null,
                  meta: {
                    warehouseId: it.warehouseId,
                    reservedStockAfter: stockDoc.reservedStock
                  }
                }
              ],
              { session }
            )
          }

          // Build sub-order payload for this merchant
          const itemsSnapshot = group.items.map((it) => ({
            productId: toObjectId(it.product._id),
            variantId: it.variant ? toObjectId(it.variant._id) : null,
            merchantId: it.product.merchantId
              ? toObjectId(it.product.merchantId)
              : null,
            productName: it.product.name || it.product.title || '',
            sku: it.product.sellerSKU || '',
            image: it.product.images?.[0] || null,
            categoryId: it.product.categoryId || null,
            attributes: it.variant ? it.variant.attributes || [] : [],
            quantity: it.qty,
            price: it.price,
            lineTotal: Number((it.price * it.qty).toFixed(2)),
            warehouseId: toObjectId(it.warehouseId)
          }))

          const subSubtotal = Number(
            group.items.reduce((s, it) => s + it.price * it.qty, 0).toFixed(2)
          )
          const subShipping = Number(group.shippingAmount || 0)
          // const subDiscount = merchantDiscounts[mKey]
          //   ? Number(merchantDiscounts[mKey].discountAmount || 0)
          //   : 0
          const discountMeta = merchantDiscounts[mKey]

          const subDiscount =
            discountMeta && discountMeta.applicable === true
              ? Number(discountMeta.discountAmount || 0)
              : 0
          const subTotalAfterDiscount = Math.max(
            0,
            Number((subSubtotal + subShipping - subDiscount).toFixed(2))
          )

          if (subDiscount > subSubtotal) {
            throw new Error('INVALID_COUPON_DISCOUNT')
          }

          console.log('🧮 CHECKOUT CALCULATION', {
            merchantId: merchantIdObj?.toString(),
            subSubtotal,
            subShipping,
            subDiscount,
            subTotalAfterDiscount
          })

          const subOrderPayload = {
            userId: toObjectId(userId),
            merchantId: merchantIdObj,
            items: itemsSnapshot,
            shippingAddress: {
              fullName: address.fullName,
              email: address.email || '',
              phone: address.phone,

              line1: address.line1,
              line2: address.line2 || '',
              landmark: address.landmark || '',

              city: address.city,
              state: address.state,
              country: address.country || 'India',

              postalCode: address.postalCode || address.pinCode || '',

              addressId: toObjectId(address._id)
            },

            subTotal: subSubtotal,
            shippingAmount: subShipping,
            // discountAmount: subDiscount,
            discountAmount: group.discountAmount || 0,
            totalAmount: subSubtotal + subShipping,
            // finalAmount: subTotalAfterDiscount,
            // finalAmount: Math.max(0, subSubtotal + subShipping - subDiscount),
            finalAmount: group.finalAmount,
            // couponBreakdown: discountMeta?.breakdown || null,
            couponBreakdown: merchantDiscounts[mKey]?.breakdown || null,
            // couponId: group.couponId ? toObjectId(group.couponId) : null,
            couponId: couponDoc ? couponDoc._id : null,
            // couponCode: group.couponCode || null,
            couponCode: couponCodeNormalized,
            paymentMethod: req.body.paymentMethod || 'COD',
            paymentStatus: 'pending',
            shippingMethod: req.body.shippingMethod || 'standard',
            shippingStatus: 'pending',
            status: 'created',
            meta: { createdAt: new Date() }
          }

          console.log('📦 SUBORDER PAYLOAD BEFORE SAVE', {
            subTotal: subSubtotal,
            shippingAmount: subShipping,
            discountAmount: subDiscount,
            totalAmount: subSubtotal + subShipping,
            finalAmount: subTotalAfterDiscount
          })

          // create sub-order
          const created = await Order.create([subOrderPayload], { session })
          const createdSub = Array.isArray(created) ? created[0] : created
          createdSubOrders.push(createdSub)
        }

        // If coupon applied (global couponDoc), increment usage for coupon once per applicable merchant group
        if (couponDoc) {
          for (const mKey of Object.keys(merchantGroups)) {
            const g = merchantGroups[mKey]
            if (g.couponId) {
              // increment usage for that coupon (atomic)
              await incrementCouponUsage(g.couponId, userId, session)
            }
          }
        }

        let parentDiscount = 0
        let parentFinalAmount = 0

        for (const mKey of Object.keys(merchantGroups)) {
          parentDiscount += merchantGroups[mKey].discountAmount || 0
          parentFinalAmount += merchantGroups[mKey].finalAmount || 0
        }

        // Create parent order referencing suborders
        const parentPayload = {
          orderType: 'suborder',
          parentOrderId: null,

          userId: toObjectId(userId),
          merchantId: null,
          items: preparedItems.map((it) => ({
            productId: toObjectId(it.product._id),
            variantId: it.variant ? toObjectId(it.variant._id) : null,
            merchantId: it.product.merchantId
              ? toObjectId(it.product.merchantId)
              : null,
            productName: it.product.name || it.product.title || '',
            sku: it.product.sellerSKU || '',
            image: it.product.images?.[0] || null,
            categoryId: it.product.categoryId || null,
            attributes: it.variant ? it.variant.attributes || [] : [],
            quantity: it.qty,
            price: it.price,
            lineTotal: Number((it.price * it.qty).toFixed(2)),
            warehouseId: toObjectId(it.warehouseId)
          })),

          subOrders: createdSubOrders.map((s) => toObjectId(s._id)),
          shippingAddress: {
            fullName: req.user?.name || 'Customer',
            email: req.user?.email || '',
            phone: req.user?.mobile || '',
            line1: address.line1,
            line2: address.line2 || '',
            landmark: address.landmark || '',
            city: address.city,
            state: address.state,
            country: address.country || 'India',
            postalCode: address.postalCode || address.pinCode || '',
            addressId: toObjectId(address._id)
          },
          subTotal: Number(
            Object.keys(merchantGroups)
              .reduce((sum, key) => sum + merchantGroups[key].subTotal, 0)
              .toFixed(2)
          ),

          shippingAmount: Number(
            Object.keys(merchantGroups)
              .reduce((sum, key) => sum + merchantGroups[key].shippingAmount, 0)
              .toFixed(2)
          ),

          // discountAmount: Number(
          //   Object.keys(merchantGroups)
          //     .reduce(
          //       (sum, key) =>
          //         sum +
          //         (merchantDiscounts[key]?.discountAmount
          //           ? Number(merchantDiscounts[key].discountAmount)
          //           : 0),
          //       0
          //     )
          //     .toFixed(2)
          // ),

          discountAmount: Number(parentDiscount.toFixed(2)),

          totalAmount: Number(
            (
              Object.keys(merchantGroups).reduce(
                (sum, key) => sum + merchantGroups[key].subTotal,
                0
              ) + totalShipping
            ).toFixed(2)
          ),

          // finalAmount: Number(
          //   Object.keys(merchantGroups)
          //     .reduce((sum, key) => {
          //       const g = merchantGroups[key]
          //       const d = merchantDiscounts[key]?.discountAmount || 0
          //       return sum + (g.subTotal + g.shippingAmount - d)
          //     }, 0)
          //     .toFixed(2)
          // ),

          finalAmount: Number(parentFinalAmount.toFixed(2)),
          couponId: couponDoc ? couponDoc._id : null,
          couponCode: couponCodeNormalized,
          couponBreakdown: couponDoc ? merchantDiscounts : null,

          paymentMethod: req.body.paymentMethod || 'COD',
          paymentStatus: 'pending',
          shippingMethod: req.body.shippingMethod || 'standard',
          shippingStatus: 'pending',
          status: 'created',
          meta: {
            subOrdersCount: createdSubOrders.length,
            createdAt: new Date()
          }
        }

        const createdParent = await Order.create([parentPayload], { session })
        const parentOrder = Array.isArray(createdParent)
          ? createdParent[0]
          : createdParent

        try {
          await socketEmitter.emitToUser({
            userId: req.user._id,
            event: 'USER_ORDER_CREATED',
            title: 'Order placed successfully',
            description: `Your order ${parentOrder.orderNumber} has been placed`,
            payload: {
              orderId: parentOrder._id,
              orderNumber: parentOrder.orderNumber,
              subOrderIds: createdSubOrders.map((s) => s._id)
            }
          })
        } catch (e) {
          console.error('Socket emit failed (USER_ORDER_CREATED):', e.message)
        }

        await Order.updateMany(
          { _id: { $in: createdSubOrders.map((s) => s._id) } },
          {
            $set: {
              parentOrderId: parentOrder._id,
              orderType: 'suborder'
            }
          }
        ).session(session)

        await Order.updateOne(
          { _id: parentOrder._id },
          { $set: { orderType: 'parent' } }
        ).session(session)

        // Clear user's cart
        await Cart.updateOne(
          { userId: toObjectId(userId) },
          { $set: { items: [], subTotal: 0 } }
        ).session(session)

        // Commit transaction
        await session.commitTransaction()
        session.endSession()

        // Return created parent + suborders ids
        return res.json(
          responseData(
            'ORDER_CREATED',
            {
              parentOrderId: parentOrder._id,
              subOrderIds: createdSubOrders.map((s) => s._id)
            },
            req,
            true
          )
        )
      } catch (txErr) {
        try {
          await session.abortTransaction()
        } catch (e) {}
        session.endSession()
        console.error('Checkout transaction error =>', txErr)
        return res.json(responseData('ERROR_OCCUR', {}, req, false))
      }
    } catch (err) {
      console.error('Checkout pre-check error =>', err)
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
