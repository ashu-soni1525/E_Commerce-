/**
 *  ENTERPRISE PAYOUT QUEUE CRON
 * Auto-processes approved payout batches and pushes them for bank execution
 *
 * FLOW:
 * - Picks APPROVED payout batches
 * - Marks them as PROCESSING
 * - Sends to bank processor (simulated here)
 * - Updates status to COMPLETED or FAILED
 *
 * Runs every 5–15 minutes via scheduler
 */

const mongoose = require('mongoose')

const Payout = require('../../models/payout.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const logger = require('../../core/logger')

const payoutEvents = require('../../events/payout.events')

const payoutProcessorService = require('../payout/payoutProcessor.service')

const runPayoutQueueCron = async () => {
  const session = await mongoose.startSession()
  session.startTransaction()

  try {
    console.log('🚀 PAYOUT QUEUE CRON STARTED')

    //  Pick all approved but unprocessed payouts
    const payouts = await Payout.find({
      status: 'approved', // ready for bank transfer
      processingLocked: { $ne: true }
    })
      .limit(20)
      .session(session)

    if (!payouts.length) {
      console.log(' No payouts pending for processing')
      await session.commitTransaction()
      return
    }

    const processedPayouts = []

    for (const payout of payouts) {
      try {
        //  Lock for processing (prevents double run)
        payout.processingLocked = true
        payout.processingStartedAt = new Date()
        await payout.save({ session })

        //  Send to payout processor (bank layer)
        const result = await payoutProcessorService.processSinglePayout(
          payout,
          session
        )

        if (result.ok) {
          payout.status = 'completed'
          payout.completedAt = new Date()
        } else {
          payout.status = 'failed'
          payout.failureReason = result.message || 'BANK_PROCESSING_FAILED'
        }

        if (result.ok) {
          payout.status = 'completed'
          payout.completedAt = new Date()

          processedPayouts.push({
            type: 'paid',
            payout
          })
        } else {
          payout.status = 'failed'
          payout.failureReason = result.message || 'BANK_PROCESSING_FAILED'

          processedPayouts.push({
            type: 'failed',
            payout
          })
        }

        payout.processingLocked = false
        await payout.save({ session })

        console.log(
          ` PAYOUT PROCESSED | Merchant: ${payout.merchantId} | Amount: ₹${payout.amount}`
        )
      } catch (innerErr) {
        logger.error(' PAYOUT PROCESSING ERROR:', innerErr)
      }
    }

    await session.commitTransaction()
    console.log(' PAYOUT QUEUE CRON FINISHED')

    for (const item of processedPayouts) {
      if (item.type === 'paid') {
        payoutEvents.payoutPaid({
          merchantId: item.payout.merchantId,
          payout: item.payout
        })
      }

      if (item.type === 'failed') {
        payoutEvents.payoutFailed({
          merchantId: item.payout.merchantId,
          payout: item.payout
        })
      }
    }
  } catch (err) {
    await session.abortTransaction()
    console.error('PAYOUT QUEUE CRON FAILED:', err.message)
  } finally {
    session.endSession()
  }
}

module.exports = {
  runPayoutQueueCron
}
