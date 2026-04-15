// routes/users/orderPayment.routes.js
const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')

const validation = require('../../validations/users/orderPayment')
const orderController = require('../../controllers/users/order.controller')

const { uploadReturnImage } = require('../../middlewares/multerUpload')

//    USER – CREATE PAYMENT INTENT
router.post(
  '/create-intent',
  [verifyToken],
  validation.validate('createPaymentIntent'),
  orderController.createPaymentIntent
)

//    ADMIN – CAPTURE PAYMENT
router.post(
  '/capture',
  validation.validate('capturePayment'),
  orderController.capturePayment
)

//    ADMIN – REFUND PAYMENT
router.post(
  '/refund',
  validation.validate('refundPayment'),
  orderController.refundPayment
)

  router.get('/list', [verifyToken], orderController.orderList)
  router.get('/return/list', [verifyToken], orderController.returnOrderList)
  router.get('/return/:id', [verifyToken], orderController.returnOrderDetail)
  router.get('/:orderId/:productId/:variantId', [verifyToken], orderController.orderDetail)
  router.post('/return', [verifyToken, uploadReturnImage.fields([{ name: 'images', maxCount: 10 }])], validation.validate('refund'), orderController.returnOrder)
  router.post('/cancel/:orderId/:productId/:variantId', [verifyToken], validation.validate('cancelOrder'), orderController.cancelOrder)


module.exports = router
