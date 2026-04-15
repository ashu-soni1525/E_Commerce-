const express = require('express')
const router = express.Router()
const validationRule = require('../../validations/admins/product')
const { verifyToken } = require('../../middlewares/verifyToken')
const product = require('../../controllers/admins/product.controller')
const { uploadProfile } = require('../../middlewares/multerUpload')


router
  // Create Product
  .post(
    '/create',
    [verifyToken],
    uploadProfile.array('files', 10), 
    validationRule.validate('createProduct'),
    product.createProduct
  )

  // Update Product
  .put(
    '/update/:id',
    [verifyToken],
    uploadProfile.array('files', 10),
    validationRule.validate('updateProduct'),
    product.updateProduct
  )

  // Delete Product
  .delete(
    '/delete/:id',
    [verifyToken],
    validationRule.validate('productId'),
    product.deleteProduct
  )

  // Product List (pagination)
  .get(
    '/list',
    [verifyToken],
    product.productList
  )

  // Product Details
  .get(
    '/details/:id',
    [verifyToken],
    validationRule.validate('productId'),
    product.productDetails
  )

  // Change Status Active/Inactive
  .put(
    '/change-status/:id',
    [verifyToken],
    validationRule.validate('changeStatus'),
    product.changeStatus
  )

module.exports = router
