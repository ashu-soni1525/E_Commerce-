const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  batchGenerated({ batchId, totalPayouts, totalAmount }) {
    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PAYOUT_BATCH_GENERATED',
      title: 'Payout batch generated',
      payload: {
        batchId,
        totalPayouts,
        totalAmount
      },
      persist: true
    })
  }
}
