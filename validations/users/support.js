const { body, param, check, query } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

module.exports.validate = (method) => {
  switch (method) {
    case 'addLead': {
      return [
        body("title").notEmpty().withMessage("TITLE_EMPTY"),
        body("description").notEmpty().withMessage("DESCRIPTION_EMPTY"),
        validatorMiddleware
      ]
    }
  }
}