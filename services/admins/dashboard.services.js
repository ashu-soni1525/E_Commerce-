// const { responseData } = require('../../helpers/responseData')
// const { filterByDateRange } = require('../../helpers/helper')
// const User = require('../../models/user.model')

// const Product = require('../../models/product.model')
// const Admin = require('../../models/admin.model')
// const Category = require('../../models/category.model')
// module.exports = {
//   dashboard: async (req, res) => {
//     try {
//       const { startDate, endDate } = req.query
//       let condition = {}
//       filterByDateRange(condition, startDate, endDate)

//       const [
//         totalNumberOfCustomers,
//         totalActiveUsers,
//         totalInactiveUsers,
//         totalNumberOfSubAdmins,
//         totalActiveSubAdmins,
//         totalInactiveSubAdmin,
//         totalNumberOfProducts,
//         totalActiveProducts,
//         totalInactiveProducts,
//         totalNumberOfCategory,
//         totalActiveCategory,
//         totalInactiveCategory
//       ] = await Promise.all([
//         User.countDocuments({ ...condition }),
//         User.countDocuments({ ...condition, status: "active" }),
//         User.countDocuments({ ...condition, status: "inactive" }),
//         Admin.countDocuments({ ...condition, role: "subAdmin" }),
//         Admin.countDocuments({ ...condition, role: "subAdmin", status: "active" }),
//         Admin.countDocuments({ ...condition, role: "subAdmin", status: "inactive" }),
//         Product.countDocuments({ ...condition }),
//         Product.countDocuments({ ...condition, status: 'active' }),
//         Product.countDocuments({ ...condition, status: 'inactive' }),
//         Category.countDocuments({ ...condition }),
//         Category.countDocuments({ ...condition, status: 'active' }),
//         Category.countDocuments({ ...condition, status: 'inactive' })
//       ]);

//       const totalEarnings = 0;
//       const totalNumberOfOrders = 0;

//       const dashboardObj = {
//         totalNumberOfCustomers,
//         totalNumberOfSubAdmins,
//         totalActiveSubAdmins,
//         totalInactiveSubAdmin,
//         totalEarnings,
//         totalNumberOfOrders,
//         totalNumberOfProducts,
//         totalActiveProducts,
//         totalInactiveProducts,
//         totalInactiveCategory,
//         totalActiveCategory,
//         totalNumberOfCategory,
//         totalActiveUsers,
//         totalInactiveUsers
//       }
//       return res.json(responseData('GET_LIST', dashboardObj, req, true))
//     } catch (err) {
//       return res.json(responseData('ERROR_OCCUR', err.message, req, false))
//     }
//   },
//   graphManager: async (req, res) => {
//     try {
//       const { month, year } = req.query
//       console.log('month: year:', month, year);

//       const dashboardObj = {
//         userRegistrationGraph: {
//           xAxis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
//           yAxis: [12, 23, 45, 66, 76, 87, 89, 53, 84, 2, 45, 78, 342, 67, 234, 77, 53, 173, 53, 46, 43, 56, 34]
//         },
//         orderManagerGraph: {
//           xAxis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
//           yAxis: [12, 23, 45, 66, 76, 87, 89, 53, 67, 2, 45, 78, 852, 67, 234, 77, 53, 173, 53, 46, 43, 56, 34]
//         },
//         earningsInEuroGraph: {
//           xAxis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
//           yAxis: [12, 23, 45, 66, 76, 87, 89, 53, 67, 2, 45, 78, 342, 67, 234, 647, 53, 173, 53, 46, 43, 56, 34]
//         },
//         earningsInGBPGraph: {
//           xAxis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
//           yAxis: [12, 23, 369, 66, 76, 87, 89, 53, 67, 2, 45, 78, 342, 67, 234, 77, 53, 173, 53, 46, 43, 56, 34]
//         }
//       }
//       return res.json(responseData('GET_LIST', dashboardObj, req, true))
//     } catch (err) {
//       return res.json(responseData('ERROR_OCCUR', err.message, req, false))
//     }
//   }
// }


const { responseData } = require('../../helpers/responseData')
const { filterByDateRange } = require('../../helpers/helper')

const User = require('../../models/user.model')
const Admin = require('../../models/admin.model')
const Product = require('../../models/product.model')
const Category = require('../../models/category.model')
const Order = require('../../models/order.model')

/**
 * 📊 ADMIN DASHBOARD SERVICE
 * Enterprise-grade implementation
 * Frontend compatible (NO UI CHANGE)
 */
