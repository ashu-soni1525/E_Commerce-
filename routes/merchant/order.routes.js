const express = require("express");
const router = express.Router();

const merchantOrderController = require("../../controllers/merchant/order.controller");
const { verifyToken } = require('../../middlewares/verifyToken')

router.get(
  "/",
  verifyToken,
  merchantOrderController.list
);
router.get(
  "/:id",
  verifyToken,
  merchantOrderController.details
);

router.put(
  "/:id/status",
  verifyToken,
  merchantOrderController.updateStatus
);

module.exports = router;
