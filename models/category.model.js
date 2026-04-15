const mongoose = require('mongoose')
const { Schema } = mongoose

const CategorySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      default: null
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

    level: {
      type: Number,
      default: 0
    },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },
    deletedAt: { type: Date, default: null }
  },
  { timestamps: true }
)

// CategorySchema.index({ parentId: 1 });
// CategorySchema.index({ slug: 1 });
// CategorySchema.index({ name: 1 });


module.exports = mongoose.model('Category', CategorySchema)
