// services/admin/coupon.service.js
const mongoose = require('mongoose')
const Coupon = require('../../models/coupon.model')
const { responseData } = require('../../helpers/responseData')
const ObjectId = mongoose.Types.ObjectId

// Helper: validate object id
const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? ObjectId(id) : null)

async function _computeDiscount(coupon, orderPayload) {
  if (!coupon) return { ok: false, message: 'COUPON_NOT_FOUND' }
  const now = new Date()
  if (coupon.status !== 'active') return { ok: false, message: 'COUPON_INACTIVE' }
  if (coupon.startsAt && now < coupon.startsAt) return { ok: false, message: 'COUPON_NOT_STARTED' }
  if (coupon.endsAt && now > coupon.endsAt) return { ok: false, message: 'COUPON_EXPIRED' }

  const subTotal = Number(orderPayload.subTotal || 0)
  const shippingAmount = Number(orderPayload.shippingAmount || 0)
  const items = Array.isArray(orderPayload.items) ? orderPayload.items : []

  if (subTotal < (coupon.minOrderValue || 0)) {
    return { ok: false, message: 'MIN_ORDER_VALUE_NOT_MET', minOrderValue: coupon.minOrderValue }
  }

  // Check appliesTo scope
  let eligibleAmount = 0
  if (coupon.appliesTo === 'all') {
    eligibleAmount = subTotal
  } else if (coupon.appliesTo === 'merchant') {
    if (!orderPayload.merchantId) return { ok: false, message: 'COUPON_NOT_APPLICABLE' }
    if (!isValidId(coupon.merchantId) || coupon.merchantId.toString() !== orderPayload.merchantId.toString()) {
      return { ok: false, message: 'COUPON_NOT_APPLICABLE_TO_MERCHANT' }
    }
    eligibleAmount = subTotal
  } else if (coupon.appliesTo === 'products') {
    // sum price for items whose productId in coupon.productIds
    const productSet = new Set((coupon.productIds || []).map(String))
    eligibleAmount = items.reduce((acc, it) => {
      if (productSet.has(String(it.productId))) return acc + (Number(it.price || 0) * Number(it.qty || 1))
      return acc
    }, 0)
  } else if (coupon.appliesTo === 'categories') {
    const catSet = new Set((coupon.categoryIds || []).map(String))
    eligibleAmount = items.reduce((acc, it) => {
      // if frontend provided categoryId on item use it, else try it from DB (skip expensive lookup here)
      if (it.categoryId && catSet.has(String(it.categoryId))) return acc + (Number(it.price || 0) * Number(it.qty || 1))
      return acc
    }, 0)
  }

  if (eligibleAmount <= 0 && coupon.type !== 'free_shipping') {
    return { ok: false, message: 'NO_ELIGIBLE_ITEMS_FOR_COUPON' }
  }

  // compute discount
  let discount = 0
  if (coupon.type === 'fixed') {
    discount = Number(coupon.value || 0)
    if (discount > eligibleAmount) discount = eligibleAmount
  } else if (coupon.type === 'percentage') {
    discount = (Number(coupon.value || 0) / 100) * eligibleAmount
    if (coupon.maxDiscountAmount && discount > coupon.maxDiscountAmount) discount = Number(coupon.maxDiscountAmount)
  } else if (coupon.type === 'free_shipping') {
    discount = Math.min(shippingAmount, Number(coupon.value || shippingAmount || 0) || shippingAmount)
  }

  // final guard: do not exceed subtotal + shipping
  const maxPossible = subTotal + shippingAmount
  if (discount > maxPossible) discount = maxPossible

  return {
    ok: true,
    discount: Number(discount.toFixed(2)),
    breakdown: { eligibleAmount, type: coupon.type, code: coupon.code }
  }
}

/**
 * update counters after a successful coupon application
 * session optional
 */
async function _incrementUsage(couponId, userId = null, session = null) {
  const update = { $inc: { usedCount: 1 } }
  if (userId) {
    update.$push = { usedBy: { userId: toObjectId(userId), count: 1 } }
    // Note: we push user entry each time for audit; for per-user count checks we read usedBy filter in service
  }
  if (session) {
    await Coupon.updateOne({ _id: couponId }, update).session(session)
  } else {
    await Coupon.updateOne({ _id: couponId }, update)
  }
}

