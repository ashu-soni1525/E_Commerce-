const express = require("express");
const router = express.Router();

const productApprovalController = require("../../controllers/admins/productApprroval.controller");
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/admins/productApproval')

// LIST PRODUCTS
router.get(
  "/list",
  [verifyToken],
  validationRule.validate("listProducts"),
  productApprovalController.list
);

// PRODUCT DETAILS
router.get(
  "/details/:id",
  [verifyToken],
  validationRule.validate("productDetails"),
  productApprovalController.details
);

// APPROVE SINGLE PRODUCT
router.post(
  "/approve/:id",
  [verifyToken],
  validationRule.validate("approveProduct"),
  productApprovalController.approveProduct
);

// REJECT PRODUCT
router.post(
  "/reject/:id",
  [verifyToken],
  validationRule.validate("rejectProduct"),
  productApprovalController.rejectProduct
);

// CHANGE PRODUCT STATUS
router.put(
  "/change-status/:id",
  [verifyToken],
  validationRule.validate("changeProductStatus"),
  productApprovalController.changeStatus
);

// BULK APPROVE
router.post(
  "/bulk-approve",
  [verifyToken],
  validationRule.validate("bulkApproveProduct"),
  productApprovalController.bulkApprove
);

//Variant
router.put(
  "/variant/approve/:id",
  [verifyToken],
  validationRule.validate("approveVariant"),
  productApprovalController.approveVariant
);

router.put(
  "/variant/reject/:id",
  [verifyToken],
  validationRule.validate("rejectVariant"),
  productApprovalController.rejectVariant
);

router.put(
  "/variant/change-status/:id",
  [verifyToken],
  validationRule.validate("changeVariantStatus"),
  productApprovalController.changeVariantStatus
);

router.get(
  "/variant/list",
  [verifyToken],
  validationRule.validate("listVariants"),
  productApprovalController.variantlist
);

router.get(
  "/variant/details/:id",
  [verifyToken],
  validationRule.validate("variantDetails"),
  productApprovalController.variantDetails
);

router.post(
  "/variant/bulk-approve",
  [verifyToken],
  validationRule.validate("bulkApproveVariant "),
  productApprovalController.approveBulkVariant
);

module.exports = router;
