// routes/users/orderPayment.routes.js
const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')

const validation = require('../../validations/users/orderPayment')
const orderController = require('../../controllers/admins/order.controller')

//    ADMIN – CAPTURE PAYMENT
// router.post(
//   '/capture',
//   validation.validate('capturePayment'),
//   orderController.capturePayment
// )

//    ADMIN – REFUND PAYMENT
router.post(
  '/:returnId/pay',
  [verifyToken],
  validation.validate('refundPayment'),
  orderController.refundPayment
)

module.exports = router
