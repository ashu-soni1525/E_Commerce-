const { responseData } = require('../../helpers/responseData')
const categoryService = require('../../services/admins/category.services')

module.exports = {
  createCategory: async (req, res) => {
    try {
      await categoryService.createCategory(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  updateCategory: async (req, res) => {
    try {
      await categoryService.updateCategory(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
    deleteCategory: async (req, res) => {
    try {
      await categoryService.deleteCategory(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  getAllCategories: async (req, res) => {
    try {
      await categoryService.getAllCategories(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  getCategoryTree: async (req, res) => {
    try {
      await categoryService.getCategoryTree(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  getCategoryById: async (req, res) => {
    try {
      await categoryService.getCategoryById(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }

}
