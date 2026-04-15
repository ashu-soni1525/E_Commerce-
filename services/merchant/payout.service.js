const Wallet = require("../models/wallet.model");
const Payout = require("../models/payout.model");
const WalletService = require("./wallet.service");

module.exports = {
  requestPayout: async (merchantId, amount) => {
    const wallet = await Wallet.findOne({ merchantId });

    if (!wallet || wallet.availableBalance < amount) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    // Deduct from available
    await WalletService.debit(
      merchantId,
      amount,
      null,
      "Merchant payout request",
      "payout"
    );

    return await Payout.create({
      merchantId,
      amount,
      status: "processing"
    });
  }
};
