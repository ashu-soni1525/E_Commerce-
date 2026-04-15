const mongoose = require('mongoose')
const Category = require('../../models/category.model')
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
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-]+/g, '-')
    .replace(/\-+/g, '-')
    .replace(/^\-|\-$/g, '')

  let slug = baseSlug
  let exists = await Category.findOne({ slug })
  // append random token until unique
  while (!isEmpty(exists)) {
    const token = helper.generateSevenRandomNumber()
    slug = `${baseSlug}-${token}`.slice(0, 200)
    exists = await Category.findOne({ slug })
  }
  return slug
}

const getDescendantIds = async (rootId) => {
  const ids = []
  const queue = [rootId.toString()]

  while (queue.length) {
    const current = queue.shift()
    const children = await Category.find({ parentId: current })
      .select('_id')
      .lean()
    for (const c of children) {
      const cid = c._id.toString()
      ids.push(cid)
      queue.push(cid)
    }
  }
  return ids
}

const updateLevelsForSubtree = async (categoryId, newLevel) => {
  // get all descendants
  const descendants = await getDescendantIds(categoryId)
  // update root
  await Category.findByIdAndUpdate(categoryId, { level: newLevel })
  if (descendants.length === 0) return

  // BFS approach: compute level by walking from parent -> children
  const map = {}
  // fetch nodes for efficient updates
  const nodes = await Category.find({ _id: { $in: descendants } }).lean()
  nodes.forEach((n) => (map[n._id.toString()] = n))

  // we compute levels by walking: for each node, set level = parent's level + 1
  const queue = [...descendants] // order doesn't guarantee parent before child, so iterate until stable
  const updated = {}
  // We'll loop until no change (at most depth times)
  let iterations = 0
  while (queue.length && iterations < 1000) {
    iterations++
    const id = queue.shift()
    const node = map[id]
    if (!node) continue
    const parentId = node.parentId ? node.parentId.toString() : null
    if (!parentId) {
      // a descendant without parent? set relative to newLevel + ??? (should not happen)
      // leave as is
      continue
    }

    // if parent is root category being changed
    if (parentId === categoryId.toString()) {
      const lvl = newLevel + 1
      if (!updated[id]) {
        await Category.findByIdAndUpdate(id, { level: lvl })
        updated[id] = true
      }
    } else {
      // parent might be in map and updated already or not
      const parentNode = map[parentId]
      if (parentNode) {
        // determine parent's current level (prefer updated value from DB if we updated it)
        const parentUpdated = updated[parentId]
        let parentLevel = parentUpdated
          ? (await Category.findById(parentId).select('level').lean()).level
          : parentNode.level

        if (typeof parentLevel === 'number') {
          const lvl = parentLevel + 1
          if (!updated[id]) {
            await Category.findByIdAndUpdate(id, { level: lvl })
            updated[id] = true
          }
        } else {
          // parent level not known yet; push node back to queue to handle later
          queue.push(id)
        }
      } else {
        // parent may be outside subtree (shouldn't happen) - skip
      }
    }
  }
}

