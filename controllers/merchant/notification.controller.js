const notificationService = require('../../services/merchant/notification.services')
const { responseData } = require('../../helpers/responseData')
module.exports = {
  notificationList: async (req, res) => {
    try {
      await notificationService.notificationList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  notificationToggle: async (req, res) => {
    try {
      await notificationService.notificationToggle(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }
}
