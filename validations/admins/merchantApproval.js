const { validatorMiddleware } = require('../../helpers/helper')
const { param, body } = require('express-validator')

module.exports.validate = (method) => {
  switch (method) {
    case 'approveMerchant': {
      return [
        param('id').isMongoId().withMessage('INVALID_MERCHANT_ID'),

        body('action')
          .notEmpty()
          .withMessage('ACTION_REQUIRED')
          .isIn(['approve', 'reject'])
          .withMessage('INVALID_ACTION'),

        body('rejectionReason').custom((value, { req }) => {
          if (
            req.body.action === 'reject' &&
            (!value || value.trim().length < 5)
          ) {
            throw new Error('REJECTION_REASON_REQUIRED')
          }
          return true
        })
      ]
    }

    case 'merchantList': {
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
          .withMessage('INVALID_STATUS')
      ]
    }

    case 'merchantDetails': {
      return [param('id').isMongoId().withMessage('INVALID_MERCHANT_ID')]
    }

    case 'changeStatus': {
      return [
        param('id').isMongoId().withMessage('INVALID_MERCHANT_ID'),
        body('status')
          .notEmpty()
          .isIn(['active', 'inactive', 'rejected'])
          .withMessage('INVALID_STATUS'),
        validatorMiddleware
      ]
    }
  }
}
