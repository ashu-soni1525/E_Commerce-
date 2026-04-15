const { body, param, query } = require("express-validator");
const { validatorMiddleware } = require("../../helpers/helper");

module.exports.validate = (method) => {
  switch (method) {
    case "addAddress": {
      return [
        // --- Required main fields ---
        body("fullName").notEmpty().withMessage("FULL_NAME_REQUIRED"),

        body("phone")
          .notEmpty()
          .withMessage("PHONE_REQUIRED")
          .isMobilePhone()
          .withMessage("INVALID_PHONE"),

        body("line1").notEmpty().withMessage("ADDRESS_LINE1_REQUIRED"),
        body("city").notEmpty().withMessage("CITY_REQUIRED"),
        body("state").notEmpty().withMessage("STATE_REQUIRED"),
        body("postalCode")
          .notEmpty()
          .withMessage("POSTAL_CODE_REQUIRED")
          .isLength({ min: 6, max: 10 })
          .withMessage("INVALID_POSTAL_CODE"),

        // Email optional
        body("email")
          .optional()
          .isEmail()
          .withMessage("INVALID_EMAIL"),

        // Geo validation
        body("longitude")
          .optional()
          .isFloat({ min: -180, max: 180 })
          .withMessage("INVALID_LONGITUDE"),

        body("latitude")
          .optional()
          .isFloat({ min: -90, max: 90 })
          .withMessage("INVALID_LATITUDE"),

        // Old fields — optional but validated
        body("addressType")
          .optional()
          .isIn(["home", "office", "other"])
          .withMessage("INVALID_ADDRESS_TYPE"),

        body("floor").optional().isString(),
        body("howToReach").optional().isString(),
        body("area").optional().isString(),

        // Default address boolean
        body("defaultAddress")
          .optional()
          .isBoolean()
          .withMessage("DEFAULT_ADDRESS_MUST_BE_BOOLEAN"),

        validatorMiddleware,
      ];
    }
    case "editAddress": {
      return [
        param("id").notEmpty().withMessage("ADDRESS_ID_REQUIRED"),

        body("fullName").optional().notEmpty().withMessage("FULL_NAME_REQUIRED"),

        body("phone")
          .optional()
          .isMobilePhone()
          .withMessage("INVALID_PHONE"),

        body("line1").optional().notEmpty().withMessage("ADDRESS_LINE1_REQUIRED"),
        body("city").optional().notEmpty().withMessage("CITY_REQUIRED"),
        body("state").optional().notEmpty().withMessage("STATE_REQUIRED"),
        body("postalCode")
          .optional()
          .isLength({ min: 6, max: 10 })
          .withMessage("INVALID_POSTAL_CODE"),

        body("email")
          .optional()
          .isEmail()
          .withMessage("INVALID_EMAIL"),

        body("longitude")
          .optional()
          .isFloat({ min: -180, max: 180 })
          .withMessage("INVALID_LONGITUDE"),

        body("latitude")
          .optional()
          .isFloat({ min: -90, max: 90 })
          .withMessage("INVALID_LATITUDE"),

        // old fields
        body("addressType")
          .optional()
          .isIn(["home", "office", "others"])
          .withMessage("INVALID_ADDRESS_TYPE"),

        body("floor").optional().isString(),
        body("howToReach").optional().isString(),
        body("area").optional().isString(),

        // Default address
        body("defaultAddress")
          .optional()
          .isBoolean()
          .withMessage("DEFAULT_ADDRESS_MUST_BE_BOOLEAN"),

        validatorMiddleware,
      ];
    }

    case "changeDefaultAddress": {
      return [
        param("id").notEmpty().withMessage("ADDRESS_ID_REQUIRED"),

        query("defaultAddress")
          .notEmpty()
          .withMessage("DEFAULT_ADDRESS_EMPTY")
          .isBoolean()
          .withMessage("DEFAULT_ADDRESS_MUST_BE_BOOLEAN"),

        validatorMiddleware,
      ];
    }
  }
};
