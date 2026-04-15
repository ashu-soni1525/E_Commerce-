const mongoose = require('mongoose')

const Payout = require('../../models/payout.model')
const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')

const payoutEvents = require('../../events/payout.events')
const adminAlert = require('../../alerts/adminAlert.service')

module.exports = {
  processCompletedBankPayouts: async () => {
    const session = await mongoose.startSession()
    session.startTransaction()

    const paidPayouts = []
    const failedPayouts = []

    try {
      console.log('🚀 PAYOUT PROCESSOR STARTED')

      const payouts = await Payout.find({ status: 'processing' }).session(session)

      if (!payouts.length) {
        await session.commitTransaction()
        session.endSession()
        return
      }

      for (const payout of payouts) {
        if (payout.processingLocked) continue

        payout.processingLocked = true
        await payout.save({ session })

        const wallet = await MerchantWallet.findOne({
          merchantId: payout.merchantId
        }).session(session)

        if (!wallet || wallet.reserveBalance < payout.amount) {
          payout.status = 'failed'
          payout.failureReason = 'INSUFFICIENT_RESERVE_BALANCE'
          payout.processingLocked = false
          await payout.save({ session })

          failedPayouts.push({ merchantId: payout.merchantId, payout })
          continue
        }

        wallet.reserveBalance -= payout.amount
        wallet.lastPayoutAt = new Date()
        await wallet.save({ session })

        const balanceAfter =
          wallet.availableBalance +
          wallet.pendingBalance +
          wallet.reserveBalance

        await WalletTransaction.create(
          [{
            merchantId: payout.merchantId,
            type: 'payout',
            amount: payout.amount,
            balanceAfter,
            referenceId: payout._id,
            referenceType: 'payout',
            description: 'Bank payout completed'
          }],
          { session }
        )

        payout.status = 'paid'
        payout.completedAt = new Date()
        payout.processingLocked = false
        await payout.save({ session })

        paidPayouts.push({ merchantId: payout.merchantId, payout })
      }

      await session.commitTransaction()
      session.endSession()

      // 🔔 EVENTS AFTER COMMIT
      for (const p of paidPayouts) {
        payoutEvents.payoutPaid(p)
      }

      for (const f of failedPayouts) {
        payoutEvents.payoutFailed(f)
      }

      console.log('✅ PAYOUT PROCESSOR FINISHED')
    } catch (err) {
      await session.abortTransaction()
      session.endSession()

      await adminAlert.critical({
        code: 'PAYOUT_PROCESSING_FAILED',
        title: 'Payout processing failed',
        message: err.message,
        meta: {
          source: 'payoutProcessor',
          stage: 'processCompletedBankPayouts'
        }
      })

      console.error('❌ PAYOUT PROCESSOR FAILED:', err.message)
    }
  }
}
