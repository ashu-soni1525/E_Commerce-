const express = require('express')
const router = express.Router()

const {
  productList,
  similarProducts,
  productDetails,
  suggest
} = require('../../controllers/users/product.controller')

router
  .get('/', productList)
  .get('/similarProduct/:categoryId/:productId', similarProducts)
  .get('/suggest', suggest)
  .get('/:id', productDetails)

module.exports = router
