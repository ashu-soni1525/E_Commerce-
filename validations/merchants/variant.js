const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'createVariant': {
      return [
        // Required
        body('productId').notEmpty().withMessage('PRODUCT_ID_REQUIRED'),

        body('attributes')
          .notEmpty()
          .withMessage('ATTRIBUTES_REQUIRED')
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (!Array.isArray(value) || value.length === 0)
              throw new Error('ATTRIBUTES_MUST_BE_ARRAY')
            return true
          }),

        body('attributes.*.attributeId')
          .notEmpty()
          .withMessage('ATTRIBUTE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_ATTRIBUTE_ID'),

        body('attributes.*.value')
          .notEmpty()
          .withMessage('ATTRIBUTE_VALUE_REQUIRED'),

        // SKU (optional but if exists must be string)
        body('sku').optional().isString().withMessage('INVALID_SKU'),

        // Pricing & Stock
        body('price')
          .notEmpty()
          .withMessage('PRICE_REQUIRED')
          .isFloat({ min: 0 })
          .withMessage('INVALID_PRICE'),

        body('mrp')
          .notEmpty()
          .withMessage('MRP_REQUIRED')
          .isFloat({ min: 0 })
          .withMessage('INVALID_MRP'),

        // body("stock")
        //   .notEmpty()
        //   .withMessage("STOCK_REQUIRED")
        //   .isInt({ min: 0 })
        //   .withMessage("INVALID_STOCK"),

        body('maxOrderQty')
          .optional()
          .isInt({ min: 1 })
          .withMessage('INVALID_MAX_ORDER_QTY'),

        // Boolean
        body('isReturnable')
          .optional()
          .isBoolean()
          .withMessage('INVALID_RETURNABLE'),

        body('isReplaceable')
          .optional()
          .isBoolean()
          .withMessage('INVALID_REPLACEABLE'),

        // Dimensions
        body('dimensions')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_DIMENSION_OBJECT')
            return true
          }),

        body('dimensions.length')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_DIMENSION_LENGTH'),

        body('dimensions.width')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_DIMENSION_WIDTH'),

        body('dimensions.height')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_DIMENSION_HEIGHT'),

        // Package Dimensions
        body('packageDimensions')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_PACKAGE_DIMENSION_OBJECT')
            return true
          }),

        body('packageWeight')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_PACKAGE_WEIGHT'),

        // Weight
        body('weight')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_WEIGHT'),

        // GST / Tax
        body('gstPercent')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_GST_PERCENT'),

        // Extra fields
        body('packOf')
          .optional()
          .isInt({ min: 1 })
          .withMessage('INVALID_PACK_OF'),
        body('unitCount')
          .optional()
          .isInt({ min: 1 })
          .withMessage('INVALID_UNIT_COUNT'),
        body('unitName').optional().isString(),

        // Boolean Flags
        body('fragile').optional().isBoolean(),
        body('temperatureControlled').optional().isBoolean(),

        // Dates
        // body("expiryDate").optional().isISO8601().withMessage("INVALID_EXPIRY_DATE"),
        // body("manufacturedDate").optional().isISO8601().withMessage("INVALID_MANUFACTURED_DATE"),

        // Product-Related
        body('countryOfOrigin').optional().isString(),
        body('hsnCode').optional().isString(),

        // Status
        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    case 'updateVariant': {
      return [
        param('id')
          .notEmpty()
          .withMessage('VARIANT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_VARIANT_ID'),

        body('attributes')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (!Array.isArray(value))
              throw new Error('ATTRIBUTES_MUST_BE_ARRAY')
            return true
          }),

        body('attributes.*.attributeId').optional().isMongoId(),
        body('attributes.*.value').optional().notEmpty(),

        body('mrp').optional().toFloat().isFloat({ min: 0 }),
        body('price').optional().toFloat().isFloat({ min: 0 }),
        body('stock').optional().toInt().isInt({ min: 0 }),

        body('dimensions')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_DIMENSION_OBJECT')
            return true
          }),

        body('packageDimensions')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_PACKAGE_DIMENSION_OBJECT')
            return true
          }),

        body('weight').optional().toFloat().isFloat({ min: 0 }),
        body('packageWeight').optional().toFloat().isFloat({ min: 0 }),

        body('gstPercent').optional().toFloat().isFloat({ min: 0 }),
        // Boolean
        body('isReturnable')
          .optional()
          .customSanitizer((v) => v === 'true' || v === true)
          .isBoolean(),

        body('isReplaceable')
          .optional()
          .customSanitizer((v) => v === 'true' || v === true)
          .isBoolean(),

        body('fragile')
          .optional()
          .customSanitizer((v) => v === 'true' || v === true)
          .isBoolean(),

        // Dates
        body('expiryDate').optional({ checkFalsy: true }).isISO8601(),

        body('manufacturedDate').optional({ checkFalsy: true }).isISO8601(),

        body('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    case 'variantId': {
      return [
        param('id')
          .notEmpty()
          .withMessage('VARIANT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_VARIANT_ID'),
        validatorMiddleware
      ]
    }

    case 'changeStatus': {
      return [
        param('id')
          .notEmpty()
          .withMessage('VARIANT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_VARIANT_ID'),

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
