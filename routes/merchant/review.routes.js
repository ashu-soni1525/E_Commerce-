const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/merchants/support')

const {
  productReview
} = require('../../controllers/merchant/review.controller')

router
  .get('/product/:productId/:variantId', [verifyToken], productReview)

module.exports = router
