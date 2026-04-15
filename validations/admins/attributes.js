const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'createAttribute': {
      return [
        // Name
        body('name')
          .notEmpty()
          .withMessage('ATTRIBUTE_NAME_REQUIRED')
          .isString()
          .withMessage('INVALID_ATTRIBUTE_NAME'),

        // Type
        body('type')
          .notEmpty()
          .withMessage('ATTRIBUTE_TYPE_REQUIRED')
          .isString()
          .withMessage('INVALID_ATTRIBUTE_TYPE'),

        // Input Type
        body('inputType')
          .optional()
          .isIn([
            'text',
            'number',
            'select',
            'boolean',
            'multi-select',
            'Dimension'
          ])
          .withMessage('INVALID_INPUT_TYPE'),

        body('values')
          .optional()
          .custom((value, { req }) => {
            if (typeof value === 'string') value = JSON.parse(value)
            const inputType = req.body.inputType

            if (
              ['select', 'multi-select', 'color-picker'].includes(inputType)
            ) {
              if (!Array.isArray(value) || value.length === 0) {
                throw new Error('ATTRIBUTE_VALUES_REQUIRED')
              }
            }
            return true
          }),

        body('values.*.value')
          .optional()
          .notEmpty()
          .withMessage('VALUE_REQUIRED'),

        body('values.*.label')
          .optional()
          .isString()
          .withMessage('INVALID_VALUE_LABEL'),

        // Validation Rules
        body('validation')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object') {
              throw new Error('INVALID_VALIDATION_OBJECT')
            }
            return true
          }),

        // body("validation.min")
        //   .optional()
        //   .isFloat()
        //   .withMessage("INVALID_VALIDATION_MIN"),

        // body("validation.max")
        //   .optional()
        //   .isFloat()
        //   .withMessage("INVALID_VALIDATION_MAX"),

        // body("validation.regex")
        //   .optional()
        //   .isString()
        //   .withMessage("INVALID_VALIDATION_REGEX"),

        // Scope (global / category)
        body('scope')
          .optional()
          .isIn(['global', 'category'])
          .withMessage('INVALID_SCOPE'),

        // Categories (only if scope = category)
        body('categories')
          .optional()
          .custom((value, { req }) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (req.body.scope === 'category') {
              if (!Array.isArray(value) || value.length === 0) {
                throw new Error('CATEGORY_IDS_REQUIRED')
              }
            }
            return true
          }),

        body('categories.*')
          .optional()
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        // Status
        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    case 'updateAttribute': {
      return [
        param('id').notEmpty().isMongoId().withMessage('INVALID_ATTRIBUTE_ID'),

        body('name')
          .optional()
          .notEmpty()
          .withMessage('INVALID_ATTRIBUTE_NAME'),

        body('type').optional().isString(),

        body('inputType')
          .optional()
          .isIn([
            'text',
            'number',
            'boolean',
            'date',
            'select',
            'multi-select',
            'color-picker'
          ])
          .withMessage('INVALID_INPUT_TYPE'),

        body('values')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (!Array.isArray(value)) {
              throw new Error('INVALID_VALUES_ARRAY')
            }
            return true
          }),

        body('values.*.value').optional().notEmpty(),
        body('values.*.label').optional().isString(),

        body('validation')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object') {
              throw new Error('INVALID_VALIDATION_OBJECT')
            }
            return true
          }),

        body('categories')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (!Array.isArray(value)) {
              throw new Error('INVALID_CATEGORIES_ARRAY')
            }
            return true
          }),

        body('categories.*')
          .optional()
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    case 'attributeId': {
      return [
        param('id')
          .notEmpty()
          .withMessage('ATTRIBUTE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_ATTRIBUTE_ID'),
        validatorMiddleware
      ]
    }

    case 'changeStatus': {
      return [
        param('id').isMongoId().withMessage('INVALID_ATTRIBUTE_ID'),
        body('status')
          .notEmpty()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),
        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
