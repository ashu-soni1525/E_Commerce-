const mongoose = require('mongoose')
const { Schema } = mongoose

/**
 * Settlement
 *
 * One settlement record per merchant per payout cycle.
 * Groups multiple orders and connects:
 *  - order earnings
 *  - fees
 *  - refunds / RTO
 *  - final amount released
 *  - bank payout reference
 */

const settlementSchema = new Schema(
  {
    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },

    /**
     * Orders included in this settlement.
     * These should be suborders that are:
     *  - delivered
     *  - outside return window
     *  - not already settled
     */
    orders: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Order'
      }
    ],

    /**
     * Time period covered by this settlement (for reporting).
     * Example:
     *  - periodStart: 2025-12-01T00:00:00.000Z
     *  - periodEnd  : 2025-12-07T23:59:59.999Z
     */
    periodStart: { type: Date, required: false },
    periodEnd: { type: Date, required: false },

    /**
     * Financial breakdown
     * All amounts are in minor units OR major units –
     * be consistent across the system. (Usually major: rupees.)
     */

    // Total order value for included orders
    grossOrderAmount: { type: Number, default: 0, min: 0 },

    // Platform commission collected from merchant
    totalCommission: { type: Number, default: 0, min: 0 },

    // Shipping charged to merchant (if any)
    totalShippingFee: { type: Number, default: 0, min: 0 },

    // Deductions due to refunds
    totalRefundDeduction: { type: Number, default: 0, min: 0 },

    // RTO charge / penalty
    totalRTOCharge: { type: Number, default: 0, min: 0 },

    // Any other manual adjustment (positive or negative)
    totalAdjustments: { type: Number, default: 0 },

    /**
     * Tax breakdown (for compliance)
     */
    commissionTaxAmount: { type: Number, default: 0, min: 0 }, // GST on commission
    tdsAmount: { type: Number, default: 0, min: 0 }, // TDS deducted from merchant

    /**
     * Net payable to merchant before payout.
     * This should equal:
     *   grossOrderAmount
     * - totalCommission
     * - totalShippingFee
     * - totalRefundDeduction
     * - totalRTOCharge
     * - tdsAmount
     * + totalAdjustments
     */
    netPayableAmount: { type: Number, default: 0, min: 0 },

    /**
     * Amount actually released to wallet / bank.
     * Typically equal to netPayableAmount unless partial payout.
     */
    amountReleased: { type: Number, default: 0, min: 0 },

    currency: {
      type: String,
      default: 'INR',
      uppercase: true
    },

    /**
     * Settlement lifecycle:
     *  - pending    : calculated but not yet moved to wallet
     *  - posted     : moved to merchant wallet (availableBalance)
     *  - payout_initiated : payout to bank started
     *  - payout_failed    : payout failed, needs retry / manual fix
     *  - completed  : payout successful & reconciled
     *  - cancelled  : settlement invalidated (rare)
     */
    status: {
      type: String,
      enum: [
        'pending',
        'posted',
        'payout_initiated',
        'payout_failed',
        'completed',
        'cancelled'
      ],
      default: 'pending',
      index: true
    },

    /**
     * Human readable settlement number.
     * e.g. ST-2025-12-000045
     */
    settlementNo: {
      type: String,
      trim: true,
      index: true
    },

    /**
     * Payout details (bank / UPI / Stripe Connect etc.)
     */
    payoutMethod: {
      type: String,
      enum: [
        'wallet_only',  // only wallet credit, no external payout
        'bank_transfer',
        'upi',
        'stripe_connect',
        'manual'
      ],
      default: 'wallet_only'
    },

    payoutReference: {
      type: String, // UTR / bank reference / Stripe payout id
      trim: true,
      default: null
    },

    payoutInitiatedAt: { type: Date, default: null },
    payoutCompletedAt: { type: Date, default: null },

    /**
     * For reconciliation with WalletTransaction.
     */
    walletTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'WalletTransaction',
      default: null
    },

    /**
     * Audit
     */
    generatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },

    notes: { type: String, trim: true },

    meta: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
)

// Fast merchant-wise settlement list
settlementSchema.index({ merchantId: 1, createdAt: -1 })

// Period-wise search
settlementSchema.index({ merchantId: 1, periodStart: 1, periodEnd: 1 })

module.exports = mongoose.model('Settlement', settlementSchema)
