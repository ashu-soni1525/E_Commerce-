const mongoose = require('mongoose')
const { responseData } = require('../../helpers/responseData')
const Support = require('../../models/support.model')

module.exports = {
  addLead: async (req, res) => {
    try {
      let { title, description } = req.body
      let userId = req.user._id

      // Trim values safely
      title = typeof title === 'string' ? title.trim() : ''
      description = typeof description === 'string' ? description.trim() : ''

      // Validation: prevent whitespace-only input
      if (!title) {
        return res.json(responseData('TITLE_REQUIRED', {}, req, false))
      }

      if (!description) {
        return res.json(responseData('DESCRIPTION_REQUIRED', {}, req, false))
      }

      await Support.create({
        userId: mongoose.Types.ObjectId(userId),
        role: 'merchant',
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
