// const mongoose = require('mongoose')

// const addressSchema = new mongoose.Schema(
//   {
//     userId: {
//       type: mongoose.Types.ObjectId
//     },
//     country: {
//       type: String,
//     },
//     addressType: {
//       type: String,
//       enum: ['home', 'office', 'others']
//     },
//     pinCode: {
//       type: String,
//       default: ''
//     },
//     location: {
//       type: {
//         type: String,
//         default: 'Point'
//       },
//       coordinates: [Number]
//     },
//     completeAddress: {
//       type: String
//     },
//     defaultAddress: {
//       type: Boolean,
//       default: false
//     },
//     floor: {
//       type: String,
//       trim: true
//     },
//     howToReach: {
//       type: String,
//       trim: true
//     },
//     area: {
//       type: String,
//       trim: true
//     }
//   },
//   {
//     timestamps: true,
//     toObject: { getters: true, setters: true, virtuals: false },
//     toJSON: { getters: true, setters: true, virtuals: false }
//   }
// )

// const Address = mongoose.model('savedAddress', addressSchema)

// module.exports = Address

const mongoose = require('mongoose')
const { Schema } = mongoose

const addressSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },

    // Full name of recipient
    fullName: {
      type: String,
      required: true,
      trim: true
    },

    // Mobile number used for delivery
    phone: {
      type: String,
      required: true,
      trim: true
    },

    // Email is optional for shipment
    email: {
      type: String,
      trim: true,
      default: ''
    },

    // Address lines
    line1: {
      type: String,
      required: true, // House / Flat / Building
      trim: true
    },

    line2: {
      type: String, // Street, Tower, Wing, Society, etc.
      trim: true,
      default: ''
    },

    landmark: {
      type: String,
      trim: true,
      default: ''
    },

    // Area / locality
    area: {
      type: String,
      trim: true,
      required: false
    },

    city: {
      type: String,
      required: true,
      trim: true
    },

    state: {
      type: String,
      required: true,
      trim: true
    },

    country: {
      type: String,
      required: true,
      trim: true,
      default: 'India'
    },

    postalCode: {
      type: String,
      trim: true,
      required: true // REQUIRED FOR ORDER SNAPSHOT
    },

    pinCode: {
      type: String,
      trim: true,
      default: ''
    },

    // Geolocation for warehouse routing
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number],
        default: [0, 0] // [longitude, latitude]
      }
    },

    // home / office / other
    addressType: {
      type: String,
      enum: ['home', 'office', 'other'],
      default: 'home'
    },

    // Priority address for checkout
    defaultAddress: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
)

// Geo index for fast delivery routing
addressSchema.index({ location: '2dsphere' })

module.exports = mongoose.model('SavedAddress', addressSchema)
