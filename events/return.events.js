const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  /**
   * USER created a return request
   */
  returnRequested({ userId, merchantId, returnDoc }) {
    if (!returnDoc || !returnDoc._id) {
      console.warn('⚠️ returnRequested skipped: returnDoc missing')
      return
    }

    socketEmitter.emitToUser({
      userId,
      event: 'USER_RETURN_REQUESTED',
      title: 'Return requested',
      description: 'Your return request has been submitted',
      payload: { returnId: returnDoc._id },
      type: 'RETURN_REQUESTED',
      entityId: returnDoc._id,
      persist: true
    })

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_RETURN_REQUESTED',
      title: 'Return requested',
      description: 'A return request has been submitted',
      payload: { returnId: returnDoc._id },
      type: 'RETURN_REQUESTED',
      entityId: returnDoc._id,
      persist: true
    })

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_RETURN_REQUESTED',
      payload: {
        returnId: returnDoc._id,
        message: 'New return request submitted'
      },
      type: 'RETURN_REQUESTED',
      entityId: returnDoc._id,
      persist: true
    })
  },

  /**
   * ADMIN updated return status (QC / refund / replacement)
   */
  returnStatusUpdated({ returnId, status, userId, merchantId }) {
    if (!returnId || !status) return

    // 👤 USER
    if (userId) {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_RETURN_STATUS_UPDATED',
        title: 'Return update',
        description: `Return status updated to ${status}`,
        payload: { returnId, status },
        persist: true
      })
    }

    // 🏪 MERCHANT
    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_RETURN_STATUS_UPDATED',
        title: 'Return update',
        description: `Return status → ${status}`,
        payload: { returnId, status },
        persist: true
      })
    }

    // 🧑‍💼 ADMIN
    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_RETURN_STATUS_UPDATED',
      payload: { returnId, status },
      persist: true
    })

    // FINAL USER STATES
    if (status === 'REJECTED') {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_RETURN_REJECTED',
        title: 'Return rejected',
        description: 'Your return request has been rejected',
        payload: { returnId },
        persist: true
      })
    }

    if (status === 'COMPLETED') {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_RETURN_COMPLETED',
        title: 'Return completed',
        description: 'Your return process has been completed',
        payload: { returnId },
        persist: true
      })
    }
  }
}
