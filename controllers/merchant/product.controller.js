const { responseData } = require('../../helpers/responseData');
const productService = require('../../services/merchant/product.services');

module.exports = {
  createProduct: async (req, res) => {
    try {
      await productService.createProduct(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  updateProduct: async (req, res) => {
    try {
      await productService.updateProduct(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  deleteProduct: async (req, res) => {
    try {
      await productService.deleteProduct(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  changeStatus: async (req, res) => {
    try {
      await productService.changeStatus(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  productList: async (req, res) => {
    try {
      await productService.productList(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  productDetails: async (req, res) => {
    try {
      await productService.productDetails(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  getAllBrands: async (req, res) => {
    try {
      await productService.getAllBrands(req, res)
    } catch (err) {
      return res
        .status(422)
        .json(responseData(err.message || 'SOMETHING_WENT_WRONG', {}, req))
    }
  },

  getAllCategories: async (req, res) => {
    try {
      await productService.getAllLeafCategories(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

  getAttributesByCategory: async (req, res) => {
    try {
      console.log("controller")
      await productService.getAttributesByCategory(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

};
