const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'qcUpdate':
      return [
        param('returnId')
          .notEmpty()
          .withMessage('RETURN_ID_REQUIRED'),

        body('qcStatus')
          .isIn(['PASSED', 'FAILED'])
          .withMessage('INVALID_QC_STATUS'),

        validatorMiddleware
      ]
  }
}
