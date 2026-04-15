const mongoose = require('mongoose')
const { responseData } = require('../../helpers/responseData')
const Review = require('../../models/review.model')
const Product = require('../../models/product.model')
const Order = require('../../models/order.model')
const Variant = require('../../models/variant.model')
const moment = require('moment')
const { isEmpty } = require('lodash')

module.exports = {
  addReview: async (req, res) => {
    try {
      let { orderId, productId, variantId } = req.params
      let { rating, review } = req.body
      let userId = req.user._id
      rating = Number(rating)

      if (!mongoose.Types.ObjectId.isValid(orderId)) {
        return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      }

      if (rating <= 0 || rating > 5) {
        return res.json(responseData('RATING_INVALID', {}, req, false))
      }

      if (review != '' && (review?.length < 20 || review?.length > 1000)) {
        return res.json(responseData('REVIEW_INVALID', {}, req, false))
      }

      let [productCheck, existingReview, order] = await Promise.all([
        Product.findOne({ _id: productId }).select('_id type'),
        Review.find({
          userId: mongoose.Types.ObjectId(userId),
          orderId: mongoose.Types.ObjectId(orderId),
          productId: mongoose.Types.ObjectId(productId),
          $or: [
            { variantId: mongoose.Types.ObjectId(variantId) },
            { variantId: null }
          ]
        }),
        Order.find({
          items: {
            $elemMatch: {
              productId: mongoose.Types.ObjectId(productId),
              $or: [
                { variantId: mongoose.Types.ObjectId(variantId) },
                { variantId: null }
              ]
            }
          },
          userId: mongoose.Types.ObjectId(userId),
          parentOrderId: mongoose.Types.ObjectId(orderId)
        })
      ])

      if (existingReview.length) {
        return res.json(responseData('REVIEW_ALREADY_EXISTS', {}, req, false))
      }

      if (!order[0]?._id || !order[0]?.deliveredAt) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
      }

      const currentTime = moment()
      const timeDifference = currentTime.diff(order[0]?.deliveredAt, 'seconds')

      if (timeDifference > 604800) {
        // 7 days = 604800 seconds
        return res.json(responseData('REVIEW_TIME_EXPIRED', {}, req, false))
      }

      if (!productCheck?._id) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      let images = []
      if (req.files) {
        if (req.files.images) {
          images = req.files.images.map((f) => f.path)
        }
      }

      const newReview = await Review.create({
        userId: mongoose.Types.ObjectId(userId),
        orderId: mongoose.Types.ObjectId(orderId),
        productId: mongoose.Types.ObjectId(productId),
        variantId:
          variantId != null ? mongoose.Types.ObjectId(variantId) : null,
        rating,
        review,
        images
      })

      await Order.updateOne(
        {
          parentOrderId: mongoose.Types.ObjectId(orderId)
        },
        {
          $set: {
            'items.$[item].reviewId': mongoose.Types.ObjectId(newReview._id)
          }
        },
        {
          arrayFilters: [
            {
              $and: [
                { 'item.productId': mongoose.Types.ObjectId(productId) },
                {
                  $or: [
                    { 'item.variantId': mongoose.Types.ObjectId(variantId) },
                    { 'item.variantId': null }
                  ]
                }
              ]
            }
          ]
        }
      )

      if (variantId == null) {
        await Product.updateOne(
          {
            _id: mongoose.Types.ObjectId(productId)
          },
          [
            {
              $set: {
                'rating.totalReviews': { $add: ['$rating.totalReviews', 1] },
                'rating.rating': {
                  $round: [
                    {
                      $divide: [
                        {
                          $add: [
                            {
                              $multiply: [
                                '$rating.rating',
                                '$rating.totalReviews'
                              ]
                            },
                            rating
                          ]
                        },
                        {
                          $add: ['$rating.totalReviews', 1]
                        }
                      ]
                    },
                    1
                  ]
                }
              }
            }
          ]
        )
      } else {
        await Variant.updateOne(
          {
            _id: mongoose.Types.ObjectId(variantId),
            productId: mongoose.Types.ObjectId(productId)
          },
          [
            {
              $set: {
                'rating.totalReviews': { $add: ['$rating.totalReviews', 1] },
                'rating.rating': {
                  $round: [
                    {
                      $divide: [
                        {
                          $add: [
                            {
                              $multiply: [
                                '$rating.rating',
                                '$rating.totalReviews'
                              ]
                            },
                            rating
                          ]
                        },
                        {
                          $add: ['$rating.totalReviews', 1]
                        }
                      ]
                    },
                    1
                  ]
                }
              }
            }
          ]
        )
      }

      return res.json(responseData('REVIEW_ADDED_SUCCESS', {}, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  updateReview: async (req, res) => {
    try {
      let { orderId, productId, variantId } = req.params
      let { rating, review } = req.body
      let userId = req.user._id
      rating = Number(rating)

      if (!mongoose.Types.ObjectId.isValid(orderId)) {
        return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      }

      if (rating <= 0 || rating > 5) {
        return res.json(responseData('RATING_INVALID', {}, req, false))
      }

      if (review != '' && (review?.length < 50 || review?.length > 1000)) {
        return res.json(responseData('REVIEW_INVALID', {}, req, false))
      }

      let [productCheck, existingReview, order] = await Promise.all([
        Product.findOne({ _id: productId }).select('_id type'),
        Review.find({
          userId: mongoose.Types.ObjectId(userId),
          productId: mongoose.Types.ObjectId(productId),
          $or: [
            { variantId: mongoose.Types.ObjectId(variantId) },
            { variantId: null }
          ]
        }),
        Order.find({
          items: {
            $elemMatch: {
              productId: mongoose.Types.ObjectId(productId),
              $or: [
                { variantId: mongoose.Types.ObjectId(variantId) },
                { variantId: null }
              ]
            }
          },
          userId: mongoose.Types.ObjectId(userId),
          parentOrderId: mongoose.Types.ObjectId(orderId)
        })
      ])

      if (!order[0]?._id || !order[0]?.deliveredAt) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
      }

      const currentTime = moment()
      const timeDifference = currentTime.diff(order[0]?.deliveredAt, 'seconds')

      if (timeDifference > 604800) {
        // 7 days = 604800 seconds
        return res.json(responseData('REVIEW_TIME_EXPIRED', {}, req, false))
      }

      if (!productCheck?._id) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      if (!existingReview.length) {
        return res.json(responseData('REVIEW_EMPTY', {}, req, false))
      }

      let images = []
      if (req.files) {
        if (req.files.images) {
          images = req.files.images.map((f) => f.path)
        }
      }

      const newReview = await Review.findOneAndUpdate(
        {
          userId: mongoose.Types.ObjectId(userId),
          productId: mongoose.Types.ObjectId(productId),
          variantId:
            variantId != null ? mongoose.Types.ObjectId(variantId) : null
        },
        {
          rating,
          review,
          images
        },
        {
          returnDocument: 'before'
        }
      )

      const ratingDiff = rating - newReview.rating

      if (variantId == null) {
        await Product.updateOne(
          {
            _id: mongoose.Types.ObjectId(productId)
          },
          [
            {
              $set: {
                'rating.rating': {
                  $round: [
                    {
                      $divide: [
                        {
                          $add: [
                            {
                              $multiply: [
                                '$rating.rating',
                                '$rating.totalReviews'
                              ]
                            },
                            ratingDiff
                          ]
                        },
                        '$rating.totalReviews'
                      ]
                    },
                    1 
                  ]
                }
              }
            }
          ]
        )
      } else {
        await Variant.updateOne(
          {
            _id: mongoose.Types.ObjectId(variantId),
            productId: mongoose.Types.ObjectId(productId)
          },
          [
            {
              $set: {
                'rating.rating': {
                  $round: [
                    {
                      $divide: [
                        {
                          $add: [
                            {
                              $multiply: [
                                '$rating.rating',
                                '$rating.totalReviews'
                              ]
                            },
                            ratingDiff
                          ]
                        },
                        '$rating.totalReviews'
                      ]
                    },
                    1
                  ]
                }
              }
            }
          ]
        )
      }

      return res.json(responseData('REVIEW_ADDED_SUCCESS', {}, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
