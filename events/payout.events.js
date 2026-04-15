const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  /**
   * Payout queued (auto or manual)
   */
  payoutQueued({ merchantId, payout }) {
    if (!merchantId || !payout) return

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_PAYOUT_QUEUED',
      title: 'Payout queued',
      description: `₹${payout.amount} queued for payout`,
      payload: {
        payoutId: payout._id,
        amount: payout.amount,
        status: 'queued'
      },
      persist: true
    })

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PAYOUT_QUEUED',
      payload: {
        payoutId: payout._id,
        merchantId,
        amount: payout.amount
      }
    })
  },

  /**
   * Admin approved payout
   */
  payoutApproved({ merchantId, payout }) {
    if (!merchantId || !payout) return

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_PAYOUT_APPROVED',
      title: 'Payout approved',
      description: `₹${payout.amount} approved for bank processing`,
      payload: {
        payoutId: payout._id,
        amount: payout.amount
      },
      persist: true
    })

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PAYOUT_APPROVED',
      payload: {
        payoutId: payout._id,
        merchantId,
        amount: payout.amount
      }
    })
  },

  /**
   * Payout completed successfully
   */
  payoutPaid({ merchantId, payout }) {
    if (!merchantId || !payout) return

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_PAYOUT_PAID',
      title: 'Payout completed',
      description: `₹${payout.amount} credited to your bank`,
      payload: {
        payoutId: payout._id,
        amount: payout.amount,
        paidAt: payout.completedAt || new Date()
      },
      persist: true
    })

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PAYOUT_COMPLETED',
      payload: {
        payoutId: payout._id,
        merchantId,
        amount: payout.amount
      }
    })
  },

  /**
   * Payout failed
   */
  payoutFailed({ merchantId, payout }) {
    if (!merchantId || !payout) return

    const reason =
      payout.failureReason ||
      payout.reason ||
      'Bank payout failed'

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_PAYOUT_FAILED',
      title: 'Payout failed',
      description: reason,
      payload: {
        payoutId: payout._id,
        reason
      },
      persist: true
    })

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PAYOUT_FAILED',
      payload: {
        payoutId: payout._id,
        merchantId,
        reason
      },
      persist: true
    })
  },

  /**
   * Bulk approval (admin action)
   */
  bulkPayoutApproved({ merchantId, payouts }) {
    if (!merchantId || !Array.isArray(payouts)) return

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_PAYOUT_BULK_APPROVED',
      payload: {
        payoutIds: payouts.map((p) => p._id)
      }
    })
  }
}
