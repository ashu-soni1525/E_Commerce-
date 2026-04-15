// routes/checkoutRoute.js
const express = require("express");
const router = express.Router();
const checkoutController = require("../../controllers/users/inventory.controller");
const {verifyToken} = require("../../middlewares/verifyToken");
const validationRule = require("../../validations/users/inventory")

router.post("/", [verifyToken], checkoutController.checkout);

router.post(
  '/reserve',
  [verifyToken],
  validationRule.validate('reserveStock'),
  checkoutController.reserveStock 
)

router.post(
  '/release',
  [verifyToken],
  validationRule.validate('releaseStock'),
  checkoutController.releaseStock //if release stock fail like payment then reserve stock dec. to normal stock inc.
)

router.post(
  '/confirm',
  [verifyToken],
  validationRule.validate('confirmStock'),
  checkoutController.confirmStock //if order confrom then reserve stock dec. (reserce temp)
)
router.post("/check", [verifyToken], checkoutController.check);


module.exports = router;
