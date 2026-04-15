const express = require('express')
const router = express.Router()
const validationRule = require('../../validations/admins/brand')
const { verifyToken } = require('../../middlewares/verifyToken')
const brand = require('../../controllers/admins/brand.controller')
const { uploadProfile } = require('../../middlewares/multerUpload')

router
  // Create brand (image optional)
  .post(
    '/create',
    [verifyToken],
    uploadProfile.single('image'),
    validationRule.validate('createBrand'),
    brand.createBrand
  )

  // Update brand
  .put(
    '/update/:id',
    [verifyToken],
    uploadProfile.single('image'),
    validationRule.validate('updateBrand'),
    brand.updateBrand
  )

  // Delete brand
  .delete(
    '/delete/:id',
    [verifyToken],
    validationRule.validate('deleteBrand'),
    brand.deleteBrand
  )

  // Brand list (flat list)
  .get(
    '/list',
    [verifyToken],
    brand.brandList
  )

  // Brand details
  .get(
    '/details/:id',
    [verifyToken],
    validationRule.validate('brandId'),
    brand.brandDetails
  )

module.exports = router
