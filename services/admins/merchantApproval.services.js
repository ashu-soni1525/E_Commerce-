const Merchant = require('../../models/merchant.model')
const { responseData } = require('../../helpers/responseData')
const { handleListRequest } = require('../../helpers/helper')
const { default: mongoose } = require('mongoose')

// const IMAGE_BASE = process.env.IMAGE_PATH || ''
const IMAGE_BASE = ''

// Convert single file to URL
const imageUrl = (file) => (file ? IMAGE_BASE + file : '')

// Convert document arrays

// Convert store docs

// Format merchant object for list & details

const addImageConversionStage = {
  $addFields: {
    'store.storeLogo': {
      $cond: [
        { $eq: ['$store.storeLogo', ''] },
        '',
        // { $concat: [IMAGE_BASE, '$store.storeLogo'] }
        '$store.storeLogo'
      ]
    },
    'store.storeBanner': {
      $cond: [
        { $eq: ['$store.storeBanner', ''] },
        '',
        // { $concat: [IMAGE_BASE, '$store.storeBanner'] }
        '$store.storeBanner'
      ]
    },

    // store.additionalDocuments → map to URLs
    'store.additionalDocuments': {
      $map: {
        input: '$store.additionalDocuments',
        as: 'doc',
        // in: { $concat: [IMAGE_BASE, '$$doc'] }
        in: '$$doc'
      }
    },

    // KYC documents
    kycDocuments: {
      $map: {
        input: '$kycDocuments',
        as: 'doc',
        in: {
          $mergeObjects: [
            '$$doc',
            {
              file: {
                $cond: [
                  { $eq: ['$$doc.file', ''] },
                  '',
                  // { $concat: [IMAGE_BASE, '$$doc.file'] }
                  '$$doc.file'
                ]
              }
            }
          ]
        }
      }
    },

    // Tax documents (tax.taxDocs)
    'tax.taxDocs': {
      $map: {
        input: '$tax.taxDocs',
        as: 'doc',
        in: {
          $mergeObjects: [
            '$$doc',
            {
              file: {
                $cond: [
                  { $eq: ['$$doc.file', ''] },
                  '',
                  // { $concat: [IMAGE_BASE, '$$doc.file'] }
                  '$$doc.file'
                ]
              }
            }
          ]
        }
      }
    },

    // Bank cancelled cheque
    'bankDetails.cancelledCheque': {
      $cond: [
        { $eq: ['$bankDetails.cancelledCheque', ''] },
        '',
        // { $concat: [IMAGE_BASE, '$bankDetails.cancelledCheque'] }
        '$bankDetails.cancelledCheque'
      ]
    }
  }
}

