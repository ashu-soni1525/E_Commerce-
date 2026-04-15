const mongoose = require('mongoose')

const returnSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    parentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true
    },
    subOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true
    },

    items: [
      {
        // orderItemIndex: { type: Number, required: true },
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
        variantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Variant' },

        productName: String,
        sku: String,
        image: String,

        quantityRequested: Number,

        resolutionType: {
          type: String,
          enum: ['REFUND', 'REPLACEMENT']
        },

        customerReasonCode: String,
        customerComment: String,

        refundAmount: Number,

        preferredRefundType: {
          type: String,
          enum: ['', 'BANK_ACCOUNT', 'WALLET'],
          default: ''
        },

        images: [{ type: String }],

        payment: {
          refundId: {
            type: String, // Stripe refund ID
            default: null
          },
          refundAmount: {
            type: Number,
            default: 0
          },
          method: {
            type: String,
            enum: ['', 'STORE_CREDIT'],
            default: ''
          }
        },
        
        status: {
          type: String,
          enum: [
            'REQUESTED',
            'APPROVED',
            'REJECTED',
            'PICKUP',
            'REFUND_INITIATED',
            'COMPLETED'
          ],
          default: 'REQUESTED'
        },

        statusHistory: [
          {
            status: {
              type: String,
              enum: [
                'REQUESTED',
                'APPROVED',
                'REJECTED',
                'PICKUP',
                'REFUND_INITIATED',
                'COMPLETED'
              ],
              default: 'REQUESTED'
            },
            updatedAt: { type: Date, default: Date.now }
          }
        ],

        qcStatus: {
          type: String,
          enum: ['PENDING', 'PASSED', 'FAILED'],
          default: 'PENDING'
        }
      }
    ],

    pickup: {
      required: Boolean,
      address: {}
    },

    status: {
      type: String,
      enum: ['requested', 'pending', 'completed'],
      default: 'requested'
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Return', returnSchema)
