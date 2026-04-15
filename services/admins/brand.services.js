const mongoose = require('mongoose')
const Brand = require('../../models/brand.model')
const { isEmpty } = require('lodash')
const helper = require('../../helpers/helper')
const { responseData } = require('../../helpers/responseData')

const {
  createObjectFromParameter,
  handleListRequest,
  filterByKeyword,
  filterByStatus
} = require('../../helpers/helper')

const generateUniqueSlug = async (name) => {
  const baseSlug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-')

  let slug = baseSlug
  let exists = await Brand.findOne({ slug })

  while (!isEmpty(exists)) {
    const token = helper.generateSevenRandomNumber()
    slug = `${baseSlug}-${token}`.substring(0, 200)
    exists = await Brand.findOne({ slug })
  }

  return slug
}

// const MEDIA_BASE =
//   process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

const addImageStage = {
  $addFields: {
    // image: {
    //   $cond: [
    //     { $or: [{ $eq: ['$image', ''] }, { $eq: ['$image', null] }] },
    //     '',
    //     { $concat: [MEDIA_BASE, '$image'] }
    //   ]
    // }
    image: {
      $cond: [
        { $or: [{ $eq: ['$image', ''] }, { $eq: ['$image', null] }] },
        '',
        '$image'
      ]
    }
  }
}

module.exports = {
  createBrand: async (req, res) => {
    try {
      let { name, status } = req.body
      const file = req.file ? req.file.path : null

      if (!name || !name.trim()) {
        return res.json(responseData('BRAND_NAME_REQUIRED', {}, req, false))
      }
      name = name.trim()

      // Check duplicate brand name
      const existing = await Brand.findOne({
        name: { $regex: `^${name}$`, $options: 'i' }
      })
      if (existing && !existing.deletedAt) {
        return res.json(responseData('BRAND_ALREADY_EXISTS', {}, req, false))
      }

      if (existing && existing.deletedAt) {
        const restored = await Brand.findByIdAndUpdate(
          existing._id,
          {
            image: file || existing.image,
            status: status || 'active',
            deletedAt: null,
            deletedBy: null
          },
          { new: true }
        )

        return res.json(responseData('BRAND_RESTORED', restored, req, true))
      }

      const slug = await generateUniqueSlug(name)

      const payload = {
        name,
        slug,
        image: file || null,
        status: status || 'active'
      }

      const created = await Brand.create(payload)

      return res.json(responseData('BRAND_CREATED', created, req, true))
    } catch (error) {
      console.log('Error createBrand =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  updateBrand: async (req, res) => {
    try {
      const { id } = req.params
      const file = req.file ? req.file.path : null

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_BRAND_ID', {}, req, false))
      }

      const brand = await Brand.findById(id)
      if (isEmpty(brand)) {
        return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))
      }

      if (brand.deletedAt) {
        return res.json(responseData('BRAND_ALREADY_DELETED', {}, req, false))
      }

      const fields = ['name', 'status']
      const updateObj = createObjectFromParameter(req, fields)

      if (file) {
        updateObj.image = file
      }

      if (updateObj.name) {
        updateObj.name = updateObj.name.trim()

        const existing = await Brand.findOne({
          _id: { $ne: id },
          name: { $regex: `^${updateObj.name}$`, $options: 'i' }
        })

        if (!isEmpty(existing)) {
          return res.json(responseData('BRAND_NAME_EXISTS', {}, req, false))
        }

        updateObj.slug = await generateUniqueSlug(updateObj.name)
      }

      const updated = await Brand.findByIdAndUpdate(id, updateObj, {
        new: true
      })

      return res.json(responseData('BRAND_UPDATED', updated, req, true))
    } catch (error) {
      console.log('Error updateBrand =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteBrand: async (req, res) => {
    try {
      const { id } = req.params
      const adminId = req.user?._id

      if (!adminId) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_BRAND_ID', {}, req, false))
      }

      const brand = await Brand.findById(id)
      if (isEmpty(brand)) {
        return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))
      }

      if (brand.deletedAt) {
        return res.json(responseData('BRAND_ALREADY_DELETED', {}, req, false))
      }

      await Brand.findByIdAndUpdate(id, {
        status: 'inactive',
        deletedBy: adminId,
        deletedAt: new Date()
      })

      return res.json(responseData('BRAND_DELETED', {}, req, true))
    } catch (error) {
      console.log('Error deleteBrand =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  brandList: async (req, res) => {
    try {
      const { page, pageSize, keyword, status } = req.query

      const whereStmt = { deletedAt: null }

      if (keyword) {
        whereStmt.$or = [
          { name: { $regex: keyword.trim(), $options: 'i' } },
          { slug: { $regex: keyword.trim(), $options: 'i' } }
        ]
      }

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

      // 🔥 HANDLE $facet PROPERLY
      const facetStage = pipeline.find((stage) => stage.$facet)

      if (facetStage?.$facet?.docs) {
        // 🔍 find last $project inside docs
        const docsPipeline = facetStage.$facet.docs

        const lastProjectIndex = [...docsPipeline]
          .map((stage, i) => (stage.$project ? i : -1))
          .filter((i) => i !== -1)
          .pop()

        if (lastProjectIndex !== undefined) {
          docsPipeline.splice(lastProjectIndex, 0, addImageStage)
        } else {
          docsPipeline.push(addImageStage)
        }
      }

      const result = await Brand.aggregate(pipeline)

      // result[0].docs = result[0].docs.map((doc) => ({
      //   ...doc,
      //   image: doc.image ? `${MEDIA_BASE}${doc.image}` : ''
      // }))

      result[0].docs = result[0].docs.map((doc) => ({
        ...doc,
        image: doc.image || ''
      }))

      return res.json(responseData('BRAND_LIST', result[0], req, true))
    } catch (error) {
      console.log('Error brandList =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  brandDetails: async (req, res) => {
    try {
      const { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_BRAND_ID', {}, req, false))
      }

      const brand = await Brand.findById(id)

      if (isEmpty(brand)) {
        return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))
      }

      if (brand.deletedAt) {
        return res.json(responseData('BRAND_ALREADY_DELETED', {}, req, false))
      }

      if (!brand.image || brand.image === '') {
        brand.image = ''
      } else {
        // brand.image = process.env.IMAGE_PATH + brand.image
        brand.image = brand.image || ''
      }

      return res.json(responseData('BRAND_DETAILS', brand, req, true))
    } catch (error) {
      console.log('Error brandDetails =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
