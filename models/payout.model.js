const mongoose = require('mongoose')
const { Schema } = mongoose

const payoutSchema = new Schema(
  {
    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },

    amount: {
      type: Number,
      required: true,
      min: 1
    },

    currency: {
      type: String,
      default: 'INR'
    },

    status: {
      type: String,
      enum: [
        'pending', // admin/manual created
        'queued', // auto payout queued
        'approved', // admin approved batch
        'processing', // bank in progress
        'paid', // bank confirmed
        'completed', // manually marked completed
        'failed',
        'cancelled'
      ],
      default: 'pending',
      index: true
    },

    // e.g. 'bank_transfer', 'upi', 'manual', 'stripe_connect', 'razorpay'
    method: {
      type: String,
      default: 'manual'
    },

    // External payout reference (bank/Stripe/Razorpay UTR, etc.)
    providerPayoutId: {
      type: String,
      default: null
    },

    // Snapshot of where we sent money (optional, safe)
    payoutDetails: {
      accountHolderName: String,
      accountNumberMasked: String,
      ifsc: String,
      bankName: String,
      upiId: String
    },

    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },

    processedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },

    requestedAt: {
      type: Date,
      default: Date.now
    },

    processedAt: {
      type: Date,
      default: null
    },

    failureReason: {
      type: String,
      default: null
    },

    notes: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Payout', payoutSchema)
