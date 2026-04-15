const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  /**
   * USER → Order placed
   */
  userOrderPlaced({ userId, order }) {
    if (!userId || !order) return

    socketEmitter.emitToUser({
      userId,
      event: 'USER_ORDER_PLACED',
      title: 'Order placed',
      description: `Order ${order.orderNumber} placed successfully`,
      payload: {
        orderId: order._id,
        orderNumber: order.orderNumber
      },
      persist: true
    })
  },

  /**
   * MERCHANT → New order
   */
  merchantNewOrder({ merchantId, order }) {
    if (!merchantId || !order) return

    socketEmitter.emitToMerchant({
      merchantId,
      event: 'MERCHANT_NEW_ORDER',
      title: 'New order received',
      description: `Order ${order.orderNumber} received`,
      payload: {
        orderId: order._id
      },
      persist: true
    })
  },

  /**
   * PAYMENT SUCCESS
   */
  orderPaid({ userId, merchantId, order }) {
    const readableOrderId =
      order.orderNumber || order.shortOrderId || order._id.toString().slice(-6)

    if (userId) {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_ORDER_PAID',
        title: 'Payment successful',
        description: `Payment received for order ${order.orderNumber}`,
        payload: {
          orderId: order._id
        },
        persist: true
      })
    }

    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId: order.merchantId,
        event: 'MERCHANT_ORDER_PAID',
        title: 'Order paid',
        description: `Order #${readableOrderId} has been paid (₹${order.finalAmount})`,
        payload: {
          orderId: order._id,
          orderNumber: readableOrderId,
          amount: order.finalAmount
        },
        type: 'MERCHANT_ORDER_PAID',
        entityId: order._id,
        persist: true
      })
    }

    // ADMIN VISIBILITY
    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_ORDER_PAID',
      payload: {
        orderId: order._id,
        amount: order.finalAmount
      }
    })
  },

  /**
   * ORDER STATUS UPDATE (CRITICAL – was missing)
   */
  orderStatusUpdated({ userId, merchantId, order, status }) {
    if (!order) return

    if (userId) {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_ORDER_STATUS_UPDATED',
        title: 'Order update',
        description: `Your order is now ${status}`,
        payload: {
          orderId: order._id,
          status
        }
      })
    }

    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_ORDER_STATUS_UPDATED',
        title: 'Order status updated',
        description: `Order ${order.orderNumber} → ${status}`,
        payload: {
          orderId: order._id,
          status
        }
      })
    }

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_ORDER_STATUS_UPDATED',
      payload: {
        orderId: order._id,
        status,
        merchantId
      }
    })
  },

  /**
   * ORDER CANCELLED
   */
  orderCancelled({ userId, merchantId, order, reason }) {
    if (!order) return

    if (userId) {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_ORDER_CANCELLED',
        title: 'Order cancelled',
        description: reason || 'Your order has been cancelled',
        payload: {
          orderId: order._id
        },
        persist: true
      })
    }

    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_ORDER_CANCELLED',
        title: 'Order cancelled',
        description: `Order ${order.orderNumber} cancelled`,
        payload: {
          orderId: order._id
        }
      })
    }

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_ORDER_CANCELLED',
      payload: {
        orderId: order._id,
        merchantId,
        reason
      }
    })
  },

  /**
   * ADMIN → Order created
   */
  adminOrderCreated({ order }) {
    if (!order) return

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_ORDER_CREATED',
      payload: {
        orderId: order._id,
        amount: order.finalAmount
      },
      persist: true
    })
  },

  orderRefundInitiated({ userId, merchantId, order, refund }) {
    if (!order) return

    if (userId) {
      socketEmitter.emitToUser({
        userId,
        event: 'USER_REFUND_INITIATED',
        title: 'Refund initiated',
        description: `Refund started for order ${order.orderNumber}`,
        payload: {
          orderId: order._id,
          refundId: refund?.id
        }
      })
    }

    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_REFUND_INITIATED',
        title: 'Refund processed',
        description: `Refund initiated for order ${order.orderNumber}`,
        payload: {
          orderId: order._id
        }
      })
    }

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_REFUND_INITIATED',
      payload: {
        orderId: order._id,
        refundAmount: refund?.amount,
        merchantId
      }
    })
  },

  paymentFailed({ userId, order }) {
    socketEmitter.emitToUser({
      userId,
      event: 'USER_PAYMENT_FAILED',
      title: 'Payment failed',
      description: `Payment failed for order ${order.orderNumber}`,
      payload: {
        orderId: order._id
      }
    })
  },

  refundCompleted({ userId, order }) {
    socketEmitter.emitToUser({
      userId,
      event: 'USER_REFUND_COMPLETED',
      title: 'Refund completed',
      description: `Refund completed for order ${order.orderNumber}`,
      payload: {
        orderId: order._id
      }
    })
  }
}
