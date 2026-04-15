// /services/admins/merchantWallet.services.js

const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Merchant = require('../../models/merchant.model')

const { responseData } = require('../../helpers/responseData')
const { default: mongoose } = require('mongoose')

module.exports = {
  /**
   * ADMIN → LIST ALL MERCHANT WALLETS
   */
  listWallets: async (req, res) => {
    try {
      const { page = 1, limit = 20, search = '' } = req.query

      const query = {}

      // Search merchant by name or email
      if (search) {
        const merchants = await Merchant.find({
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } }
          ]
        }).select('_id')

        query.merchantId = { $in: merchants.map((m) => m._id) }
      }

      const wallets = await MerchantWallet.find(query)
        .populate('merchantId', 'name email mobile')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))

      const total = await MerchantWallet.countDocuments(query)

      //  FORMAT RESPONSE FOR TABLE
      const formatted = wallets.map((w) => ({
        _id: w._id,
        merchantId: w.merchantId?._id, 
        merchant: w.merchantId?.name || w.merchantId?.email || 'N/A',
        available: w.availableBalance,
        pending: w.pendingBalance,
        lastSettlement: w.lastSettlementAt
      }))

      return res.json(
        responseData(
          'LIST_FETCHED_SUCCESSFULLY',
          {
            items: formatted,
            page: Number(page),
            limit: Number(limit),
            total
          },
          req
        )
      )
    } catch (err) {
      throw new Error(err.message)
    }
  },

  /**
   * ADMIN → MERCHANT WALLET DETAILS
   */

  walletDetails: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_WALLET_ID', {}, req, false))
      }

      const wallet = await MerchantWallet.findById(id).populate(
        'merchantId',
        'ownerName email mobile'
      )

      if (!wallet) {
        return res.json(responseData('WALLET_NOT_FOUND', {}, req, false))
      }

      return res.json(
        responseData('WALLET_DETAIL_FETCHED', { wallet }, req, true)
      )
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  /**
   * ADMIN → MERCHANT WALLET TRANSACTION HISTORY
   */
  walletTransactions: async (req, res) => {
    try {
      const { merchantId } = req.params
      const { page = 1, limit = 20, type, status, direction } = req.query

      if (!mongoose.Types.ObjectId.isValid(merchantId)) {
        return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
      }

      const query = { merchantId }

      if (type) query.type = type
      if (status) query.status = status
      if (direction) query.direction = direction

      const transactions = await WalletTransaction.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .lean()

      const total = await WalletTransaction.countDocuments(query)

      const formatted = transactions.map((txn) => ({
        _id: txn._id,
        direction: txn.direction, // debit / credit
        type: txn.type, // refund_deduction
        amount: txn.amount,
        currency: txn.currency,
        balanceBefore: txn.balanceBefore,
        balanceAfter: txn.balanceAfter,
        referenceType: txn.referenceType, // order
        referenceId: txn.referenceId,
        status: txn.status,
        description: txn.description,
        createdAt: txn.createdAt
      }))

      return res.json(
        responseData(
          'WALLET_TRANSACTIONS_FETCHED',
          {
            items: formatted,
            page: Number(page),
            limit: Number(limit),
            total
          },
          req,
          true
        )
      )
    } catch (err) {
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  }
}
