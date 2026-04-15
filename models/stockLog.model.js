// models/stockLog.model.js
const mongoose = require('mongoose')
const { Schema } = mongoose
const StockLogSchema = new Schema({
  variantId: { type: Schema.Types.ObjectId, ref: 'Variant', default: null },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
  merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', default: null },
  type: { type: String, required: true }, 
  quantity: { type: Number, default: 0 },
  previousStock: { type: Number, default: null },
  newStock: { type: Number, default: null },
  source: { type: String, default: 'system' },
  referenceId: { type: String, default: null },
  meta: { type: Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now }
})
module.exports = mongoose.model('StockLog', StockLogSchema)
