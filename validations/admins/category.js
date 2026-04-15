const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'createCategory': {
      return [
        body('name')
          .notEmpty()
          .withMessage('CATEGORY_NAME_REQUIRED'),

        body('parentId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_PARENT_ID'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }
    case 'updateCategory': {
      return [
        param('id')
          .notEmpty()
          .withMessage('CATEGORY_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        body('name')
          .optional()
          .notEmpty()
          .withMessage('CATEGORY_NAME_REQUIRED'),

        body('parentId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_PARENT_ID'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }
    case 'deleteCategory': {
      return [
        param('id')
          .notEmpty()
          .withMessage('CATEGORY_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        validatorMiddleware
      ]
    }
    case 'categoryId': {
      return [
        param('id')
          .notEmpty()
          .withMessage('CATEGORY_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
