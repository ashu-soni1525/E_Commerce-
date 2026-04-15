const express = require('express')
const router = express.Router()

const payoutService = require('../../services/admins/payout.services')
const payoutCtrl = require('../../controllers/admins/payout.controller')

// Create payout request for a merchant
router.post('/request', payoutCtrl.createPayoutRequest)

// Mark payout as paid (after manual NEFT / IMPS / UPI)
router.post('/:id/mark-paid', payoutCtrl.markPayoutPaid)

// Mark payout as failed (reverse hold)
router.post('/:id/mark-failed', payoutCtrl.markPayoutFailed)

// List payouts
router.get('/', payoutCtrl.listPayouts)

router.post(
  '/release',
  payoutCtrl.releaseMerchantPayout
)

// Approve all pending payout requests for a merchant
router.post(
  '/merchant/:merchantId/approve-all',
  payoutCtrl.approveAllForMerchant
)


module.exports = router
