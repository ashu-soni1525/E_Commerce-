const { body } = require('express-validator');
const { validatorMiddleware } = require('../../helpers/helper');

module.exports.validate = (method) => {
  switch (method) {

    case 'createPaymentIntent':
      return [
        body('orderId').notEmpty().withMessage('ORDER_ID_REQUIRED'),
        validatorMiddleware
      ];

    case 'refund':
      return [
        body('orderId').notEmpty().withMessage('ORDER_ID_REQUIRED'),
        body('amount')
          .notEmpty()
          .withMessage('AMOUNT_REQUIRED')
          .isNumeric()
          .withMessage('INVALID_AMOUNT'),
        validatorMiddleware
      ];

    case 'cancelPaymentIntent':
      return [
        body('paymentIntentId')
          .notEmpty()
          .withMessage('PAYMENT_INTENT_ID_REQUIRED'),
        validatorMiddleware
      ];
  }
};
