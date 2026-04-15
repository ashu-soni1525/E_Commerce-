const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')
const returnQcCtrl = require('../../controllers/merchant/returnQc.controller')
const validationRule = require('../../validations/merchants/returnQc')

// Admin → QC update
router.get('/list', [verifyToken], returnQcCtrl.returnList)
router.post(
  '/:returnId/qc',
  [verifyToken],
  validationRule.validate('qcUpdate'),
  returnQcCtrl.updateReturnQc
)

module.exports = router
