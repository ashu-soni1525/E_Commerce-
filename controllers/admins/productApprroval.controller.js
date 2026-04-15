const { responseData } = require('../../helpers/responseData')
const productApproval = require('../../services/admins/productApproval.services')

module.exports = {
  list: async (req, res) => {
    try {
      await productApproval.list(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  details: async (req, res) => {
    try {
      await productApproval.details(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  approveProduct: async (req, res) => {
    try {
      await productApproval.approveProduct(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  rejectProduct: async (req, res) => {
    try {
      await productApproval.rejectProduct(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  changeStatus: async (req, res) => {
    try {
      await productApproval.changeStatus(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  bulkApprove: async (req, res) => {
    try {
      await productApproval.bulkApprove(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  approveVariant: async (req, res) => {
    try {
      await productApproval.approveVariant(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  rejectVariant: async (req, res) => {
    try {
      await productApproval.rejectVariant(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  changeVariantStatus: async (req, res) => {
    try {
      await productApproval.changeVariantStatus(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  variantlist: async (req, res) => {
    try {
      await productApproval.variantList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  approveBulkVariant: async (req, res) => {
    try {
      await productApproval.variantBulkApprove(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  variantDetails: async (req, res) => {
    try {
      await productApproval.variantDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
}
