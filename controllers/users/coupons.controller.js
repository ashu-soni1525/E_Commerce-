const couponService = require('../../services/users/coupons.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  validateAndApplyCoupon: async (req, res) => {
    try {
      await couponService.validateAndApplyCoupon(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },

  getActiveCouponsForUser: async (req, res) => {
    try {
      await couponService.getActiveCouponsForUser(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, false))
    }
  }
}
