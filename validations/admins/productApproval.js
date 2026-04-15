const { body, param } = require('express-validator')
const mongoose = require('mongoose')

module.exports.validate = (method) => {
  switch (method) {
    case 'listProducts': {
      return [
        body('page').optional().isInt({ min: 1 }).withMessage('INVALID_PAGE'),
        body('pageSize')
          .optional()
          .isInt({ min: 1 })
          .withMessage('INVALID_PAGE_SIZE'),
        body('keyword').optional().isString(),
        body('status')
          .optional()
          .isIn(['pending', 'active', 'inactive', 'rejected'])
          .withMessage('INVALID_STATUS'),
        body('merchantId')
          .optional()
          .custom((v) => !v || mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_MERCHANT_ID'),
        body('categoryId')
          .optional()
          .custom((v) => !v || mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_CATEGORY_ID')
      ]
    }

    case 'productDetails': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_PRODUCT_ID')
      ]
    }

    case 'approveProduct': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_PRODUCT_ID')
      ]
    }

    case 'rejectProduct': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_PRODUCT_ID'),
        body('reason').notEmpty().withMessage('REJECTION_REASON_REQUIRED')
      ]
    }

    case 'changeProductStatus': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_PRODUCT_ID'),
        body('status')
          .notEmpty()
          .isIn(['active', 'inactive', 'rejected'])
          .withMessage('INVALID_STATUS'),
        body('reason').optional().isString()
      ]
    }

    case 'bulkApproveProduct': {
      return [
        body('ids').isArray({ min: 1 }).withMessage('INVALID_IDS_ARRAY'),
        body('ids.*')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_PRODUCT_ID_IN_LIST')
      ]
    }

    case 'listVariants': {
      return [
        body('page').optional().isInt({ min: 1 }).withMessage('INVALID_PAGE'),
        body('pageSize')
          .optional()
          .isInt({ min: 1 })
          .withMessage('INVALID_PAGE_SIZE'),
        body('keyword').optional().isString(),
        body('status')
          .optional()
          .isIn(['pending', 'active', 'inactive', 'rejected'])
          .withMessage('INVALID_STATUS'),
        body('merchantId')
          .optional()
          .custom((v) => !v || mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_MERCHANT_ID'),
        body('productId')
          .optional()
          .custom((v) => !v || mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_PRODUCT_ID')
      ]
    }

    case 'variantDetails': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_VARIANT_ID')
      ]
    }

    case 'approveVariant': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_VARIANT_ID')
      ]
    }

    case 'rejectVariant': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_VARIANT_ID'),
        body('reason').notEmpty().withMessage('REJECTION_REASON_REQUIRED')
      ]
    }

    case 'changeVariantStatus': {
      return [
        param('id')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_VARIANT_ID'),
        body('status')
          .notEmpty()
          .isIn(['active', 'inactive', 'rejected'])
          .withMessage('INVALID_STATUS'),
        body('reason').optional().isString()
      ]
    }

    case 'bulkApproveVariant': {
      return [
        body('ids').isArray({ min: 1 }).withMessage('INVALID_IDS_ARRAY'),
        body('ids.*')
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage('INVALID_VARIANT_ID_IN_LIST')
      ]
    }

    // case 'variantDetails': {
    //   return [
    //     param('id')
    //       .custom((v) => mongoose.Types.ObjectId.isValid(v))
    //       .withMessage('INVALID_VARIANT_ID')
    //   ]
    // }

    // case 'variantBulkApprove': {
    //   return [
    //     body('ids').isArray({ min: 1 }).withMessage('INVALID_IDS_ARRAY'),

    //     body('ids.*')
    //       .custom((v) => mongoose.Types.ObjectId.isValid(v))
    //       .withMessage('INVALID_VARIANT_ID_IN_LIST')
    //   ]
    // }

    default:
      return []
  }
}
