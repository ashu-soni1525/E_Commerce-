const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/merchants/variant')
const variant = require('../../controllers/merchant/variant.controller')

const { uploadProductImage } = require('../../middlewares/multerUpload')


router
  // Create Variant for a Product
  .post(
    '/create',
    [verifyToken, uploadProductImage.array('images', 10)],
    validationRule.validate('createVariant'),
    variant.createVariant
  )

  // Update Variant
  .put(
    '/update/:id',
    [verifyToken, uploadProductImage.array('images', 10)],
    validationRule.validate('updateVariant'),
    variant.updateVariant
  )

  // Delete Variant
  .delete(
    '/delete/:id',
    [verifyToken],
    validationRule.validate('variantId'),
    variant.deleteVariant
  )

  // Variant List
  .get(
    '/list',
    [verifyToken],
    variant.variantList
  )

  // Get Variant Details
  .get(
    '/details/:id',
    [verifyToken],
    validationRule.validate('variantId'),
    variant.variantDetails
  )

  // Change Variant Status
  .put(
    '/change-status/:id',
    [verifyToken],
    validationRule.validate('changeStatus'),
    variant.changeStatus
  )

module.exports = router
