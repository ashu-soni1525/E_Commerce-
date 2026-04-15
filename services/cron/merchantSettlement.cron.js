// /services/cron/merchantSettlement.cron.js

const mongoose = require('mongoose')
const Order = require('../../models/order.model')
const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Settlement = require('../../models/settlement.model')

const adminAlert = require('../../alerts/adminAlert.service')

const socketEmitter = require('../../sockets/socket.emitter')
const settlementEvents = require('../../events/settlement.events')
const walletEvents = require('../../events/wallet.events')

/**
 *  ENTERPRISE MERCHANT SETTLEMENT CRON
 * Runs daily (or every few hours)
 *
 * Logic:
 * - only PAID + DELIVERED orders
 * - only if return window passed (7 days)
 * - moves pendingBalance ➝ availableBalance
 */
const merchantSettlementCron = async () => {
  const session = await mongoose.startSession()
  session.startTransaction()

  const settledMerchants = []

  try {
    console.log('🚀 Merchant Settlement Cron Started')

    const SETTLEMENT_DELAY_DAYS = 7
    const eligibleBefore = new Date()
    eligibleBefore.setDate(eligibleBefore.getDate() - SETTLEMENT_DELAY_DAYS)

    //  Find all eligible orders for settlement
    const eligibleOrders = await Order.find({
      paymentStatus: 'paid',
      shippingStatus: 'delivered',
      deliveredAt: { $lte: eligibleBefore },
      isSettled: { $ne: true },
      merchantId: { $ne: null }
    }).session(session)

    if (!eligibleOrders.length) {
      console.log(' No orders eligible for settlement')
      await session.commitTransaction()
      session.endSession()
      return
    }

    const merchantGroups = {}

    //  Group orders by merchant
    for (const order of eligibleOrders) {
      const mId = String(order.merchantId)
      if (!merchantGroups[mId]) merchantGroups[mId] = []
      merchantGroups[mId].push(order)
    }

    //  Process settlement for each merchant
    for (const merchantId of Object.keys(merchantGroups)) {
      const orders = merchantGroups[merchantId]

      const totalAmount = orders.reduce(
        (sum, o) => sum + Number(o.finalAmount || 0),
        0
      )

      const wallet = await MerchantWallet.findOne({
        merchantId
      }).session(session)

      console.log('Wallet', wallet)

      if (!wallet) continue

      settledMerchants.push({
        merchantId,
        amount: totalAmount
      })

      //  Move balances
      wallet.pendingBalance -= totalAmount
      if (wallet.pendingBalance < 0) wallet.pendingBalance = 0

      wallet.availableBalance += totalAmount
      wallet.lastSettlementAt = new Date()

      await wallet.save({ session })

      //  Create settlement record
      const settlement = await Settlement.create(
        [
          {
            merchantId,
            orders: orders.map((o) => o._id),
            amountReleased: totalAmount,
            status: 'completed'
          }
        ],
        { session }
      )

      //  Wallet transaction log
      // await WalletTransaction.create(
      //   [
      //     {
      //       merchantId,
      //       type: 'settlement',
      //       amount: totalAmount,
      //       balanceAfter: wallet.availableBalance,
      //       referenceId: settlement[0]._id,
      //       referenceType: 'settlement',
      //       description: 'Auto settlement after delivery window'
      //     }
      //   ],
      //   { session }
      // )

      //  Wallet transaction log
      const before =
        wallet.availableBalance -
        totalAmount +
        wallet.pendingBalance +
        wallet.reserveBalance

      const after =
        wallet.availableBalance + wallet.pendingBalance + wallet.reserveBalance

      await WalletTransaction.create(
        [
          {
            merchantId,
            direction: 'credit', // settlement adds money
            type: 'settlement',
            amount: totalAmount,
            balanceBefore: before,
            balanceAfter: after,
            referenceId: settlement[0]._id,
            referenceType: 'settlement',
            settlementId: settlement[0]._id,
            status: 'completed',
            description: `Auto settlement for ${orders.length} orders`
          }
        ],
        { session }
      )

      //  Mark all orders as settled
      await Order.updateMany(
        { _id: { $in: orders.map((o) => o._id) } },
        {
          $set: {
            isSettled: true,
            settledAt: new Date()
          }
        }
      ).session(session)

      console.log(
        ` Settlement done for Merchant ${merchantId} | Amount: ${totalAmount}`
      )
    }

    await session.commitTransaction()
    session.endSession()

    for (const settlement of settledMerchants) {
      settlementEvents.settlementCompleted({
        merchantId: settlement.merchantId,
        settlementId: settlement.settlementId,
        amount: settlement.amount
      })

      walletEvents.walletUpdated({
        merchantId: settlement.merchantId
      })
    }

    console.log(' Merchant Settlement Cron Completed Successfully')
  } catch (err) {
    await session.abortTransaction()
    session.endSession()

    await adminAlert.critical({
      code: 'SETTLEMENT_CRON_FAILED',
      title: 'Merchant settlement cron failed',
      message: err.message,
      meta: {
        stack: err.stack,
        cron: 'merchantSettlementCron'
      }
    })

    console.error('❌ Merchant Settlement Cron Failed:', err.message)
  }
}

module.exports = {
  merchantSettlementCron
}
