// controllers/users/checkout.controller.js
const { responseData } = require('../../helpers/responseData')
const checkoutService = require('../../services/users/checkout.services')

module.exports = {
  createCheckoutOrder: async (req, res) => {
    try {
      await checkoutService.createCheckoutOrder(req, res)
    } catch (err) {
      console.error('Error createCheckoutOrder =>', err.message)
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }
}
