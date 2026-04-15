const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'updateReturnStatus': {
      return [
        body('status')
          .notEmpty()
          .withMessage('RETURN_STATUS_REQUIRED'),

        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
