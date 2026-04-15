const { responseData } = require('../../helpers/responseData')
const variantService = require('../../services/merchant/variant.services')

module.exports = {
  
  createVariant: async (req, res) => {
    try {
      await variantService.createVariant(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  updateVariant: async (req, res) => {
    try {
      await variantService.updateVariant(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  deleteVariant: async (req, res) => {
    try {
      await variantService.deleteVariant(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  variantList: async (req, res) => {
    try {
      await variantService.variantList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  variantDetails: async (req, res) => {
    try {
      await variantService.variantDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  changeStatus: async (req, res) => {
    try {
      await variantService.changeStatus(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }

}
