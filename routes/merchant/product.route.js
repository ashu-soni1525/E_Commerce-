const express = require('express')
const router = express.Router()

const validationRule = require('../../validations/merchants/product')
const { verifyToken } = require('../../middlewares/verifyToken')

const product = require('../../controllers/merchant/product.controller')

const { uploadProductImage } = require('../../middlewares/multerUpload')

router
  .post(
    '/create',
    [
      verifyToken,
      uploadProductImage.fields([
        { name: 'images', maxCount: 10 },
        { name: 'videos', maxCount: 5 }
      ])
    ],
    validationRule.validate('createProduct'),
    product.createProduct
  )
  .put(
    '/update/:id',
    [
      verifyToken,
      uploadProductImage.fields([
        { name: 'images', maxCount: 10 },
        { name: 'videos', maxCount: 5 }
      ])
    ],
    validationRule.validate('updateProduct'),
    product.updateProduct
  )
  .put(
    '/status/:id',
    [verifyToken],
    validationRule.validate('status'),
    product.changeStatus
  )
  .delete(
    '/delete/:id',
    [verifyToken],
    validationRule.validate('deleteProduct'),
    product.deleteProduct
  )
  .get('/list', [verifyToken], product.productList)
  .get(
    '/details/:id',
    [verifyToken],
    validationRule.validate('productDetails'),
    product.productDetails
  )
  .get(
    '/brands',
    [verifyToken],
    validationRule.validate('getAllBrands'),
    product.getAllBrands
  )

  .get(
    '/categories',
    [verifyToken],
    validationRule.validate('getAllLeafCategories'),
    product.getAllCategories
  )

  .get(
    '/attributes/:categoryId',
    [verifyToken],
    validationRule.validate('getAttributesByCategory'),
    product.getAttributesByCategory
  )

module.exports = router
