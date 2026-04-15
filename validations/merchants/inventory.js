const { body, param , query} = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'updateStock': {
      return [
        body('variantId').notEmpty().withMessage('VARIANT_ID_REQUIRED'),
        body('quantity')
          .notEmpty()
          .isNumeric()
          .withMessage('QUANTITY_REQUIRED'),
        body('operation')
          .optional()
          .isIn(['set', 'increase', 'decrease'])
          .withMessage('INVALID_OPERATION')
      ]
    }

    case 'bulkUpdateStock': {
      return [body('items').isArray({ min: 1 }).withMessage('ITEMS_REQUIRED')]
    }

    case 'reserveStock': {
      return [
        body('variantId').notEmpty().withMessage('VARIANT_ID_REQUIRED'),
        body('qty').notEmpty().isNumeric().withMessage('INVALID_QTY')
      ]
    }

    case 'confirmStock': {
      return [
        body('variantId').notEmpty().withMessage('VARIANT_ID_REQUIRED'),
        body('qty').notEmpty().isNumeric().withMessage('INVALID_QTY')
      ]
    }

    case 'stockLog': {
      return [
        query('page').optional().isNumeric(),
        query('pageSize').optional().isNumeric(),
        query('variantId').optional(),
        query('merchantId').optional()
      ]
    }

    case 'lowStockAlerts': {
      return [
        query('merchantId').optional(),
        query('threshold').optional().isNumeric()
      ]
    }

    case 'adjustWarehouseStock': {
      return [
        body('variantId').notEmpty().withMessage('VARIANT_ID_REQUIRED'),
        body('operation')
          .optional()
          .isIn(['transfer'])
          .withMessage('INVALID_OPERATION')
      ]
    }

    default:
      return []
  }
}
