// notifications/notification.service.js
const Notification = require('../../models/notification.model')

module.exports = {
  async create({
    userId,
    userType,
    title,
    description,
    meta = {},
    type,
    entityId
  }) {
    if (!userType || !title || !type) return

    try {
      const finalType = type || meta?.type || meta?.code || 'SYSTEM_EVENT'

      await Notification.create({
        userId,
        userType,
        title,
        description,
        type: finalType,
        entityId: entityId || meta?.entityId || null,
        meta
      })
    } catch (err) {
      console.error('Notification save failed:', err.message)
    }
  }
}
