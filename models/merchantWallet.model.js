const mongoose = require('mongoose')
const { Schema } = mongoose

/**
 * Merchant Wallet
 *
 * One row per merchant.
 * Represents current balances only (no history here).
 * History lives in WalletTransaction.
 */

const walletSchema = new mongoose.Schema(
  {
    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'Merchant',
      unique: true,
      required: true,
      index: true
    },

    /**
     * Money that merchant can withdraw / spend NOW.
     * (order credits that are past settlement delay / no hold)
     */
    availableBalance: { type: Number, default: 0, min: 0 },

    /**
     * Money from orders that are paid but not yet
     * released to availableBalance due to:
     *  - settlement schedule (T+7 etc)
     *  - delivery confirmation delay
     */
    pendingBalance: { type: Number, default: 0, min: 0 },

    /**
     * Money held for:
     *  - disputes / chargebacks
     *  - fraud checks
     *  - high-risk orders
     */
    reserveBalance: { type: Number, default: 0, min: 0 },

    /**
     * Optional: money blocked for initiated payouts
     * where bank transfer is in-flight.
     */
    inTransitBalance: { type: Number, default: 0, min: 0 },

    /**
     * Currency for this wallet (default INR).
     */
    currency: {
      type: String,
      default: 'INR',
      uppercase: true
    },

    /**
     * When we last ran settlement for this merchant.
     * Useful for cron-based settlement (T+X).
     */
    lastSettlementAt: { type: Date, default: null },

    /**
     * Wallet state:
     *  - active: normal usage
     *  - suspended: payouts blocked but credits allowed
     *  - frozen: all operations require manual admin approval
     */
    status: {
      type: String,
      enum: ['active', 'suspended', 'frozen'],
      default: 'active'
    },

    /**
     * Optional quick stats — NOT used as a source of truth,
     * but good for admin dashboards.
     */
    stats: {
      totalCredited: { type: Number, default: 0, min: 0 },
      totalDebited: { type: Number, default: 0, min: 0 },
      totalPayouts: { type: Number, default: 0, min: 0 }
    },

    totalPaidOut: { type: Number, default: 0 },
    lastPayoutAt: { type: Date, default: null },

    /**
     * Audit
     */
    lastActivityAt: { type: Date, default: null },

    meta: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
)

// Index for status-based filters in admin panels
walletSchema.index({ status: 1 })

module.exports = mongoose.model('Wallet', walletSchema)
