const mongoose = require('mongoose')
const { Schema } = mongoose

/**
 * WalletTransaction
 *
 * Immutable ledger entry for merchant wallet.
 * Think of this as your "bank statement" table.
 *
 * IMPORTANT:
 * - Never update an existing row for business logic.
 * - Always INSERT new rows and derive balances from them.
 */

const walletTransactionSchema = new Schema(
  {
    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },

    /**
     * Pure direction of money with respect to merchant wallet.
     * - credit: money added to wallet
     * - debit:  money deducted from wallet
     */
    direction: {
      type: String,
      enum: ['credit', 'debit'],
      required: true
    },

    /**
     * Business reason / category for this transaction.
     * DO NOT mix direction here.
     *
     * NOTE:
     * If you already stored 'credit' / 'debit' in this field,
     * keep them in enum for backward compatibility.
     */
    type: {
      type: String,
      enum: [
        // Legacy / backward compatibility:
        'credit',
        'debit',

        // Core earning flows:
        'order_credit',      // order amount credited to merchant
        'commission_fee',    // platform commission charged
        'shipping_fee',      // shipping charged to merchant
        'refund_deduction',  // refund amount taken back
        'rto_charge',        // RTO / return-to-origin charges
        'adjustment',        // manual balance adjustment (admin)

        // Payout / settlement flows:
        'settlement',        // internal settlements
        'payout',            // actual bank payout
        'payout_reversal',

        // Manual ops:
        'manual_credit',     // manual top-up by admin
        'manual_debit'       // manual deduction by admin
      ],
      required: true
    },

    /**
     * Amount of this transaction (positive number).
     *  - direction = credit  => amount added
     *  - direction = debit   => amount subtracted
     */
    amount: { type: Number, required: true, min: 0 },

    /**
     * Balance BEFORE and AFTER this transaction for easy audit.
     */
    balanceBefore: { type: Number, required: true, min: 0 },
    balanceAfter: { type: Number, required: true, min: 0 },

    /**
     * Currency for multi-currency support (default INR).
     */
    currency: {
      type: String,
      default: 'INR',
      uppercase: true
    },

    /**
     * High-level reference.
     * Could be orderId / settlementId / payoutId etc.
     *
     * For precise linking, also store:
     *  - orderId
     *  - settlementId
     *  - payoutId
     */
    referenceId: { type: Schema.Types.ObjectId, default: null },
    referenceType: {
      type: String,
      enum: [
        null,
        'order',
        'settlement',
        'payout',
        'refund',
        'adjustment'
      ],
      default: null
    },

    // Optional explicit references (nice for querying)
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    settlementId: {
      type: Schema.Types.ObjectId,
      ref: 'Settlement',
      default: null
    },
    payoutId: { type: Schema.Types.ObjectId, default: null },

    /**
     * Status is important for async flows:
     * - pending   : created, waiting for confirmation (e.g., payout initiated)
     * - completed : finalized and reflected in wallet
     * - failed    : failed async op, do NOT apply to balance
     * - reversed  : reversed by another transaction
     */
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'reversed'],
      default: 'completed',
      index: true
    },

    /**
     * Human readable transaction code.
     * e.g. WTXN-2025-0000123
     */
    transactionCode: {
      type: String,
      trim: true,
      index: true
    },

    description: { type: String, trim: true },

    /**
     * Audit / metadata
     */
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin', // or 'User' if you have such model
      default: null
    },

    meta: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
)

// Fast queries by merchant and date
walletTransactionSchema.index({ merchantId: 1, createdAt: -1 })

// Helpful for settlement / payout reconciliation
walletTransactionSchema.index({ merchantId: 1, type: 1, status: 1 })

module.exports = mongoose.model('WalletTransaction', walletTransactionSchema)
