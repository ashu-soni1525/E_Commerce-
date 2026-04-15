const { body, param, check } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'createProduct': {
      return [
        // Required fields
        body('title').notEmpty().withMessage('PRODUCT_TITLE_REQUIRED'),

        body('description')
          .notEmpty()
          .withMessage('PRODUCT_DESCRIPTION_REQUIRED'),

        body('categoryId')
          .notEmpty()
          .withMessage('CATEGORY_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        body('brandId')
          .notEmpty()
          .withMessage('BRAND_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_BRAND_ID'),

        // Pricing
        // body('price')
        //   .optional()
        // .notEmpty()
        // .withMessage('PRICE_REQUIRED')
        // .isFloat({ min: 0 })
        // .withMessage('INVALID_PRICE'),

        // body('mrp')
        //   .notEmpty()
        //   .withMessage('MRP_REQUIRED')
        //   .isFloat({ min: 0 })
        //   .withMessage('INVALID_MRP'),

        // Attributes
        body('attributes')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (!Array.isArray(value))
              throw new Error('ATTRIBUTES_MUST_BE_ARRAY')
            return true
          }),

        body('attributes.*.attributeId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_ATTRIBUTE_ID'),

        body('attributes.*.value')
          .optional()
          .notEmpty()
          .withMessage('ATTRIBUTE_VALUE_REQUIRED'),

        // Warranty
        body('warranty')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object') {
              throw new Error('INVALID_WARRANTY_OBJECT')
            }
            return true
          }),

        body('warranty.duration')
          .optional()
          .isString()
          .withMessage('INVALID_WARRANTY_DURATION'),

        body('warranty.type')
          .optional()
          .isString()
          .withMessage('INVALID_WARRANTY_TYPE'),

        // Manufacturer Details
        body('manufacturerDetails')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_MANUFACTURER_OBJECT')
            return true
          }),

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

        body('packageDimensions.length')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_PACKAGE_DIMENSION_LENGTH'),

        body('packageDimensions.width')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_PACKAGE_DIMENSION_WIDTH'),

        body('packageDimensions.height')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_PACKAGE_DIMENSION_HEIGHT'),

        // Numeric optional fields
        body('weight')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_WEIGHT'),

        body('packageWeight')
          .optional()
          .isFloat({ min: 0 })
          .withMessage('INVALID_PACKAGE_WEIGHT'),

        // body('gstPercent')
        //   .optional()
        //   .isFloat({ min: 0 })
        //   .withMessage('INVALID_GST_PERCENT'),

        // body('returnWindow')
        //   .optional()
        //   .isInt({ min: 0, max: 90 })
        //   .withMessage('INVALID_RETURN_WINDOW'),

        // body('procurementSLA')
        //   .optional()
        //   .isInt({ min: 0 })
        //   .withMessage('INVALID_PROCUREMENT_SLA'),

        // Boolean Fields
        // body('returnable')
        //   .optional()
        //   // .isBoolean()
        //   .withMessage('INVALID_RETURNABLE'),

        // body('replaceable')
        //   .optional()
        //   // .isBoolean()
        //   .withMessage('INVALID_REPLACEABLE'),

        // SEO
        body('metaTitle').optional().isString(),
        body('metaDescription').optional().isString(),
        body('metaKeywords').optional().isString(),

        validatorMiddleware
      ]
    }

    case 'updateProduct': {
      return [
        param('id').notEmpty().isMongoId().withMessage('INVALID_PRODUCT_ID'),

        body('title').optional().notEmpty().withMessage('INVALID_TITLE'),

        body('description')
          .optional()
          .notEmpty()
          .withMessage('INVALID_DESCRIPTION'),

        // body('price').optional().isFloat({ min: 0 }),
        body('price')
          .optional({ nullable: true })
          .custom((value) => {
            console.log('Validator price:', value)
            if (value === null) return true
            if (value === '') return true
            if (isNaN(Number(value))) throw new Error('INVALID_PRICE')
            if (Number(value) < 0) throw new Error('INVALID_PRICE')
            return true
          }),

        body('mrp')
          .optional({ nullable: true })
          .custom((value) => {
            console.log('Validator mrp:', value)
            if (value === null) return true
            if (value === '') return true
            if (isNaN(Number(value))) throw new Error('INVALID_MRP')
            if (Number(value) < 0) throw new Error('INVALID_MRP')
            return true
          }),

        // body('mrp').optional().isFloat({ min: 0 }),

        body('categoryId').optional().isMongoId(),

        body('brandId').optional().isMongoId(),

        // Attributes
        body('attributes')
          .optional()
          .custom((value) => {
            console.log('🔵 Validator: attributes raw:', value)
            if (typeof value === 'string') value = JSON.parse(value)
            if (!Array.isArray(value))
              throw new Error('ATTRIBUTES_MUST_BE_ARRAY')
            return true
          }),

        body('attributes.*.attributeId').optional().isMongoId(),
        body('attributes.*.value').optional().notEmpty(),

        // Dimensions
        body('dimensions')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_DIMENSION_OBJECT')
            return true
          }),

        // Package Dimensions
        body('packageDimensions')
          .optional()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_PACKAGE_DIMENSION_OBJECT')
            return true
          }),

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
        param('id').notEmpty().isMongoId().withMessage('INVALID_PRODUCT_ID'),

        body('status')
          .notEmpty()
          .withMessage('STATUS_REQUIRED')
          .isIn(['active', 'inactive', 'pending', 'rejected'])
          .withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    case 'getAllBrands': {
      return [
        check('keyword').optional().isString().withMessage('INVALID_KEYWORD'),

        validatorMiddleware
      ]
    }

    case 'getAllLeafCategories': {
      return [
        check('keyword').optional().isString().withMessage('INVALID_KEYWORD'),

        validatorMiddleware
      ]
    }

    case 'getAttributesByCategory': {
      return [
        param('categoryId')
          .notEmpty()
          .withMessage('CATEGORY_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_CATEGORY_ID'),

        validatorMiddleware
      ]
    }

    case 'status': {
      return [
        body('status').notEmpty().withMessage('INVALID_STATUS'),

        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
