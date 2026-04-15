const mongoose = require('mongoose')

const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Payout = require('../../models/payout.model')

const { responseData } = require('../../helpers/responseData')

const payoutEvents = require('../../events/payout.events')

const ObjectId = mongoose.Types.ObjectId

const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? new ObjectId(id) : null)

function getAdminIdFromReq(req) {
  return req.admin?._id || req.user?._id || null
}

module.exports = {
  /**
   * POST /v1/admin/payouts/request
   * body: { merchantId, amount, method?, notes? }
   *
   * Flow:
   *  - validate merchant + wallet
   *  - ensure availableBalance >= amount
   *  - move amount: availableBalance -> reserveBalance
   *  - create payout record (status = processing)
   *  - log wallet transaction (debit, purpose = "payout")
   */
  createPayoutRequest: async (req, res) => {
    const { merchantId, amount, method, notes } = req.body || {}

    if (!merchantId || !isValidId(merchantId)) {
      return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
    }

    const numAmount = Number(amount || 0)
    if (!numAmount || numAmount <= 0) {
      return res.json(responseData('INVALID_PAYOUT_AMOUNT', {}, req, false))
    }

    try {
      const wallet = await MerchantWallet.findOne({
        merchantId: toObjectId(merchantId)
      })

      if (!wallet) {
        return res.json(
          responseData('MERCHANT_WALLET_NOT_FOUND', {}, req, false)
        )
      }

      if (wallet.availableBalance < numAmount) {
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

      const session = await mongoose.startSession()
      try {
        session.startTransaction()

        // 🔁 1. Move funds to reserve
        wallet.availableBalance -= numAmount
        wallet.reserveBalance += numAmount
        await wallet.save({ session })

        // 🔁 2. Create payout
        const adminId = getAdminIdFromReq(req)

        const [payout] = await Payout.create(
          [
            {
              merchantId: toObjectId(merchantId),
              amount: numAmount,
              currency: 'INR',
              method: method || 'manual_bank_transfer',
              status: 'pending', // in payout pipeline
              requestedBy: adminId ? toObjectId(adminId) : null,
              requestedAt: new Date(),
              notes: notes || ''
            }
          ],
          { session }
        )

        // 🔁 3. Wallet transaction log (debit)
        await WalletTransaction.create(
          [
            {
              merchantId: toObjectId(merchantId),

              type: 'payout',
              direction: 'debit', //  REQUIRED
              amount: numAmount,

              balanceBefore: wallet.availableBalance + numAmount, //  REQUIRED
              balanceAfter: wallet.availableBalance,

              referenceId: payout._id,
              referenceType: 'payout',
              description: 'Payout requested by admin'
            }
          ],
          { session }
        )

        await session.commitTransaction()
        session.endSession()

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
        console.error('createPayoutRequest error:', err)
        return res.json(responseData('ERROR_OCCUR', err.message, req, false))
      }
    } catch (err) {
      console.error('createPayoutRequest error:', err)
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  /**
   * POST /v1/admin/payouts/:id/mark-paid
   * body: { externalPayoutId?, externalReference?, notes? }
   *
   * Flow:
   *  - find payout (pending / processing)
   *  - reduce reserveBalance by amount
   *  - mark payout as paid
   */
  markPayoutPaid: async (req, res) => {
    const { id } = req.params
    const { externalPayoutId, externalReference, notes } = req.body || {}

    if (!isValidId(id)) {
      return res.json(responseData('INVALID_PAYOUT_ID', {}, req, false))
    }

    try {
      const payout = await Payout.findOneAndUpdate(
        {
          _id: toObjectId(id),
          status: 'processing'
        },
        { $set: { updatedAt: new Date() } },
        { new: true }
      )

      if (!payout) {
        return res.json(
          responseData(
            'PAYOUT_ALREADY_PROCESSED_OR_INVALID_STATE',
            {},
            req,
            false
          )
        )
      }

      if (!['pending', 'processing'].includes(payout.status)) {
        return res.json(
          responseData(
            'INVALID_PAYOUT_STATE',
            {
              currentStatus: payout.status,
              allowedStatus: ['pending', 'processing']
            },
            req,
            false
          )
        )
      }

      const session = await mongoose.startSession()
      try {
        if (payout.status !== 'processing') {
          return res.json(
            responseData(
              'PAYOUT_MUST_BE_IN_PROCESSING_STATE',
              {
                currentStatus: payout.status,
                allowedStatus: ['processing']
              },
              req,
              false
            )
          )
        }

        session.startTransaction()

        const wallet = await MerchantWallet.findOne({
          merchantId: payout.merchantId
        }).session(session)

        if (!wallet) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData('MERCHANT_WALLET_NOT_FOUND', {}, req, false)
          )
        }

        wallet.reserveBalance -= payout.amount
        if (wallet.reserveBalance < 0) wallet.reserveBalance = 0
        await wallet.save({ session })

        const adminId = getAdminIdFromReq(req)

        payout.status = 'completed'

        payout.processedBy = adminId ? toObjectId(adminId) : null
        payout.processedAt = new Date()
        if (externalPayoutId) payout.externalPayoutId = externalPayoutId
        if (externalReference) payout.externalReference = externalReference
        if (notes) payout.notes = notes
        await payout.save({ session })

        await session.commitTransaction()
        session.endSession()

        // 🔔 DOMAIN EVENT (AFTER DB COMMIT)
        payoutEvents.payoutApproved({
          merchantId: payout.merchantId,
          payout,
          amount: payout.amount
        })

        // 🧑‍💼 ADMIN (OPTIONAL)
        // await socketEmitter.emitToAllAdmins({
        //   event: 'ADMIN_PAYOUT_APPROVED',
        //   payload: {
        //     payoutId: payout._id,
        //     merchantId: payout.merchantId,
        //     amount: payout.amount
        //   }
        // })

        return res.json(
          responseData(
            'PAYOUT_MARKED_PAID',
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
        console.error('markPayoutPaid error:', err)
        return res.json(responseData('ERROR_OCCUR', err.message, req, false))
      }
    } catch (err) {
      console.error('markPayoutPaid error:', err)
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  /**
   * POST /v1/admin/payouts/:id/mark-failed
   * body: { failureReason, notes? }
   *
   * Flow:
   *  - find payout
   *  - reverse hold: reserveBalance -> availableBalance
   *  - mark payout failed
   *  - walletTransaction credit "payout_reversal"
   */
  markPayoutFailed: async (req, res) => {
    const { id } = req.params
    const { failureReason, notes } = req.body || {}

    if (!isValidId(id)) {
      return res.json(responseData('INVALID_PAYOUT_ID', {}, req, false))
    }

    const payout = await Payout.findOneAndUpdate(
      {
        _id: toObjectId(id),
        status: 'processing'
      },
      { $set: { updatedAt: new Date() } },
      { new: true }
    )

    if (!payout) {
      return res.json(
        responseData(
          'PAYOUT_ALREADY_PROCESSED_OR_INVALID_STATE',
          {},
          req,
          false
        )
      )
    }

    if (!['pending', 'processing'].includes(payout.status)) {
      return res.json(
        responseData(
          'INVALID_PAYOUT_STATE',
          {
            currentStatus: payout.status,
            allowedStatus: ['pending', 'processing']
          },
          req,
          false
        )
      )
    }

    try {
      if (payout.status !== 'processing') {
        return res.json(
          responseData(
            'PAYOUT_MUST_BE_IN_PROCESSING_STATE',
            {
              currentStatus: payout.status,
              allowedStatus: ['processing']
            },
            req,
            false
          )
        )
      }

      const session = await mongoose.startSession()
      try {
        session.startTransaction()

        const wallet = await MerchantWallet.findOne({
          merchantId: payout.merchantId
        }).session(session)

        if (!wallet) {
          await session.abortTransaction()
          session.endSession()
          return res.json(
            responseData('MERCHANT_WALLET_NOT_FOUND', {}, req, false)
          )
        }

        // 🔁 reverse: hold -> available
        wallet.reserveBalance -= payout.amount
        if (wallet.reserveBalance < 0) wallet.reserveBalance = 0
        wallet.availableBalance += payout.amount
        await wallet.save({ session })

        const adminId = getAdminIdFromReq(req)

        payout.status = 'failed'
        payout.processedBy = adminId ? toObjectId(adminId) : null
        payout.processedAt = new Date()
        payout.failureReason = failureReason || 'UNKNOWN'
        if (notes) payout.notes = notes
        await payout.save({ session })

        // 💰 wallet transaction: reversal credit
        await WalletTransaction.create(
          [
            {
              merchantId: payout.merchantId,

              type: 'payout_reversal',
              direction: 'credit', //  REQUIRED
              amount: payout.amount,

              balanceBefore: wallet.availableBalance - payout.amount, // REQUIRED
              balanceAfter: wallet.availableBalance,

              referenceId: payout._id,
              referenceType: 'payout',
              description: `Payout failed: ${payout.failureReason}`
            }
          ],
          { session }
        )

        await session.commitTransaction()
        session.endSession()

        return res.json(
          responseData(
            'PAYOUT_MARKED_FAILED',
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
        console.error('markPayoutFailed error:', err)
        return res.json(responseData('ERROR_OCCUR', err.message, req, false))
      }
    } catch (err) {
      console.error('markPayoutFailed error:', err)
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  /**
   * GET /v1/admin/payouts
   * query: { merchantId?, status?, page?, limit? }
   */

  listPayouts: async (req, res) => {
    try {
      const { merchantId, status, page = 1, limit = 20 } = req.query || {}

      const q = {}

      if (merchantId) {
        if (!mongoose.Types.ObjectId.isValid(merchantId)) {
          return res.json(
            responseData('INVALID_MERCHANT_ID', { merchantId }, req, false)
          )
        }
        q.merchantId = new mongoose.Types.ObjectId(merchantId)
      }

      if (status) q.status = status

      const pageNum = Math.max(1, Number(page))
      const limitNum = Math.max(1, Number(limit))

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
      console.error('listPayouts error:', err)
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  },

  /**
   * ADMIN → RELEASE PAYOUT
   */
  releaseMerchantPayout: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const adminId = req.admin?._id
      const { merchantId, amount, method = 'bank_transfer' } = req.body

      if (!adminId)
        return res.json(responseData('UNAUTHORIZED', {}, req, false))

      if (!isValidId(merchantId))
        return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))

      const payoutAmount = Number(amount || 0)
      if (payoutAmount <= 0)
        return res.json(responseData('INVALID_AMOUNT', {}, req, false))

      session.startTransaction()

      // 1️⃣ Fetch merchant wallet
      const wallet = await MerchantWallet.findOne({
        merchantId: new ObjectId(merchantId)
      }).session(session)

      if (!wallet)
        return res.json(
          responseData('MERCHANT_WALLET_NOT_FOUND', {}, req, false)
        )

      //  Check balance
      if (wallet.availableBalance < payoutAmount) {
        return res.json(
          responseData(
            'INSUFFICIENT_WALLET_BALANCE',
            { available: wallet.availableBalance },
            req,
            false
          )
        )
      }

      // 3️⃣ Deduct from wallet
      wallet.availableBalance -= payoutAmount
      wallet.totalPaidOut += payoutAmount
      wallet.lastPayoutAt = new Date()
      await wallet.save({ session })

      // 4️⃣ Create payout record
      const payout = await Payout.create(
        [
          {
            merchantId,
            amount: payoutAmount,
            method,
            status: 'completed', // For now auto-approved
            initiatedBy: adminId,
            processedAt: new Date()
          }
        ],
        { session }
      )

      // 5️⃣ Wallet transaction entry
      const balanceAfter =
        wallet.availableBalance + wallet.pendingBalance + wallet.reserveBalance

      await WalletTransaction.create(
        [
          {
            merchantId,

            type: 'payout',
            direction: 'debit', // REQUIRED
            amount: payoutAmount,

            balanceBefore: balanceAfter + payoutAmount, // REQUIRED
            balanceAfter,

            referenceId: payout[0]._id,
            referenceType: 'payout',
            description: 'Merchant payout released by admin'
          }
        ],
        { session }
      )

      await session.commitTransaction()
      session.endSession()

      return res.json(
        responseData(
          'MERCHANT_PAYOUT_SUCCESS',
          {
            payoutId: payout[0]._id,
            amount: payoutAmount,
            balanceAfter: wallet.availableBalance
          },
          req,
          true
        )
      )
    } catch (err) {
      await session.abortTransaction()
      session.endSession()
      console.error('PAYOUT ERROR:', err.message)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  approveAllForMerchant: async (req, res) => {
    const { merchantId } = req.params
    const { externalReference, notes } = req.body || {}

    if (!isValidId(merchantId)) {
      return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
    }

    try {
      // 1️⃣ Fetch all pending payouts for this merchant
      const payouts = await Payout.find({
        merchantId: toObjectId(merchantId),
        status: { $in: ['pending', 'processing'] }
      })

      if (!payouts.length) {
        return res.json(responseData('NO_PENDING_PAYOUTS', {}, req, false))
      }

      // Calculate total amount
      const totalAmount = payouts.reduce((sum, p) => sum + p.amount, 0)

      //  Fetch merchant wallet
      const wallet = await MerchantWallet.findOne({
        merchantId: toObjectId(merchantId)
      })

      if (!wallet) {
        return res.json(
          responseData('MERCHANT_WALLET_NOT_FOUND', {}, req, false)
        )
      }

      if (wallet.reserveBalance < totalAmount) {
        return res.json(
          responseData(
            'INSUFFICIENT_RESERVE_BALANCE',
            { reserveBalance: wallet.reserveBalance, required: totalAmount },
            req,
            false
          )
        )
      }

      const adminId = getAdminIdFromReq(req)
      const session = await mongoose.startSession()

      try {
        session.startTransaction()
        const approvedPayouts = []

        // 3️⃣ Reduce reserve balance ONCE
        wallet.reserveBalance -= totalAmount
        wallet.totalPaidOut += totalAmount
        wallet.lastPayoutAt = new Date()
        await wallet.save({ session })

        // 4️⃣ Mark all payouts as completed
        for (const payout of payouts) {
          payout.status = 'completed'
          payout.processedBy = toObjectId(adminId)
          payout.processedAt = new Date()
          payout.externalReference = externalReference || null
          payout.notes = notes || payout.notes

          approvedPayouts.push({
            payoutId: payout._id,
            amount: payout.amount
          })

          await payout.save({ session })
        }

        // 5️⃣ Add wallet transaction entry (single)
        const balanceAfter =
          wallet.availableBalance +
          wallet.pendingBalance +
          wallet.reserveBalance

        await WalletTransaction.create(
          [
            {
              merchantId: toObjectId(merchantId),

              type: 'payout', // MUST be valid enum
              direction: 'debit',

              amount: totalAmount,

              balanceBefore: balanceAfter + totalAmount,
              balanceAfter,

              referenceId: payouts[0]._id, // store only first payout
              referenceType: 'payout',

              description: `Bulk payout approval for ${payouts.length} payouts`,

              meta: {
                groupPayoutIds: payouts.map((p) => p._id) // store all IDs here
              }
            }
          ],
          { session }
        )

        await session.commitTransaction()
        session.endSession()

        // 🔔 SOCKET EMITS — AFTER DB COMMIT (CORRECT)

        payoutEvents.bulkPayoutApproved({
          merchantId,
          payouts: approvedPayouts
        })

        return res.json(
          responseData(
            'MERCHANT_GROUP_PAYOUT_APPROVED',
            {
              merchantId,
              totalApproved: payouts.length,
              totalAmount,
              updatedWallet: wallet
            },
            req,
            true
          )
        )
      } catch (err) {
        await session.abortTransaction()
        session.endSession()
        console.error('approveAllForMerchant error:', err)
        return res.json(responseData('ERROR_OCCUR', err.message, req, false))
      }
    } catch (err) {
      console.error('approveAllForMerchant error:', err)
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  }
}
