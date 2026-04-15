const mongoose = require('mongoose')

const supportSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['user', 'merchant'],
      required: true
    },
    title: {
      type: String,
      required: true
    },
    description: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'inprogress', 'completed'],
      default: 'pending'
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Support', supportSchema)
