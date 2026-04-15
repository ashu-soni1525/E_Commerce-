const express = require("express");
const router = express.Router();

const { verifyToken } = require("../../middlewares/verifyToken");
const validationRule = require("../../validations/admins/coupon");
const couponCtrl = require("../../controllers/users/coupons.controller");

// Validate & apply coupon (public use)
router.post(
  "/apply",
  [verifyToken],
  validationRule.validate("applyCoupon"),
  couponCtrl.validateAndApplyCoupon
);

// Get all active coupons for user
router.get(
  "/active",
  [verifyToken],
  couponCtrl.getActiveCouponsForUser
);


module.exports = router