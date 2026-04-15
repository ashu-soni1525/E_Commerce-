// services/user/address.services.js

const { isEmpty } = require('lodash')
const { responseData } = require('../../helpers/responseData')
const SavedAddress = require('../../models/address.model')
const { handleEditFieldFunction } = require('../../helpers/helper')
const mongoose = require('mongoose')

module.exports = {
  list: async (req, res) => {
    console.log('Fetching address list for user:', req.user)
    try {
      const addressList = await SavedAddress.find({
        userId: req.user._id
      }).lean()

      return res.json(responseData('GET_LIST', addressList, req, true))
    } catch (error) {
      console.log('error=====', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },

  address: async (req, res) => {
    try {
      const {
        fullName,
        phone,
        email,
        line1,
        line2,
        landmark,
        city,
        state,
        country,
        postalCode,
        longitude,
        latitude,

        // previous fields
        floor,
        howToReach,
        area,
        addressType,
        defaultAddress
      } = req.body

      // Required validation
      if (!fullName || !phone || !line1 || !city || !state || !postalCode) {
        return res.json(
          responseData('ADDRESS_REQUIRED_FIELDS_MISSING', {}, req, false)
        )
      }

      const addressData = {
        userId: req.user._id,

        // ✨ NEW enterprise fields
        fullName,
        phone,
        email: email || '',
        line1,
        line2: line2 || '',
        landmark: landmark || '',
        city,
        state,
        country: country || 'India',
        postalCode,

        // Old fields (kept for compatibility)
        howToReach: howToReach || '',
        floor: floor || '',
        area: area || '',
        addressType: addressType || 'home',

        defaultAddress: defaultAddress === 'true' || defaultAddress === true
      }
      console.log('addressData', addressData)

      // Geo location
      if (longitude && latitude) {
        addressData.location = {
          type: 'Point',
          coordinates: [longitude, latitude]
        }
      }

      // If default address → unset previous ones
      if (addressData.defaultAddress) {
        await SavedAddress.updateMany(
          { userId: req.user._id },
          { $set: { defaultAddress: false } }
        )
      }

      // 🔒 LIMIT CHECK HERE
      const addressCount = await SavedAddress.countDocuments({
        userId: req.user._id
      })

      if (addressCount >= 4) {
        return res.json(responseData('MAX_4_ADDRESS_ALLOWED', {}, req, false))
      }

      const resp = await SavedAddress.create(addressData)

      return res.json(responseData('ADDRESS_ADD_SUCCESS', resp, req, true))
    } catch (error) {
      console.log('error=====', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },

  updateAddress: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ADDRESS_ID', {}, req, false))
      }

      const existing = await SavedAddress.findOne({
        _id: id,
        userId: req.user._id
      })

      if (isEmpty(existing)) {
        return res.json(responseData('ADDRESS_NOT_FOUND', {}, req, false))
      }

      const {
        fullName,
        phone,
        email,
        line1,
        line2,
        landmark,
        city,
        state,
        country,
        postalCode,

        longitude,
        latitude,

        // old fields
        howToReach,
        floor,
        area,
        addressType,
        defaultAddress
      } = req.body

      const updateDetails = {}

      // NEW enterprise fields
      handleEditFieldFunction(updateDetails, 'fullName', fullName)
      handleEditFieldFunction(updateDetails, 'phone', phone)
      handleEditFieldFunction(updateDetails, 'email', email)

      handleEditFieldFunction(updateDetails, 'line1', line1)
      handleEditFieldFunction(updateDetails, 'line2', line2)
      handleEditFieldFunction(updateDetails, 'landmark', landmark)

      handleEditFieldFunction(updateDetails, 'city', city)
      handleEditFieldFunction(updateDetails, 'state', state)
      handleEditFieldFunction(updateDetails, 'country', country)
      handleEditFieldFunction(updateDetails, 'postalCode', postalCode)

      // Old fields
      handleEditFieldFunction(updateDetails, 'howToReach', howToReach)
      handleEditFieldFunction(updateDetails, 'floor', floor)
      handleEditFieldFunction(updateDetails, 'area', area)
      handleEditFieldFunction(updateDetails, 'addressType', addressType)

      if (longitude && latitude) {
        updateDetails.location = {
          type: 'Point',
          coordinates: [longitude, latitude]
        }
      }

      // Handle default address update
      if (defaultAddress === true || defaultAddress === 'true') {
        await SavedAddress.updateMany(
          { userId: req.user._id },
          { $set: { defaultAddress: false } }
        )
        updateDetails.defaultAddress = true
      }

      await SavedAddress.updateOne(
        { _id: id, userId: req.user._id },
        { $set: updateDetails }
      )

      return res.json(responseData('ADDRESS_UPDATE_SUCCESS', {}, req, true))
    } catch (err) {
      return res.json(responseData(err.message, {}, req, false))
    }
  },

  deleteAddress: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ADDRESS_ID', {}, req, false))
      }

      const address = await SavedAddress.findOne({
        _id: id,
        userId: req.user._id
      })

      if (isEmpty(address)) {
        return res.json(responseData('ADDRESS_NOT_FOUND', {}, req, false))
      }

      await SavedAddress.deleteOne({ _id: id })

      return res.json(responseData('ADDRESS_DELETED_SUCCESS', {}, req, true))
    } catch (err) {
      return res.json(responseData(err.message, {}, req, false))
    }
  },

  changeDefaultAddress: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ADDRESS_ID', {}, req, false))
      }

      const address = await SavedAddress.findOne({
        _id: id,
        userId: req.user._id
      })

      if (isEmpty(address)) {
        return res.json(responseData('ADDRESS_NOT_FOUND', {}, req, false))
      }

      // Remove default from all
      await SavedAddress.updateMany(
        { userId: req.user._id },
        { $set: { defaultAddress: false } }
      )

      // Set new default
      await SavedAddress.updateOne(
        { _id: id },
        { $set: { defaultAddress: true } }
      )

      return res.json(
        responseData('DEFAULT_ADDRESS_CHANGE_SUCCESS', {}, req, true)
      )
    } catch (err) {
      return res.json(responseData(err.message, {}, req, false))
    }
  }
}
