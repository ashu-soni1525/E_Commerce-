const mongoose = require('mongoose')
const Attribute = require('../../models/attribute.model')
const Product = require('../../models/product.model')
const Variant = require('../../models/variant.model')
const { isEmpty } = require('lodash')
const { responseData } = require('../../helpers/responseData')
const { handleListRequest, filterByStatus } = require('../../helpers/helper')

const normalize = (str) => str?.toString().trim().toLowerCase() || null

module.exports = {
  createAttribute: async (req, res) => {
    try {
      let {
        name,
        type,
        inputType,
        values,
        validation,
        scope,
        categories,
        status
      } = req.body

      name = normalize(name)
      type = normalize(type)

      if (!name || !type) {
        return res.json(
          responseData('ATTRIBUTE_NAME_TYPE_REQUIRED', {}, req, false)
        )
      }

      // if (inputType === 'select' || inputType === 'multi-select') {
      //   delete validation.min
      //   delete validation.max
      //   delete validation.minLength
      //   delete validation.maxLength
      // }

      // ----------------------------
      // INPUT TYPE BASED VALIDATION
      // ----------------------------
      switch (inputType) {
        case 'select':
        case 'multi-select':
          if (!values || !Array.isArray(values) || values.length === 0) {
            return res.json(
              responseData('ATTRIBUTE_VALUES_REQUIRED', {}, req, false)
            )
          }
          validation.min = null
          validation.max = null
          validation.minLength = null
          validation.maxLength = null
          break

        case 'number':
          values = []
          validation.minLength = null
          validation.maxLength = null
          if (
            validation.min != null &&
            validation.max != null &&
            validation.min > validation.max
          ) {
            return res.json(
              responseData('MIN_CANNOT_BE_GREATER_THAN_MAX', {}, req, false)
            )
          }
          break

        case 'text':
          values = []
          validation.min = null
          validation.max = null
          break

        case 'boolean':
          values = []
          validation = { required: validation.required || false }
          break

        case 'Dimension':
          values = []
          validation = {
            required: validation.required || false,
            dimensionFields: ['length', 'width', 'height'],
            allowedUnits: ['cm', 'inch']
          }
          break
      }

      if (['select', 'multi-select'].includes(inputType)) {
        if (!values || !Array.isArray(values) || values.length === 0) {
          return res.json(
            responseData('ATTRIBUTE_VALUES_REQUIRED', {}, req, false)
          )
        }
      }

      try {
        if (typeof values === 'string') values = JSON.parse(values)
        if (typeof validation === 'string') validation = JSON.parse(validation)
        if (typeof categories === 'string') categories = JSON.parse(categories)
      } catch (err) {
        return res.json(
          responseData('INVALID_JSON_FORMAT', { err: err.message }, req, false)
        )
      }

      if (inputType === 'number') {
        if (validation && validation.min !== null && validation.max !== null) {
          if (validation.min > validation.max) {
            return error('MIN_CANNOT_BE_GREATER_THAN_MAX')
          }
        }
      }

      if (Array.isArray(values)) {
        values = values.map((v) => ({
          value: normalize(v.value || v),
          label: v.label || v.value || v,
          meta: v.meta || {}
        }))
      }

      const exists = await Attribute.findOne({ name, type, scope })

      if (exists && !exists.deletedAt) {
        return res.json(
          responseData('ATTRIBUTE_ALREADY_EXISTS', {}, req, false)
        )
      }

      if (exists && exists.deletedAt) {
        const restored = await Attribute.findByIdAndUpdate(
          exists._id,
          {
            values,
            inputType,
            validation,
            scope,
            categories,
            status: status || 'active',
            deletedAt: null,
            deletedBy: null
          },
          { new: true }
        )
        return res.json(responseData('ATTRIBUTE_RESTORED', restored, req, true))
      }

      const payload = {
        name,
        type,
        inputType: inputType || 'select',
        values: values || [],
        validation: validation || {},
        scope: scope || 'global',
        categories: categories || [],
        status: status || 'active'
      }

      const created = await Attribute.create(payload)

      return res.json(responseData('ATTRIBUTE_CREATED', created, req, true))
    } catch (error) {
      console.log('Error createAttribute =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  updateAttribute: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ATTRIBUTE_ID', {}, req, false))
      }

      const attribute = await Attribute.findById(id)

      if (!attribute || attribute.deletedAt) {
        return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))
      }

      let {
        name,
        type,
        inputType,
        values,
        validation,
        categories,
        scope,
        status
      } = req.body

      if (name) name = normalize(name)
      if (type) type = normalize(type)

      try {
        if (typeof values === 'string') values = JSON.parse(values)
        if (typeof validation === 'string') validation = JSON.parse(validation)
        if (typeof categories === 'string') categories = JSON.parse(categories)
      } catch (err) {
        return res.json(
          responseData('INVALID_JSON_FORMAT', { err: err.message }, req, false)
        )
      }

      // if (inputType === 'select' || inputType === 'multi-select') {
      //   delete validation.min
      //   delete validation.max
      //   delete validation.minLength
      //   delete validation.maxLength
      // }

      // ----------------------------
      // INPUT TYPE BASED VALIDATION
      // ----------------------------
      if (inputType) {
        switch (inputType) {
          case 'select':
          case 'multi-select':
            if (values && (!Array.isArray(values) || values.length === 0)) {
              return res.json(
                responseData('ATTRIBUTE_VALUES_REQUIRED', {}, req, false)
              )
            }
            validation.min = null
            validation.max = null
            validation.minLength = null
            validation.maxLength = null
            break

          case 'number':
            values = []
            validation.minLength = null
            validation.maxLength = null
            if (
              validation.min != null &&
              validation.max != null &&
              validation.min > validation.max
            ) {
              return res.json(
                responseData('MIN_CANNOT_BE_GREATER_THAN_MAX', {}, req, false)
              )
            }
            break

          case 'text':
            values = []
            validation.min = null
            validation.max = null
            break

          case 'boolean':
            values = []
            validation = { required: validation.required || false }
            break

          case 'Dimension':
            values = []
            validation = {
              required: validation.required || false,
              dimensionFields: ['length', 'width', 'height'],
              allowedUnits: ['cm', 'inch']
            }
            break
        }
      }

      if (inputType && ['select', 'multi-select'].includes(inputType)) {
        if (values && (!Array.isArray(values) || values.length === 0)) {
          return res.json(
            responseData('ATTRIBUTE_VALUES_REQUIRED', {}, req, false)
          )
        }
      }

      if (values) {
        values = values.map((v) => ({
          value: normalize(v.value || v),
          label: v.label || v.value || v,
          meta: v.meta || {}
        }))
      }

      if (name || type || scope) {
        const duplicate = await Attribute.findOne({
          _id: { $ne: id },
          name: name || attribute.name,
          type: type || attribute.type,
          scope: scope || attribute.scope
        })

        if (duplicate) {
          return res.json(
            responseData('ATTRIBUTE_ALREADY_EXISTS', {}, req, false)
          )
        }
      }

      const updateObj = {}
      if (name) updateObj.name = name
      if (type) updateObj.type = type
      if (inputType) updateObj.inputType = inputType
      if (validation) updateObj.validation = validation
      if (values) updateObj.values = values
      if (scope) updateObj.scope = scope
      if (categories) updateObj.categories = categories
      if (status) updateObj.status = status

      const updated = await Attribute.findByIdAndUpdate(id, updateObj, {
        new: true
      })

      return res.json(responseData('ATTRIBUTE_UPDATED', updated, req, true))
    } catch (error) {
      console.log('Error updateAttribute =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteAttribute: async (req, res) => {
    try {
      const { id } = req.params
      const adminId = req.user?._id

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ATTRIBUTE_ID', {}, req, false))
      }

      const attribute = await Attribute.findById(id)

      if (!attribute) {
        return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))
      }

      // Check attribute usage in products
      const usedInProduct = await Product.findOne({
        'attributes.attributeId': id,
        deletedAt: null
      })

      const usedInVariant = await Variant.findOne({
        'attributes.attributeId': id,
        deletedAt: null
      })

      if (usedInProduct || usedInVariant) {
        return res.json(
          responseData('ATTRIBUTE_IN_USE_CANNOT_DELETE', {}, req, false)
        )
      }

      await Attribute.findByIdAndUpdate(id, {
        deletedAt: new Date(),
        deletedBy: adminId,
        status: 'inactive'
      })

      return res.json(responseData('ATTRIBUTE_DELETED', {}, req, true))
    } catch (error) {
      console.log('Error deleteAttribute =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  attributeList: async (req, res) => {
    try {
      const { page, pageSize, keyword, status, type, scope } = req.query

      const whereStmt = { deletedAt: null }

      if (keyword) {
        const key = keyword.trim()
        whereStmt.$or = [
          { name: { $regex: key, $options: 'i' } },
          { type: { $regex: key, $options: 'i' } },
          { 'values.value': { $regex: key, $options: 'i' } }
        ]
      }

      if (type) whereStmt.type = normalize(type)
      if (scope) whereStmt.scope = scope

      filterByStatus(whereStmt, status)

      const pipeline = await handleListRequest({
        page,
        pageSize,
        keyword,
        status,
        sortKey: 'createdAt',
        sortType: 'desc'
      })

      pipeline[0].$match = { ...pipeline[0].$match, ...whereStmt }

      const result = await Attribute.aggregate(pipeline)

      return res.json(
        responseData(
          'ATTRIBUTE_LIST',
          result[0] || { docs: [], totalDocs: 0, page: 1, limit: 10 },
          req,
          true
        )
      )
    } catch (error) {
      console.log('Error attributeList =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  attributeDetails: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ATTRIBUTE_ID', {}, req, false))
      }

      const attribute = await Attribute.findById(id)

      if (!attribute || attribute.deletedAt) {
        return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))
      }

      return res.json(responseData('ATTRIBUTE_DETAILS', attribute, req, true))
    } catch (error) {
      console.log('Error attributeDetails =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  changeStatus: async (req, res) => {
    try {
      const { id } = req.params
      const { status } = req.body

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_ATTRIBUTE_ID', {}, req, false))
      }

      if (!['active', 'inactive'].includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      const attribute = await Attribute.findById(id)

      if (!attribute || attribute.deletedAt) {
        return res.json(responseData('ATTRIBUTE_NOT_FOUND', {}, req, false))
      }

      const updated = await Attribute.findByIdAndUpdate(
        id,
        { status },
        { new: true }
      )

      return res.json(
        responseData('ATTRIBUTE_STATUS_CHANGED', updated, req, true)
      )
    } catch (error) {
      console.log('Error changeStatus =>', error)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
