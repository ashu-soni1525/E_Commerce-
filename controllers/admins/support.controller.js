const supportServices = require('../../services/admins/support.services')

module.exports = {
  listAllSupports: async (req, res) => {
    try {
      return await supportServices.list(req, res)
    } catch (err) {
      console.log('Error in listAllSupports controller:', err)
      return res.status(500).json({ message: 'SERVER_ERROR' })
    }
  },

  supportDetail: async (req, res) => {
    try {
      return await supportServices.detail(req, res)
    } catch (err) {
      console.log('Error in supportDetail controller:', err)
      return res.status(500).json({ message: 'SERVER_ERROR' })
    }
  },

  updateSupportStatus: async (req, res) => {
    try {
      return await supportServices.status(req, res)
    } catch (err) {
      console.log('Error in updateSupportStatus controller:', err)
      return res.status(500).json({ message: 'SERVER_ERROR' })
    }
  },
}