const { responseData } = require('../../helpers/responseData')
const { filterByDateRange } = require('../../helpers/helper')

const Order = require('../../models/order.model')
const Product = require('../../models/product.model')
const MerchantWallet = require('../../models/merchantWallet.model')

module.exports = {
  /**
   * ============================================================
   * MERCHANT DASHBOARD SUMMARY
   * ============================================================
   */
  dashboard: async (req, res) => {
    try {
      const merchantId = req.user._id
      const { startDate, endDate } = req.query

      const dateCondition = {}
      filterByDateRange(dateCondition, startDate, endDate)

      /* ======================================================
         ORDERS
      ====================================================== */
      const [totalOrders, deliveredOrders, returnedOrders] = await Promise.all([
        Order.countDocuments({
          merchantId,
          deletedAt: null,
          ...dateCondition
        }),

        Order.countDocuments({
          merchantId,
          status: 'delivered',
          deletedAt: null,
          ...dateCondition
        }),

        Order.countDocuments({
          merchantId,
          status: 'returned',
          deletedAt: null,
          ...dateCondition
        })
      ])

      /* ======================================================
         PRODUCTS
      ====================================================== */
      const [totalProducts, activeProducts, inactiveProducts] =
        await Promise.all([
          Product.countDocuments({
            merchantId,
            deletedAt: null
          }),
          Product.countDocuments({
            merchantId,
            status: 'active',
            deletedAt: null
          }),
          Product.countDocuments({
            merchantId,
            status: 'inactive',
            deletedAt: null
          })
        ])

      /* ======================================================
         EARNINGS (NET – REFUND & COMMISSION SAFE)
      ====================================================== */
      const earningAgg = await Order.aggregate([
        {
          $match: {
            merchantId,
            paymentStatus: {
              $in: ['paid', 'partially_refunded', 'refunded']
            }
          }
        },
        {
          $group: {
            _id: null,
            grossEarning: {
              $sum: { $ifNull: ['$merchantNetAmount', 0] }
            },
            refundedAmount: {
              $sum: { $ifNull: ['$totalRefundedAmount', 0] }
            }
          }
        }
      ])

      const totalEarnings =
        Number(earningAgg?.[0]?.grossEarning || 0) -
        Number(earningAgg?.[0]?.refundedAmount || 0)

      const refundedAmount = Number(earningAgg?.[0]?.refundedAmount || 0)

      /* ======================================================
         WALLET & SETTLEMENT
      ====================================================== */
      const wallet = await MerchantWallet.findOne({ merchantId }).lean()

      const walletData = {
        availableBalance: Number(wallet?.availableBalance || 0),
        pendingBalance: Number(wallet?.pendingBalance || 0),
        reserveBalance: Number(wallet?.reserveBalance || 0)
      }

      /* ======================================================
   TOP SELLING PRODUCTS (DELIVERED ONLY)
====================================================== */
      const topSellingProducts = await Order.aggregate([
        {
          $match: {
            merchantId: merchantId,
            status: 'delivered',
            paymentStatus: { $in: ['paid', 'partially_refunded'] }
          }
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productId',
            productName: { $first: '$items.productName' },
            image: { $first: '$items.image' },
            totalQuantitySold: { $sum: '$items.quantity' },
            totalRevenue: { $sum: '$items.lineTotal' }
          }
        },
        { $sort: { totalQuantitySold: -1 } },
        { $limit: 5 }
      ])

      /* ======================================================
         FINAL RESPONSE
      ====================================================== */
      return res.json(
        responseData(
          'GET_LIST',
          {
            totalOrders,
            deliveredOrders,
            returnedOrders,

            totalProducts,
            activeProducts,
            inactiveProducts,

            totalEarnings: Number(totalEarnings.toFixed(2)),
            refundedAmount,

            pendingSettlementAmount: walletData.pendingBalance,

            wallet: walletData,

            topSellingProducts: topSellingProducts.map((p) => ({
              productId: p._id,
              productName: p.productName,
              image: p.image,
              totalQuantitySold: p.totalQuantitySold,
              totalRevenue: Number(p.totalRevenue.toFixed(2))
            }))
          },
          req,
          true
        )
      )
    } catch (err) {
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  /**
   * ============================================================
   * MERCHANT DASHBOARD GRAPHS
   * ============================================================
   */
  graphManager: async (req, res) => {
    try {
      const merchantId = req.user._id
      const { month, year } = req.query

      if (!month || !year) {
        return res.json(
          responseData(
            'GET_LIST',
            {
              orderGraph: { xAxis: [], yAxis: [] },
              earningGraph: { xAxis: [], yAxis: [] }
            },
            req,
            true
          )
        )
      }

      const daysInMonth = new Date(year, month, 0).getDate()
      const xAxis = Array.from({ length: daysInMonth }, (_, i) => i + 1)

      /* ======================================================
         ORDER GRAPH
      ====================================================== */
      const orderAgg = await Order.aggregate([
        {
          $match: {
            merchantId,
            createdAt: {
              $gte: new Date(year, month - 1, 1),
              $lte: new Date(year, month, 0, 23, 59, 59)
            }
          }
        },
        {
          $group: {
            _id: { $dayOfMonth: '$createdAt' },
            count: { $sum: 1 }
          }
        }
      ])

      const orderMap = {}
      orderAgg.forEach((o) => (orderMap[o._id] = o.count))
      const orderYAxis = xAxis.map((d) => orderMap[d] || 0)

      /* ======================================================
         EARNING GRAPH
      ====================================================== */
      const earningAgg = await Order.aggregate([
        {
          $match: {
            merchantId,
            createdAt: {
              $gte: new Date(year, month - 1, 1),
              $lte: new Date(year, month, 0, 23, 59, 59)
            }
          }
        },
        {
          $group: {
            _id: { $dayOfMonth: '$createdAt' },
            earning: { $sum: { $ifNull: ['$merchantNetAmount', 0] } }
          }
        }
      ])

      const earningMap = {}
      earningAgg.forEach((e) => (earningMap[e._id] = Number(e.earning || 0)))
      const earningYAxis = xAxis.map((d) => earningMap[d] || 0)

      return res.json(
        responseData(
          'GET_LIST',
          {
            orderGraph: {
              xAxis,
              yAxis: orderYAxis
            },
            earningGraph: {
              xAxis,
              yAxis: earningYAxis
            }
          },
          req,
          true
        )
      )
    } catch (err) {
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  }
}
