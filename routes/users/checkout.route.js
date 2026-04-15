const express = require("express");
const router = express.Router();

const { verifyToken } = require("../../middlewares/verifyToken");
// const validationRule = require("../../validations/admins/coupon");
const checkoutController = require("../../controllers/users/checkout.controller");

router
  .post('/', [verifyToken], checkoutController.createCheckoutOrder)
  
module.exports = router;
