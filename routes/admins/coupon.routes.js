const express = require("express");
const router = express.Router();

const { verifyToken } = require("../../middlewares/verifyToken");
const validationRule = require("../../validations/admins/coupon");
const couponCtrl = require("../../controllers/admins/coupon.controller");

// Create coupon
router.post(
  "/",
  verifyToken,
  validationRule.validate("createCoupon"),
  couponCtrl.createCoupon
);

// List coupons
router.get(
  "/",
  verifyToken,
  validationRule.validate("listCoupons"),
  couponCtrl.listCoupons
);

// Coupon details
router.get(
  "/:id",
  verifyToken,
  validationRule.validate("couponDetails"),
  couponCtrl.couponDetails
);

// Update coupon
router.put(
  "/:id",
  verifyToken,
  validationRule.validate("updateCoupon"),
  couponCtrl.updateCoupon
);

// Delete coupon (soft delete)
router.put(
  "/delete/:id",
  verifyToken,
  validationRule.validate("couponDetails"),
  couponCtrl.deleteCoupon
);

// Restore coupon
router.put(
  "/restore/:id",
  verifyToken,
  validationRule.validate("couponDetails"),
  couponCtrl.restoreCoupon
);

// Change status
router.put(
  "/status/:id",
  verifyToken,
  validationRule.validate("changeStatus"),
  couponCtrl.changeStatus
);

// Validate & apply coupon (public use)
router.post(
  "/apply",
  validationRule.validate("applyCoupon"),
  couponCtrl.validateAndApplyCoupon
);

router.get(
    '/categories',
    [verifyToken],
    validationRule.validate('getAllLeafCategories'),
    couponCtrl.getAllCategories
  )


module.exports = router;
