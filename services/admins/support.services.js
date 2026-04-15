const Support = require('../../models/support.model')
const { responseData } = require('../../helpers/responseData')
const helper = require('../../helpers/helper')
const constant = require('../../helpers/constant')
const mongoose = require('mongoose')

module.exports = {
  // LIST ALL SUPPORT REQUESTS
  list: async (req, res) => {
    try {
      const {
        page = 1,
        pageSize = 10,
        keyword,
        status,
        sortKey,
        sortType,
        role,
        startDate,
        endDate
      } = req.query

      const pipeline = await helper.handleListRequest({
        page,
        pageSize,
        keyword,
        status,
        startDate,
        role,
        endDate,
        sortKey,
        sortType
      })

      const finalData = await Support.aggregate(pipeline)

      return res.json(
        responseData(
          'GET_LIST',
          finalData.length > 0
            ? finalData[0]
            : constant.staticResponseForEmptyResult,
          req,
          true
        )
      )
    } catch (err) {
      console.error('Error in admin listAllSupports service:', err)
      return res.json(
        responseData(err.message || 'SERVER_ERROR', {}, req, false)
      )
    }
  },

  // SUPPORT DETAIL
  detail: async (req, res) => {
    try {
      const { id } = req.params // supportId

      if (!id || !id.trim()) {
        return res.json(responseData('SUPPORT_ID_REQUIRED', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ID', {}, req, false))
      }

      const objectId = new mongoose.Types.ObjectId(id)

      const result = await Support.aggregate([
        { $match: { _id: objectId } },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'userInfo'
          }
        },
        {
          $lookup: {
            from: 'merchants',
            localField: 'userId',
            foreignField: '_id',
            as: 'merchantInfo'
          }
        },
        { $unwind: { path: '$userInfo', preserveNullAndEmptyArrays: true } },
        {
          $unwind: { path: '$merchantInfo', preserveNullAndEmptyArrays: true }
        },
        {
          $project: {
            _id: 1,
            userId: {
              $cond: {
                if: { $eq: ['$role', 'user'] },
                then: '$userInfo._id',
                else: '$merchantInfo._id'
              }
            },
            title: 1,
            description: 1,
            role: 1,
            status: 1,
            createdAt: 1,
            updatedAt: 1,
            fullName: {
              $cond: {
                if: { $eq: ['$role', 'user'] },
                then: '$userInfo.fullName',
                else: '$merchantInfo.fullName'
              }
            },
            email: {
              $cond: {
                if: { $eq: ['$role', 'user'] },
                then: '$userInfo.email',
                else: '$merchantInfo.email'
              }
            },
            mobile: {
              $cond: {
                if: { $eq: ['$role', 'user'] },
                then: '$userInfo.mobile',
                else: '$merchantInfo.mobile'
              }
            }
          }
        }
      ])

      if (!result || result.length === 0) {
        return res.json(responseData('SUPPORT_NOT_FOUND', {}, req, false))
      }

      return res.json(responseData('GET_DATA', result[0], req, true))
    } catch (err) {
      console.error('Error in admin supportDetail service:', err)
      return res.json(
        responseData(err.message || 'SERVER_ERROR', {}, req, false)
      )
    }
  },

  // UPDATE SUPPORT STATUS
  status: async (req, res) => {
    try {
      const { id } = req.params
      const { status } = req.body

      if (!id) {
        return res.json(responseData('SUPPORT_ID_REQUIRED', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ID', {}, req, false))
      }

      if (!status || !status.trim()) {
        return res.json(responseData('STATUS_REQUIRED', {}, req, false))
      }

      // allowed statuses
      const allowedStatuses = ['pending', 'inprogress', 'completed']
      if (!allowedStatuses.includes(status.toLowerCase())) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      const support = await Support.findById(id)
      if (!support) {
        return res.json(responseData('SUPPORT_NOT_FOUND', {}, req, false))
      }
      if (support.status == status.toLowerCase()) {
        return res.json(
          responseData('SUPPORT_STATUS_UPDATED', support, req, true)
        )
      }

      support.status = status.toLowerCase()
      await support.save()

      return res.json(
        responseData('SUPPORT_STATUS_UPDATED', support, req, true)
      )
    } catch (err) {
      console.error('Error in admin updateSupportStatus service:', err)
      return res.json(
        responseData(err.message || 'SERVER_ERROR', {}, req, false)
      )
    }
  }
}
