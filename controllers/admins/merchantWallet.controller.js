// /controllers/admins/merchantWallet.controller.js
const { responseData } = require('../../helpers/responseData')
const walletService = require('../../services/admins/merchantWallet.services')

module.exports = {
  listWallets: async (req, res) => {
    try {
      await walletService.listWallets(req, res)
    } catch (err) {
      return res.status(422).json(responseData(err.message, {}, req))
    }
  },

  walletDetails: async (req, res) => {
    try {
      await walletService.walletDetails(req, res)
    } catch (err) {
      return res.status(422).json(responseData(err.message, {}, req))
    }
  },

  walletTransactions: async (req, res) => {
    try {
      await walletService.walletTransactions(req, res)
    } catch (err) {
      return res.status(422).json(responseData(err.message, {}, req))
    }
  }
}