module.exports = {

  /**
   * Public API: validate and apply coupon on checkout (atomic)
   * - body: { code, userId, merchantId, items, subTotal, shippingAmount, total }
   * - returns discount, finalAmount, breakdown
   */
  validateAndApplyCoupon: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const payload = req.body || {}
      const { code, userId } = payload
      if (!code) return res.json(responseData('COUPON_CODE_REQUIRED', {}, req, false))

      // find coupon by code (case-insensitive)
      const coupon = await Coupon.findOne({ code: code.toString().trim().toUpperCase(), deletedAt: null })
      if (!coupon) return res.json(responseData('COUPON_NOT_FOUND', {}, req, false))

      // Check global usage limit
      if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
        return res.json(responseData('COUPON_USAGE_LIMIT_REACHED', {}, req, false))
      }
      // Check per-user limit
      if (coupon.perUserLimit !== null && userId) {
        const entry = (coupon.usedBy || []).find(u => u.userId && String(u.userId) === String(userId))
        if (entry && entry.count >= coupon.perUserLimit) {
          return res.json(responseData('COUPON_PER_USER_LIMIT_REACHED', {}, req, false))
        }
      }

      // Compute discount
      const computed = await _computeDiscount(coupon, payload)
      if (!computed.ok) return res.json(responseData(computed.message || 'COUPON_NOT_APPLICABLE', computed, req, false))

      // If everything ok, increment usage (transactionally)
      session.startTransaction()
      // increment usedCount and update usedBy counts properly
      const uUpdate = { $inc: { usedCount: 1 } }
      if (userId) {
        // upsert usedBy.userId count
        await Coupon.updateOne(
          { _id: coupon._id, 'usedBy.userId': toObjectId(userId) },
          { $inc: { 'usedBy.$.count': 1 } }
        ).session(session)

        // if not present, push
        const updated = await Coupon.findOne({ _id: coupon._id, 'usedBy.userId': toObjectId(userId) }).session(session)
        if (!updated) {
          await Coupon.updateOne({ _id: coupon._id }, { $push: { usedBy: { userId: toObjectId(userId), count: 1 } } }).session(session)
        }
      }
      // increment global counter
      await Coupon.updateOne({ _id: coupon._id }, { $inc: { usedCount: 1 } }).session(session)

      await session.commitTransaction()
      session.endSession()

      const finalAmount = Number((payload.total || payload.subTotal || 0) - computed.discount)
      const out = {
        code: coupon.code,
        discount: computed.discount,
        finalAmount: Number(finalAmount.toFixed(2)),
        breakdown: computed.breakdown
      }
      return res.json(responseData('COUPON_APPLIED', out, req, true))
    } catch (err) {
      try { await session.abortTransaction() } catch (e) {}
      session.endSession()
      console.error('validateAndApplyCoupon error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

getActiveCouponsForUser: async (req, res) => {
  try {
    const userId = req.user?._id
    const now = new Date()

    const coupons = await Coupon.aggregate([
      {
        $match: {
          deletedAt: null,
          status: 'active',
          $and: [
            { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
            { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] }
          ]
        }
      },

      // ✅ FILTER: Global Usage Limit
      {
        $addFields: {
          isGlobalLimitReached: {
            $cond: [
              { $eq: ['$usageLimit', null] },
              false,
              { $gte: ['$usedCount', '$usageLimit'] }
            ]
          }
        }
      },
      { $match: { isGlobalLimitReached: false } },

      // ✅ FILTER: Per User Limit
      {
        $addFields: {
          userUsage: {
            $first: {
              $filter: {
                input: '$usedBy',
                as: 'u',
                cond: { $eq: ['$$u.userId', toObjectId(userId)] }
              }
            }
          }
        }
      },
      {
        $addFields: {
          isUserLimitReached: {
            $cond: [
              { $eq: ['$perUserLimit', null] },
              false,
              {
                $gte: [
                  { $ifNull: ['$userUsage.count', 0] },
                  '$perUserLimit'
                ]
              }
            ]
          }
        }
      },
      { $match: { isUserLimitReached: false } },

      // ✅ FINAL RESPONSE SHAPE
      {
        $project: {
          code: 1,
          title: 1,
          description: 1,
          type: 1,
          value: 1,
          maxDiscountAmount: 1,
          minOrderValue: 1,
          startsAt: 1,
          endsAt: 1,
          appliesTo: 1,
          productIds: 1,
          categoryIds: 1,
          merchantId: 1,
          combinable: 1,
          createdAt: 1
        }
      },

      { $sort: { createdAt: -1 } }
    ])

    return res.json(
      responseData(
        'ACTIVE_COUPON_LIST',
        coupons,
        req,
        true
      )
    )

  } catch (error) {
    console.log('getActiveCouponsForUser error =>', error)
    return res.json(responseData('ERROR_OCCUR', {}, req, false))
  }
}

}
