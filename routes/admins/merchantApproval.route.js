const express = require('express')
const validationRule = require("../../validations/admins/merchantApproval");
const { verifyToken } = require('../../middlewares/verifyToken')

const adminController = require("../../controllers/admins/merchantApproval.controller");


const router = express.Router()

// Approve / Reject merchant
router.post(
  '/approval/:id',
  [verifyToken], 
  validationRule.validate("approveMerchant"),
  adminController.approveMerchant
)

router.get(
  "/list",
  [verifyToken],
  validationRule.validate("merchantList"),
  adminController.list
);

router.get(
  "/details/:id",
  [verifyToken],
  validationRule.validate("merchantDetails"),
  adminController.details
);

router.put(
  "/change-status/:id",
  verifyToken,
  validationRule.validate("changeStatus"),
  adminController.changeStatus
);


module.exports = router
