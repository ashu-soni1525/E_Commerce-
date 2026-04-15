const commissionService = require('../../services/admins/platformCommission.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  createCommission: async (req, res) => {
    try {
      const result = await commissionService.createCommission(req.body, req.user._id)
      return res.json(responseData('COMMISSION_CREATED', result, req, true))
    } catch (err) {
      return res.json(responseData(err.message, {}, req, false))
    }
  },

  getActiveCommission: async (req, res) => {
    try {
      const result = await commissionService.getActiveCommission()
      return res.json(responseData('SUCCESS', result, req, true))
    } catch (err) {
      return res.json(responseData(err.message, {}, req, false))
    }
  },

  listCommissionHistory: async (req, res) => {
    try {
      const result = await commissionService.listHistory()
      return res.json(responseData('SUCCESS', result, req, true))
    } catch (err) {
      return res.json(responseData(err.message, {}, req, false))
    }
  }
}
