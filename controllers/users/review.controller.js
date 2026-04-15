const { responseData } = require('../../helpers/responseData')
const reviewService = require('../../services/users/review.services')

module.exports = {
  addReview: async (req, res) => {
    try {
      await reviewService.addReview(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  updateReview: async (req, res) => {
    try {
      await reviewService.updateReview(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
}