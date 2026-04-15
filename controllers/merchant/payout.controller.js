const { responseData } = require('../../helpers/responseData')
const merchantPayoutService = require('../../services/merchant/payout.services')

module.exports = {
  createPayoutRequest: async (req, res) => {
    try {
      await merchantPayoutService.createPayoutRequest(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  listMyPayouts: async (req, res) => {
    try {
      await merchantPayoutService.listMyPayouts(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }
}
