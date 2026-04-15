const express = require("express");
const router = express.Router();
const { verifyToken } = require("../../middlewares/verifyToken");
const validationRule = require('../../validations/users/userValidation')
const wishlistController = require("../../controllers/users/wishlist.controller");

router.get("/", verifyToken, wishlistController.list);
router.post("/add" ,verifyToken,validationRule.validate('addWishlist'), wishlistController.add);
router.delete("/remove",verifyToken,validationRule.validate('removeWishlist'), wishlistController.remove);

module.exports = router