module.exports = {
  createCategory: async (req, res) => {
    try {
      let { name, parentId, status } = req.body
      if (!name || !name.toString().trim()) {
        return res.json(responseData('CATEGORY_NAME_REQUIRED', {}, req, false))
      }
      name = name.toString().trim()

      const file = req.file ? req.file.path : null
      const image = file || null

      let parent = null
      if (parentId) {
        if (!mongoose.Types.ObjectId.isValid(parentId)) {
          return res.json(responseData('INVALID_PARENT_ID', {}, req, false))
        }
        parent = await Category.findById(parentId)
        if (isEmpty(parent)) {
          return res.json(
            responseData('PARENT_CATEGORY_NOT_FOUND', {}, req, false)
          )
        }
      }

      const existing = await Category.findOne({
        name: { $regex: `^${name}$`, $options: 'i' },
        parentId: parentId ? parentId : null
      })

      if (existing && !existing.deletedAt) {
        return res.json(responseData('CATEGORY_ALREADY_EXISTS', {}, req, false))
      }
      if (existing && existing.deletedAt) {
        const restored = await Category.findByIdAndUpdate(
          existing._id,
          {
            image,
            status: status || 'active',
            deletedAt: null,
            deletedBy: null
          },
          { new: true }
        )

        return res.json(responseData('CATEGORY_RESTORED', restored, req, true))
      }

      const slug = await generateUniqueSlug(name)

      const level = parent ? parent.level + 1 : 0

      const payload = {
        name,
        parentId: parent ? parent._id : null,
        slug,
        image,
        status: status || 'active',
        level
      }

      const created = await Category.create(payload)
      return res.json(responseData('CATEGORY_CREATED', created, req, true))
    } catch (error) {
      console.log('Error createCategory => ', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  updateCategory: async (req, res) => {
    try {
      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }

      const category = await Category.findById(id)
      if (isEmpty(category)) {
        return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))
      }

      if (category.deletedAt) {
        return res.json(
          responseData('CATEGORY_ALREADY_DELETED', {}, req, false)
        )
      }

      const file = req.file ? req.file.path : null

      const fields = ['name', 'parentId', 'status']
      const updateObj = createObjectFromParameter(req, fields)

      if (file) updateObj.image = file

      if (updateObj.name) {
        updateObj.name = updateObj.name.toString().trim()
        // check duplicate name under intended parent (if parentId in updateObj else current parent)
        const intendedParent =
          updateObj.parentId !== undefined
            ? updateObj.parentId
            : category.parentId
        const duplicate = await Category.findOne({
          _id: { $ne: id },
          name: { $regex: `^${updateObj.name}$`, $options: 'i' },
          parentId: intendedParent ? intendedParent : null
        })
        if (!isEmpty(duplicate)) {
          return res.json(responseData('CATEGORY_NAME_EXISTS', {}, req, false))
        }
        updateObj.slug = await generateUniqueSlug(updateObj.name)
      }

      if (updateObj.parentId !== undefined) {
        const newParentId = updateObj.parentId

        if (newParentId && !mongoose.Types.ObjectId.isValid(newParentId)) {
          return res.json(responseData('INVALID_PARENT_ID', {}, req, false))
        }

        if (newParentId) {
          const newParent = await Category.findById(newParentId)
          if (isEmpty(newParent)) {
            return res.json(
              responseData('PARENT_CATEGORY_NOT_FOUND', {}, req, false)
            )
          }

          if (newParentId.toString() === id.toString()) {
            return res.json(responseData('INVALID_PARENT_ID', {}, req, false))
          }

          const descendants = await getDescendantIds(id)
          if (descendants.includes(newParentId.toString())) {
            return res.json(
              responseData('CANNOT_SET_DESCENDANT_AS_PARENT', {}, req, false)
            )
          }

          updateObj.level = newParent.level + 1
        } else {
          updateObj.parentId = null
          updateObj.level = 0
        }
      }

      const updated = await Category.findByIdAndUpdate(id, updateObj, {
        new: true
      })

      if (updateObj.parentId !== undefined || updateObj.level !== undefined) {
        const newRoot = await Category.findById(id)
        await updateLevelsForSubtree(id, newRoot.level)
      }

      return res.json(responseData('CATEGORY_UPDATED', updated, req, true))
    } catch (error) {
      console.log('Error updateCategory => ', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  deleteCategory: async (req, res) => {
    try {
      const { id } = req.params

      // User who is performing delete
      const adminId = req.user?._id

      if (!adminId) {
        return res.json(responseData('UNAUTHORIZED_ACTION', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }

      const category = await Category.findById(id)
      if (isEmpty(category)) {
        return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))
      }

      if (category.deletedAt) {
        return res.json(
          responseData('CATEGORY_ALREADY_DELETED', {}, req, false)
        )
      }

      const children = await Category.findOne({ parentId: id })
      if (!isEmpty(children)) {
        return res.json(
          responseData('CATEGORY_HAS_SUBCATEGORIES', {}, req, false)
        )
      }
      await Category.findByIdAndUpdate(id, {
        status: 'inactive',
        deletedBy: adminId,
        deletedAt: new Date()
      })

      return res.json(responseData('CATEGORY_DELETED', {}, req, true))
    } catch (error) {
      console.log('Error deleteCategory => ', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getAllCategories: async (req, res) => {
    try {
      const {
        page,
        pageSize,
        limit,
        keyword,
        status,
        category,
        startDate,
        endDate
      } = req.query

      const finalPageSize = pageSize || limit

      const whereStmt = {}

      /* KEYWORD FILTER */
      if (keyword) {
        whereStmt.$or = [{ name: { $regex: keyword.trim(), $options: 'i' } }]
      }

      /* STATUS FILTER */
      whereStmt.deletedAt = null
      filterByStatus(whereStmt, status)

      if (category) {
        whereStmt.categories = category
      }

      if (startDate || endDate) {
        whereStmt.createdAt = {}
        if (startDate) whereStmt.createdAt.$gte = new Date(startDate)
        if (endDate) whereStmt.createdAt.$lte = new Date(endDate)
      }

      const pipeline = await handleListRequest({
        page,
        pageSize: finalPageSize,
        keyword,
        status,
        sortKey: 'createdAt',
        sortType: 'desc'
      })

      const matchStage =
        pipeline[0] && pipeline[0].$match ? pipeline[0].$match : {}

      /* SAFE MERGE */
      const finalMatch = {
        $and: [matchStage, whereStmt]
      }

      const rebuilt = [{ $match: finalMatch }, ...pipeline.slice(1)]

      const addImageStage = {
        $addFields: {
          docs: {
            $map: {
              input: '$docs',
              as: 'cat',
              in: {
                $mergeObjects: [
                  '$$cat',
                  {
                    // image: {
                    //   $cond: [
                    //     {
                    //       $or: [
                    //         { $eq: ['$$cat.image', ''] },
                    //         { $eq: ['$$cat.image', null] }
                    //       ]
                    //     },
                    //     '',
                    //     {
                    //       $concat: [process.env.IMAGE_PATH, '$$cat.image']
                    //     }
                    //   ]
                    // }
                    image: {
                      $cond: [
                        {
                          $or: [
                            { $eq: ['$$cat.image', ''] },
                            { $eq: ['$$cat.image', null] }
                          ]
                        },
                        '',
                        '$$cat.image'
                      ]
                    }
                  }
                ]
              }
            }
          }
        }
      }

      rebuilt.push(addImageStage)

      const result = await Category.aggregate(rebuilt)

      return res.json(
        responseData(
          'CATEGORY_LIST',
          result[0] || {
            docs: [],
            totalDocs: 0,
            page: 1,
            limit: finalPageSize
          },
          req,
          true
        )
      )
    } catch (error) {
      console.log('Error getAllCategories => ', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getCategoryById: async (req, res) => {
    try {
      const { id } = req.params
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }
      const category = await Category.findById(id)
      if (isEmpty(category)) {
        return res.json(responseData('CATEGORY_NOT_FOUND', {}, req, false))
      }

      if (category.deletedAt) {
        return res.json(
          responseData('CATEGORY_ALREADY_DELETED', {}, req, false)
        )
      }

      if (!category.image || category.image === '') {
        category.image = ''
      } else {
        // category.image = process.env.IMAGE_PATH + category.image
        category.image = category.image || ''
      }

      return res.json(responseData('CATEGORY_DETAILS', category, req, true))
    } catch (error) {
      console.log('Error getCategoryById => ', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getCategoryTree: async (req, res) => {
    try {
      let categories = await Category.find({ deletedAt: null }).lean()

      if (!categories || categories.length === 0) {
        return res.json(responseData('CATEGORY_LIST_EMPTY', [], req, true))
      }

      categories = categories.map((cat) => {
        return {
          ...cat,
          // image:
          //   !cat.image || cat.image === ''
          //     ? ''
          //     : process.env.IMAGE_PATH + cat.image
          image: cat.image || ''
        }
      })

      const map = {}
      const roots = []

      categories.forEach((cat) => {
        const idStr = cat._id.toString()
        map[idStr] = { ...cat, children: [] }
      })

      categories.forEach((cat) => {
        const idStr = cat._id.toString()
        const parentId = cat.parentId ? cat.parentId.toString() : null
        if (parentId && map[parentId]) {
          map[parentId].children.push(map[idStr])
        } else {
          roots.push(map[idStr])
        }
      })

      return res.json(responseData('CATEGORY_TREE', roots, req, true))
    } catch (error) {
      console.log('Error getCategoryTree => ', error.message)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
