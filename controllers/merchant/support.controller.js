const { responseData } = require('../../helpers/responseData')
const supportService = require('../../services/merchant/support.services')

module.exports = {
  addLead: async (req, res) => {
    try {
      await supportService.addLead(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
}