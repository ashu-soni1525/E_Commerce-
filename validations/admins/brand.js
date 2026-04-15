const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'createBrand': {
      return [
        body('name')
          .notEmpty()
          .withMessage('BRAND_NAME_REQUIRED'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }
    case 'updateBrand': {
      return [
        param('id')
          .notEmpty()
          .withMessage('BRAND_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_BRAND_ID'),

        body('name')
          .optional()
          .notEmpty()
          .withMessage('BRAND_NAME_REQUIRED'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }
    case 'deleteBrand': {
      return [
        param('id')
          .notEmpty()
          .withMessage('BRAND_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_BRAND_ID'),

        validatorMiddleware
      ]
    }
    case 'brandId': {
      return [
        param('id')
          .notEmpty()
          .withMessage('BRAND_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_BRAND_ID'),

        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