module.exports = {
  approveMerchant: async (req, res) => {
    try {
      const merchantId = req.params.id
      const adminId = req.user._id
      const { action, rejectionReason } = req.body

      if (!['approve', 'reject'].includes(action)) {
        return res.json(responseData('INVALID_ACTION', {}, req, false))
      }

      let merchant = await Merchant.findById(merchantId)
      if (!merchant || merchant.deletedAt) {
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))
      }

      if (merchant.status === 'active' && action === 'approve') {
        return res.json(responseData('MERCHANT_ALREADY_ACTIVE', {}, req, false))
      }
      if (merchant.status === 'rejected' && action === 'reject') {
        return res.json(
          responseData('MERCHANT_ALREADY_REJECTED', {}, req, false)
        )
      }

      if (action === 'approve') {
        const validationErrors = validateMerchantBeforeApproval(merchant)
        if (validationErrors.length > 0) {
          return res.json(
            responseData(
              'MERCHANT_INCOMPLETE_DETAILS',
              { errors: validationErrors },
              req,
              false
            )
          )
        }

        // Update merchant status
        merchant.status = 'active'
        merchant.rejectionReason = ''
        merchant.approvedBy = adminId
        merchant.approvedAt = new Date()
        merchant.lastUpdate = new Date()

        // Auto verify uploaded KYC & tax docs
        merchant.kycDocuments = merchant.kycDocuments.map((doc) => ({
          ...doc,
          verified: true
        }))

        merchant.tax.taxDocs = merchant.tax.taxDocs.map((doc) => ({
          ...doc,
          verified: true
        }))

        merchant.bankDetails.verified = true
        merchant.bankDetails.verifiedAt = new Date()

        await merchant.save()

        const sanitized = sanitizeMerchant(merchant)
        return res.json(
          responseData('MERCHANT_APPROVED_SUCCESS', sanitized, req, true)
        )
      }

      if (action === 'reject') {
        if (!rejectionReason || rejectionReason.trim().length === 0) {
          return res.json(
            responseData('REJECTION_REASON_REQUIRED', {}, req, false)
          )
        }

        merchant.status = 'rejected'
        merchant.rejectionReason = rejectionReason
        merchant.approvedBy = adminId
        merchant.approvedAt = new Date()
        merchant.lastUpdate = new Date()

        merchant.kycDocuments = merchant.kycDocuments.map((doc) => ({
          ...doc,
          verified: false
        }))

        merchant.tax.taxDocs = merchant.tax.taxDocs.map((doc) => ({
          ...doc,
          verified: false
        }))

        merchant.bankDetails.verified = false
        merchant.bankDetails.verifiedAt = new Date()

        await merchant.save()

        return res.json(
          responseData(
            'MERCHANT_REJECTED',
            sanitizeMerchant(merchant),
            req,
            true
          )
        )
      }
    } catch (error) {
      console.error('Error approveMerchant =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  list: async (req, res) => {
    try {
      let { page, pageSize, keyword, status, startDate, endDate } = req.query

      const pageNum = parseInt(page, 10) || 1
      const limitNum = parseInt(pageSize, 10) || 10

      const where = { deletedAt: null }

      if (keyword?.trim()) {
        const k = keyword.trim()
        where.$or = [
          { businessName: { $regex: k, $options: 'i' } },
          { legalName: { $regex: k, $options: 'i' } },
          { ownerName: { $regex: k, $options: 'i' } },
          { email: { $regex: k, $options: 'i' } }
        ]
      }

      if (
        status &&
        ['pending', 'active', 'inactive', 'rejected'].includes(status)
      ) {
        where.status = status
      }

      // ---------- PIPELINE FROM HELPER ----------
      let pipeline = await handleListRequest({
        page: pageNum,
        pageSize: limitNum,
        keyword,
        status,
        startDate,
        endDate,
        sortKey: 'createdAt',
        sortType: 'desc'
      })

      if (!Array.isArray(pipeline)) pipeline = []

      // merge $match
      if (pipeline[0]?.$match) {
        pipeline[0].$match = { ...pipeline[0].$match, ...where }
      } else {
        pipeline.unshift({ $match: where })
      }

      // Insert project after match
      pipeline.splice(1, 0, {
        $project: {
          email: 1,
          businessName: 1,
          businessType: 1,
          countryCode: 1,
          mobile: 1,
          status: 1,
          createdAt: 1
        }
      })

      // (Optional) Convert images if needed
      pipeline.push(addImageConversionStage)

      // ---------- EXECUTE ----------
      const results = await Merchant.aggregate(pipeline)
      const row = results?.[0] || {}

      // ---------- FIX TOTAL COUNTS ----------
      let totalDocs = 0
      if (Array.isArray(row.totalDocs)) {
        totalDocs = row.totalDocs?.[0]?.count || 0
      } else if (typeof row.totalDocs === 'number') {
        totalDocs = row.totalDocs
      }

      const finalResponse = {
        docs: row.docs || [],
        totalDocs,
        limit: row.limit || limitNum,
        page: row.page || pageNum,
        totalPages: Math.ceil(totalDocs / limitNum)
      }

      return res.json(responseData('MERCHANT_LIST', finalResponse, req, true))
    } catch (error) {
      console.error('Error → Merchant List:', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  details: async (req, res) => {
    try {
      const merchantId = req.params.id

      if (!merchantId || merchantId.length < 10) {
        return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
      }

      const pipeline = [
        {
          $match: {
            _id: new mongoose.Types.ObjectId(merchantId),
            deletedAt: null
          }
        },

        {
          $project: {
            password: 0,
            token: 0
          }
        },

        addImageConversionStage
      ]

      // Run aggregate
      const result = await Merchant.aggregate(pipeline)

      if (!result || result.length === 0) {
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))
      }

      const merchant = result[0]

      return res.json(responseData('MERCHANT_DETAILS', merchant, req, true))
    } catch (error) {
      console.error('Error Merchant Details =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  adminUpdateStatus: async (req, res) => {
    try {
      const admin = req.user
      const { id } = req.params
      const { status } = req.body

      // 🔐 Admin only
      if (!admin || admin.role !== 'admin') {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      // 🆔 Validate merchant id
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_MERCHANT_ID', {}, req, false))
      }

      // ✅ Allowed statuses for ADMIN
      const ALLOWED_STATUS = ['active', 'inactive', 'rejected']
      if (!ALLOWED_STATUS.includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      // 🔍 Fetch merchant
      const merchant = await Merchant.findOne({
        _id: id,
        deletedAt: null
      })

      if (!merchant) {
        return res.json(responseData('MERCHANT_NOT_FOUND', {}, req, false))
      }

      // 🔁 Prevent same status update
      if (merchant.status === status) {
        return res.json(
          responseData('STATUS_ALREADY_SET', { status }, req, false)
        )
      }

      // 🔒 Prevent invalid transitions
      if (merchant.status === 'rejected' && status === 'inactive') {
        return res.json(
          responseData('INVALID_STATUS_TRANSITION', {}, req, false)
        )
      }

      const updateObj = {
        status,
        lastUpdate: new Date()
      }

      // Approval handling
      if (status === 'active') {
        updateObj.approvedBy = admin._id
        updateObj.approvedAt = new Date()
        updateObj.rejectionReason = ''
      } else {
        // inactive / rejected
        updateObj.approvedBy = null
        updateObj.approvedAt = null
      }

      await Merchant.findByIdAndUpdate(id, updateObj)

      return res.json(
        responseData('MERCHANT_STATUS_UPDATED', { status }, req, true)
      )
    } catch (error) {
      console.error('Error adminUpdateStatus =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}

function validateMerchantBeforeApproval(merchant) {
  const errors = []

  // Basic details
  if (!merchant.businessName) errors.push('Business name missing')
  if (!merchant.legalName) errors.push('Legal name missing')
  if (!merchant.email) errors.push('Email missing')

  // Address
  const addr = merchant.businessAddress
  if (!addr || !addr.addressLine1) errors.push('Business address incomplete')
  if (!addr.city || !addr.state || !addr.country) {
    errors.push('Business address location invalid')
  }

  // Tax
  if (!merchant.tax.gstNumber) errors.push('GST number missing')
  if (!merchant.tax.taxId) errors.push('Tax ID missing')
  if (!merchant.tax.taxDocs || merchant.tax.taxDocs.length === 0) {
    errors.push('Tax documents missing')
  }

  // Bank
  const bank = merchant.bankDetails
  if (!bank.accountHolderName) errors.push('Bank account holder missing')
  if (!bank.accountNumber) errors.push('Bank account number missing')
  if (!bank.ifsc) errors.push('IFSC missing')

  // KYC
  if (!merchant.kycDocuments || merchant.kycDocuments.length === 0) {
    errors.push('KYC documents missing')
  }

  return errors
}

function sanitizeMerchant(merchant) {
  const doc = merchant.toObject()
  delete doc.password
  delete doc.token
  delete doc.tokenIssuedAt
  return doc
}
