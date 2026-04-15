/**
 * EventLog Model
 * --------------------------------------------------------
 * Stores Stripe (and future payment gateway) webhook events
 * in an idempotent, auditable, queryable structure.
 *
 * Required for:
 * - Preventing duplicate webhook processing
 * - Tracking payment lifecycle history
 * - Debugging payment failures
 * - Reconciliation (Stripe ↔ Orders DB)
 */

const mongoose = require('mongoose');
const { Schema } = mongoose;

const EventLogSchema = new Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true, // ensures idempotency
      index: true
    },

    type: {
      type: String,
      required: true,
      index: true, // e.g., "payment_intent.succeeded"
    },

    source: {
      type: String,
      default: 'stripe', // future: "razorpay" | "paypal" | "system"
      index: true
    },

    processedAt: {
      type: Date,
      default: Date.now
    },

    meta: {
      type: Schema.Types.Mixed, // store request payload event.data
      default: {}
    },

    // Operation result log (success / fail)
    status: {
      type: String,
      enum: ['success', 'failed'],
      default: 'success'
    },

    errorMessage: {
      type: String,
      default: null
    }
  },
  { timestamps: true }
);

// Indexes for faster reconciliation queries:
EventLogSchema.index({ createdAt: -1 });
EventLogSchema.index({ type: 1, createdAt: -1 });
EventLogSchema.index({ source: 1, createdAt: -1 });

module.exports = mongoose.model('EventLog', EventLogSchema);
