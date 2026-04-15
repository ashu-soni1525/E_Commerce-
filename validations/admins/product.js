const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'createProduct': {
      return [
        body('name')
          .notEmpty()
          .withMessage('PRODUCT_NAME_REQUIRED'),

        body('categoryId')
          .notEmpty()
          .withMessage('CATEGORY_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        body('brandId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_BRAND_ID'),

        body('price')
          .notEmpty()
          .withMessage('PRICE_REQUIRED')
          .isNumeric()
          .withMessage('INVALID_PRICE'),

        body('stock')
          .notEmpty()
          .withMessage('STOCK_REQUIRED')
          .isNumeric()
          .withMessage('INVALID_STOCK'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }
    case 'updateProduct': {
      return [
        param('id')
          .notEmpty()
          .withMessage('PRODUCT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_PRODUCT_ID'),

        body('name')
          .optional()
          .notEmpty()
          .withMessage('PRODUCT_NAME_REQUIRED'),

        body('categoryId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        body('brandId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_BRAND_ID'),

        body('price')
          .optional()
          .isNumeric()
          .withMessage('INVALID_PRICE'),

        body('stock')
          .optional()
          .isNumeric()
          .withMessage('INVALID_STOCK'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }
    case 'productId': {
      return [
        param('id')
          .notEmpty()
          .withMessage('PRODUCT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_PRODUCT_ID'),
        validatorMiddleware
      ]
    }
    case 'changeStatus': {
      return [
        param('id')
          .notEmpty()
          .withMessage('PRODUCT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_PRODUCT_ID'),

        body('status')
          .notEmpty()
          .withMessage('STATUS_REQUIRED')
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
