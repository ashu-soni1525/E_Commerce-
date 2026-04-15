const { responseData } = require('../../helpers/responseData')
const homepageService = require('../../services/users/homepage.services')

module.exports = {
  getData: async (req, res) => {
    try {
      await homepageService.getData(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  }
}