// services/admin/coupon.service.js
const mongoose = require('mongoose')
const Coupon = require('../../models/coupon.model')
const Product = require('../../models/product.model')
const Category = require('../../models/category.model')
const { responseData } = require('../../helpers/responseData')
const { handleListRequest } = require('../../helpers/helper')
const ObjectId = mongoose.Types.ObjectId

// Helper: validate object id
const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? ObjectId(id) : null)

/**
 * Compute discount for an order given coupon and orderPayload
 * orderPayload:
 *  {
 *    userId,
 *    merchantId, // optional - for merchant-scoped coupons
 *    items: [{ productId, variantId, price, qty, categoryId? }],
 *    shippingAmount: number,
 *    subTotal: number, // sum price*qty
 *    total: number // subtotal + shipping - existing discounts
 *  }
 *
 * Returns { ok: bool, discount: number, breakdown: {}, message: '' }
 */
async function _computeDiscount(coupon, orderPayload) {
  if (!coupon) return { ok: false, message: 'COUPON_NOT_FOUND' }
  const now = new Date()
  if (coupon.status !== 'active')
    return { ok: false, message: 'COUPON_INACTIVE' }
  if (coupon.startsAt && now < coupon.startsAt)
    return { ok: false, message: 'COUPON_NOT_STARTED' }
  if (coupon.endsAt && now > coupon.endsAt)
    return { ok: false, message: 'COUPON_EXPIRED' }

  const subTotal = Number(orderPayload.subTotal || 0)
  const shippingAmount = Number(orderPayload.shippingAmount || 0)
  const items = Array.isArray(orderPayload.items) ? orderPayload.items : []

  if (subTotal < (coupon.minOrderValue || 0)) {
    return {
      ok: false,
      message: 'MIN_ORDER_VALUE_NOT_MET',
      minOrderValue: coupon.minOrderValue
    }
  }

  // Check appliesTo scope
  let eligibleAmount = 0
  if (coupon.appliesTo === 'all') {
    eligibleAmount = subTotal
  } else if (coupon.appliesTo === 'merchant') {
    if (!orderPayload.merchantId)
      return { ok: false, message: 'COUPON_NOT_APPLICABLE' }
    if (
      !isValidId(coupon.merchantId) ||
      coupon.merchantId.toString() !== orderPayload.merchantId.toString()
    ) {
      return { ok: false, message: 'COUPON_NOT_APPLICABLE_TO_MERCHANT' }
    }
    eligibleAmount = subTotal
  } else if (coupon.appliesTo === 'products') {
    // sum price for items whose productId in coupon.productIds
    const productSet = new Set((coupon.productIds || []).map(String))
    eligibleAmount = items.reduce((acc, it) => {
      if (productSet.has(String(it.productId)))
        return acc + Number(it.price || 0) * Number(it.qty || 1)
      return acc
    }, 0)
  } else if (coupon.appliesTo === 'categories') {
    const catSet = new Set((coupon.categoryIds || []).map(String))
    eligibleAmount = items.reduce((acc, it) => {
      // if frontend provided categoryId on item use it, else try it from DB (skip expensive lookup here)
      if (it.categoryId && catSet.has(String(it.categoryId)))
        return acc + Number(it.price || 0) * Number(it.qty || 1)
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
    if (coupon.maxDiscountAmount && discount > coupon.maxDiscountAmount)
      discount = Number(coupon.maxDiscountAmount)
  } else if (coupon.type === 'free_shipping') {
    discount = Math.min(
      shippingAmount,
      Number(coupon.value || shippingAmount || 0) || shippingAmount
    )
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
  // Admin: create coupon
  createCoupon: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const payload = req.body || {}
      // sanitize & basic checks
      if (!payload.code || !payload.type)
        return res.json(
          responseData('COUPON_CODE_OR_TYPE_REQUIRED', {}, req, false)
        )
      const code = payload.code.toString().trim().toUpperCase()

      // Prevent accidental collisions (deleted codes can be reused if desired, but we block by default)
      const exists = await Coupon.findOne({ code })
      if (exists)
        return res.json(
          responseData('COUPON_CODE_ALREADY_EXISTS', {}, req, false)
        )

      const doc = {
        code,
        title: payload.title || '',
        description: payload.description || '',
        type: payload.type,
        value: Number(payload.value || 0),
        maxDiscountAmount: payload.maxDiscountAmount || null,
        minOrderValue: payload.minOrderValue || 0,
        startsAt: payload.startsAt ? new Date(payload.startsAt) : new Date(),
        endsAt: payload.endsAt ? new Date(payload.endsAt) : null,
        appliesTo: payload.appliesTo || 'all',
        productIds: Array.isArray(payload.productIds)
          ? payload.productIds.map(toObjectId)
          : [],
        categoryIds: Array.isArray(payload.categoryIds)
          ? payload.categoryIds.map(toObjectId)
          : [],
        merchantId: payload.merchantId ? toObjectId(payload.merchantId) : null,
        usageLimit: payload.usageLimit || null,
        perUserLimit: payload.perUserLimit || null,
        combinable:
          payload.combinable !== undefined ? !!payload.combinable : true,
        status: payload.status || 'active',
        createdBy: toObjectId(adminId),
        meta: payload.meta || {}
      }

      session.startTransaction()
      const coupon = await Coupon.create([doc], { session })
      await session.commitTransaction()
      session.endSession()
      return res.json(
        responseData(
          'COUPON_CREATED',
          coupon && coupon[0] ? coupon[0] : {},
          req,
          true
        )
      )
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('createCoupon error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  // Admin: update coupon
  updateCoupon: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))

      const { id } = req.params
      if (!isValidId(id))
        return res.json(responseData('INVALID_COUPON_ID', {}, req, false))

      const payload = req.body || {}
      const coupon = await Coupon.findById(id)
      if (!coupon || coupon.deletedAt)
        return res.json(responseData('COUPON_NOT_FOUND', {}, req, false))

      // If code changing ensure uniqueness
      if (
        payload.code &&
        payload.code.toString().trim().toUpperCase() !== coupon.code
      ) {
        const exists = await Coupon.findOne({
          code: payload.code.toString().trim().toUpperCase()
        })
        if (exists)
          return res.json(
            responseData('COUPON_CODE_ALREADY_EXISTS', {}, req, false)
          )
      }

      const update = {}
      const updatable = [
        'title',
        'description',
        'type',
        'value',
        'maxDiscountAmount',
        'minOrderValue',
        'startsAt',
        'endsAt',
        'appliesTo',
        'productIds',
        'categoryIds',
        'merchantId',
        'usageLimit',
        'perUserLimit',
        'combinable',
        'status',
        'meta',
        'code'
      ]
      updatable.forEach((k) => {
        if (payload[k] !== undefined) {
          if (k === 'code')
            update[k] = payload[k].toString().trim().toUpperCase()
          else if (['productIds', 'categoryIds'].includes(k))
            update[k] = Array.isArray(payload[k])
              ? payload[k].map(toObjectId)
              : []
          else if (k === 'merchantId')
            update[k] = payload[k] ? toObjectId(payload[k]) : null
          else update[k] = payload[k]
        }
      })

      session.startTransaction()
      await Coupon.updateOne({ _id: id }, { $set: update }).session(session)
      await session.commitTransaction()
      session.endSession()
      return res.json(responseData('COUPON_UPDATED', {}, req, true))
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('updateCoupon error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  // Admin: list (paginated via helper)
  listCoupons: async (req, res) => {
    try {
      const {
        page = 1,
        limit = 10,
        keyword,
        status,
        type,
        appliesTo,
        sortKey = 'createdAt',
        sortType = 'desc',
        startDate,
        endDate
      } = req.query || {}

      const pageNum = Math.max(1, parseInt(page, 10))
      const limitNum = Math.max(1, parseInt(limit, 10))
      const skip = (pageNum - 1) * limitNum

      /* ---------------- MATCH CONDITIONS ---------------- */
      const match = { deletedAt: null }

      if (keyword && keyword.trim()) {
        match.$or = [
          { code: { $regex: keyword.trim(), $options: 'i' } },
          { title: { $regex: keyword.trim(), $options: 'i' } }
        ]
      }

      if (status) match.status = status
      if (type) match.type = type
      if (appliesTo) match.appliesTo = appliesTo

      // ✅ CORRECT coupon date logic
      if (startDate && endDate) {
        match.startsAt = { $lte: new Date(endDate) }
        match.endsAt = { $gte: new Date(startDate) }
      }

      /* ---------------- PIPELINE ---------------- */
      const pipeline = [
        { $match: match },
        {
          $sort: {
            [sortKey]: sortType === 'asc' ? 1 : -1
          }
        },
        {
          $facet: {
            docs: [{ $skip: skip }, { $limit: limitNum }],
            totalDocs: [{ $count: 'count' }]
          }
        }
      ]

      const agg = await Coupon.aggregate(pipeline)
      const row = agg[0] || {}

      const totalDocs = row.totalDocs?.[0]?.count || 0

      const final = {
        docs: row.docs || [],
        totalDocs,
        limit: limitNum,
        page: pageNum,
        totalPages: Math.ceil(totalDocs / limitNum)
      }

      return res.json(responseData('COUPON_LIST', final, req, true))
    } catch (err) {
      console.error('listCoupons error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },
  // Admin: details
  couponDetails: async (req, res) => {
    try {
      const { id } = req.params
      if (!isValidId(id))
        return res.json(responseData('INVALID_COUPON_ID', {}, req, false))
      const coupon = await Coupon.findById(id).lean()
      if (!coupon || coupon.deletedAt)
        return res.json(responseData('COUPON_NOT_FOUND', {}, req, false))
      return res.json(responseData('COUPON_DETAILS', coupon, req, true))
    } catch (err) {
      console.error('couponDetails error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  // Admin: soft delete
  deleteCoupon: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      const { id } = req.params
      if (!isValidId(id))
        return res.json(responseData('INVALID_COUPON_ID', {}, req, false))
      const coupon = await Coupon.findById(id)
      if (!coupon || coupon.deletedAt)
        return res.json(responseData('COUPON_NOT_FOUND', {}, req, false))
      coupon.deletedAt = new Date()
      coupon.deletedBy = toObjectId(adminId)
      coupon.status = 'deleted'
      await coupon.save()
      return res.json(responseData('COUPON_DELETED', {}, req, true))
    } catch (err) {
      console.error('deleteCoupon error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  // Admin: restore
  restoreCoupon: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      const { id } = req.params
      if (!isValidId(id))
        return res.json(responseData('INVALID_COUPON_ID', {}, req, false))
      const coupon = await Coupon.findById(id)
      if (!coupon || !coupon.deletedAt)
        return res.json(
          responseData('COUPON_NOT_FOUND_OR_NOT_DELETED', {}, req, false)
        )
      coupon.deletedAt = null
      coupon.deletedBy = null
      coupon.status = 'inactive'
      await coupon.save()
      return res.json(responseData('COUPON_RESTORED', {}, req, true))
    } catch (err) {
      console.error('restoreCoupon error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  // Admin: change status active/inactive/expired (expired may be set manually)
  changeStatus: async (req, res) => {
    try {
      const adminId = req.user && req.user._id
      if (!adminId)
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      const { id } = req.params
      const { status } = req.body
      if (!isValidId(id))
        return res.json(responseData('INVALID_COUPON_ID', {}, req, false))
      if (!['active', 'inactive', 'expired'].includes(status))
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      const coupon = await Coupon.findById(id)
      if (!coupon || coupon.deletedAt)
        return res.json(responseData('COUPON_NOT_FOUND', {}, req, false))
      coupon.status = status
      await coupon.save()
      return res.json(responseData('COUPON_STATUS_CHANGED', coupon, req, true))
    } catch (err) {
      console.error('changeStatus error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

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
      if (!code)
        return res.json(responseData('COUPON_CODE_REQUIRED', {}, req, false))

      // find coupon by code (case-insensitive)
      const coupon = await Coupon.findOne({
        code: code.toString().trim().toUpperCase(),
        deletedAt: null
      })
      if (!coupon)
        return res.json(responseData('COUPON_NOT_FOUND', {}, req, false))

      // Check global usage limit
      if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
        return res.json(
          responseData('COUPON_USAGE_LIMIT_REACHED', {}, req, false)
        )
      }
      // Check per-user limit
      if (coupon.perUserLimit !== null && userId) {
        const entry = (coupon.usedBy || []).find(
          (u) => u.userId && String(u.userId) === String(userId)
        )
        if (entry && entry.count >= coupon.perUserLimit) {
          return res.json(
            responseData('COUPON_PER_USER_LIMIT_REACHED', {}, req, false)
          )
        }
      }

      // Compute discount
      const computed = await _computeDiscount(coupon, payload)
      if (!computed.ok)
        return res.json(
          responseData(
            computed.message || 'COUPON_NOT_APPLICABLE',
            computed,
            req,
            false
          )
        )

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
        const updated = await Coupon.findOne({
          _id: coupon._id,
          'usedBy.userId': toObjectId(userId)
        }).session(session)
        if (!updated) {
          await Coupon.updateOne(
            { _id: coupon._id },
            { $push: { usedBy: { userId: toObjectId(userId), count: 1 } } }
          ).session(session)
        }
      }
      // increment global counter
      await Coupon.updateOne(
        { _id: coupon._id },
        { $inc: { usedCount: 1 } }
      ).session(session)

      await session.commitTransaction()
      session.endSession()

      const finalAmount = Number(
        (payload.total || payload.subTotal || 0) - computed.discount
      )
      const out = {
        code: coupon.code,
        discount: computed.discount,
        finalAmount: Number(finalAmount.toFixed(2)),
        breakdown: computed.breakdown
      }
      return res.json(responseData('COUPON_APPLIED', out, req, true))
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('validateAndApplyCoupon error =>', err)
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
  }
}
