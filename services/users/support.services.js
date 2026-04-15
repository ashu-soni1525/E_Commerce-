const mongoose = require('mongoose')
const { responseData } = require('../../helpers/responseData')
const Support = require('../../models/support.model')

module.exports = {
  addLead: async (req, res) => {
    try {
      let { title, description } = req.body
      let userId = req.user._id

      await Support.create({
        userId: mongoose.Types.ObjectId(userId),
        role: 'user',
        title,
        description
      })

      return res.json(responseData('LEAD_ADDED_SUCCESS', {}, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}