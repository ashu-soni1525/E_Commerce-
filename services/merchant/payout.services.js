const mongoose = require('mongoose')
const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Payout = require('../../models/payout.model')

const { responseData } = require('../../helpers/responseData')
const ObjectId = mongoose.Types.ObjectId

const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? new ObjectId(id) : null)

const payoutEvents = require('../../events/payout.events')

module.exports = {
  /**
   * Merchant creates a payout request.
   * Body: { amount, method?, notes? }
   * merchantId is taken from req.user._id (authenticated merchant)
   */
  createPayoutRequest: async (req, res) => {
    const merchantId = req.user?._id
    const { amount, method = 'bank_transfer', notes = '' } = req.body || {}

    if (!merchantId) {
      return res.json(responseData('UNAUTHORIZED', {}, req, false))
    }

    const numAmount = Number(amount || 0)
    if (!numAmount || numAmount <= 0) {
      return res.json(responseData('INVALID_PAYOUT_AMOUNT', {}, req, false))
    }

    const session = await mongoose.startSession()
    try {
      session.startTransaction()

      const wallet = await MerchantWallet.findOne({
        merchantId: toObjectId(merchantId)
      }).session(session)
      if (!wallet) {
        await session.abortTransaction()
        session.endSession()
        return res.json(
          responseData('MERCHANT_WALLET_NOT_FOUND', {}, req, false)
        )
      }

      if (wallet.availableBalance < numAmount) {
        await session.abortTransaction()
        session.endSession()
        return res.json(
          responseData(
            'INSUFFICIENT_WALLET_BALANCE',
            {
              availableBalance: wallet.availableBalance,
              requestedAmount: numAmount
            },
            req,
            false
          )
        )
      }

      // snapshot balances BEFORE change (for ledger)
      const balanceBefore =
        Number(wallet.availableBalance || 0) +
        Number(wallet.pendingBalance || 0) +
        Number(wallet.reserveBalance || 0) +
        Number(wallet.inTransitBalance || 0)

      // 1. Move funds available -> reserve
      wallet.availableBalance = Number(wallet.availableBalance) - numAmount
      wallet.reserveBalance = Number(wallet.reserveBalance) + numAmount
      wallet.lastActivityAt = new Date()
      await wallet.save({ session })

      // snapshot AFTER
      const balanceAfter =
        Number(wallet.availableBalance || 0) +
        Number(wallet.pendingBalance || 0) +
        Number(wallet.reserveBalance || 0) +
        Number(wallet.inTransitBalance || 0)

      // 2. Create payout entry (merchant requested)
      const [payout] = await Payout.create(
        [
          {
            merchantId: toObjectId(merchantId),
            amount: numAmount,
            currency: 'INR',
            method,
            status: 'pending', // admin will approve or it may be auto-queued by system
            requestedBy: toObjectId(merchantId), // store who requested
            requestedAt: new Date(),
            notes
          }
        ],
        { session }
      )

      // 3. WalletTransaction ledger entry (DEBIT)
      await WalletTransaction.create(
        [
          {
            merchantId: toObjectId(merchantId),
            direction: 'debit',
            type: 'payout',
            amount: numAmount,
            balanceBefore,
            balanceAfter,
            currency: 'INR',
            referenceId: payout._id,
            referenceType: 'payout',
            payoutId: payout._id,
            status: 'completed',
            description: 'Merchant requested payout (hold moved to reserve)'
          }
        ],
        { session }
      )

      await session.commitTransaction()
      session.endSession()

      // 🔔 DOMAIN EVENT (AFTER DB COMMIT)
      payoutEvents.payoutRequested({
        merchantId,
        payout,
        amount: numAmount
      })

      return res.json(
        responseData(
          'PAYOUT_REQUEST_CREATED',
          { payoutId: payout._id, wallet },
          req,
          true
        )
      )
    } catch (err) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.error('merchant createPayoutRequest error:', err)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  /**
   * Merchant lists its own payouts
   * GET /v1/merchant/payouts/list?page=1&limit=20
   */
  listMyPayouts: async (req, res) => {
    try {
      const merchantId = req.user?._id
      if (!merchantId)
        return res.json(responseData('UNAUTHORIZED', {}, req, false))

      const { page = 1, limit = 20 } = req.query || {}
      const pageNum = Number(page) || 1
      const limitNum = Number(limit) || 20

      const q = { merchantId: toObjectId(merchantId) }

      const [items, total] = await Promise.all([
        Payout.find(q)
          .sort({ createdAt: -1 })
          .skip((pageNum - 1) * limitNum)
          .limit(limitNum)
          .lean(),
        Payout.countDocuments(q)
      ])

      return res.json(
        responseData(
          'GET_LIST',
          { items, page: pageNum, limit: limitNum, total },
          req,
          true
        )
      )
    } catch (err) {
      console.error('listMyPayouts error:', err)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  }
}
