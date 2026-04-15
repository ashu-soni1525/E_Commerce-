const { body, param, query } = require("express-validator");
const mongoose = require("mongoose");

const isMongoId = (v) => !v || mongoose.Types.ObjectId.isValid(v);

module.exports.validate = (method) => {
  switch (method) {
    case "createCoupon":
      return [
        body("code").notEmpty().withMessage("COUPON_CODE_REQUIRED"),
        body("type")
          .notEmpty()
          .isIn(["percentage", "fixed", "free_shipping"])
          .withMessage("INVALID_COUPON_TYPE"),
        body("value").optional().isFloat({ min: 0 }),
        body("maxDiscountAmount").optional().isFloat({ min: 0 }),
        body("minOrderValue").optional().isFloat({ min: 0 }),
        body("startsAt").optional().isISO8601(),
        body("endsAt").optional().isISO8601(),

        body("appliesTo")
          .optional()
          .isIn(["all", "products", "categories", "merchant"])
          .withMessage("INVALID_COUPON_SCOPE"),

        body("productIds.*").optional().custom(isMongoId),
        body("categoryIds.*").optional().custom(isMongoId),
        body("merchantId").optional().custom(isMongoId),

        body("usageLimit").optional().isInt({ min: 1 }),
        body("perUserLimit").optional().isInt({ min: 1 }),
      ];

    case "updateCoupon":
      return [
        param("id")
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage("INVALID_COUPON_ID"),

        body("code").optional().isString(),
        body("type")
          .optional()
          .isIn(["percentage", "fixed", "free_shipping"])
          .withMessage("INVALID_COUPON_TYPE"),

        body("productIds.*").optional().custom(isMongoId),
        body("categoryIds.*").optional().custom(isMongoId),
        body("merchantId").optional().custom(isMongoId),
      ];

    case "listCoupons":
      return [
        query("page").optional().isInt({ min: 1 }),
        query("pageSize").optional().isInt({ min: 1 }),
        query("keyword").optional().isString(),
        query("status")
          .optional()
          .isIn(["active", "inactive", "expired"])
          .withMessage("INVALID_STATUS"),
      ];

    case "couponDetails":
      return [
        param("id")
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage("INVALID_COUPON_ID"),
      ];

    case "changeStatus":
      return [
        param("id")
          .custom((v) => mongoose.Types.ObjectId.isValid(v))
          .withMessage("INVALID_COUPON_ID"),

        body("status")
          .notEmpty()
          .isIn(["active", "inactive", "expired"])
          .withMessage("INVALID_STATUS"),
      ];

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
