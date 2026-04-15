const Wallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const WalletService = require('../../services/merchant/wallet.service')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  // GET WALLET SUMMARY + TRANSACTION HISTORY
  // getWallet: async (req, res) => {
  //   try {
  //     const merchantId = req.user?._id;

  //     const wallet = await WalletService.getOrCreateWallet(merchantId);

  //     const history = await WalletTransaction
  //       .find({ merchantId })
  //       .sort({ createdAt: -1 })
  //       .limit(50);

  //     return res.json(responseData("WALLET_FETCHED", { wallet, history }, req, true));
  //   }
  //   catch (err) {
  //     return res.json(responseData("ERROR_OCCUR", err.message, req, false));
  //   }
  // },

  getWallet: async (req, res) => {
    try {
      const merchantId = req.user?._id

      // Pagination params
      const page = parseInt(req.query.page) || 1
      const limit = Math.min(parseInt(req.query.limit) || 20, 100) // hard cap
      const skip = (page - 1) * limit

      // Date filters (optional)
      const filter = { merchantId }

      if (req.query.from || req.query.to) {
        filter.createdAt = {}
        if (req.query.from) filter.createdAt.$gte = new Date(req.query.from)
        if (req.query.to) filter.createdAt.$lte = new Date(req.query.to)
      }

      const wallet = await WalletService.getOrCreateWallet(merchantId)

      const [transactions, totalRecords] = await Promise.all([
        WalletTransaction.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        WalletTransaction.countDocuments(filter)
      ])

      return res.json(
        responseData(
          'WALLET_FETCHED',
          {
            wallet,
            transactions,
            pagination: {
              page,
              limit,
              totalRecords,
              totalPages: Math.ceil(totalRecords / limit)
            }
          },
          req,
          true
        )
      )
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  // MANUAL CREDIT (Admin or system)
  credit: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { amount, description } = req.body

      const wallet = await WalletService.credit({
        merchantId,
        amount,
        description,
        type: 'manual_credit'
      })

      return res.json(responseData('WALLET_CREDITED', wallet, req, true))
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  // MERCHANT WITHDRAW MONEY
  withdraw: async (req, res) => {
    try {
      const merchantId = req.user?._id
      const { amount } = req.body

      const wallet = await WalletService.debit({
        merchantId,
        amount,
        description: 'Merchant withdrawal',
        type: 'payout'
      })

      return res.json(responseData('PAYOUT_REQUEST_CREATED', wallet, req, true))
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  }
}
