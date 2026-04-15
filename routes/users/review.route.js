const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/users/review')
const { uploadReviewImage } = require('../../middlewares/multerUpload')

const { addReview, updateReview } = require('../../controllers/users/review.controller')

router.post(
  '/addReview/:orderId/:productId/:variantId',
  [verifyToken, uploadReviewImage.fields([{ name: 'images', maxCount: 10 }])],
  validationRule.validate('addReview'),
  addReview
)

router.post(
  '/updateReview/:orderId/:productId/:variantId',
  [verifyToken, uploadReviewImage.fields([{ name: 'images', maxCount: 10 }])],
  validationRule.validate('addReview'),
  updateReview
)

module.exports = router
