const mongoose = require('mongoose')
const Banner = require('../../models/banner.model')

const { isEmpty } = require('lodash')
const { responseData } = require('../../helpers/responseData')
const { handleListRequest } = require('../../helpers/helper')
const constant = require('../../helpers/constant')

// const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || "";

module.exports = {
  listBanner: async (req, res) => {
    try {
      req.query.sortKey = 'sequence'
      req.query.sortType = 'asc'

      const pipeline = await handleListRequest(req.query)

      const banners = await Banner.aggregate([
        {
          $addFields: {
            // file: {
            //   $cond: [
            //     { $eq: ["$file", ""] },
            //     "",
            //     { $concat: [MEDIA_BASE, "$file"] }
            //   ]
            // }
            file: {
              $cond: [
                { $or: [{ $eq: ['$file', ''] }, { $eq: ['$file', null] }] },
                '',
                '$file'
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
  },

  addBanner: async (req, res) => {
    try {
      let { title } = req.body
      let file = req.file ? req.file.path : null

      const exists = await Banner.findOne({
        title: { $regex: new RegExp(`^${title}$`, 'i') }
      })

      if (!isEmpty(exists)) {
        return res.json(responseData('BANNER_ALREADY_EXIST', {}, req, false))
      }

      let created = await Banner.create({
        title,
        file,
        status: 'active',
        sequence: 0
      })

      return res.json(responseData('BANNER_ADDED', created, req, true))
    } catch (err) {
      console.log('addBanner error:', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  updateBanner: async (req, res) => {
    try {
      const { id } = req.params
      const banner = await Banner.findById(id)

      if (!banner) {
        return res.json(responseData('ID_UNAVAILABLE', {}, req, false))
      }

      let { title } = req.body
      let newFile = req.file ? req.file.path : null

      const dup = await Banner.findOne({
        _id: { $ne: id },
        title: { $regex: new RegExp(`^${title}$`, 'i') }
      })

      if (dup) {
        return res.json(responseData('BANNER_ALREADY_EXIST', {}, req, false))
      }

      const updateObj = { title }

      if (newFile) {
        updateObj.file = newFile
      }

      await Banner.updateOne({ _id: id }, { $set: updateObj })

      return res.json(responseData('BANNER_UPDATED', {}, req, true))
    } catch (err) {
      console.log('updateBanner error:', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  statusChange: async (req, res) => {
    try {
      const { status } = req.body

      const result = await Banner.updateOne(
        { _id: req.params.id },
        { $set: { status } }
      )

      if (result.modifiedCount > 0)
        return res.json(responseData('BANNER_UPDATED', {}, req, true))

      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    } catch (error) {
      console.log('statusChange error:', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },

  reOrderBanner: async (req, res) => {
    try {
      const { sequence } = req.body

      if (!Array.isArray(sequence) || sequence.length === 0) {
        return res.json(responseData('INVALID_SEQUENCE', {}, req, false))
      }

      const ops = sequence.map((bannerObj) => ({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(bannerObj._id) },
          update: { $set: { sequence: bannerObj.sequence } }
        }
      }))

      await Banner.bulkWrite(ops)

      return res.json(responseData('BANNER_SEQUENCE_UPDATED', {}, req, true))
    } catch (err) {
      console.log('reOrderBanner error:', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteBanner: async (req, res) => {
    try {
      const { id } = req.params

      const banner = await Banner.findById(id)
      if (!banner) {
        return res.json(responseData('ID_UNAVAILABLE', {}, req, false))
      }

      // Delete document completely (for banners OK)
      await Banner.deleteOne({ _id: id })

      // TODO: optional delete file from AWS or local

      return res.json(responseData('BANNER_DELETED', {}, req, true))
    } catch (err) {
      console.log('deleteBanner error:', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
