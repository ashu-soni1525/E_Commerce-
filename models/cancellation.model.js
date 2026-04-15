const mongoose = require('mongoose')
const { Schema } = mongoose

const OrderCancellationSchema = new Schema(
  {
    subOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true
    },

    parentOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      default: null
    },

    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },

    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },

    variantId: {
      type: Schema.Types.ObjectId,
      ref: 'Variant',
      default: null
    },

    reasonCode: {
      type: String,
      enum: [
        'ordered_by_mistake',
        'found_better_price',
        'duplicate_order',
        'delivery_delay',
        'payment_failed',
        'other'
      ],
      required: true
    },

    reason: String,

    status: {
      type: String,
      enum: ['none', 'requested', 'approved', 'rejected', 'completed'],
      default: 'requested'
    },

    refund: {
      refundId: { type: Schema.Types.ObjectId, ref: 'Refund', default: null },
      amount: { type: Number, default: 0 }
    },

    approvedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null }
  },
  { timestamps: true }
)

module.exports = mongoose.model('OrderCancellation', OrderCancellationSchema)
