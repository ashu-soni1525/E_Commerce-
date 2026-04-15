const { responseData } = require('../../helpers/responseData')
const returnService = require('../../services/admins/return.services')

module.exports = {
  returnOrderList: async (req, res) => {
    try {
      await returnService.returnOrderList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.json(responseData(msg, {}, req, false))
    }
  },
  updateReturnStatus: async (req, res) => {
    try {
      await returnService.updateReturnStatus(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.json(responseData(msg, {}, req, false))
    }
  }
}