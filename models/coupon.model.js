// models/coupon.model.js
const mongoose = require('mongoose')
const { Schema } = mongoose

const CouponSchema = new Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true, index: true },
    title: { type: String, default: '' },
    description: { type: String, default: '' },

    // type: percentage | fixed | free_shipping
    type: { type: String, enum: ['percentage', 'fixed', 'free_shipping'], required: true },

    // For percentage: 10 means 10% ; For fixed: rupee amount ; for free_shipping ignored
    value: { type: Number, default: 0, min: 0 },

    // Maximum discount amount (only for percentage)
    maxDiscountAmount: { type: Number, default: null, min: 0 },

    // Minimum order value to apply coupon
    minOrderValue: { type: Number, default: 0, min: 0 },

    // Validity window
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, default: null },

    // Applicability: all | products | categories | merchant
    appliesTo: {
      type: String,
      enum: ['all', 'products', 'categories', 'merchant'],
      default: 'all'
    },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }], // if appliesTo == products
    categoryIds: [{ type: Schema.Types.ObjectId, ref: 'Category' }], // if appliesTo == categories
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant' }, // if appliesTo == merchant

    // Usage constraints
    usageLimit: { type: Number, default: null }, // global usage limit
    perUserLimit: { type: Number, default: null }, // how many times a single user can use
    usedCount: { type: Number, default: 0 }, // global uses
    usedBy: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User' },
        count: { type: Number, default: 0 }
      }
    ],

    // Whether coupon can be combined with others
    combinable: { type: Boolean, default: true },

    // status and admin metadata
    status: { type: String, enum: ['active', 'inactive', 'expired', 'deleted'], default: 'active' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },

    meta: { type: Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
)

// Index uniqueness on code (active + not deleted enforcement handled in service)
CouponSchema.index({ code: 1 }, { unique: true, background: true })

CouponSchema.methods.isActiveNow = function () {
  const now = new Date()
  if (this.status !== 'active') return false
  if (this.startsAt && now < this.startsAt) return false
  if (this.endsAt && now > this.endsAt) return false
  return true
}

module.exports = mongoose.model('Coupon', CouponSchema)
