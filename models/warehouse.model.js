const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const WarehouseSchema = new Schema(
  {
    merchantId: {
      type: mongoose.Types.ObjectId,
      ref: 'Merchant',
      required: true
    },

    name: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    country: { type: String, required: true },
    pincode: { type: String, required: true },

    // NEW — GeoLocation (Enterprise Feature)
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0]
      }
    },

    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },

    managerName: { type: String, default: '' },
    managerPhone: { type: String, default: '' },

    isDefault: { type: Boolean, default: false },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    },

    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Types.ObjectId, default: null }
  },
  { timestamps: true }
);

// GeoJSON 2dsphere index (necessary for geo-queries)
WarehouseSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('Warehouse', WarehouseSchema);
