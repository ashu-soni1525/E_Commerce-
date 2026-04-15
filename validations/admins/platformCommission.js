const { body } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

exports.validate = (method) => {
  switch (method) {
    case 'create':
      return [
        body('commissionPercentage')
          .isFloat({ min: 0 })
          .withMessage('INVALID_COMMISSION_PERCENTAGE'),

        body('gatewayFeePercentage')
          .isFloat({ min: 0 })
          .withMessage('INVALID_GATEWAY_FEE'),

        body('gstPercentage')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_GST'),

        body('tdsPercentage')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_TDS'),

        validatorMiddleware
      ]
  }
}
