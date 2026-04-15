const { responseData } = require('../../helpers/responseData')
const bannerService = require('../../services/users/banner.services')

module.exports = {
  listBanner: async (req, res) => {
    try {
      await bannerService.listBanner(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req, true))
    }
  }
}
