const mongoose = require('mongoose')
const { Schema } = mongoose

const KeyValueSchema = new Schema(
  {
    key: { type: String, trim: true, required: true },
    value: { type: Schema.Types.Mixed, required: true } // can be string, number, object, etc.
  },
  { _id: false }
)

// Address subdocument
const AddressSchema = new Schema(
  {
    label: { type: String, default: '' }, // e.g., "Business Address", "Warehouse 1"
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    country: { type: String, default: '' },
    pinCode: { type: String, default: '' },
    landmark: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    // geo location
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [lng, lat]
        default: undefined
      }
    },
    isPrimary: { type: Boolean, default: false }
  },
  { _id: false }
)
AddressSchema.index({ 'location': '2dsphere' })

// Bank details subdocument
const BankSchema = new Schema(
  {
    accountHolderName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifsc: { type: String, default: '' }, // India IFSC
    swift: { type: String, default: '' }, // SWIFT / BIC
    bankName: { type: String, default: '' },
    branch: { type: String, default: '' },
    bankAccountType: { type: String, enum: ['savings', 'current', 'checking', 'other'], default: 'savings' },
    branchCode: { type: String, default: '' },
    payoutMethod: { type: String, enum: ['bank_transfer', 'manual_review'], default: 'bank_transfer' },
    cancelledCheque: { type: String, default: '' }, // file key/path
    verified: { type: Boolean, default: false },
    verifiedAt: { type: Date, default: null }
  },
  { _id: false }
)

// Tax / registration subdocument
const TaxSchema = new Schema(
  {
    governmentId: { type: String, default: '' }, // Aadhaar/PAN/SSN
    gstNumber: { type: String, default: '' },
    taxId: { type: String, default: '' }, // VAT / TIN / EIN etc
    businessRegistrationNumber: { type: String, default: '' },
    CIN: { type: String, default: '' }, // company identification number (Pvt Ltd / LLP)
    TAN: { type: String, default: '' },
    dateOfIncorporation: { type: Date, default: null },
    taxDocs: [
      {
        file: { type: String, default: '' }, // file key/path
        type: { type: String, default: 'taxDocs' }, // e.g., 'msme', 'incorporation'
        verified: { type: Boolean, default: false }
      }
    ],
  },
  { _id: false }
)

// single KYC document entry
const KycDocSchema = new Schema(
  {
    file: { type: String, required: true }, // key/path
    type: { type: String, default: 'other' }, // e.g., aadhaar, passport, gst, pan
    verified: { type: Boolean, default: false },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: false }
)

// Store settings / branding
const StoreSchema = new Schema(
  {
    storeLogo: { type: String, default: '' },
    storeBanner: { type: String, default: '' },
    storeDescription: { type: String, default: '' },
    storeTagline: { type: String, default: '' },

    returnPolicy: { type: String, default: '' },
    shippingPolicy: { type: String, default: '' },

    supportEmail: { type: String, default: '' },
    supportPhone: { type: String, default: '' },
    supportTimings: { type: String, default: '' }, // e.g., "Mon-Fri 10:00-18:00"

    brandList: { type: [String], default: [] }, // list of brand ids or names
    categoryPreferences: { type: [String], default: [] }, // category ids

    fulfillmentType: { type: String, enum: ['self-ship', 'marketplace-logistics', 'dropship'], default: 'self-ship' },

    additionalDocuments: { type: [String], default: [] }, // file keys
    socialLinks: {
      instagram: { type: String, default: '' },
      facebook: { type: String, default: '' },
      youtube: { type: String, default: '' },
      tiktok: { type: String, default: '' },
      website: { type: String, default: '' }
    }
  },
  { _id: false }
)

// Merchant main schema
const MerchantSchema = new Schema(
  {
    // Step 1 - Basic / Account
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true }, // store hashed password (service layer)
    role: { type: String, enum: ['merchant'], default: 'merchant' },

    // Business / Owner names
    businessName: { type: String, required: true, trim: true },
    ownerName: { type: String, default: '', trim: true }, 
    legalName: { type: String, required: true, trim: true }, // company/legal representative

    businessType: {
      type: String,
      enum: ['individual', 'sole-proprietor', 'partnership', 'company', 'llp', 'other'],
      default: 'individual'
    },

    // contact
    mobile: { type: String, default: '' },
    alternateMobile: { type: String, default: '' },
    alternateEmail: { type: String, default: '' },
    countryCode: { type: String, default: '+91' },
    permission: {
      type: Array
    },

    // Step 1: generic custom arrays if frontend sends generic key:value arrays
    customBusinessFields: { type: [KeyValueSchema], default: [] }, // for arbitrary "Tax Information", "Bank Details", etc.

    // Step 2 - Addresses
    businessAddress: { type: AddressSchema, default: () => ({}) },
    warehouseAddresses: { type: [AddressSchema], default: [] },
    pickupAddresses: { type: [AddressSchema], default: [] },
    returnAddresses: { type: [AddressSchema], default: [] },

    // Step 3 - Tax / registration
    tax: { type: TaxSchema, default: () => ({}) },

    // Step 4 - Bank / payout
    bankDetails: { type: BankSchema, default: () => ({}) },

    // Step 5 - KYC documents
    kycDocuments: { type: [KycDocSchema], default: [] },

    // Step 6 - store setup and preferences
    store: { type: StoreSchema, default: () => ({}) },

    // Flags & workflow
    status: { type: String, enum: ['pending', 'active', 'inactive', 'rejected'], default: 'pending', index: true },
    rejectionReason: { type: String, default: '' },

    // verification / approval
    approvedBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },
    approvedAt: { type: Date, default: null },

    // security & tokens
    token: { type: String, default: null },
    tokenIssuedAt: { type: Date, default: null },

    forceLogout: { type: Boolean, default: false },
    isPasswordSet: { type: Boolean, default: true },

    // misc
    notification: { type: Boolean, default: true },
    lastUpdate: { type: Date, default: Date.now },

    // soft delete
    deletedAt: { type: Date, default: null, index: true },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },

    // Generic metadata / extra fields from front-end
    metadata: { type: [KeyValueSchema], default: [] }

//     metadata: [
//   { key: "preferredLanguage", value: "EN" },
//   { key: "referralCode", value: "SEL-9988" },
//   { key: "salesChannel", value: "Instagram" },
//   { key: "isWholesaleSeller", value: true },
//   { key: "yearsOfExperience", value: 4 }
// ] example hai

  },
  { timestamps: true }
)

// Text index for searching merchants by common fields
MerchantSchema.index({ businessName: 'text', legalName: 'text', email: 'text' })

// Compound index often useful: email + deletedAt for uniqueness among active accounts
MerchantSchema.index({ email: 1, deletedAt: 1 })

module.exports = mongoose.model('Merchant', MerchantSchema)
