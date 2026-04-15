const { responseData } = require('../../helpers/responseData')
const attributeService = require('../../services/admins/attribute.services')

module.exports = {
  createAttribute: async (req, res) => {
    try {
      await attributeService.createAttribute(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  updateAttribute: async (req, res) => {
    try {
      await attributeService.updateAttribute(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  deleteAttribute: async (req, res) => {
    try {
      await attributeService.deleteAttribute(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  attributeList: async (req, res) => {
    try {
      await attributeService.attributeList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  attributeDetails: async (req, res) => {
    try {
      await attributeService.attributeDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  changeStatus: async (req, res) => {
    try {
      await attributeService.changeStatus(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }
}
