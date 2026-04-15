const mongoose = require('mongoose')
const Product = require('../../models/product.model')
const Category = require('../../models/category.model')
const Brand = require('../../models/brand.model')
const { isEmpty } = require('lodash')
const helper = require('../../helpers/helper')

const {
  responseData,
  createObjectFromParameter,
  handleListRequest,
  filterByStatus
} = helper

/**
 * Generate SEO-friendly unique slug
 */
const generateUniqueSlug = async (name) => {
  const baseSlug = name
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-]+/g, '-')
    .replace(/\-+/g, '-')
    .replace(/^\-|\-$/g, '')

  let slug = baseSlug
  let exists = await Product.findOne({ slug })
  while (!isEmpty(exists)) {
    const token = helper.generateSevenRandomNumber()
    slug = `${baseSlug}-${token}`.slice(0, 200)
    exists = await Product.findOne({ slug })
  }
  return slug
}

/**
 * Attach full IMAGE_PATH to images array and set thumbnail
 * Input: doc object with images: [filename...]
 * Output: same doc with images: [fullUrl...] and thumbnail: fullUrl or ""
 */
const attachImagePathsToDoc = (doc) => {
  const IMAGE_PATH = process.env.IMAGE_PATH || ''
  const images = Array.isArray(doc.images) ? doc.images : []
  const fullImages = images.map(img => (img ? IMAGE_PATH + img : ''))
  return {
    ...doc,
    images: fullImages,
    thumbnail: fullImages.length ? fullImages[0] : ''
  }
}

