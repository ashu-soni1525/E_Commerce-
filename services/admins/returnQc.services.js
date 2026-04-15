const mongoose = require('mongoose')
const Return = require('../../models/return.model')
const Order = require('../../models/order.model')

const returnEvents = require('../../events/return.events')

exports.processReturnQc = async ({ returnId, qcStatus, adminId }) => {
  const session = await mongoose.startSession()

  try {
    session.startTransaction()

    const ret = await Return.findById(returnId).session(session)
    if (!ret) throw new Error('RETURN_NOT_FOUND')

    // 🔒 Safety check
    const refundableItems = ret.items.filter(
      (i) => i.status === 'REFUND_INITIATED'
    )

    if (!refundableItems.length) throw new Error('NO_ITEMS_PENDING_QC')

    // 🔁 Update items
    for (const item of ret.items) {
      item.qcStatus = qcStatus

      if (qcStatus === 'PASSED') {
        item.status = 'COMPLETED'
      } else {
        item.status = 'REJECTED'
      }

      item.statusHistory.push({
        status: item.status,
        updatedAt: new Date()
      })
    }

    // 🟢 Update return status
    ret.status = qcStatus === 'PASSED' ? 'completed' : 'pending'
    await ret.save({ session })

    // 🔁 Update order snapshot
    await Order.updateOne(
      { _id: ret.subOrderId },
      {
        $set: {
          'items.$[i].return.returnStatus':
            qcStatus === 'PASSED' ? 'completed' : 'rejected'
        }
      },
      {
        arrayFilters: [{ 'i.return.returnId': ret._id }],
        session
      }
    )

    await session.commitTransaction()
    session.endSession()

    // 🔔 DOMAIN EVENT — QC RESULT FINALIZED
    returnEvents.returnStatusUpdated({
      returnId: ret._id,
      status: ret.status.toUpperCase(),
      userId: ret.userId,
      merchantId: ret.merchantId
    })

    return {
      returnId: ret._id,
      qcStatus,
      status: ret.status
    }
  } catch (err) {
    await session.abortTransaction()
    session.endSession()
    throw err
  }
}
