const mongoose = require('mongoose')
const { responseData } = require('../../helpers/responseData')
const Review = require('../../models/review.model')
const Product = require('../../models/product.model')

const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

module.exports = {
  productReview: async (req, res) => {
    try {
      let { productId, variantId } = req.params
      let { status, page, pageSize, startDate, endDate, user, searchTerm } =
        req.query
      const userId = req.user._id

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        productId = null
      } else {
        productId = mongoose.Types.ObjectId(productId)
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      } else {
        variantId = mongoose.Types.ObjectId(variantId)
      }

      // const validProduct = await Product.exists({
      //   _id: productId,
      //   merchantId: mongoose.Types.ObjectId(userId)
      // })

      // if (!validProduct?._id) {
      //   return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      // }

      page = Number(page) || 1
      pageSize = Number(pageSize) || 10
      const skip = (page - 1) * pageSize

      const matchStage =
        productId === null ? { variantId } : { productId, variantId }

      if (status) {
        matchStage.status = status
      }

      if (
        endDate != 'false' &&
        startDate != 'false' &&
        (endDate || startDate)
      ) {
        matchStage.createdAt = {}

        if (startDate && startDate != 'false' && startDate != '') {
          matchStage.createdAt.$gte = new Date(startDate)
        }
        if (endDate && endDate != 'false' && endDate != '') {
          matchStage.createdAt.$lte = new Date(endDate)
        }
      }

      if (user) {
        matchStage.userId = new mongoose.Types.ObjectId(user)
      }

      const queryResult = await Review.aggregate([
        { $match: matchStage },

        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user'
          }
        },
        { $unwind: '$user' },

        {
          $match: searchTerm
            ? {
                $or: [
                  { review: { $regex: searchTerm, $options: 'i' } },
                  { 'user.fullName': { $regex: searchTerm, $options: 'i' } }
                ]
              }
            : {}
        },

        {
          $project: {
            rating: 1,
            review: 1,
            createdAt: 1,
            images: 1,
            'user.fullName': 1
          }
        },

        {
          $addFields: {
            images: {
              $map: {
                input: '$images',
                as: 'img',
                in: {
                  $cond: [
                    { $eq: ['$$img', ''] },
                    '',
                    // { $concat: [MEDIA_BASE, '$$img'] }
                    {
                      $cond: [
                        {
                          $regexMatch: { input: '$$img', regex: /^https?:\/\// }
                        },
                        '$$img',
                        { $concat: [MEDIA_BASE, '$$img'] }
                      ]
                    }
                  ]
                }
              }
            }
          }
        },
        {
          $facet: {
            docs: [{ $skip: skip }, { $limit: pageSize }],
            meta: [{ $count: 'totalDocs' }]
          }
        }
      ])

      queryResult[0].page = page
      queryResult[0].pageSize = pageSize
      queryResult[0].totalDocs = queryResult[0].meta[0]?.totalDocs

      delete queryResult[0].meta

      return res.json(responseData('GET_LIST', queryResult, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
