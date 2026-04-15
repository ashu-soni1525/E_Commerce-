// validations/merchant/merchant.validation.js

const { body, param } = require('express-validator')
const { validatorMiddleware } = require('../../helpers/helper')

const isKeyValueArray = (value) => {
  if (!Array.isArray(value)) return false
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.key === 'string' &&
      item.key.trim() &&
      'value' in item
  )
}

const safeJson = (value) => {
  if (!value) return true
  if (typeof value !== 'string') return true
  try {
    JSON.parse(value)
    return true
  } catch (e) {
    return false
  }
}

module.exports.validate = (method) => {
  switch (method) {
    case 'merchantRegister': {
      return [
        /* -------------------- Required -------------------- */
        body('businessName').notEmpty().withMessage('BUSINESS_NAME_REQUIRED'),

        body('legalName').notEmpty().withMessage('LEGAL_NAME_REQUIRED'),

        body('email')
          .notEmpty()
          .withMessage('EMAIL_REQUIRED')
          .isEmail()
          .withMessage('INVALID_EMAIL'),

        body('password')
          .notEmpty()
          .withMessage('PASSWORD_REQUIRED')
          .isLength({ min: 6 })
          .withMessage('PASSWORD_TOO_SHORT'),

        /* -------------------- Optional but validated -------------------- */
        body('mobile')
          .optional()
          .isLength({ min: 6, max: 15 })
          .withMessage('INVALID_MOBILE_LENGTH'),

        body('alternateMobile')
          .optional()
          .isLength({ min: 6, max: 15 })
          .withMessage('INVALID_ALT_MOBILE_LENGTH'),

        body('alternateEmail')
          .optional()
          .isEmail()
          .withMessage('INVALID_ALT_EMAIL'),

        body('businessType')
          .optional()
          .isIn([
            'individual',
            'sole-proprietor',
            'partnership',
            'company',
            'llp',
            'other'
          ])
          .withMessage('INVALID_BUSINESS_TYPE'),

        /* -------------------- JSON Validation -------------------- */

        // Step-1 custom fields sent as array JSON
        body('customBusinessFields')
          .optional()
          .custom((value) => {
            if (!safeJson(value)) throw new Error('INVALID_JSON_FORMAT')
            const parsed = typeof value === 'string' ? JSON.parse(value) : value
            if (!isKeyValueArray(parsed))
              throw new Error('INVALID_KEYVALUE_ARRAY')
            return true
          }),

        /* -------------------- Tax (nested JSON) -------------------- */
        body('tax')
          .optional()
          .custom((value) => {
            if (!safeJson(value)) throw new Error('INVALID_TAX_JSON')
            return true
          }),

        /* -------------------- Bank (nested JSON) -------------------- */
        body('bankDetails')
          .optional()
          .custom((value) => {
            if (!safeJson(value)) throw new Error('INVALID_BANK_JSON')
            return true
          }),

        /* -------------------- KYC Documents array -------------------- */
        body('kycDocuments')
          .optional()
          .custom((value) => {
            if (!safeJson(value)) throw new Error('INVALID_KYC_JSON')
            const docs = typeof value === 'string' ? JSON.parse(value) : value

            if (!Array.isArray(docs)) throw new Error('KYC_MUST_BE_ARRAY')

            for (let doc of docs) {
              if (!doc.file) throw new Error('KYC_FILE_REQUIRED')
              if (typeof doc.type !== 'string')
                throw new Error('KYC_TYPE_INVALID')
            }

            return true
          }),

        /* -------------------- Business Address -------------------- */
        body('businessAddress')
          .optional()
          .custom((value) => {
            if (!safeJson(value))
              throw new Error('INVALID_BUSINESS_ADDRESS_JSON')
            return true
          })
      ]
    }

    case 'merchantLogin': {
      return [
        body('email').notEmpty().isEmail().withMessage('INVALID_EMAIL'),
        body('password').notEmpty().withMessage('PASSWORD_REQUIRED'),
        validatorMiddleware
      ]
    }

    case 'forgotPassword': {
      return [
        body('email').notEmpty().isEmail().withMessage('INVALID_EMAIL'),
        validatorMiddleware
      ]
    }

    case 'resetPassword': {
      return [
        param('token').notEmpty().withMessage('TOKEN_REQUIRED'),
        body('password')
          .notEmpty()
          .isLength({ min: 6 })
          .withMessage('INVALID_PASSWORD'),
        validatorMiddleware
      ]
    }

    case 'editMerchantProfile': {
      return [
        body('businessName')
          .optional()
          .isString()
          .withMessage('INVALID_BUSINESS_NAME'),

        body('legalName')
          .optional()
          .isString()
          .withMessage('INVALID_LEGAL_NAME'),

        body('ownerName')
          .optional()
          .isString()
          .withMessage('INVALID_OWNER_NAME'),

        body('businessType')
          .optional()
          .isIn([
            'individual',
            'sole-proprietor',
            'partnership',
            'company',
            'llp',
            'other'
          ])
          .withMessage('INVALID_BUSINESS_TYPE'),

        // CONTACT
        body('mobile')
          .optional()
          .isString()
          .isLength({ min: 6, max: 20 })
          .withMessage('INVALID_MOBILE'),

        body('alternateMobile')
          .optional()
          .isString()
          .isLength({ min: 6, max: 20 })
          .withMessage('INVALID_ALTERNATE_MOBILE'),

        body('alternateEmail')
          .optional()
          .isEmail()
          .withMessage('INVALID_ALTERNATE_EMAIL'),

        body('countryCode')
          .optional()
          .isString()
          .withMessage('INVALID_COUNTRY_CODE'),

        // BUSINESS ADDRESS (deep JSON)
        body('businessAddress')
          .optional()
          .custom((value) => {
            try {
              if (typeof value === 'object') return true
              JSON.parse(value)
              return true
            } catch (err) {
              throw new Error('INVALID_BUSINESS_ADDRESS_JSON')
            }
          }),

        // ARRAYS OF ADDRESSES
        body('warehouseAddresses')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (!Array.isArray(parsed)) throw new Error()
              return true
            } catch (err) {
              throw new Error('INVALID_WAREHOUSE_ADDRESS_JSON')
            }
          }),

        body('pickupAddresses')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (!Array.isArray(parsed)) throw new Error()
              return true
            } catch (err) {
              throw new Error('INVALID_PICKUP_ADDRESS_JSON')
            }
          }),

        body('returnAddresses')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (!Array.isArray(parsed)) throw new Error()
              return true
            } catch (err) {
              throw new Error('INVALID_RETURN_ADDRESS_JSON')
            }
          }),

        // TAX JSON
        body('tax')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (typeof parsed !== 'object') throw new Error()
              return true
            } catch (err) {
              throw new Error('INVALID_TAX_JSON')
            }
          }),

        // BANK JSON
        body('bankDetails')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (typeof parsed !== 'object') throw new Error()
              return true
            } catch (err) {
              throw new Error('INVALID_BANK_DETAILS_JSON')
            }
          }),

        // CUSTOM FIELDS array of key/value
        body('customBusinessFields')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (!Array.isArray(parsed)) throw new Error()
              parsed.forEach((item) => {
                if (!item.key || item.value === undefined)
                  throw new Error('INVALID_CUSTOM_BUSINESS_FIELD_ITEM')
              })
              return true
            } catch (err) {
              throw new Error('INVALID_CUSTOM_BUSINESS_JSON')
            }
          }),

        // METADATA array of key/value
        body('metadata')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (!Array.isArray(parsed)) throw new Error()
              parsed.forEach((item) => {
                if (!item.key || item.value === undefined)
                  throw new Error('INVALID_METADATA_ITEM')
              })
              return true
            } catch (err) {
              throw new Error('INVALID_METADATA_JSON')
            }
          }),

        // STORE (deep JSON: logo, banner, docs, links)
        body('store')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              if (typeof parsed !== 'object') throw new Error()
              return true
            } catch (err) {
              throw new Error('INVALID_STORE_JSON')
            }
          }),

        // SOCIAL LINKS (simple JSON)
        body('socialLinks')
          .optional()
          .custom((value) => {
            try {
              const parsed =
                typeof value === 'object' ? value : JSON.parse(value)
              return true
            } catch (err) {
              throw new Error('INVALID_SOCIAL_LINKS_JSON')
            }
          }),

        // SUPPORT
        body('supportEmail')
          .optional()
          .isEmail()
          .withMessage('INVALID_SUPPORT_EMAIL'),

        body('supportPhone')
          .optional()
          .isString()
          .withMessage('INVALID_SUPPORT_PHONE')

        // BANK FILES, KYC, TAX DOCS VALIDATED BY MULTER – no body validation needed
      ]
    }

    case 'changePassword': {
      return [
        body('oldPassword').notEmpty().withMessage('OLD_PASSWORD_REQUIRED'),
        body('newPassword')
          .notEmpty()
          .isLength({ min: 6 })
          .withMessage('NEW_PASSWORD_TOO_SHORT'),
        validatorMiddleware
      ]
    }

    case 'updateBank': {
      return [
        body('bankDetails')
          .notEmpty()
          .custom((value) => {
            if (typeof value === 'string') value = JSON.parse(value)
            if (typeof value !== 'object')
              throw new Error('INVALID_BANK_OBJECT')
            return true
          }),

        body('bankDetails.accountHolderName')
          .notEmpty()
          .withMessage('BANK_HOLDER_NAME_REQUIRED'),

        body('bankDetails.accountNumber')
          .notEmpty()
          .withMessage('BANK_ACCOUNT_NUMBER_REQUIRED'),

        body('bankDetails.bankName')
          .notEmpty()
          .withMessage('BANK_NAME_REQUIRED'),

        validatorMiddleware
      ]
    }

    case 'changeStatus': {
      return [
        param('id').isMongoId().withMessage('INVALID_MERCHANT_ID'),
        body('status')
          .notEmpty()
          .isIn(['active', 'inactive', 'rejected'])
          .withMessage('INVALID_STATUS'),
        validatorMiddleware
      ]
    }

    default:
      return []
  }
}
