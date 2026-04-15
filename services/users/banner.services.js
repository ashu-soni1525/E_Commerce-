const { responseData } = require('../../helpers/responseData')
const Banner = require('../../models/banner.model')
const { handleListRequest } = require("../../helpers/helper");

const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || "";

module.exports = {
  listBanner: async (req, res) => {
    try {
      req.query.sortKey = 'sequence'
      req.query.sortType = 'asc'

      const pipeline = await handleListRequest(req.query)

      const banners = await Banner.aggregate([
        {
          $addFields: {
            file: {
              $cond: [
                { $eq: ['$file', ''] },
                '',
                { $concat: [MEDIA_BASE, '$file'] }
              ]
            } 
          }
        },
        ...pipeline
      ])

      const response =
        banners.length > 0 ? banners[0] : constant.staticResponseForEmptyResult

      return res.json(responseData('GET_LIST', response, req, true))
    } catch (error) {
      console.log('listBanner error:', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
