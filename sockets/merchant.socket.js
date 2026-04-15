// /sockets/merchant.socket.js

const socketStore = require('./socket.store')

/**
 * Register MERCHANT socket listeners
 *
 * @param {Server} io
 * @param {Socket} socket
 */
module.exports = function registerMerchantSocket(io, socket) {
  const merchantId = socket.userId
  const role = 'merchant'
  const socketId = socket.id

  /**
   * 🟢 ON CONNECT
   */
  socketStore.add({
    role,
    userId: merchantId,
    socketId
  })

  /**
   * Optional: connection confirmation
   * Useful for merchant dashboard sync
   */
  socket.emit('SOCKET_CONNECTED', {
    role,
    merchantId,
    socketId
  })

  /**
   * ---------------------------------------------------
   * MERCHANT → SERVER EVENTS (STRICTLY LIMITED)
   * ---------------------------------------------------
   */

  /**
   * Dashboard ping
   * Used to verify real-time connectivity
   * (NO business logic)
   */
  socket.on('MERCHANT_PING', () => {
    socket.emit('MERCHANT_PONG', {
      time: Date.now()
    })
  })

  /**
   * Merchant acknowledges receipt of a notification
   * DB update must still happen via REST
   */
  socket.on('MERCHANT_NOTIFICATION_ACK', (data = {}) => {
    socket.emit('MERCHANT_NOTIFICATION_ACK_OK', {
      ok: true
    })
  })

  /**
   * ---------------------------------------------------
   * 🔴 DISCONNECT HANDLING (CRITICAL)
   * ---------------------------------------------------
   */
  socket.on('disconnect', (reason) => {
    socketStore.remove({
      role,
      userId: merchantId,
      socketId
    })

    console.log(
      `❌ Merchant socket disconnected | merchantId=${merchantId} | socketId=${socketId} | reason=${reason}`
    )
  })
}
