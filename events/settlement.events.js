// /events/settlement.events.js
const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  settlementCompleted({ merchantId, amount }) {
    if (!merchantId) return

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_SETTLEMENT_COMPLETED',
      title: 'Settlement completed',
      description: `₹${amount} moved to available balance`,
      payload: {
        amount,
        settlementType: 'auto',
        settledAt: new Date()
      }
    })

    // 🔔 Admin system alert
    socketEmitter.emitSystemAlert({
      type: 'SETTLEMENT_COMPLETED',
      merchantId,
      amount,
      severity: 'info'
    })
  }
}
