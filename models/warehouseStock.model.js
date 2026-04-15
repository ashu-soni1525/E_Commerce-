const mongoose = require('mongoose')
const { Schema } = mongoose

const WarehouseStockSchema = new Schema(
  {
    variantId: {
      type: Schema.Types.ObjectId,
      ref: 'Variant',
      required: false, // ← CHANGED
      default: null // ← ADDED
    },

    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: false,
      default: null 
    },

    warehouseId: {
      type: Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true
    },

    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },

    allocatedStock: { type: Number, default: 0 },
reservedStock: { type: Number, default: 0 },
outgoingStock: { type: Number, default: 0 },
incomingStock: { type: Number, default: 0 },
stock: { type: Number, default: 0 },

    // stock: { type: Number, default: 0, min: 0 },
    // reservedStock: { type: Number, default: 0, min: 0 },
    // allocatedStock: { type: Number, default: 0, min: 0 },
    // incomingStock: { type: Number, default: 0, min: 0 },
    // outgoingStock: { type: Number, default: 0, min: 0 },

    batchNumber: { type: String, trim: true, default: '' },
    expiryDate: { type: Date, default: null },
    binLocation: { type: String, trim: true, default: '' },

    lastUpdated: { type: Date, default: Date.now },

    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'Merchant', default: null }
  },
  { timestamps: true }
)


// Variant products (variantId is an ObjectId)
WarehouseStockSchema.index(
  { variantId: 1, warehouseId: 1 },
  {
    unique: true,
    partialFilterExpression: { variantId: { $ne: null } }
  }
);

// Simple products (variantId is NULL)
WarehouseStockSchema.index(
  { productId: 1, warehouseId: 1 },
  {
    unique: true,
    partialFilterExpression: { variantId: { $eq: null } }
  }
);

WarehouseStockSchema.index({ merchantId: 1, variantId: 1, warehouseId: 1 })

// --------------------------
// Virtual Stock
// --------------------------
WarehouseStockSchema.virtual('availableStock').get(function () {
  return Math.max(
    0,
    (this.stock || 0) -
      (this.reservedStock || 0) -
      (this.allocatedStock || 0) -
      (this.outgoingStock || 0)
  )
})

// --------------------------
// Methods
// --------------------------
WarehouseStockSchema.methods.canReserve = function (qty) {
  qty = Number(qty)
  if (qty <= 0) return { ok: false, message: 'INVALID_QTY' }

  if (this.availableStock < qty)
    return {
      ok: false,
      message: 'INSUFFICIENT_STOCK',
      available: this.availableStock
    }

  return { ok: true }
}

WarehouseStockSchema.methods.toJSON = function () {
  const obj = this.toObject({ virtuals: true })
  delete obj.__v
  return obj
}

// --------------------------
// POST MIDDLEWARE (must come before model compilation)
// --------------------------
WarehouseStockSchema.post(['save', 'findOneAndUpdate'], async function (doc) {
  try {
    const WarehouseStock = mongoose.model('WarehouseStock')
    const Product = mongoose.model('Product')

    const record = doc || this
    const productId = record.productId
    if (!productId) return

    const stocks = await WarehouseStock.aggregate([
      { $match: { productId, deletedAt: null } },
      {
        $group: {
          _id: '$productId',
          totalStock: {
            $sum: {
              $subtract: [
                '$stock',
                {
                  $add: ['$reservedStock', '$allocatedStock', '$outgoingStock']
                }
              ]
            }
          }
        }
      }
    ])

    const finalStock = stocks.length ? stocks[0].totalStock : 0

    await Product.updateOne({ _id: productId }, { stock: finalStock })
  } catch (err) {
    console.error('Error auto-syncing product stock:', err)
  }
})

// --------------------------
// MODEL CREATION MUST BE LAST
// --------------------------
module.exports = mongoose.model('WarehouseStock', WarehouseStockSchema)
