const { body, param } = require("express-validator");
const { validatorMiddleware } = require("../../helpers/helper");

module.exports.validate = (method) => {
  switch (method) {

    case "creditWallet": {
      return [

        body("amount")
          .notEmpty()
          .withMessage("AMOUNT_REQUIRED")
          .isFloat({ min: 1 })
          .withMessage("INVALID_AMOUNT"),

        body("description")
          .optional()
          .isString()
          .withMessage("INVALID_DESCRIPTION"),

        validatorMiddleware
      ];
    }
    case "withdrawWallet": {
      return [

        body("amount")
          .notEmpty()
          .withMessage("AMOUNT_REQUIRED")
          .isFloat({ min: 1 })
          .withMessage("INVALID_AMOUNT"),

        validatorMiddleware
      ];
    }

    case "walletByMerchant": {
      return [

        param("merchantId")
          .notEmpty()
          .withMessage("MERCHANT_ID_REQUIRED")
          .isMongoId()
          .withMessage("INVALID_MERCHANT_ID"),

        validatorMiddleware
      ];
    }

    default:
      return [];
  }
};
