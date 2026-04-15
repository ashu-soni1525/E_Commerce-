const express = require('express');
const router = express.Router();

const { verifyToken } = require('../../middlewares/verifyToken');
const stripeCtrl = require('../../controllers/payment/stripe.controller');
const validationRule = require('../../validations/payment/stripe.validation');

// USER: Create PI
router.post(
  '/create-payment-intent',
  verifyToken,
  validationRule.validate('createPaymentIntent'),
  stripeCtrl.createPaymentIntent
);

// USER: Retrieve PI status
router.get(
  '/payment-intent/:paymentIntentId',
  verifyToken,
  stripeCtrl.getPaymentIntent
);

// ADMIN: Refund payment
router.post(
  '/refund',
  verifyToken,
  validationRule.validate('refund'),
  stripeCtrl.adminRefund
);

// ADMIN: Cancel PI
router.post(
  '/cancel-payment-intent',
  verifyToken,
  validationRule.validate('cancelPaymentIntent'),
  stripeCtrl.cancelPaymentIntent
);

module.exports = router;
