const { body, param, query } = require("express-validator");
const mongoose = require("mongoose");

const isMongoId = (v) => !v || mongoose.Types.ObjectId.isValid(v);

module.exports.validate = (method) => {
  switch (method) {

    case "applyCoupon":
      return [
        body("code").notEmpty().withMessage("COUPON_CODE_REQUIRED"),
        body("userId").optional().custom(isMongoId),
        body("merchantId").optional().custom(isMongoId),
        body("subTotal").notEmpty().isFloat({ min: 0 }),
        body("shippingAmount").optional().isFloat({ min: 0 }),
        body("items").isArray().withMessage("ITEMS_REQUIRED"),
        body("items.*.productId").custom(isMongoId),
        body("items.*.price").notEmpty().isFloat({ min: 0 }),
        body("items.*.qty").notEmpty().isInt({ min: 1 }),
      ];

    default:
      return [];
  }
};
