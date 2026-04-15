const { body, param, check, query } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'addReview': {
      return [
        body("rating").notEmpty().withMessage("RATING_EMPTY"),
        validatorMiddleware
      ]
    }
  }
}