module.exports = {

  /* -------------------------------------------
     Create Product (admin)
     - files: req.files -> array of uploaded filenames
     - attributes/variants: supported later (variantIds)
  ---------------------------------------------*/
  createProduct: async (req, res) => {
    try {
      // Required fields validated by validation middleware
      let { name, description, categoryId, brandId, price, discount } = req.body

      if (!name || !name.toString().trim()) {
        return res.json(responseData('PRODUCT_NAME_REQUIRED', {}, req, false))
      }
      name = name.toString().trim()

      // Validate category
      if (!mongoose.Types.ObjectId.isValid(categoryId)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }
      const category = await Category.findById(categoryId)
      if (isEmpty(category)) {
        return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))
      }

      // Validate brand if provided
      if (brandId) {
        if (!mongoose.Types.ObjectId.isValid(brandId)) {
          return res.json(responseData('INVALID_BRAND_ID', {}, req, false))
        }
        const brand = await Brand.findById(brandId)
        if (isEmpty(brand)) {
          return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))
        }
      }

      // Validate numeric fields
      price = Number(price)
      if (isNaN(price) || price < 0) {
        return res.json(responseData('INVALID_PRICE', {}, req, false))
      }
      discount = discount ? Number(discount) : 0
      if (isNaN(discount) || discount < 0) discount = 0

      // Files handling (multer)
      const files = req.files || []
      const images = files.map(f => f.path)

      // Prevent duplicate product name under same category
      const existing = await Product.findOne({
        name: { $regex: `^${name}$`, $options: 'i' },
        categoryId
      })
      if (!isEmpty(existing)) {
        return res.json(responseData('PRODUCT_ALREADY_EXISTS', {}, req, false))
      }

      const slug = await generateUniqueSlug(name)
      const finalPrice = +(price - (price * (discount / 100)))

      const payload = {
        name,
        slug,
        description: description || '',
        categoryId,
        brandId: brandId || null,
        price,
        discount,
        finalPrice,
        images,
        // leave variants / variantIds empty for now; will be linked with variants module
        variants: []
      }

      const created = await Product.create(payload)

      // add IMAGE_PATH to created before sending response
      const createdObj = created.toObject()
      const createdWithImages = attachImagePathsToDoc(createdObj)

      return res.json(responseData('PRODUCT_CREATED', createdWithImages, req, true))
    } catch (error) {
      console.log('Error createProduct =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* -------------------------------------------
     Update Product
     - allow updating images: when files present, replace/append (we choose replace)
     - keep variants untouched (handled later)
  ---------------------------------------------*/
  updateProduct: async (req, res) => {
    try {
      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      const product = await Product.findById(id)
      if (isEmpty(product)) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      // Build update object from allowed fields
      const fields = ['name', 'description', 'categoryId', 'brandId', 'price', 'discount', 'status']
      const updateObj = createObjectFromParameter(req, fields)

      // Handle uploaded files: replace images if provided
      const files = req.files || []
      if (files.length) {
        updateObj.images = files.map(f => f.path)
      }

      // If name changed -> check duplicate and update slug
      if (updateObj.name) {
        updateObj.name = updateObj.name.toString().trim()
        const duplicate = await Product.findOne({
          _id: { $ne: id },
          name: { $regex: `^${updateObj.name}$`, $options: 'i' },
          categoryId: updateObj.categoryId || product.categoryId
        })
        if (!isEmpty(duplicate)) {
          return res.json(responseData('PRODUCT_NAME_EXISTS', {}, req, false))
        }
        updateObj.slug = await generateUniqueSlug(updateObj.name)
      }

      // If categoryId changed, validate
      if (updateObj.categoryId) {
        if (!mongoose.Types.ObjectId.isValid(updateObj.categoryId)) {
          return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
        }
        const cat = await Category.findById(updateObj.categoryId)
        if (isEmpty(cat)) {
          return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))
        }
      }

      // If brandId changed, validate
      if (updateObj.brandId) {
        if (!mongoose.Types.ObjectId.isValid(updateObj.brandId)) {
          return res.json(responseData('INVALID_BRAND_ID', {}, req, false))
        }
        const br = await Brand.findById(updateObj.brandId)
        if (isEmpty(br)) {
          return res.json(responseData('BRAND_NOT_FOUND', {}, req, false))
        }
      }

      // Recalculate finalPrice if price or discount changed
      if (updateObj.price !== undefined || updateObj.discount !== undefined) {
        const newPrice = updateObj.price !== undefined ? Number(updateObj.price) : product.price
        const newDiscount = updateObj.discount !== undefined ? Number(updateObj.discount) : product.discount
        if (isNaN(newPrice) || newPrice < 0) {
          return res.json(responseData('INVALID_PRICE', {}, req, false))
        }
        if (isNaN(newDiscount) || newDiscount < 0) {
          updateObj.discount = 0
        }
        updateObj.finalPrice = +(newPrice - (newPrice * ( (updateObj.discount !== undefined ? updateObj.discount : product.discount) / 100 )))
      }

      const updated = await Product.findByIdAndUpdate(id, updateObj, { new: true })

      const updatedObj = updated.toObject()
      const updatedWithImages = attachImagePathsToDoc(updatedObj)

      return res.json(responseData('PRODUCT_UPDATED', updatedWithImages, req, true))
    } catch (error) {
      console.log('Error updateProduct =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* -------------------------------------------
     Delete Product - soft delete (status inactive)
  ---------------------------------------------*/
  deleteProduct: async (req, res) => {
    try {
      const { id } = req.params
      const adminId = req.user?._id
      if (!adminId) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      const product = await Product.findById(id)
      if (isEmpty(product)) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      // Soft delete
      await Product.findByIdAndUpdate(id, {
        status: 'inactive',
        deletedBy: adminId,
        deletedAt: new Date()
      })

      return res.json(responseData('PRODUCT_DELETED', {}, req, true))
    } catch (error) {
      console.log('Error deleteProduct =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* -------------------------------------------
     Product List (paginated) - adds full IMAGE_PATH to images
  ---------------------------------------------*/
  productList: async (req, res) => {
    try {
      const { page, pageSize, keyword, status, categoryId, brandId } = req.query

      const whereStmt = {}
      if (keyword) {
        whereStmt.$or = [
          { name: { $regex: keyword.trim(), $options: 'i' } },
          { slug: { $regex: keyword.trim(), $options: 'i' } },
          { description: { $regex: keyword.trim(), $options: 'i' } }
        ]
      }
      // optional filters
      if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) whereStmt.categoryId = mongoose.Types.ObjectId(categoryId)
      if (brandId && mongoose.Types.ObjectId.isValid(brandId)) whereStmt.brandId = mongoose.Types.ObjectId(brandId)

      filterByStatus(whereStmt, status)

      const pipeline = await handleListRequest({
        page,
        pageSize,
        keyword,
        status,
        sortKey: 'createdAt',
        sortType: 'desc'
      })

      // merge match
      const match = pipeline[0].$match || {}
      pipeline[0].$match = { ...match, ...whereStmt }

      // add image path to docs array using $addFields + $map
      const addImageStage = {
        $addFields: {
          docs: {
            $map: {
              input: "$docs",
              as: "doc",
              in: {
                $mergeObjects: [
                  "$$doc",
                  {
                    images: {
                      $cond: [
                        { $or: [{ $eq: ["$$doc.images", []] }, { $eq: ["$$doc.images", null] }] },
                        [],
                        {
                          $map: {
                            input: "$$doc.images",
                            as: "img",
                            in: {
                              $cond: [
                                { $or: [{ $eq: ["$$img", null] }, { $eq: ["$$img", ""] }] },
                                "",
                                { $concat: [process.env.IMAGE_PATH, "$$img"] }
                              ]
                            }
                          }
                        }
                      ]
                    },
                    thumbnail: {
                      $let: {
                        vars: {
                          imgs: "$$doc.images"
                        },
                        in: {
                          $cond: [
                            { $or: [{ $eq: ["$$$imgs", null] }, { $eq: ["$$imgs", []] }] },
                            "",
                            { $concat: [process.env.IMAGE_PATH, { $arrayElemAt: ["$$imgs", 0] }] }
                          ]
                        }
                      }
                    }
                  }
                ]
              }
            }
          }
        }
      }

      // push stage at end
      pipeline.push(addImageStage)

      const result = await Product.aggregate(pipeline)

      // ensure response shape if empty
      const finalRes = result[0] || { docs: [], totalDocs: 0, page: 1, limit: 10 }

      return res.json(responseData('PRODUCT_LIST', finalRes, req, true))
    } catch (error) {
      console.log('Error productList =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* -------------------------------------------
     Product Details (with full image urls)
  ---------------------------------------------*/
  productDetails: async (req, res) => {
    try {
      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      let product = await Product.findById(id).lean()
      if (isEmpty(product)) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      // attach images path
      product = attachImagePathsToDoc(product)

      // Optionally populate category/brand name for convenience (lightweight)
      const cat = await Category.findById(product.categoryId).select('name').lean()
      if (cat && cat.name) product.category = { _id: cat._id, name: cat.name }

      if (product.brandId) {
        const br = await Brand.findById(product.brandId).select('name').lean()
        if (br && br.name) product.brand = { _id: br._id, name: br.name }
      }

      return res.json(responseData('PRODUCT_DETAILS', product, req, true))
    } catch (error) {
      console.log('Error productDetails =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  /* -------------------------------------------
     Change Product Status
  ---------------------------------------------*/
  changeStatus: async (req, res) => {
    try {
      const { id } = req.params
      const { status } = req.body

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }
      if (!['active', 'inactive'].includes(status)) {
        return res.json(responseData('INVALID_STATUS', {}, req, false))
      }

      const product = await Product.findById(id)
      if (isEmpty(product)) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      const updated = await Product.findByIdAndUpdate(id, { status }, { new: true })
      const obj = attachImagePathsToDoc(updated.toObject())

      return res.json(responseData('PRODUCT_STATUS_CHANGED', obj, req, true))
    } catch (error) {
      console.log('Error changeStatus =>', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }

}
