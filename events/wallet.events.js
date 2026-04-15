// /events/wallet.events.js
const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  walletPendingCredit({ merchantId, amount, orderId }) {
    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_WALLET_PENDING_CREDIT',
      title: 'Wallet credited (pending)',
      description: `₹${amount} credited to pending balance`,
      payload: { amount, orderId }
    })
  },

  walletUpdated({ merchantId, wallet }) {
    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_WALLET_UPDATED',
      title: 'Wallet updated',
      description: 'Wallet balance updated',
      payload: {
        availableBalance: wallet.availableBalance,
        pendingBalance: wallet.pendingBalance,
        reserveBalance: wallet.reserveBalance
      },
      persist: false
    })
  }
}
