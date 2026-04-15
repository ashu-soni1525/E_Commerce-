const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const { v4 } = require('uuid')
const { isEmpty } = require('lodash')

const Merchant = require('../../models/merchant.model')
// const Order = require('../../models/order.model'); // optional, used for delete checks
const Product = require('../../models/product.model')
const Variant = require('../../models/variant.model')
// const Payout = require('../../models/payout.model'); // optional

const {
  responseData,
  generateAuthToken
} = require('../../helpers/responseData')

const {
  sendEmail,
  genSalt,
  genHash,
  ensureS3PublicUrl,
  generateEmailOTP
} = require('../../helpers/helper') // ensureS3PublicUrl optionally converts s3 key to public url

const SAFE_DELETE_ORDER_STATUSES = [
  'pending',
  'processing',
  'confirmed',
  'on-hold'
]
// statuses considered "active" blocking account deletion; adapt to your app.

// const ensureImagePath = (file) => {
//   // Accepts either filename (local) or s3 key
//   if (!file) return ''
//   if (typeof file === 'string') return (process.env.IMAGE_PATH || '') + file
//   // file may be object { filename, key }
//   return (process.env.IMAGE_PATH || '') + (file.filename || file.key || '')
// }

const ensureImagePath = (file) => file || ''

module.exports = {
  merchantRegister: async (req, res) => {
    try {
      let {
        businessName,
        legalName,
        ownerName,
        businessType,
        email,
        password,
        mobile,
        alternateMobile,
        alternateEmail,
        countryCode,

        // nested objects/arrays
        businessAddress,
        customBusinessFields,
        tax,
        bankDetails,
        metadata
      } = req.body

      email = email?.toLowerCase()?.trim()
      businessName = businessName?.trim()
      legalName = legalName?.trim()
      ownerName = ownerName?.trim()

      if (!businessName || !email || !legalName || !password) {
        return res.json(responseData('REQUIRED_FIELDS_MISSING', {}, req, false))
      }

      const parseJSON = (input) => {
        try {
          if (!input) return {}
          if (typeof input === 'object') return input
          return JSON.parse(input)
        } catch (err) {
          return '_invalid_'
        }
      }

      businessAddress = parseJSON(businessAddress)
      if (businessAddress === '_invalid_')
        return res.json(
          responseData('INVALID_BUSINESS_ADDRESS_JSON', {}, req, false)
        )

      customBusinessFields = Array.isArray(customBusinessFields)
        ? customBusinessFields
        : parseJSON(customBusinessFields)
      if (customBusinessFields === '_invalid_')
        return res.json(
          responseData('INVALID_CUSTOM_BUSINESS_JSON', {}, req, false)
        )

      tax = parseJSON(tax)
      if (tax === '_invalid_')
        return res.json(responseData('INVALID_TAX_JSON', {}, req, false))

      bankDetails = parseJSON(bankDetails)
      if (bankDetails === '_invalid_')
        return res.json(
          responseData('INVALID_BANK_DETAILS_JSON', {}, req, false)
        )

      metadata = Array.isArray(metadata) ? metadata : parseJSON(metadata)
      if (metadata === '_invalid_')
        return res.json(responseData('INVALID_METADATA_JSON', {}, req, false))

      const existingMerchant = await Merchant.findOne({ email }).lean()

      if (existingMerchant && !existingMerchant.deletedAt) {
        return res.json(responseData('EMAIL_ALREADY_EXISTS', {}, req, false))
      }

      if (existingMerchant && existingMerchant.deletedAt) {
        await Merchant.findByIdAndUpdate(existingMerchant._id, {
          deletedAt: null,
          deletedBy: null,
          status: 'pending',
          lastUpdate: new Date()
        })

        return res.json(
          responseData('ACCOUNT_RESTORED', existingMerchant, req, true)
        )
      }

      const salt = await genSalt(10)
      const hash = await genHash(password, salt)

      const FILE_FIELD_MAP = {
        // KYC
        kycDocuments: 'kycDocuments',
        aadharFront: 'aadharFront',
        aadharBack: 'aadharBack',
        panFront: 'panFront',
        panBack: 'panBack',
        voteCard: 'voteCard',
        passport: 'passport',

        // TAX / REGISTRATION
        taxDocs: 'taxDocs',
        gstFile: 'taxDocs',
        cinFile: 'taxDocs',
        tanFile: 'taxDocs',

        // BANK
        cancelledCheque: 'cancelledCheque',
        bankProof: 'cancelledCheque'
      }

      const kycDocuments = []
      const taxDocs = []
      let cancelledChequeFile = null

      if (req.files && Array.isArray(req.files)) {
        for (const f of req.files) {
          const field = f.fieldname
          const fileName = f.path || f.key

          if (!fileName) continue

          const mapped = FILE_FIELD_MAP[field]

          if (mapped === 'kycDocuments') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'aadharFront') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'aadharBack') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'panFront') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'panBack') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'voteCard') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'passport') {
            kycDocuments.push({
              file: fileName,
              type: field,
              verified: false,
              uploadedAt: new Date()
            })
          }

          if (mapped === 'taxDocs') {
            taxDocs.push({
              file: fileName,
              type: field,
              verified: false
            })
          }

          if (mapped === 'cancelledCheque') {
            cancelledChequeFile = fileName
          }
        }
      }

      // add registration docs
      // if (!tax.taxDocs) tax.taxDocs = []
      // tax.taxDocs.push(...taxDocs)

      if (!tax || typeof tax !== 'object') tax = {}

      if (!Array.isArray(tax.taxDocs)) {
        tax.taxDocs = []
      }

      // Filter out invalid items coming from frontend
      tax.taxDocs = tax.taxDocs.filter(
        (d) => d && typeof d === 'object' && typeof d.file === 'string'
      )

      // Add uploaded tax docs
      tax.taxDocs.push(...taxDocs)

      // add cancelled cheque
      if (cancelledChequeFile) {
        bankDetails.cancelledCheque = cancelledChequeFile
      }

      if (!bankDetails || typeof bankDetails !== 'object') bankDetails = {}

      if (cancelledChequeFile) {
        bankDetails.cancelledCheque = cancelledChequeFile.toString()
      }

      const payload = {
        email,
        password: hash,
        role: 'merchant',

        businessName,
        legalName,
        ownerName,
        businessType: businessType || 'individual',

        mobile: mobile || '',
        alternateMobile: alternateMobile || '',
        alternateEmail: alternateEmail || '',
        countryCode: countryCode || '+91',

        customBusinessFields: Array.isArray(customBusinessFields)
          ? customBusinessFields
          : [],

        businessAddress,
        warehouseAddresses: [],
        pickupAddresses: [],
        returnAddresses: [],

        tax,
        bankDetails,

        kycDocuments,

        store: {},

        metadata: Array.isArray(metadata) ? metadata : [],

        status: 'pending',
        isPasswordSet: true,
        notification: true,
        forceLogout: false,
        deletedAt: null,
        deletedBy: null
      }

      const created = await Merchant.create(payload)
      const merchantObj = created.toObject()
      delete merchantObj.password

      return res.json(
        responseData('MERCHANT_REGISTERED', merchantObj, req, true)
      )
    } catch (error) {
      console.error('Error merchantRegister =>', error.message)

      if (error.code === 11000) {
        return res.json(responseData('EMAIL_ALREADY_EXISTS', {}, req, false))
      }

      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* ---------------------------
     Login
  ----------------------------*/
  merchantLogin: async (req, res) => {
    try {
      let { email, password } = req.body
      if (!email || !password)
        return res.json(responseData('INVALID_CREDENTIALS', {}, req, false))
      email = email.toLowerCase().trim()

      const merchant = await Merchant.findOne({ email })
      if (!merchant)
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))

      // account status checks
      if (merchant.status === 'pending')
        return res.json(responseData('MERCHANT_NOT_APPROVED', {}, req, false))
      if (merchant.status === 'rejected')
        return res.json(responseData('MERCHANT_REJECTED', {}, req, false))
      if (merchant.status === 'inactive')
        return res.json(responseData('ACCOUNT_INACTIVE', {}, req, false))
      if (merchant.deletedAt)
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))

      const valid = await bcrypt.compare(password, merchant.password)
      if (!valid)
        return res.json(responseData('INVALID_CREDENTIALS', {}, req, false))

      // prepare response
      const payload = merchant.toObject()
      delete payload.password
      payload.fullName = payload.legalName || `${payload.businessName}`

      const tokens = generateAuthToken(payload)

      // reset forceLogout flag
      await Merchant.findByIdAndUpdate(merchant._id, { forceLogout: false })

      return res.json(
        responseData('ACCOUNT_LOGIN', { ...payload, ...tokens }, req, true)
      )
    } catch (error) {
      console.error('Error merchantLogin =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  merchantProfile: async (req, res) => {
    try {
      const merchant = await Merchant.findById(req.user._id)
        .select('-password -token')
        .lean()

      if (!merchant || merchant.deletedAt) {
        return res.json(responseData('PROFILE_NOT_FOUND', {}, req, false))
      }

      const imageBase = process.env.IMAGE_PATH || ''

      // const toImageUrl = (file) => {
      //   if (!file) return ''
      //   return imageBase + file
      // }

      const toImageUrl = (file) => file || ''

      if (merchant.store) {
        merchant.store.storeLogo = toImageUrl(merchant.store.storeLogo)
        merchant.store.storeBanner = toImageUrl(merchant.store.storeBanner)

        if (Array.isArray(merchant.store.additionalDocuments)) {
          merchant.store.additionalDocuments =
            merchant.store.additionalDocuments.map(toImageUrl)
        }
      }

      merchant.kycDocuments = (merchant.kycDocuments || []).map((doc) => ({
        ...doc,
        file: toImageUrl(doc.file)
      }))

      if (merchant.tax) {
        // merchant.tax.registrationDocuments = (
        //   merchant.tax.registrationDocuments || []
        // ).map((doc) => ({
        //   ...doc,
        //   file: toImageUrl(doc.file)
        // }))

        // support alternative field "taxDocs"
        if (Array.isArray(merchant.tax.taxDocs)) {
          merchant.tax.taxDocs = merchant.tax.taxDocs.map((doc) => ({
            ...doc,
            file: toImageUrl(doc.file)
          }))
        }
      }

      if (merchant.bankDetails) {
        merchant.bankDetails.cancelledCheque = toImageUrl(
          merchant.bankDetails.cancelledCheque
        )
      }

      return res.json(responseData('PROFILE_DETAILS', merchant, req, true))
    } catch (error) {
      console.error('Error merchantProfile =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  editMerchantProfile: async (req, res) => {
    try {
      const merchantId = req.user?._id

      if (!merchantId) {
        return res.json(responseData('UNAUTHORIZED', {}, req, false))
      }

      // 🔒 Ensure merchant edits ONLY self
      const merchant = await Merchant.findById(merchantId).lean()
      if (!merchant || merchant.deletedAt) {
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))
      }

      // Safe JSON parser
      const parseJSON = (input) => {
        try {
          if (!input) return undefined
          if (typeof input === 'object') return input
          return JSON.parse(input)
        } catch {
          return '_invalid_'
        }
      }

      const body = req.body
      const updateObj = {
        lastUpdate: new Date()
      }

      // ALLOWED SELF-EDIT FIELDS (HARD WHITELIST)
      const ALLOWED_FIELDS = [
        'businessName',
        'ownerName',
        'mobile',
        'alternateMobile',
        'alternateEmail',
        'countryCode',
        'notification'
      ]

      ALLOWED_FIELDS.forEach((field) => {
        if (body[field] !== undefined) {
          updateObj[field] =
            typeof body[field] === 'string' ? body[field].trim() : body[field]
        }
      })

      // Addresses (safe)
      const addressFields = [
        'businessAddress',
        'warehouseAddresses',
        'pickupAddresses',
        'returnAddresses'
      ]

      for (const field of addressFields) {
        if (body[field] !== undefined) {
          const parsed = parseJSON(body[field])
          if (parsed === '_invalid_') {
            return res.json(
              responseData(
                `INVALID_${field.toUpperCase()}_JSON`,
                {},
                req,
                false
              )
            )
          }
          updateObj[field] = parsed
        }
      }

      // Custom business fields
      if (body.customBusinessFields !== undefined) {
        const parsed = parseJSON(body.customBusinessFields)
        if (parsed === '_invalid_' || !Array.isArray(parsed)) {
          return res.json(
            responseData('INVALID_CUSTOM_FIELDS_JSON', {}, req, false)
          )
        }
        updateObj.customBusinessFields = parsed
      }

      // Metadata
      if (body.metadata !== undefined) {
        const parsed = parseJSON(body.metadata)
        if (parsed === '_invalid_' || !Array.isArray(parsed)) {
          return res.json(responseData('INVALID_METADATA_JSON', {}, req, false))
        }
        updateObj.metadata = parsed
      }

      // Store (ONLY SAFE SUBFIELDS)
      if (body.store !== undefined) {
        const parsed = parseJSON(body.store)
        if (parsed === '_invalid_') {
          return res.json(responseData('INVALID_STORE_JSON', {}, req, false))
        }

        const STORE_ALLOWED_FIELDS = [
          'storeDescription',
          'storeTagline',
          'returnPolicy',
          'shippingPolicy',
          'supportEmail',
          'supportPhone',
          'supportTimings',
          'brandList',
          'categoryPreferences',
          'socialLinks'
        ]

        updateObj.store = { ...(merchant.store || {}) }

        STORE_ALLOWED_FIELDS.forEach((key) => {
          if (parsed[key] !== undefined) {
            updateObj.store[key] = parsed[key]
          }
        })
      }

      // FILE UPLOADS (SAFE ONLY)
      if (req.files && Array.isArray(req.files)) {
        updateObj.store = { ...(updateObj.store || merchant.store) }

        for (const file of req.files) {
          const fileName = file.path || file.key
          if (!fileName) continue

          if (file.fieldname === 'storeLogo') {
            updateObj.store.storeLogo = fileName
          }

          if (file.fieldname === 'storeBanner') {
            updateObj.store.storeBanner = fileName
          }
        }
      }

      // 🚫 HARD BLOCK ADMIN FIELDS (extra safety)
      const FORBIDDEN_FIELDS = [
        'email',
        'password',
        'role',
        'status',
        'tax',
        'bankDetails',
        'kycDocuments',
        'approvedAt',
        'approvedBy',
        'businessType',
        'legalName',
        'permission'
      ]

      FORBIDDEN_FIELDS.forEach((field) => {
        if (body[field] !== undefined) {
          return res.json(
            responseData('FIELD_REQUIRES_ADMIN_APPROVAL', {}, req, false)
          )
        }
      })

      // UPDATE
      const updated = await Merchant.findByIdAndUpdate(
        merchantId,
        { $set: updateObj },
        { new: true }
      ).lean()

      if (!updated) {
        return res.json(responseData('PROFILE_UPDATE_FAILED', {}, req, false))
      }

      delete updated.password

      return res.json(responseData('PROFILE_UPDATED', updated, req, true))
    } catch (error) {
      console.error('editMerchantProfile =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changePassword: async (req, res) => {
    try {
      const { oldPassword, newPassword } = req.body
      console.log('PASS--', oldPassword, newPassword)
      const merchant = await Merchant.findById(req.user._id)
      console.log('MERR--', merchant)
      if (!merchant)
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))

      const oldMatch = await bcrypt.compare(oldPassword, merchant.password)
      if (!oldMatch)
        return res.json(responseData('INVALID_OLD_PASSWORD', {}, req, false))
      if (oldPassword === newPassword)
        return res.json(responseData('PASSWORD_SAME_ERROR', {}, req, false))

      const hash = await bcrypt.hash(newPassword, 10)
      await Merchant.findByIdAndUpdate(merchant._id, {
        password: hash,
        forceLogout: true
      })

      return res.json(responseData('PASSWORD_CHANGED', {}, req, true))
    } catch (error) {
      console.error('Error changePassword =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  merchantForgotPassword: async (req, res) => {
    try {
      const email = (req.body.email || '').toLowerCase().trim()
      if (!email)
        return res.json(responseData('EMAIL_REQUIRED', {}, req, false))

      const merchant = await Merchant.findOne({ email })
      if (!merchant)
        return res.json(responseData('EMAIL_NOT_FOUND', {}, req, false))

      const resetToken = v4().replace(/-/g, '')
      const link = `${process.env.RESET_PASSWORD_LINK}/${resetToken}`

      // const otp = generateEmailOTP()

      sendEmail('merchant-forgot-password', {
        EMAIL: email,
        NAME: merchant.legalName || merchant.businessName,
        // OTP: otp
        LINK: link
      })

      await Merchant.findByIdAndUpdate(merchant._id, {
        token: resetToken,
        tokenIssuedAt: new Date()
      })

      return res.json(responseData('EMAIL_SENT', {}, req, true))
    } catch (error) {
      console.error('Error merchantForgotPassword =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  merchantResetPassword: async (req, res) => {
    try {
      const { password } = req.body
      const { token } = req.params
      if (!token)
        return res.json(responseData('INVALID_RESET_LINK', {}, req, false))

      const merchant = await Merchant.findOne({ token })
      if (!merchant)
        return res.json(responseData('INVALID_RESET_LINK', {}, req, false))

      const samePW = await bcrypt.compare(password, merchant.password)
      if (samePW)
        return res.json(responseData('PASSWORD_SAME_ERROR', {}, req, false))

      const hash = await bcrypt.hash(password, 10)
      await Merchant.findByIdAndUpdate(merchant._id, {
        password: hash,
        token: null,
        tokenIssuedAt: null,
        forceLogout: true
      })

      return res.json(responseData('PASSWORD_CHANGED', {}, req, true))
    } catch (error) {
      console.error('Error merchantResetPassword =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* ---------------------------
     ADMIN: Approve / Reject merchant
     - optional notify merchant
  ----------------------------*/
  // adminUpdateStatus: async (req, res) => {
  //   try {
  //     const { id } = req.params;
  //     const { status, reason } = req.body;
  //     if (!['active', 'pending', 'rejected', 'inactive'].includes(status)) return res.json(responseData('INVALID_STATUS', {}, req, false));

  //     const merchant = await Merchant.findById(id);
  //     if (!merchant) return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false));

  //     const update = { status };
  //     if (status === 'rejected') update.rejectionReason = reason || 'Not specified';

  //     await Merchant.findByIdAndUpdate(id, update);
  //     // Optionally send email to merchant about approval/rejection
  //     // sendEmail(status === 'active' ? 'merchant-approved' : 'merchant-rejected', {...})

  //     return res.json(responseData('STATUS_UPDATED', {}, req, true));
  //   } catch (error) {
  //     console.error('Error adminUpdateStatus =>', error.message);
  //     return res.json(responseData('ERROR_OCCUR', {}, req, false));
  //   }
  // },

  softDeleteMerchant: async (req, res) => {
    try {
      const { id } = req.params
      const requester = req.user
      const requesterId = requester?._id

      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))

      const merchant = await Merchant.findById(id).lean()
      if (!merchant || merchant.deletedAt)
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))

      // Authorization: admin or the merchant himself
      const role = requester.role
      if (
        role === 'merchant' &&
        merchant._id.toString() !== requesterId.toString()
      ) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      // 1) Check active orders that block deletion
      try {
        if (typeof Order === 'function') {
          const activeOrders = await Order.countDocuments({
            merchantId: mongoose.Types.ObjectId(id),
            status: { $in: SAFE_DELETE_ORDER_STATUSES }
          })
          if (activeOrders > 0) {
            return res.json(
              responseData('ACTIVE_ORDERS_FOUND', { activeOrders }, req, false)
            )
          }
        }
      } catch (err) {
        // if Order model not present -> skip but warn in logs
        console.warn(
          'softDeleteMerchant: order check failed or model missing',
          err.message
        )
      }

      // 2) Check unsettled payouts
      try {
        if (typeof Payout === 'function') {
          const pendingPayouts = await Payout.countDocuments({
            merchantId: mongoose.Types.ObjectId(id),
            status: { $in: ['pending', 'processing'] }
          })
          if (pendingPayouts > 0) {
            return res.json(
              responseData(
                'PENDING_PAYOUTS_FOUND',
                { pendingPayouts },
                req,
                false
              )
            )
          }
        }
      } catch (err) {
        console.warn(
          'softDeleteMerchant: payout check failed or model missing',
          err.message
        )
      }

      // 3) Deactivate merchant and their products/variants
      await Merchant.findByIdAndUpdate(id, {
        status: 'inactive',
        deletedAt: new Date(),
        deletedBy: requesterId,
        forceLogout: true
      })

      // deactivate products and variants (soft)
      try {
        await Product.updateMany(
          { merchantId: mongoose.Types.ObjectId(id), deletedAt: null },
          {
            status: 'inactive',
            deletedAt: new Date(),
            deletedBy: requesterId
          }
        )

        await Variant.updateMany(
          { merchantId: mongoose.Types.ObjectId(id) },
          {
            status: 'inactive',
            deletedAt: new Date(),
            deletedBy: requesterId
          }
        )
      } catch (err) {
        console.warn(
          'softDeleteMerchant: product/variant deactivation failed',
          err.message
        )
      }

      return res.json(responseData('MERCHANT_DELETED', {}, req, true))
    } catch (error) {
      console.error('Error softDeleteMerchant =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  restoreMerchant: async (req, res) => {
    try {
      const { id } = req.params
      const adminId = req.user?._id
      if (!mongoose.Types.ObjectId.isValid(id))
        return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))

      const merchant = await Merchant.findById(id)
      if (!merchant || !merchant.deletedAt)
        return res.json(
          responseData('MERCHANT_NOT_FOUND_OR_NOT_DELETED', {}, req, false)
        )

      await Merchant.findByIdAndUpdate(id, {
        deletedAt: null,
        deletedBy: null,
        status: 'pending' // or 'active' depending on your flow
      })

      return res.json(responseData('MERCHANT_RESTORED', {}, req, true))
    } catch (error) {
      console.error('Error restoreMerchant =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }

  // uploadKycDocuments: async (req, res) => {
  //   try {
  //     const merchantId = req.user._id
  //     const merchant = await Merchant.findById(merchantId)
  //     if (!merchant)
  //       return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))

  //     if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
  //       return res.json(responseData('NO_FILES_UPLOADED', {}, req, false))
  //     }

  //     const keys = []
  //     for (const f of req.files) {
  //       const key = f.key || f.filename || null
  //       if (key) keys.push(key)
  //     }

  //     await Merchant.findByIdAndUpdate(merchantId, {
  //       $push: { kycDocuments: { $each: keys } },
  //       lastUpdate: new Date()
  //     })

  //     return res.json(
  //       responseData('KYC_UPLOADED', { uploaded: keys.length }, req, true)
  //     )
  //   } catch (error) {
  //     console.error('Error uploadKycDocuments =>', error.message)
  //     return res.json(responseData('ERROR_OCCUR', {}, req, false))
  //   }
  // }
}
