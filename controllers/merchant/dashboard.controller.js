const dashboardService = require('../../services/merchant/dashboard.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  dashboard: async (req, res) => {
    try {
      await dashboardService.dashboard(req, res)
    } catch (err) {
      return res.status(422).json(
        responseData(err.message || 'SOMETHING_WENT_WRONG', {}, req, false)
      )
    }
  },

  graphManager: async (req, res) => {
    try {
      await dashboardService.graphManager(req, res)
    } catch (err) {
      return res.status(422).json(
        responseData(err.message || 'SOMETHING_WENT_WRONG', {}, req, false)
      )
    }
  }
}
