const mongoose = require('mongoose')
const { Schema } = mongoose

const BrandSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    image: {
      type: String,
      default: null
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    },

    // Optional
    deletedBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },
    deletedAt: { type: Date, default: null }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Brand', BrandSchema)
