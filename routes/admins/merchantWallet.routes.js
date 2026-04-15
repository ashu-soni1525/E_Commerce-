// /routes/admins/merchantWallet.routes.js
const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')
const walletController = require('../../controllers/admins/merchantWallet.controller')

// ADMIN → LIST ALL MERCHANT WALLETS
router.get('/', [verifyToken], walletController.listWallets)

// ADMIN → MERCHANT WALLET DETAILS
router.get('/:id', [verifyToken], walletController.walletDetails)

// ADMIN → MERCHANT WALLET TRANSACTION HISTORY
router.get('/:merchantId/wallet-transactions', [verifyToken], walletController.walletTransactions)

module.exports = router
