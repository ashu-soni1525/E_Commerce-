const Order = require("../models/order.model");
const Settlement = require("../models/settlement.model");
const WalletLedger = require("../services/walletLedger.service");

const mongoose = require('mongoose')

const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Order = require('../../models/order.model')

const logger = require('../../core/logger')

// module.exports.runSettlementCron = async () => {
//   const returnWindowDays = 7;

//   const eligibleOrders = await Order.find({
//     status: "delivered",
//     deliveredAt: {
//       $lte: new Date(Date.now() - returnWindowDays * 24 * 60 * 60 * 1000)
//     },
//     settlementReleased: { $ne: true }
//   });

//   for (const order of eligibleOrders) {
//     await WalletLedger.releaseSettlement(order);
    
//     await Settlement.create({
//       merchantId: order.merchantId,
//       orders: [order._id],
//       amountReleased: order.finalAmount
//     });

//     order.settlementReleased = true;
//     await order.save();
//   }

//   console.log("Settlement Cron Completed");
// };

const runMerchantSettlement = async () => {
  const session = await mongoose.startSession()
  session.startTransaction()

  try {
    console.log('SETTLEMENT CRON STARTED')

    // Find all merchants with pending balance > 0
    const wallets = await MerchantWallet.find({
      pendingBalance: { $gt: 0 }
    }).session(session)

    for (const wallet of wallets) {
      const merchantId = wallet.merchantId

      // Find all paid + confirmed + unsettled orders for this merchant
      const orders = await Order.find({
        merchantId,
        paymentStatus: 'paid',
        status: 'confirmed',
        isSettled: { $ne: true }
      }).session(session)

      if (!orders.length) continue

      // Calculate total settlement amount
      const totalAmount = orders.reduce(
        (sum, o) =>
          sum +
          Number(o.finalAmount || o.totalAmount || o.subTotal || 0),
        0
      )

      if (!totalAmount) continue

      // Move money:
      wallet.pendingBalance -= totalAmount
      wallet.availableBalance += totalAmount
      wallet.lastSettlementAt = new Date()

      await wallet.save({ session })

      // Create settlement record
      const settlement = await Settlement.create(
        [
          {
            merchantId,
            orders: orders.map(o => o._id),
            amountReleased: totalAmount,
            status: 'completed'
          }
        ],
        { session }
      )

      // Create wallet transaction
      const balanceAfter =
        wallet.availableBalance +
        wallet.pendingBalance +
        wallet.reserveBalance

      await WalletTransaction.create(
        [
          {
            merchantId,
            type: 'settlement',
            amount: totalAmount,
            balanceAfter,
            referenceId: settlement[0]._id,
            referenceType: 'settlement',
            description: `Settlement released for ${orders.length} orders`
          }
        ],
        { session }
      )

      // Mark all orders as settled
      await Order.updateMany(
        { _id: { $in: orders.map(o => o._id) } },
        {
          $set: {
            isSettled: true,
            settledAt: new Date()
          }
        }
      ).session(session)

      console.log(
        `Settlement completed | Merchant: ${merchantId} | Amount: ₹${totalAmount}`
      )
    }

    await session.commitTransaction()
    console.log('SETTLEMENT CRON FINISHED SUCCESSFULLY')
  } catch (err) {
    await session.abortTransaction()
    console.error('SETTLEMENT CRON FAILED:', err.message)
  } finally {
    session.endSession()
  }
}

module.exports = {
  runMerchantSettlement
}