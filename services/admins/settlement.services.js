// /services/admins/settlement.services.js
const mongoose = require('mongoose')
const Settlement = require('../../models/settlement.model')
const Merchant = require('../../models/merchant.model')
const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Order = require('../../models/order.model')
const { Parser } = require('json2csv') // lightweight CSV serializer (install if not present)
const ObjectId = mongoose.Types.ObjectId

/**
 * Admin settlements service
 *
 * - listSettlements(req)
 * - getSettlement(req)
 * - exportCsv(req)
 *
 * Filters supported in list/export:
 *   - merchantId
 *   - status
 *   - from (ISO date)
 *   - to (ISO date)
 *   - page, limit, sort
 */

function safeToObjectId(id) {
  try {
    return ObjectId.isValid(id) ? ObjectId(id) : null
  } catch (e) {
    return null
  }
}

module.exports = {
  /**
   * List settlements with pagination and merchant population
   */
  listSettlements: async (req) => {
    const {
      merchantId,
      status,
      keyword,
      startDate,
      endDate,
      timezone = 0,
      page = 1,
      pageSize = 10,
      sortKey = 'createdAt',
      sortType = 'desc'
    } = req.query || {}

    const pageNum = Math.max(1, Number(page))
    const limitNum = Math.max(1, Number(pageSize))
    const skip = (pageNum - 1) * limitNum

    const sortStage = {
      [sortKey]: sortType === 'asc' ? 1 : -1
    }

    const matchStage = {}

    /* MERCHANT FILTER */
    if (merchantId && safeToObjectId(merchantId)) {
      matchStage.merchantId = safeToObjectId(merchantId)
    }

    /* STATUS FILTER */
    if (status) {
      matchStage.status = status
    }

    /* ✅ DATE FILTER (FIXED) */
    if (startDate || endDate) {
      matchStage.createdAt = {}

      const tzOffsetMs = Number(timezone) * 60 * 1000

      if (startDate) {
        matchStage.createdAt.$gte = new Date(
          new Date(startDate).getTime() - tzOffsetMs
        )
      }

      if (endDate) {
        matchStage.createdAt.$lte = new Date(
          new Date(endDate).getTime() - tzOffsetMs + 86400000
        )
      }
    }

    const pipeline = [
      { $match: matchStage },

      /* 🔗 MERCHANT JOIN */
      {
        $lookup: {
          from: 'merchants',
          localField: 'merchantId',
          foreignField: '_id',
          as: 'merchant'
        }
      },
      { $unwind: '$merchant' }
    ]

    /* 🔍 KEYWORD SEARCH */
    if (keyword) {
      pipeline.push({
        $match: {
          $or: [
            { 'merchant.email': { $regex: keyword, $options: 'i' } },
            { 'merchant.ownerName': { $regex: keyword, $options: 'i' } }
          ]
        }
      })
    }

    pipeline.push(
      { $sort: sortStage },
      {
        $facet: {
          items: [
            { $skip: skip },
            { $limit: limitNum },
            {
              $project: {
                merchant: {
                  ownerName: 1,
                  email: 1,
                  mobile: 1,
                  bankDetails: 1
                },
                orders: 1,
                grossOrderAmount: 1,
                totalCommission: 1,
                totalShippingFee: 1,
                totalRefundDeduction: 1,
                totalRTOCharge: 1,
                totalAdjustments: 1,
                commissionTaxAmount: 1,
                tdsAmount: 1,
                netPayableAmount: 1,
                amountReleased: 1,
                currency: 1,
                status: 1,
                payoutMethod: 1,
                payoutReference: 1,
                payoutInitiatedAt: 1,
                payoutCompletedAt: 1,
                walletTransactionId: 1,
                generatedBy: 1,
                createdAt: 1,
                updatedAt: 1
              }
            }
          ],
          total: [{ $count: 'count' }]
        }
      }
    )

    const result = await Settlement.aggregate(pipeline)

    return {
      items: result[0].items,
      page: pageNum,
      limit: limitNum,
      total: result[0].total[0]?.count || 0
    }
  },

  /**
   * Get single settlement details
   * Includes:
   *  - settlement doc
   *  - merchant info
   *  - linked wallet transaction (if walletTransactionId stored)
   *  - orders (basic)
   */
  getSettlement: async (req) => {
    const { id } = req.params
    if (!id || !ObjectId.isValid(id)) return null

    const settlement = await Settlement.findById(ObjectId(id))
      .populate('merchantId', 'ownerName email mobile bankDetails')
      .lean()

    if (!settlement) return null

    // populate orders (shallow) — for deep order data, front-end can call orders API
    let orders = []
    if (Array.isArray(settlement.orders) && settlement.orders.length) {
      orders = await Order.find({ _id: { $in: settlement.orders } })
        .select(
          '_id orderType finalAmount paymentStatus status placedAt deliveredAt'
        )
        .lean()
    }

    // wallet transaction, if referenced
    let walletTxn = null
    if (settlement.walletTransactionId) {
      walletTxn = await WalletTransaction.findById(
        settlement.walletTransactionId
      ).lean()
    } else {
      // fallback: try to find most recent settlement wallet txn by referenceId
      walletTxn = await WalletTransaction.findOne({
        referenceId: settlement._id,
        referenceType: 'settlement'
      })
        .sort({ createdAt: -1 })
        .lean()
    }

    // current wallet snapshot
    const wallet = await MerchantWallet.findOne({
      merchantId: settlement.merchantId
    }).lean()

    return {
      settlement,
      merchant: settlement.merchantId || null,
      orders,
      walletTransaction: walletTxn,
      wallet
    }
  },

  /**
   * Export CSV for current filter set.
   * Returns Buffer (csv text).
   */
  exportCsv: async (req) => {
    const {
      merchantId,
      status,
      from,
      to,
      sortBy = 'createdAt',
      sortDir = 'desc',
      limit = 1000
    } = req.query || {}

    const q = {}
    if (merchantId && safeToObjectId(merchantId))
      q.merchantId = safeToObjectId(merchantId)
    if (status) q.status = status
    if (from || to) {
      q.createdAt = {}
      if (from) q.createdAt.$gte = new Date(from)
      if (to) q.createdAt.$lte = new Date(to)
    }

    const sortObj = {}
    sortObj[sortBy] = sortDir === 'asc' ? 1 : -1

    const items = await Settlement.find(q)
      .sort(sortObj)
      .limit(Number(limit))
      .populate('merchantId', 'ownerName email')
      .lean()

    if (!items.length) return null

    // Map to flat CSV rows
    const rows = items.map((s) => ({
      settlementId: s._id.toString(),
      merchantId:
        s.merchantId?._id?.toString() || (s.merchantId || '').toString(),
      merchantName: s.merchantId?.name || '',
      merchantEmail: s.merchantId?.email || '',
      amountReleased: s.amountReleased || 0,
      netPayableAmount: s.netPayableAmount || 0,
      status: s.status || '',
      payoutMethod: s.payoutMethod || '',
      payoutReference: s.payoutReference || '',
      ordersCount: Array.isArray(s.orders) ? s.orders.length : 0,
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : '',
      updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : ''
    }))

    const parser = new Parser()
    const csv = parser.parse(rows)
    return Buffer.from(csv)
  }
}
