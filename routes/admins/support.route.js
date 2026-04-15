const express = require("express");
const router = express.Router();
const adminSupportController = require("../../controllers/admins/support.controller");
const { verifyToken, isAdmin } = require("../../middlewares/verifyToken");

router.get("/list", [verifyToken], adminSupportController.listAllSupports);

router.get("/detail/:id", [verifyToken], adminSupportController.supportDetail);

router.put("/update/:id", [verifyToken], adminSupportController.updateSupportStatus);

module.exports = router;
