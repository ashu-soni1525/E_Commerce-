const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/merchants/auth')
const merchant = require('../../controllers/merchant/merchant.controller')

// MULTIPART: images/documents upload middleware
const { upload } = require('../../middlewares/multerUpload')

// Register (multipart allowed for docs)
router.post(
  '/register',
  upload.any(),
  validationRule.validate('merchantRegister'),
  merchant.merchantRegister
)

// Login
router.post(
  '/login',
  validationRule.validate('merchantLogin'),
  merchant.merchantLogin
)

// Forgot Password
router.post(
  '/forgot-password',
  validationRule.validate('forgotPassword'),
  merchant.merchantForgotPassword
)

// Reset Password
router.post(
  '/reset-password/:token',
  validationRule.validate('resetPassword'),
  merchant.merchantResetPassword
)

// View Profile
router.get('/profile', verifyToken, merchant.merchantProfile)

// Update Profile
router.put(
  '/profile/edit',
  verifyToken,
  upload.any(),
  validationRule.validate('editProfile'),
  merchant.editMerchant
)

// Change Password
router.put(
  '/change-password',
  verifyToken,
  validationRule.validate('changePassword'),
  merchant.changePassword
)

// Re-upload KYC Documents
// router.post(
//   '/kyc/upload',
//   verifyToken,
//   upload.array('documents', 10),
//   merchant.uploadKycDocuments
// )

// Update Bank Information
// router.put(
//   "/bank/update",
//   verifyToken,
//   validationRule.validate("updateBank"),
//   merchant.updateBankDetails
// );

// Delete Merchant Account (soft delete)
router.delete('/delete', verifyToken, merchant.deleteMerchantAccount)

// Restore Merchant Account
// router.put(
//   "/restore",
//   verifyToken,
//   merchant.restoreMerchantAccount
// );

// Admin: Change Merchant Status
// router.put(
//   "/admin/change-status/:id",
//   verifyToken,
//   validationRule.validate("changeStatus"),
//   merchant.changeStatus
// );

module.exports = router
