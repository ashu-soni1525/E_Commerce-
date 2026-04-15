const { responseData } = require('../../helpers/responseData')
const payoutBatchService = require('../../services/payout/payoutBatchGenerator.service')
const payoutProcessorService = require('../../services/payout/payoutProcessor.service')

module.exports = {
  /**
   *  ADMIN → GENERATE PAYOUT BATCH
   * POST /v1/admin/payout-batch/generate
   */
generateBatch: async (req, res) => {
  try {
    const result = await payoutBatchService.generateBankBatchFile()

    if (!result || !result.batchId) {
      return res.json(
        responseData('NO_PAYOUTS_IN_QUEUE', {}, req, true)
      )
    }

    return res.json(
      responseData('PAYOUT_BATCH_GENERATED', result, req, true)
    )
  } catch (err) {
    return res
      .status(422)
      .json(responseData(err.message || 'SOMETHING_WENT_WRONG', {}, req))
  }
},

  /**
   *  ADMIN → LIST PAYOUT BATCHES
   * GET /v1/admin/payout-batch
   */
  listBatches: async (req, res) => {
    try {
      await payoutBatchService.listBatches(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  /**
   *  ADMIN → GET SINGLE BATCH DETAILS
   * GET /v1/admin/payout-batch/:batchId
   */
  getBatchDetails: async (req, res) => {
    try {
      await payoutBatchService.getBatchDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  /**
   *  ADMIN → PROCESS BANK PAYOUT RESPONSE
   * POST /v1/admin/payout-batch/process
   */
  processBankPayouts: async (req, res) => {
  try {
    await payoutProcessorService.processCompletedBankPayouts()

    return res.json(
      responseData(
        'BANK_PAYOUT_PROCESSING_DONE',
        {},
        req,
        true
      )
    )
  } catch (err) {
    const msg = err.message || 'SOMETHING_WENT_WRONG'
    return res.status(422).json(responseData(msg, {}, req))
  }
}

}
