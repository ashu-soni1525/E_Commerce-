const mongoose = require('mongoose')
const mongoosePaginate = require('mongoose-paginate-v2')
const aggregatePaginate = require('mongoose-aggregate-paginate-v2')

const NotificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId
    },
    userType: {
      type: String,
      enum: ['user', 'admin', 'merchant'],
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
    isRead: {
      type: Boolean,
      default: false
    },
    type: {
      type: String,
      required: true
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    meta: {
      type: Object,
      default: {}
    }
  },
  {
    timestamps: true
  }
)
NotificationSchema.plugin(mongoosePaginate)
NotificationSchema.plugin(aggregatePaginate)
const NotificationModel = mongoose.model('notifications', NotificationSchema)

module.exports = NotificationModel
