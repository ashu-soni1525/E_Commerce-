// /alerts/adminAlert.service.js
const { getIO } = require('../sockets')
const Notification = require('../models/notification.model')

/**
 * Admin System Alert Service
 *
 * Used for:
 * - cron failures
 * - payout failures
 * - settlement issues
 * - unexpected exceptions
 */
module.exports = {
  async critical({
    code,
    title,
    message,
    meta = {}
  }) {
    try {
      // 1️⃣ Persist alert (audit trail)
      await Notification.create({
        userType: 'admin',
        title,
        description: message,
        type: 'SYSTEM_ALERT',
        meta: {
          code,
          severity: 'critical',
          ...meta
        }
      })

      // 2️⃣ Emit to all admins (real-time)
      const io = getIO()
      io.to('ADMIN_SYSTEM').emit('ADMIN_SYSTEM_ALERT', {
        level: 'critical',
        code,
        title,
        message,
        meta,
        time: new Date()
      })
    } catch (err) {
      // LAST LINE OF DEFENSE
      console.error('🚨 ADMIN ALERT FAILED:', err.message)
    }
  },

  async warning({
    code,
    title,
    message,
    meta = {}
  }) {
    try {
      await Notification.create({
        userType: 'admin',
        title,
        description: message,
        type: 'SYSTEM_ALERT',
        meta: {
          code,
          severity: 'warning',
          ...meta
        }
      })

      const io = getIO()
      io.to('ADMIN_SYSTEM').emit('ADMIN_SYSTEM_ALERT', {
        level: 'warning',
        code,
        title,
        message,
        meta,
        time: new Date()
      })
    } catch (err) {
      console.error('⚠️ ADMIN WARNING FAILED:', err.message)
    }
  }
}
