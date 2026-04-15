const returnQcService = require('../../services/admins/returnQc.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  updateReturnQc: async (req, res) => {
    try {
      const { returnId } = req.params
      const { qcStatus } = req.body
      const adminId = req.user._id

      const result = await returnQcService.processReturnQc({
        returnId,
        qcStatus,
        adminId
      })

      return res.json(
        responseData('RETURN_QC_UPDATED', result, req, true)
      )
    } catch (err) {
      return res.json(
        responseData(
          err.message || 'RETURN_QC_FAILED',
          {},
          req,
          false
        )
      )
    }
  }
}
