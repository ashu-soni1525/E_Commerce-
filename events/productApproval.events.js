const socketEmitter = require('../sockets/socket.emitter')

module.exports = {
  productApproved({ productId, merchantId }) {
    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_PRODUCT_APPROVED',
        payload: { productId }
      })
    }

    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PRODUCT_APPROVED',
      payload: { productId }
    })
  },

  productRejected({ productId, merchantId, reason }) {
    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_PRODUCT_REJECTED',
        payload: { productId, reason }
      })
    }
  },

  bulkProductsApproved({ productIds }) {
    socketEmitter.emitToAllAdmins({
      event: 'ADMIN_PRODUCTS_BULK_APPROVED',
      payload: { productIds }
    })
  },

  variantApproved({ variantId, merchantId }) {
    if (merchantId) {
      socketEmitter.emitToMerchant({
        merchantId,
        event: 'MERCHANT_VARIANT_APPROVED',
        payload: { variantId }
      })
    }
  }
}
