// /sockets/admin.socket.js

const socketStore = require('./socket.store')

module.exports = function registerAdminSocket(io, socket) {
  const adminId = socket.userId
  const role = 'admin'
  const socketId = socket.id

  /**
   * ON CONNECT
   */
  socketStore.add({
    role,
    userId: adminId,
    socketId
  })

  /**
   * JOIN SYSTEM CHANNEL
   * Used for global admin alerts
   */
  socket.join('ADMIN_SYSTEM')

  /**
   * Connection confirmation
   */
  socket.emit('SOCKET_CONNECTED', {
    role: 'admin',
    adminId,
    socketId,
    systemChannel: 'ADMIN_SYSTEM'
  })

  /**
   * ---------------------------------------------------
   * ADMIN → SERVER EVENTS
   * ---------------------------------------------------
   */

  socket.on('ADMIN_PING', () => {
    socket.emit('ADMIN_PONG', { time: Date.now() })
  })

  socket.on('ADMIN_NOTIFICATION_ACK', () => {
    socket.emit('ADMIN_NOTIFICATION_ACK_OK', { ok: true })
  })

  /**
   * ---------------------------------------------------
   * DISCONNECT
   * ---------------------------------------------------
   */
  socket.on('disconnect', (reason) => {
    socketStore.remove({
      role,
      userId: adminId,
      socketId
    })

    console.log(
      `❌ Admin socket disconnected | adminId=${adminId} | socketId=${socketId} | reason=${reason}`
    )
  })
}
