const mongoose = require('mongoose')
const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Payout = require('../../models/payout.model')

const payoutEvents = require('../../events/payout.events')

const MIN_PAYOUT_AMOUNT = 500 //  enterprise minimum threshold (change later if needed)

module.exports = {
  /**
   *  AUTO QUEUE MERCHANT PAYOUTS (ENTERPRISE LEVEL)
   * This runs from cron and prepares payouts for bank batch
   */
  autoQueueMerchantPayouts: async () => {
    const session = await mongoose.startSession()
    session.startTransaction()

    const queuedPayouts = []

    try {
      console.log('🚀 AUTO PAYOUT QUEUE STARTED')

      //  Find all merchants with sufficient balance
      const wallets = await MerchantWallet.find({
        availableBalance: { $gte: MIN_PAYOUT_AMOUNT }
      }).session(session)

      if (!wallets.length) {
        console.log(' No merchants eligible for payout')
        await session.commitTransaction()
        session.endSession()
        return
      }

      for (const wallet of wallets) {
        const merchantId = wallet.merchantId
        const payoutAmount = wallet.availableBalance

        //  Safety: Skip if already has QUEUED payout (anti-double payout)
        const existingQueue = await Payout.findOne({
          merchantId,
          status: 'queued'
        }).session(session)

        if (existingQueue) continue

        //  Move balance: available → reserve
        wallet.availableBalance -= payoutAmount
        wallet.reserveBalance += payoutAmount
        await wallet.save({ session })

        //  Create payout entry
        const [payout] = await Payout.create(
          [
            {
              merchantId,
              amount: payoutAmount,
              currency: 'INR',
              method: 'bank_batch',
              status: 'queued',
              requestedAt: new Date(),
              notes: 'Auto payout queued by system'
            }
          ],
          { session }
        )

        queuedPayouts.push({
          merchantId,
          payout
        })

        //  Wallet ledger entry
        const balanceAfter =
          wallet.availableBalance +
          wallet.pendingBalance +
          wallet.reserveBalance

        await WalletTransaction.create(
          [
            {
              merchantId,
              type: 'payout',
              amount: payoutAmount,
              balanceAfter,
              referenceId: payout._id,
              referenceType: 'payout',
              description: 'Auto payout queued (system)'
            }
          ],
          { session }
        )

        console.log(
          ` Payout queued | Merchant: ${merchantId} | Amount: ₹${payoutAmount}`
        )
      }

      await session.commitTransaction()
      session.endSession()

      for (const item of queuedPayouts) {
        payoutEvents.payoutQueued({
          merchantId: item.merchantId,
          payout: item.payout
        })
      }

      console.log(' AUTO PAYOUT QUEUE COMPLETED SUCCESSFULLY')
    } catch (err) {
      await session.abortTransaction()
      session.endSession()
      console.error(' AUTO PAYOUT QUEUE FAILED:', err.message)
    }
  }
}
