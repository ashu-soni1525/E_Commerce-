const express = require('express');
const router = express.Router();

const { verifyToken } = require('../../middlewares/verifyToken');
const cartController = require("../../controllers/users/cart.controller");
const validationRule = require('../../validations/users/userValidation');


router.get("/",
    [verifyToken],
    cartController.list
);

router.post("/add",
    [verifyToken],
    validationRule.validate('addToCart'),
    cartController.add
);

router.put("/update/:cartItemId",
    [verifyToken],
    validationRule.validate('updateCart'),
    cartController.update
);

router.delete("/remove/:cartItemId",
    [verifyToken],
    validationRule.validate('removeCart'),
    cartController.remove
);
router.delete("/clear",
    [verifyToken],
    cartController.clearCart);


module.exports = router;
