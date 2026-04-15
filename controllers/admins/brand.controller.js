const { responseData } = require('../../helpers/responseData')
const brandService = require('../../services/admins/brand.services')

module.exports = {
  createBrand: async (req, res) => {
    try {
      await brandService.createBrand(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  updateBrand: async (req, res) => {
    try {
      await brandService.updateBrand(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  deleteBrand: async (req, res) => {
    try {
      await brandService.deleteBrand(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  brandList: async (req, res) => {
    try {
      await brandService.brandList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  brandDetails: async (req, res) => {
    try {
      await brandService.brandDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }

}
