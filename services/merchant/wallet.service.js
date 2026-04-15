const Wallet = require("../../models/merchantWallet.model");
const WalletTransaction = require("../../models/walletTransaction.model");

class WalletService {

  // Create wallet if not exist
  static async getOrCreateWallet(merchantId) {
    let wallet = await Wallet.findOne({ merchantId });
    if (!wallet) wallet = await Wallet.create({ merchantId });
    return wallet;
  }

  // MOVE MONEY INSIDE WALLET
  static async credit({
    merchantId,
    amount,
    referenceId = null,
    referenceType = null,
    description = "",
    type = "credit"
  }) {
    const wallet = await this.getOrCreateWallet(merchantId);
    wallet.availableBalance += amount;
    await wallet.save();

    await WalletTransaction.create({
      merchantId,
      amount,
      type,
      referenceId,
      referenceType,
      description,
      balanceAfter: wallet.availableBalance
    });

    return wallet;
  }

  static async debit({
    merchantId,
    amount,
    referenceId = null,
    referenceType = null,
    description = "",
    type = "debit"
  }) {
    const wallet = await this.getOrCreateWallet(merchantId);

    if (wallet.availableBalance < amount) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    wallet.availableBalance -= amount;
    await wallet.save();

    await WalletTransaction.create({
      merchantId,
      amount: -amount,
      type,
      referenceId,
      referenceType,
      description,
      balanceAfter: wallet.availableBalance
    });

    return wallet;
  }

  // Order delivered → move to pending wallet
  static async addToPending({ merchantId, amount, orderId }) {
    const wallet = await this.getOrCreateWallet(merchantId);
    wallet.pendingBalance += amount;
    await wallet.save();

    await WalletTransaction.create({
      merchantId,
      amount,
      type: "order_credit",
      referenceId: orderId,
      referenceType: "Order",
      description: "Order credited to pending balance",
      balanceAfter: wallet.pendingBalance
    });

    return wallet;
  }

  // Release pending → available
  static async releasePending({ merchantId, amount }) {
    const wallet = await this.getOrCreateWallet(merchantId);
    wallet.pendingBalance -= amount;
    wallet.availableBalance += amount;
    await wallet.save();

    return wallet;
  }

}

module.exports = WalletService;
