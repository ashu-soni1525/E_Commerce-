const mongoose = require('mongoose')
const Order = require('../../models/order.model')
const { responseData } = require('../../helpers/responseData')
const {
  filterByKeyword,
  filterByDateRange,
  sortData,
  getPaginationArray,
  modifyDateTimeWithOffset,
  uploadFileToS3,
  sanitizeKeyword
} = require('../../helpers/helper')
const constant = require('../../helpers/constant')
const { Parser } = require('json2csv')

module.exports = {
  listEarning: async (req, res) => {
    try {
      let {
        page,
        pageSize,
        keyword,
        startDate,
        endDate,
        sortKey,
        sortType,
        timezone
      } = req.query

      page = parseInt(page) || 1
      const limit = parseInt(pageSize) || 10

      /* ============================================================
         BASE FILTER
      ============================================================ */
      const matchCondition = {
        paymentStatus: {
          $in: ['paid', 'partially_refunded', 'refunded']
        }
      }

      filterByDateRange(matchCondition, startDate, endDate)

      if (keyword) {
        filterByKeyword(matchCondition, sanitizeKeyword(keyword))
      }

      /* ============================================================
         SORTING
      ============================================================ */
      const sortPattern = { createdAt: -1 }
      sortData(sortPattern, sortKey, sortType)

      /* ============================================================
         CORE AGGREGATION PIPELINE
      ============================================================ */
      const basePipeline = [
        { $match: matchCondition },

        {
          $project: {
            orderId: '$_id',
            createdAt: 1,
            currency: { $literal: 'INR' },

            orderAmount: { $ifNull: ['$finalAmount', 0] },
            refundedAmount: { $ifNull: ['$totalRefundedAmount', 0] },

            commission: {
              $ifNull: ['$financials.commission.amount', 0]
            },
            gatewayFee: {
              $ifNull: ['$financials.gatewayFee.amount', 0]
            },
            gst: {
              $ifNull: ['$financials.gst.amount', 0]
            },
            tds: {
              $ifNull: ['$financials.tds.amount', 0]
            },

            userId: 1
          }
        },

        /* ============================================================
           ADJUST COMMISSION FOR REFUNDS (PROPORTIONAL)
        ============================================================ */
        {
          $addFields: {
            refundedCommission: {
              $cond: [
                {
                  $and: [
                    { $gt: ['$refundedAmount', 0] },
                    { $gt: ['$orderAmount', 0] }
                  ]
                },
                {
                  $multiply: [
                    '$commission',
                    { $divide: ['$refundedAmount', '$orderAmount'] }
                  ]
                },
                0
              ]
            }
          }
        },

        {
          $addFields: {
            adminEarning: {
              $subtract: [
                {
                  $add: ['$commission', '$gatewayFee', '$gst', '$tds']
                },
                '$refundedCommission'
              ]
            },
            supplierEarning: {
              $subtract: ['$orderAmount', '$refundedAmount']
            }
          }
        },

        {
          $project: {
            transactionID: '$orderId',
            orderId: '$orderId',
            createdAt: 1,
            currency: 1,

            amount: '$orderAmount',
            discountPrice: '$refundedAmount',

            adminCommission: '$adminEarning',
            supplierEarning: '$supplierEarning',
            VAT: '$gst',

            paymentType: { $literal: 'CARD' }
          }
        }
      ]

      /* ============================================================
         PAGINATION PIPELINE
      ============================================================ */
      const paginatedPipeline = [
        ...basePipeline,
        { $sort: sortPattern },
        ...getPaginationArray(page, limit)
      ]

      const data = await Order.aggregate(paginatedPipeline)
      const csvDataRaw = await Order.aggregate(basePipeline)

      /* ============================================================
         CSV GENERATION
      ============================================================ */
      const csvRows = csvDataRaw.map((item, index) => ({
        srNo: index + 1,
        transactionID: item.transactionID,
        orderId: item.orderId,
        type: 'Order Purchase',
        amount: `${item.amount} ${item.currency}`,
        discountPrice: `${item.discountPrice} ${item.currency}`,
        VAT: `${item.VAT} ${item.currency}`,
        adminCommission: `${item.adminCommission} ${item.currency}`,
        supplierCommission: `${item.supplierEarning} ${item.currency}`,
        paymentType: 'Immediate Payment',
        createdAt: modifyDateTimeWithOffset(
          item.createdAt,
          timezone,
          'DD-MM-YYYY hh:mm A'
        )
      }))

      const csvFields = [
        { label: 'S/No.', value: 'srNo' },
        { label: 'Transaction ID', value: 'transactionID' },
        { label: 'Order ID', value: 'orderId' },
        { label: 'Type', value: 'type' },
        { label: 'Amount', value: 'amount' },
        { label: 'Refunded Amount', value: 'discountPrice' },
        { label: 'GST', value: 'VAT' },
        { label: 'Admin Earning', value: 'adminCommission' },
        { label: 'Merchant Earning', value: 'supplierCommission' },
        { label: 'Payment Type', value: 'paymentType' },
        { label: 'Created At', value: 'createdAt' }
      ]

      const parser = new Parser({ fields: csvFields })
      const csv = parser.parse(csvRows)

      const csvPath = `default/admin/earnings-${Date.now()}.csv`
      // await uploadFileToS3(csv, csvPath, 'csv')

      // const csvFilePath = process.env.AWS_MEDIA_URL + csvPath

      let csvFilePath = null

      const uploadResult = await uploadFileToS3(csv, csvPath, 'csv')

      if (uploadResult) {
        csvFilePath = uploadResult.local
          ? uploadResult.Location
          : process.env.AWS_MEDIA_URL + csvPath
      }

      /* ============================================================
         FINAL RESPONSE
      ============================================================ */
      return res.json(
        responseData(
          'GET_LIST',
          data.length
            ? { ...data[0], csvFilePath }
            : constant.staticResponseForEmptyResult,
          req,
          true
        )
      )
    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
