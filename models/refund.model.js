const mongoose = require('mongoose')

const refundSchema = new mongoose.Schema(
  {
    refundId: { type: String, required: true, index: true }, // Stripe refund id
    chargeId: { type: String, default: null },
    paymentIntentId: { type: String, default: null },

    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', default: null },

    amountMinor: { type: Number, required: true }, // paise / cents
    amountMajor: { type: Number, required: true }, // INR rupees

    currency: { type: String, default: 'INR' },

    status: { type: String, default: 'succeeded' },

    meta: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Refund', refundSchema)
