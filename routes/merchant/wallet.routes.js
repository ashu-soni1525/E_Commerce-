const router = require("express").Router();
const walletController = require("../../controllers/merchant/wallet.controller");
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/merchants/wallet')

router.get("/", verifyToken, walletController.getWallet);
router.post("/credit", verifyToken,validationRule.validate('creditWallet'), walletController.credit);
router.post("/withdraw", verifyToken,validationRule.validate('withdrawWallet'), walletController.withdraw);

module.exports = router;
