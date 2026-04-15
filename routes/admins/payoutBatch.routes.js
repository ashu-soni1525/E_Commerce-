const express = require('express')
const { verifyToken } = require('../../middlewares/verifyToken')

//  If later you create validations, you can plug it here
// const validationRule = require('../../validations/admins/payoutBatch.validation')

const payoutBatchController = require('../../controllers/admins/payoutBatch.controller')

const router = express.Router()

/**
 *  ADMIN → GENERATE PAYOUT BATCH
 * POST /v1/admin/payout-batch/generate
 */
router.post(
  '/generate',
  [verifyToken],
  // validationRule.validate("generateBatch"),
  payoutBatchController.generateBatch
)

/**
 *  ADMIN → LIST PAYOUT BATCHES
 * GET /v1/admin/payout-batch
 */
router.get(
  '/',
  [verifyToken],
  // validationRule.validate("listBatches"),
  payoutBatchController.listBatches
)

/**
 *  ADMIN → BATCH DETAILS
 * GET /v1/admin/payout-batch/:batchId
 */
router.get(
  '/:batchId',
  [verifyToken],
  // validationRule.validate("batchDetails"),
  payoutBatchController.getBatchDetails
)

/**
 *  ADMIN → PROCESS BANK PAYOUT RESPONSE FILE / STATUS
 * POST /v1/admin/payout-batch/process
 */
router.post(
  '/process',
  [verifyToken],
  // validationRule.validate("processPayouts"),
  payoutBatchController.processBankPayouts
)

module.exports = router
