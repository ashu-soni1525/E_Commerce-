const { responseData } = require('../../helpers/responseData')
const payoutService = require('../../services/admins/payout.services')

module.exports = {
  createPayoutRequest: async (req, res) => {
      try {
        await payoutService.createPayoutRequest(req, res)
      } catch (err) {
        const msg = err.message || 'SOMETHING_WENT_WRONG'
        return res.status(422).json(responseData(msg, {}, req))
      }
    },

    markPayoutPaid: async (req, res) => {
    try {
      await payoutService.markPayoutPaid(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  markPayoutFailed: async (req, res) => {
    try {
      await payoutService.markPayoutFailed(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  listPayouts: async (req, res) => {
    try {
      await payoutService.listPayouts(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  releaseMerchantPayout: async (req, res) => {
    try {
      await payoutService.releaseMerchantPayout(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  approveAllForMerchant: async (req, res) => {
  try {
    await payoutService.approveAllForMerchant(req, res)
  } catch (err) {
    const msg = err.message || 'SOMETHING_WENT_WRONG'
    return res.status(422).json(responseData(msg, {}, req))
  }
},

}
