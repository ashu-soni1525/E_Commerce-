const { getIO } = require('./index')
const socketStore = require('./socket.store')
const notificationService = require('../services/notifications/notification.service')

function safeEmit(socketIds, event, payload) {
  try {
    const io = getIO()
    socketIds.forEach((id) => io.to(id).emit(event, payload))
  } catch (err) {
    console.error('Socket emit failed:', err.message)
  }
}

async function emit(
  role,
  userId,
  { event, title, description, payload, persist, type, entityId }
) {
  if (!userId || !event) return

  const sockets = socketStore.getSockets({ role, userId })
  if (sockets.length) safeEmit(sockets, event, payload)

  if (persist) {
    await notificationService.create({
      userId,
      userType: role,
      title,
      description,
      type: event,
      entityId:
        payload?.orderId || payload?.returnId || payload?.payoutId || null,
      meta: payload
    })
  }
}

/**
 * 🔥 SYSTEM ALERT (ALL ADMINS)
 * Used for: payouts, settlements, cron failures
 */
function emitSystemAlert(payload) {
  try {
    const io = getIO()
    io.to('ADMIN_SYSTEM').emit('SYSTEM_ALERT', payload)
  } catch (err) {
    console.error('❌ SYSTEM_ALERT emit failed:', err.message)
  }
}

function humanizeEvent(event) {
  return event
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase())
}


module.exports = {
  emitToUser: (data) => emit('user', data.userId, data),
  emitToMerchant: (data) => emit('merchant', data.merchantId, data),
  emitToAdmin: (data) => emit('admin', data.adminId, data),

  emitToAllAdmins: async ({ event, payload, persist = true }) => {
    getIO().to('ADMIN_SYSTEM').emit(event, payload)

    if (persist) {
      await notificationService.create({
        userType: 'admin',
        title: humanizeEvent(event),
        description: payload?.message || humanizeEvent(event),
        type: payload?.type || 'ADMIN_EVENT',
        entityId: payload?.entityId || null,
        meta: payload
      })
    }
  },

  emitSystemAlert
}
