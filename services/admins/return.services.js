const mongoose = require('mongoose')
const { isEmpty } = require('lodash')
const { responseData } = require('../../helpers/responseData')
const Order = require('../../models/order.model')
const Return = require('../../models/return.model')

const returnEvents = require('../../events/return.events')

const logger = require('../../core/logger')
const {
  adminRefundSteps,
  adminReplaceSteps
} = require('../../helpers/constant')

module.exports = {
  returnOrderList: async (req, res) => {
    try {
      let {
        status,
        page,
        pageSize,
        startDate,
        endDate,
        keyword,
        timezone = 0
      } = req.query

      const pipeline = []

      /* ✅ STATUS FILTER */
      if (status && typeof status === 'string' && status.trim() !== '') {
        pipeline.push({
          $match: {
            status: status.trim()
          }
        })
      }

      /* ✅ DATE FILTER */
      if (startDate || endDate) {
        const dateFilter = {}
        const tzOffsetMs = Number(timezone) * 60 * 1000

        if (startDate) {
          dateFilter.$gte = new Date(new Date(startDate).getTime() - tzOffsetMs)
        }

        if (endDate) {
          dateFilter.$lte = new Date(
            new Date(endDate).getTime() - tzOffsetMs + 86400000
          )
        }

        pipeline.push({
          $match: {
            updatedAt: dateFilter
            // or createdAt if business wants
          }
        })
      }

      pipeline.push(
        { $unwind: '$items' },

        /* Attach return meta */
        {
          $addFields: {
            'items.returnId': '$_id',
            'items.parentOrderId': '$parentOrderId',
            'items.subOrderId': '$subOrderId',
            'items.userId': '$userId'
          }
        },

        { $replaceRoot: { newRoot: '$items' } }
      )

      /* ✅ KEYWORD SEARCH (ADDED) */
      if (keyword && keyword.trim() !== '') {
        pipeline.push({
          $match: {
            $or: [
              { productName: { $regex: keyword, $options: 'i' } },
              { customerComment: { $regex: keyword, $options: 'i' } },
              { customerReasonCode: { $regex: keyword, $options: 'i' } },
              { resolutionType: { $regex: keyword, $options: 'i' } },
              { status: { $regex: keyword, $options: 'i' } },
              { sku: { $regex: keyword, $options: 'i' } }
            ]
          }
        })
      }

      /* SORT stays SAME */
      pipeline.push({ $sort: { updatedAt: -1 } })

      pageSize = Number(pageSize, 10) || 10
      page = Number(page, 10) || 1
      const skipAmount = (page - 1) * pageSize

      pipeline.push({ $skip: skipAmount }, { $limit: pageSize })

      const returnData = await Return.aggregate(pipeline)

      if (isEmpty(returnData)) {
        return res.json(responseData('LIST_EMPTY', {}, req, false))
      }

      // const imageBase = process.env.IMAGE_PATH || ''
      // const toImageUrl = (file) => (file ? imageBase + file : '')

      const toImageUrl = (file) => file || ''

      const formattedData = returnData.map((item) => ({
        ...item,
        image: toImageUrl(item.image),
        images: Array.isArray(item.images) ? item.images.map(toImageUrl) : []
      }))

      return res.json(responseData('GET_LIST', formattedData, req, true))
    } catch (err) {
      logger && logger.error('return order list', err)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  updateReturnStatus: async (req, res) => {
    try {
      let { returnId, productId, variantId, status } = req.body

      if (!mongoose.Types.ObjectId.isValid(returnId)) {
        return res.json(responseData('INVALID_RETURN_ID', {}, req, false))
      }
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      }

      const returnOrder = await Return.findOne({
        _id: mongoose.Types.ObjectId(returnId),
        'items.productId': mongoose.Types.ObjectId(productId),
        'items.variantId': mongoose.Types.ObjectId(variantId)
      })

      if (isEmpty(returnOrder)) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
      }

      let item = returnOrder.items.find(
        (item) => item.productId.toString() === productId.toString()
      )

      if (
        item.statusHistory.some((historyEntry) => {
          return historyEntry.status === status
        }) ||
        returnOrder.status === status
      ) {
        return res.json(responseData('INVALID_REQUEST', {}, req, false))
      }

      if (
        item.resolutionType === 'REFUND' &&
        !adminRefundSteps[item.status].includes(status)
      ) {
        return res.json(responseData('INVALID_REQUEST', {}, req, false))
      }

      if (item.resolutionType === 'REFUND' && status === 'COMPLETED') {
        if (!item.payment || !item.payment.refundId) {
          return res.json(
            responseData('REFUND_NOT_COMPLETED_YET', {}, req, false)
          )
        }
      }

      if (
        item.resolutionType === 'REPLACEMENT' &&
        !adminReplaceSteps[item.status].includes(status)
      ) {
        return res.json(responseData('INVALID_REQUEST', {}, req, false))
      }

      const filter = {
        _id: returnId,
        'items.productId': mongoose.Types.ObjectId(productId)
      }

      const update = {
        $set: {
          'items.$[item].status': status,
          updatedAt: new Date()
        },
        $push: {
          'items.$[item].statusHistory': {
            status: status,
            updatedAt: new Date()
          }
        }
      }
      const options = {
        new: true,
        runValidators: true,
        arrayFilters: [{ 'item.productId': mongoose.Types.ObjectId(productId) }]
      }

      const updatedReturnDoc = await Return.findOneAndUpdate(
        filter,
        update,
        options
      )

      const updatedItem = updatedReturnDoc.items.find(
        (i) => i.productId.toString() === productId.toString()
      )

      // 🔔 DOMAIN EVENT — AFTER DB STATE IS FINAL
      returnEvents.returnStatusUpdated({
        returnId,
        status,
        userId: updatedReturnDoc.userId,
        merchantId: updatedItem.merchantId,
        item: updatedItem,
        returnDoc: updatedReturnDoc
      })

      if (
        updatedReturnDoc.items.every(
          (item) => item.status == 'REJECTED' || item.status == 'COMPLETED'
        )
      ) {
        await Return.updateOne(
          {
            _id: mongoose.Types.ObjectId(returnId)
          },
          {
            $set: {
              status: 'COMPLETED'
            }
          }
        )
      }

      if (status === 'COMPLETED') {
        await Order.updateOne(
          {
            _id: updatedReturnDoc.subOrderId,
            'items.productId': mongoose.Types.ObjectId(productId),
            'items.variantId': variantId
              ? mongoose.Types.ObjectId(variantId)
              : null
          },
          {
            $set: {
              'items.$.return.returnStatus': 'completed',
              status: 'returned'
              // paymentStatus: 'refunded'
            }
            // $inc: {
            //   totalRefundedAmount: item.payment?.refundAmount || 0
            // }
          }
        )
      }

      // 🔔 SOCKET EMITS — AFTER RETURN STATUS UPDATE (CORRECT)

      // Find the updated item (for merchant context)
      // const updatedItem = updatedReturnDoc.items.find(
      //   (i) => i.productId.toString() === productId.toString()
      // )

      // returnEvents.returnStatusUpdated({
      //   returnId,
      //   status,
      //   userId: updatedReturnDoc.userId,
      //   merchantId: updatedItem.merchantId
      // })

      return res.json(responseData('GET_LIST', updatedReturnDoc, req, true))
    } catch (err) {
      logger && logger.error('return order list', err)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  }
}
