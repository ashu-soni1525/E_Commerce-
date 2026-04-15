const AwsUrlsModel = require('../../models/awsUrls.model')
const { deleteImageFromS3 } = require('../../configs/aws_delete')

const Order = require('../../models/order.model')
const WarehouseStock = require('../../models/warehouseStock.model')
const mongoose = require('mongoose')
// const { runMerchantSettlement } = require('./settlement.cron')
const { merchantSettlementCron } = require('./merchantSettlement.cron')
const { runPayoutQueueCron } = require('./payoutQueue.cron')

const orderEvents = require('../../events/order.events')
const adminAlert = require('../../alerts/adminAlert.service')

const startImmediateJobs = async () => {
  try {
    await merchantSettlementCron()
  } catch (err) {
    console.error('Startup cron failed:', err.message)
  }
}

// await runMerchantSettlement()
startImmediateJobs().catch(console.error)

const awsUrl = async (req, res) => {
  try {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000)

    const documentsToDelete = await AwsUrlsModel.find({
      status: 'unused',
      createdAt: { $lt: thirtyMinutesAgo }
    })

    await AwsUrlsModel.deleteMany({
      status: 'unused',
      createdAt: { $lt: thirtyMinutesAgo }
    })

    for (const document of documentsToDelete) {
      await deleteImageFromS3(process.env.AWS_BUCKET_NAME, document?.key)
    }

    console.log(' Unused AWS URLs deleted successfully.')
  } catch (error) {
    console.error(' AWS URL Cleanup Error:', error.message)
  }
}

const autoCancelUnpaidOrders = async () => {
  const session = await mongoose.startSession()
  session.startTransaction()

  const cancelledOrders = []

  try {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000)

    const unpaidOrders = await Order.find({
      paymentMethod: { $ne: 'COD' },
      paymentStatus: { $ne: 'paid' },
      status: 'created',
      createdAt: { $lt: thirtyMinutesAgo }
    }).session(session)

    for (const order of unpaidOrders) {
      for (const item of order.items) {
        const ws = await WarehouseStock.findOne({
          productId: item.productId,
          variantId: item.variantId || null,
          warehouseId: item.warehouseId,
          merchantId: item.merchantId
        }).session(session)

        if (ws) {
          ws.reservedStock -= item.quantity
          if (ws.reservedStock < 0) ws.reservedStock = 0
          ws.lastUpdated = new Date()
          await ws.save({ session })
        }
      }

      order.paymentStatus = 'failed'
      order.status = 'cancelled'
      order.cancelledAt = new Date()

      order.statusHistory.push({
        status: 'cancelled',
        comment: 'Auto-cancelled due to payment timeout',
        createdAt: new Date()
      })

      await order.save({ session })

      cancelledOrders.push({
        _id: order._id,
        userId: order.userId
      })

      console.log(`⏳ Auto-cancelled order: ${order._id}`)
    }

    await session.commitTransaction()
    console.log('Auto-cancel unpaid orders cron executed successfully.')

    for (const order of cancelledOrders) {
      orderEvents.orderCancelled({
        userId: order.userId,
        orderId: order._id,
        reason: 'PAYMENT_TIMEOUT',
        merchantId: null // cron-cancelled, merchant may be inferred later
      })
    }
  } catch (err) {
    try {
      await session.abortTransaction()
    } catch (_) {}

    await adminAlert.warning({
      code: 'AUTO_CANCEL_FAILED',
      title: 'Auto-cancel unpaid orders failed',
      message: err.message,
      meta: {
        cron: 'autoCancelUnpaidOrders'
      },
      persist: true
    })

    console.error('Auto-cancel unpaid orders cron error:', err.message)
  } finally {
    session.endSession()
  }
}

module.exports = {
  awsUrl,
  autoCancelUnpaidOrders,
  // runMerchantSettlement,
  merchantSettlementCron,
  runPayoutQueueCron
}
