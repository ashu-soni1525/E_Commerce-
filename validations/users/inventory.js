const { body, param , query} = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {

    case 'reserveStock': {
      return [
        body('variantId').notEmpty().withMessage('VARIANT_ID_REQUIRED'),
        body('qty').notEmpty().isNumeric().withMessage('INVALID_QTY'),

        validatorMiddleware
      ]
    }

    case 'confirmStock': {
      return [
        body('variantId').notEmpty().withMessage('VARIANT_ID_REQUIRED'),
        body('qty').notEmpty().isNumeric().withMessage('INVALID_QTY'),

        validatorMiddleware
      ]
    }

    case 'stockLog': {
      return [
        query('page').optional().isNumeric(),
        query('pageSize').optional().isNumeric(),
        query('variantId').optional(),
        query('merchantId').optional(),

        validatorMiddleware
      ]
    }


    default:
      return []
  }
}
