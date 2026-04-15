const couponService = require('../../services/admins/coupon.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  createCoupon: async (req, res) => {
    try {
      await couponService.createCoupon(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },

  listCoupons: async (req, res) => {
    try {
      await couponService.listCoupons(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },

  couponDetails: async (req, res) => {
    try {
      await couponService.couponDetails(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },
  updateCoupon: async (req, res) => {
    try {
      await couponService.updateCoupon(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },

  deleteCoupon: async (req, res) => {
    try {
      await couponService.deleteCoupon(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },
  restoreCoupon: async (req, res) => {
    try {
      await couponService.restoreCoupon(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },

  changeStatus: async (req, res) => {
    try {
      await couponService.changeStatus(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },
  validateAndApplyCoupon: async (req, res) => {
    try {
      await couponService.validateAndApplyCoupon(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  },

    getAllCategories: async (req, res) => {
    try {
      await couponService.getAllLeafCategories(req, res);
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG';
      return res.status(422).json(responseData(msg, {}, req));
    }
  },

}
