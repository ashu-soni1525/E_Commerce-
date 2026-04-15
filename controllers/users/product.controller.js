const { responseData } = require('../../helpers/responseData')
const productService = require('../../services/users/product.services')

module.exports = {
  productDetails: async (req, res) => {
    try {
      await productService.productDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  productList: async (req, res) => {
    try {
      await productService.productList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  similarProducts: async (req, res) => {
    try {
      await productService.similarProducts(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  suggest: async (req, res) => {
    try {
      await productService.suggest(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
}
