const mongoose = require('mongoose')
const Notification = require('../../models/notification.model')
const { responseData } = require('../../helpers/responseData')
const constant = require('../../helpers/constant')
const { getPaginationArray } = require('../../helpers/helper')

module.exports = {
  /**
   * Toggle merchant notifications ON/OFF
   */
  notificationToggle: async (req, res) => {
    try {
      const merchantId = req.user._id
      const { status } = req.body

      await Notification.updateMany(
        { userId: merchantId, userType: 'merchant' },
        { $set: { notificationsEnabled: status } }
      )

      return res.json(
        responseData('NOTIFICATION_STATUS_UPDATED', {}, req, true)
      )
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  /**
   * List merchant notifications
   */
  notificationList: async (req, res) => {
    try {
      let { page, pageSize, keyword } = req.query

      page = parseInt(page) || 1
      const limit = parseInt(pageSize) || 10

      const condition = {
        userId: mongoose.Types.ObjectId(req.user._id),
        userType: 'merchant'
      }

      if (keyword && keyword.trim()) {
        const k = keyword.trim()
        condition.$or = [
          { title: { $regex: k, $options: 'i' } },
          { description: { $regex: k, $options: 'i' } }
        ]
      }

      const pipeline = [
        { $match: condition },
        { $sort: { createdAt: -1 } },
        ...getPaginationArray(page, limit)
      ]

      const result = await Notification.aggregate(pipeline)

      // mark only returned notifications as read
      const ids = result?.[0]?.data?.map((n) => n._id) || []
      if (ids.length) {
        await Notification.updateMany(
          { _id: { $in: ids } },
          { $set: { isRead: true } }
        )
      }

      return res.json(
        responseData(
          'GET_LIST',
          result.length ? result[0] : constant.staticResponseForEmptyResult,
          req,
          true
        )
      )
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  }
}
