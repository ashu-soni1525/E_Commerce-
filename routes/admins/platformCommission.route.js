const express = require('express')
const router = express.Router()

const { verifyToken, isAdmin } = require('../../middlewares/verifyToken')
const ctrl = require('../../controllers/admins/platformCommission.controller')
const validation = require('../../validations/admins/platformCommission')

// Create / Update commission (auto deactivates old)
router.post(
  '/',
  [verifyToken],
  validation.validate('create'),
  ctrl.createCommission
)

// Get active commission
router.get(
  '/active',
  [verifyToken],
  ctrl.getActiveCommission
)

// List history
router.get(
  '/',
  [verifyToken],
  ctrl.listCommissionHistory
)

module.exports = router
