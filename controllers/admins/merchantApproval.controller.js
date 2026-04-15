const { responseData } = require('../../helpers/responseData')
const merchantApproval = require('../../services/admins/merchantApproval.services')

module.exports = {
  approveMerchant: async (req, res) => {
    try {
      await merchantApproval.approveMerchant(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  list: async (req, res) => {
    try {
      await merchantApproval.list(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  details : async (req, res) => {
    try {
      await merchantApproval.details(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  changeStatus: async (req, res) => {
    try {
      await merchantApproval.adminUpdateStatus(req, res);
    } catch (err) {
      console.log("Error changeStatus =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  }

}