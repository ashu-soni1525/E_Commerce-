// /validations/merchants/payout.js

const { body } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    /**
     * MERCHANT → REQUEST PAYOUT VALIDATION
     */
    case 'createPayoutRequest': {
      return [
        body('amount')
          .notEmpty()
          .withMessage('AMOUNT_REQUIRED')
          .isNumeric()
          .withMessage('AMOUNT_MUST_BE_NUMBER')
          .custom((value) => value > 0)
          .withMessage('AMOUNT_MUST_BE_GREATER_THAN_ZERO'),

        body('method')
          .optional()
          .isIn(['bank_transfer', 'upi', 'manual'])
          .withMessage('INVALID_PAYOUT_METHOD'),

        body('notes')
          .optional()
          .isString()
          .withMessage('NOTES_MUST_BE_STRING'),

        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
