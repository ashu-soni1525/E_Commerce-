const { responseData } = require('../../helpers/responseData')
const reviewService = require('../../services/merchant/review.services')

module.exports = {
  productReview: async (req, res) => {
    try {
      await reviewService.productReview(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
}