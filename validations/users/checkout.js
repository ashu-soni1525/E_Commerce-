const { body } = require("express-validator");
const { validatorMiddleware } = require("../../helpers/helper");

module.exports.validate = (method) => {
  switch (method) {
    case "checkout": {
      return [
        // Address ID
        body("addressId")
          .notEmpty()
          .withMessage("ADDRESS_ID_REQUIRED")
          .isMongoId()
          .withMessage("INVALID_ADDRESS_ID"),

        // Warehouse ID
        // body("warehouseId")
        //   .notEmpty()
        //   .withMessage("WAREHOUSE_ID_REQUIRED")
        //   .isMongoId()
        //   .withMessage("INVALID_WAREHOUSE_ID"),

        // Payment Method
        body("paymentMethod")
          .notEmpty()
          .withMessage("PAYMENT_METHOD_REQUIRED")
          .isIn(["COD", "ONLINE"])
          .withMessage("INVALID_PAYMENT_METHOD"),

        // Shipping Method
        body("shippingMethod")
          .notEmpty()
          .withMessage("SHIPPING_METHOD_REQUIRED")
          .isIn(["standard", "express"])
          .withMessage("INVALID_SHIPPING_METHOD"),

        // Shipping Amount (optional but must be valid if provided)
        body("shippingAmount")
          .optional()
          .isFloat({ min: 0 })
          .withMessage("INVALID_SHIPPING_AMOUNT"),

        // Coupon Code (optional, but must be string)
        body("couponCode")
          .optional()
          .isString()
          .withMessage("INVALID_COUPON_CODE"),

        validatorMiddleware,
      ];
    }
  }
};
