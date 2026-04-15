const { responseData } = require('../../helpers/responseData')
const categoryMenuService = require('../../services/users/categoryMenu.services')

module.exports = {
  categoryTree: async (req, res) => {
    try {
      await categoryMenuService.categoryTree(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

    orderList: async (req, res) => {
      try {
        await orderPaymentService.orderList(req, res)
      } catch (err) {
        const msg = err.message || 'SOMETHING_WENT_WRONG'
        return res.status(422).json(responseData(msg, {}, req))
      }
    },
    orderDetail: async (req, res) => {
      try {
        await orderPaymentService.orderDetail(req, res)
      } catch (err) {
        const msg = err.message || 'SOMETHING_WENT_WRONG'
        return res.status(422).json(responseData(msg, {}, req))
      }
    },
  
}