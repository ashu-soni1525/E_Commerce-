const express = require('express')
const router = express.Router()

const { verifyToken, isAdmin } = require('../../middlewares/verifyToken')
const returnQcCtrl = require('../../controllers/admins/returnQc.controller')
const validationRule = require('../../validations/admins/returnQc')

// Admin → QC update
router.post(
  '/:returnId/qc',
  [verifyToken],
  validationRule.validate('qcUpdate'),
  returnQcCtrl.updateReturnQc
)

module.exports = router
