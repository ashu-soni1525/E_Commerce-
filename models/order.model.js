const mongoose = require('mongoose')
const { Schema } = mongoose

/* ============================================================
   ADDRESS SNAPSHOT
============================================================ */
const AddressSnapshotSchema = new Schema(
  {
    fullName: { type: String, required: true },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },

    line1: { type: String, required: true },
    line2: { type: String, default: '' },
    landmark: { type: String, default: '' },

    city: { type: String, required: true },
    state: { type: String, required: true },
    country: { type: String, required: true, default: 'India' },
    postalCode: { type: String, required: true },

    addressId: { type: Schema.Types.ObjectId, ref: 'Address', default: null }
  },
  { _id: false }
)

/* ============================================================
   ORDER ITEM SNAPSHOT
============================================================ */
const OrderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: Schema.Types.ObjectId, ref: 'Variant', default: null },

    warehouseId: {
      type: Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true
    },

    productName: { type: String, required: true },
    sku: { type: String, default: '' },
    image: { type: String, default: '' },

    attributes: { type: Schema.Types.Mixed, default: {} },

    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true
    },

    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },

    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', default: null },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },

    reviewId: { type: Schema.Types.ObjectId, null: true },

    return: {
      returnId: { type: Schema.Types.ObjectId, ref: 'Return', default: null },
      resolutionType: {
        type: String,
        enum: ['REFUND', 'REPLACEMENT', 'NONE'],
        default: 'NONE'
      },
      returnStatus: {
        type: String,
        enum: ['none', 'requested', 'approved', 'rejected', 'completed'],
        default: 'none'
      }
    },
    cancellation: {
      cancellationId: {
        type: Schema.Types.ObjectId,
        ref: 'OrderCancellation',
        default: null
      },
      cancellationType: {
        type: String,
        enum: ['REFUND', 'NONE'],
        default: 'NONE'
      },
      cancellationStatus: {
        type: String,
        enum: ['none', 'requested', 'approved', 'rejected', 'completed'],
        default: 'none'
      }
    }
  },
  { _id: false }
)

/* ============================================================
   ORDER ROOT SCHEMA
============================================================ */
const OrderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', default: null },

    /* PARENT-SUB ORDER SUPPORT */
    parentOrderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    subOrders: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Order' }],
      default: []
    },

    orderType: {
      type: String,
      enum: ['parent', 'suborder', 'single'],
      default: 'single'
    },

    orderNumber: { type: String, unique: true, sparse: true, trim: true },

    items: {
      type: [OrderItemSchema],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'ORDER_MUST_HAVE_AT_LEAST_ONE_ITEM'
      }
    },

    shippingAddress: { type: AddressSnapshotSchema, required: true },
    billingAddress: { type: AddressSnapshotSchema, default: null },

    /* PRICING */
    subTotal: { type: Number, required: true },
    shippingAmount: { type: Number, required: true },
    totalAmount: { type: Number, required: true },

    discountAmount: { type: Number, required: true, default: 0 },
    finalAmount: { type: Number, required: true },

    codCharges: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    taxBreakup: { type: Schema.Types.Mixed, default: null },

    /* COUPON */
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', default: null },
    couponCode: { type: String, default: null },
    couponBreakdown: { type: Schema.Types.Mixed, default: null },

    /* PAYMENT */
    paymentMethod: {
      type: String,
      required: true,
      enum: ['COD', 'CARD', 'UPI', 'WALLET', 'NETBANKING']
    },

    paymentProvider: { type: String, default: null },
    paymentIntentId: { type: String, default: null },

    chargeIds: [{ type: String, default: [] }],

    paymentStatus: {
      type: String,
      enum: [
        'pending',
        'authorized',
        'paid',
        'failed',
        'refunded',
        'partially_refunded',
        'chargeback'
      ],
      default: 'pending'
    },
    paymentMeta: { type: Schema.Types.Mixed, default: {} },

    /* FINANCIAL SNAPSHOT (IMMUTABLE) */
    financials: {
      commission: {
        percentage: { type: Number, default: 0 },
        amount: { type: Number, default: 0 }
      },
      gatewayFee: {
        percentage: { type: Number, default: 0 },
        amount: { type: Number, default: 0 }
      },
      gst: {
        percentage: { type: Number, default: 0 },
        amount: { type: Number, default: 0 }
      },
      tds: {
        percentage: { type: Number, default: 0 },
        amount: { type: Number, default: 0 }
      },
      merchantPayable: { type: Number, default: 0 }
    },

    paymentAttemptAt: { type: Date, default: null },
    refunds: [
      {
        id: { type: String },
        amount: { type: Number },
        reason: { type: String },
        createdAt: { type: Date }
      }
    ],

    /* SHIPPING */
    shippingMethod: { type: String, required: true },
    shippingStatus: {
      type: String,
      enum: [
        'pending',
        'packed',
        'shipped',
        'delivered',
        'cancelled',
        'returned'
      ],
      default: 'pending'
    },
    trackingNumber: { type: String, default: '' },
    courierName: { type: String, default: '' },
    deliveryEstimate: { type: String, default: '' },

    hasReturnRequest: { type: Boolean, default: false },
    totalRefundedAmount: { type: Number, default: 0 },

    /* STATUS */
    status: {
      type: String,
      enum: [
        'created',
        'confirmed',
        'processing',
        'packed',
        'shipped',
        'out_for_delivery',
        'delivered',
        'cancelled',
        'returned',
        'partially_returned'
      ],
      default: 'created'
    },

    statusHistory: {
      type: [
        {
          status: String,
          comment: String,
          createdAt: { type: Date, default: Date.now }
        }
      ],
      default: []
    },

    isSettled: { type: Boolean, default: false },
    settledAt: { type: Date, default: null },

    /* AUDIT */
    placedAt: { type: Date, default: Date.now },
    deliveredAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },

    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },

    meta: { type: Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
)

OrderSchema.pre('save', function (next) {
  if (this.isNew && this.status) {
    this.statusHistory.push({
      status: this.status,
      comment: 'Order created'
    })
  }
  next()
})

/* INDEXES */
OrderSchema.index({ userId: 1, createdAt: -1 })
OrderSchema.index({ parentOrderId: 1 })
OrderSchema.index({ subOrders: 1 })
OrderSchema.index({ merchantId: 1 })
OrderSchema.index({ status: 1 })
OrderSchema.index({ couponId: 1 })
OrderSchema.index({ placedAt: -1 })

module.exports = mongoose.model('Order', OrderSchema)
