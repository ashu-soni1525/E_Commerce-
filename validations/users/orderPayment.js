// validations/users/orderPayment.validation.js
const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {

    /** -----------------------------
     * CREATE PAYMENT INTENT (USER)
     * body: { parentOrderId, idempotencyKey? }
     --------------------------------*/
    case 'createPaymentIntent': {
      return [
        body('parentOrderId')
          .notEmpty().withMessage('PARENT_ORDER_ID_REQUIRED')
          .isMongoId().withMessage('INVALID_PARENT_ORDER_ID'),
        // idempotency key optional
        validatorMiddleware
      ]
    }

    /** -----------------------------
     * ADMIN CAPTURE PAYMENT
     * body: { paymentIntentId? , orderId? }
     --------------------------------*/
    case 'capturePayment': {
      return [
        body('paymentIntentId')
          .optional()
          .isString().withMessage('INVALID_PAYMENT_INTENT'),
        body('orderId')
          .optional()
          .isMongoId().withMessage('INVALID_ORDER_ID'),
        validatorMiddleware
      ]
    }

    /** -----------------------------
     * ADMIN REFUND PAYMENT
     * body: { orderId?, chargeId?, amount?, reason? }
     --------------------------------*/
    case 'refundPayment': {
      return [
        body('orderId')
          .optional()
          .isMongoId().withMessage('INVALID_ORDER_ID'),
        body('chargeId')
          .optional()
          .isString().withMessage('INVALID_CHARGE_ID'),
        body('amount')
          .optional()
          .isNumeric().withMessage('INVALID_REFUND_AMOUNT'),
        body('reason')
          .optional()
          .isString().withMessage('INVALID_REFUND_REASON'),
        validatorMiddleware
      ]
    }

    case 'refund': {
      return [
        body('orderId')
          .notEmpty()
          .withMessage("PRODUCT_ID_REQUIRED")
          .isMongoId().withMessage('INVALID_ORDER_ID'),
        body('productId')
          .notEmpty()
          .withMessage("ORDER_ID_REQUIRED")
          .isMongoId().withMessage('INVALID_PRODUCT_ID'),
        body('customerReasonCode')
          .notEmpty()
          .withMessage("RETURN_CODE_REQUIRED"),
        body('customerComment')
          .notEmpty()
          .withMessage("CUSTOMER_COMMENT_REQUIRED"),
        body('resolutionType')
          .notEmpty()
          .withMessage("RESOLUTION_TYPE_REQUIRED"),
        body('quantityRequest')
          .isNumeric()
          .notEmpty()
          .withMessage("INVALID_QUANTITY"),
        validatorMiddleware
      ]
    }

    case 'cancelOrder': {
      return [
        body('reasonCode')
          .notEmpty()
          .withMessage("CANCEL_CODE_REQUIRED"),
        body('reason')
          .notEmpty()
          .withMessage("REASON_REQUIRED"),
        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
