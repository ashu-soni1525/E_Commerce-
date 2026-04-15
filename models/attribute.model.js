const mongoose = require('mongoose')
const { Schema } = mongoose

const AttributeValueSchema = new Schema(
  {
    _id: false,

    value: {
      type: String,
      required: true,
      trim: true
    },

    label: {
      type: String,
      trim: true,
      default: null
    },

    // Extra metadata (color hex, unit info, icon, etc.)
    meta: {
      type: Schema.Types.Mixed,
      default: {}
    }
  },
  { _id: false }
)

const AttributeSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    type: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    inputType: {
      type: String,
      enum: [
        'text',
        'number',
        'select',
        'boolean',
        'multi-select',
        'Dimension'
      ],
      default: 'select'
    },

    values: {
      type: [AttributeValueSchema],
      default: []
    },

    validation: {
      required: { type: Boolean, default: false },
      min: { type: Number, default: null },
      max: { type: Number, default: null },
      minLength: { type: Number, default: null },
      maxLength: { type: Number, default: null },
      dimensionFields: { type: [String], default: null },
      allowedUnits: { type: [String], default: null }
    },

    // isFilterable: {
    //   type: Boolean,
    //   default: true,
    // },

    // isSearchable: {
    //   type: Boolean,
    //   default: false,
    // },

    scope: {
      type: String,
      enum: ['global', 'category'],
      default: 'global'
    },

    categories: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Category'
      }
    ],

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    },

    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },
    deletedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
)

AttributeSchema.index({ name: 1, type: 1, scope: 1 }, { unique: true })

module.exports = mongoose.model('Attribute', AttributeSchema)
