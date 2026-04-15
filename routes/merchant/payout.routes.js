const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')

const merchantPayoutController = require('../../controllers/merchant/payout.controller')
const payoutValidation = require('../../validations/merchants/payout')

router.post(
  '/request',
  [verifyToken],
  payoutValidation.validate('createPayoutRequest'),
  merchantPayoutController.createPayoutRequest
)

router.get(
  '/list',
  [verifyToken],
  merchantPayoutController.listMyPayouts
)

module.exports = router
