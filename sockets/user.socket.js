// /sockets/user.socket.js

const socketStore = require('./socket.store')

/**
 * Register USER socket listeners
 *
 * @param {Server} io
 * @param {Socket} socket
 */
module.exports = function registerUserSocket(io, socket) {
  const userId = socket.userId
  const role = 'user'
  const socketId = socket.id

  /**
   * 🟢 ON CONNECT
   */
  socketStore.add({
    role,
    userId,
    socketId
  })

  /**
   * Optional: confirm connection to client
   * (frontend may listen to this)
   */
  socket.emit('SOCKET_CONNECTED', {
    role,
    userId,
    socketId
  })

  /**
   * ---------------------------------------------------
   * USER → SERVER EVENTS (KEEP VERY LIMITED)
   * ---------------------------------------------------
   */

  /**
   * Mark notification as read
   * (Actual DB update should happen via REST API)
   * This event is only for UI sync if needed
   */
  socket.on('USER_NOTIFICATION_READ', (data = {}) => {
    // We do NOT update DB here
    // REST API remains the source of truth
    // This is only for optional UI sync later
    socket.emit('USER_NOTIFICATION_READ_ACK', {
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
      userId,
      socketId
    })

    console.log(
      `❌ User socket disconnected | userId=${userId} | socketId=${socketId} | reason=${reason}`
    )
  })
}
