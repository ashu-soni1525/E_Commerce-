const WalletService = require("./wallet.service");

module.exports = {
  
  // Order Delivered → Move to Pending
  handleOrderDelivered: async (order) => {
    await WalletService.moveToPending(
      order.merchantId,
      order.finalAmount,
      order._id
    );
  },

  // Return Window Expired → Pending → Available
  releaseSettlement: async (order) => {
    await WalletService.releasePendingToAvailable(
      order.merchantId,
      order.finalAmount
    );
  },

  // Order Cancel → No wallet activity unless prepaid refund after settlement
  handleOrderCancelled: async (order) => {
    // Nothing now – handled in refund module.
  },

  // Refund (after settlement)
  refundMerchantDeduction: async (order, refundAmount) => {
    await WalletService.debit(
      order.merchantId,
      refundAmount,
      order._id,
      "Refund deducted from merchant",
      "refund_deduction"
    );
  }

};
