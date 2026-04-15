const mongoose = require('mongoose');

const dimensionSchema = new mongoose.Schema(
  {
    length: { type: Number, default: 0 },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 }
  },
  { _id: false }
);

const attributeSchema = new mongoose.Schema(
  {
    attributeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Attribute' },
    value: { type: String, trim: true }
  },
  { _id: false }
);

const variantSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true
    },

    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },

    attributes: {
      type: [attributeSchema],
      default: []
    },

    sku: { type: String, trim: true, index: true },
    skuType: { type: String, enum: ['seller', 'system'], default: 'seller' },
    sellerSKU: { type: String, trim: true },
    barcode: { type: String, trim: true },

    price: { type: Number, required: true },
    mrp: { type: Number, required: true },
    discountPercent: { type: Number, default: 0 },

    // stockType: {
    //   type: String,
    //   enum: ['count', 'unlimited'],
    //   default: 'count'
    // },

    // stock: { type: Number, default: 0 },

    maxOrderQty: { type: Number, default: 10 },

    isReturnable: { type: Boolean, default: true },
    isReplaceable: { type: Boolean, default: true },
    returnWindow: { type: Number, default: 7 }, // days
    procurementSLA: { type: Number, default: 1 }, // days

    colorHexCode: { type: String },

    images: { type: [String], default: [] },

    weight: { type: Number, default: 0 },
    packageWeight: { type: Number, default: 0 },

    dimensions: { type: dimensionSchema, default: {} },
    packageDimensions: { type: dimensionSchema, default: {} },

    countryOfOrigin: { type: String },
    hsnCode: { type: String },
    gstPercent: { type: Number, default: 12 },

    expiryDate: { type: Date, default: null },
    manufacturedDate: { type: Date, default: null },
    batchNumber: { type: String },

    modelNumber: { type: String },
    serialNumber: { type: String },
    capacity: { type: String },
    material: { type: String },
    flavor: { type: String },
    scent: { type: String },

    packOf: { type: Number, default: 1 },
    unitCount: { type: Number, default: 1 },
    unitName: { type: String, default: 'piece' },

    fragile: { type: Boolean, default: false },
    temperatureControlled: { type: Boolean, default: false },

    rating: {
        rating: { type: Number, default: 0 },
        totalReviews: { type: Number, default: 0 }
      },

    status: {
      type: String,
      enum: ["active", "inactive", "pending", "rejected"],
      default: 'active'
    },

    rejectionReason: {type: String},

    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    approvedAt: { type: Date, default: null },

    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', default: null }
  },
  { timestamps: true }
);

variantSchema.index({ productId: 1, deletedAt: 1 });
variantSchema.index({ sku: 1, deletedAt: 1 }, { unique: false });
variantSchema.index({ merchantId: 1, deletedAt: 1 });
variantSchema.index({ attributes: 1 });

module.exports = mongoose.model('Variant', variantSchema);