module.exports = {
  /**
   * ============================================================
   * DASHBOARD SUMMARY
   * ============================================================
   */
  dashboard: async (req, res) => {
    try {
      const { startDate, endDate } = req.query

      const dateCondition = {}
      filterByDateRange(dateCondition, startDate, endDate)

      /* ======================================================
         USERS (CUSTOMERS)
      ====================================================== */
      const [
        totalNumberOfCustomers,
        totalActiveUsers,
        totalInactiveUsers
      ] = await Promise.all([
        User.countDocuments({ ...dateCondition, isDeleted: false }),
        User.countDocuments({
          ...dateCondition,
          status: 'active',
          isDeleted: false
        }),
        User.countDocuments({
          ...dateCondition,
          status: 'inactive',
          isDeleted: false
        })
      ])

      /* ======================================================
         SUB ADMINS
      ====================================================== */
      const [
        totalNumberOfSubAdmins,
        totalActiveSubAdmins,
        totalInactiveSubAdmins
      ] = await Promise.all([
        Admin.countDocuments({ ...dateCondition, role: 'subAdmin' }),
        Admin.countDocuments({
          ...dateCondition,
          role: 'subAdmin',
          status: 'active'
        }),
        Admin.countDocuments({
          ...dateCondition,
          role: 'subAdmin',
          status: 'inactive'
        })
      ])

      /* ======================================================
         PRODUCTS
      ====================================================== */
      const [
        totalNumberOfProducts,
        totalActiveProducts,
        totalInactiveProducts
      ] = await Promise.all([
        Product.countDocuments({ deletedAt: null }),
        Product.countDocuments({
          deletedAt: null,
          status: 'active'
        }),
        Product.countDocuments({
          deletedAt: null,
          status: 'inactive'
        })
      ])

      /* ======================================================
         CATEGORIES
      ====================================================== */
      const [
        totalNumberOfCategory,
        totalActiveCategory,
        totalInactiveCategory,
        totalSubCategories
      ] = await Promise.all([
        Category.countDocuments({ parentId: null }),
        Category.countDocuments({
          parentId: null,
          status: 'active'
        }),
        Category.countDocuments({
          parentId: null,
          status: 'inactive'
        }),
        Category.countDocuments({ parentId: { $ne: null } })
      ])

      /* ======================================================
         ORDERS & EARNINGS
      ====================================================== */
      const totalNumberOfOrders = await Order.countDocuments({
        paymentStatus: {
          $in: ['paid', 'partially_refunded', 'refunded']
        },
        deletedAt: null
      })

      // 💰 PLATFORM EARNINGS (Commission + Fees - Refund impact)
      const earningAgg = await Order.aggregate([
        {
          $match: {
            paymentStatus: {
              $in: ['paid', 'partially_refunded', 'refunded']
            }
          }
        },
        {
          $group: {
            _id: null,
            totalEarning: {
              $sum: {
                $subtract: [
                  {
                    $add: [
                      { $ifNull: ['$financials.commission.amount', 0] },
                      { $ifNull: ['$financials.gatewayFee.amount', 0] },
                      { $ifNull: ['$financials.gst.amount', 0] },
                      { $ifNull: ['$financials.tds.amount', 0] }
                    ]
                  },
                  { $ifNull: ['$financials.refundedCommission', 0] }
                ]
              }
            }
          }
        }
      ])

      const totalEarnings = Number(
        earningAgg?.[0]?.totalEarning || 0
      ).toFixed(2)

      /* ======================================================
         FINAL DASHBOARD OBJECT (FRONTEND SAFE)
      ====================================================== */
      const dashboardObj = {
        totalNumberOfCustomers,
        totalActiveUsers,
        totalInactiveUsers,

        totalNumberOfSubAdmins,
        totalActiveSubAdmins,
        totalInactiveSubAdmin: totalInactiveSubAdmins,

        totalNumberOfProducts,
        totalActiveProducts,
        totalInactiveProducts,

        totalNumberOfCategory,
        totalActiveCategory,
        totalInactiveCategory,
        totalSubCategories,

        totalNumberOfOrders,
        totalEarnings
      }

      return res.json(responseData('GET_LIST', dashboardObj, req, true))
    } catch (err) {
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  /**
   * ============================================================
   * DASHBOARD GRAPHS
   * ============================================================
   */
  graphManager: async (req, res) => {
    try {
      const { month, year } = req.query

      const m = Number(month)
      const y = Number(year)

      if (!m || !y) {
        return res.json(
          responseData(
            'GET_LIST',
            {
              userRegistrationGraph: { xAxis: [], yAxis: [] },
              orderManagerGraph: { xAxis: [], yAxis: [] },
              earningsInEuroGraph: { xAxis: [], yAxis: [] },
              earningsInGBPGraph: { xAxis: [], yAxis: [] }
            },
            req,
            true
          )
        )
      }

      const daysInMonth = new Date(y, m, 0).getDate()
      const xAxis = Array.from({ length: daysInMonth }, (_, i) => i + 1)

      /* ======================================================
         USER REGISTRATION GRAPH
      ====================================================== */
      const userAgg = await User.aggregate([
        {
          $match: {
            createdAt: {
              $gte: new Date(y, m - 1, 1),
              $lte: new Date(y, m, 0, 23, 59, 59)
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

      const userMap = {}
      userAgg.forEach((u) => (userMap[u._id] = u.count))
      const userYAxis = xAxis.map((d) => userMap[d] || 0)

      /* ======================================================
         ORDER GRAPH
      ====================================================== */
      const orderAgg = await Order.aggregate([
        {
          $match: {
            createdAt: {
              $gte: new Date(y, m - 1, 1),
              $lte: new Date(y, m, 0, 23, 59, 59)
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
         EARNINGS GRAPH (PLATFORM)
      ====================================================== */
      const earningAgg = await Order.aggregate([
        {
          $match: {
            createdAt: {
              $gte: new Date(y, m - 1, 1),
              $lte: new Date(y, m, 0, 23, 59, 59)
            }
          }
        },
        {
          $group: {
            _id: { $dayOfMonth: '$createdAt' },
            earning: {
              $sum: {
                $subtract: [
                  {
                    $add: [
                      { $ifNull: ['$financials.commission.amount', 0] },
                      { $ifNull: ['$financials.gatewayFee.amount', 0] }
                    ]
                  },
                  { $ifNull: ['$financials.refundedCommission', 0] }
                ]
              }
            }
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
            userRegistrationGraph: {
              xAxis,
              yAxis: userYAxis
            },
            orderManagerGraph: {
              xAxis,
              yAxis: orderYAxis
            },
            earningsInEuroGraph: {
              xAxis,
              yAxis: earningYAxis
            },
            earningsInGBPGraph: {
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
