const express = require('express')
const router = express.Router()
const validationRule = require('../../validations/admins/category')
const { verifyToken } = require('../../middlewares/verifyToken')
const category = require('../../controllers/admins/category.controller')
const { uploadProfile } = require('../../middlewares/multerUpload')


router
  // Create new category (supports nested categories using optional parentId)
  .post(
    '/create',
    [verifyToken],
    uploadProfile.single('image'),
    validationRule.validate('createCategory'),
    category.createCategory
  )

  // Update category details
  .put(
    '/update/:id',
    [verifyToken],
    uploadProfile.single('image'),
    validationRule.validate('updateCategory'),
    category.updateCategory
  )

  // Delete category
  .delete(
    '/delete/:id',
    [verifyToken],
    validationRule.validate('deleteCategory'),
    category.deleteCategory
  )

  // Get flat list of all categories
  .get(
    '/list',
    [verifyToken],
    category.getAllCategories
  )

  // Get nested (tree) categories → dynamic unlimited depth
  .get(
    '/tree',
    [verifyToken],
    category.getCategoryTree
  )

  // Get category details by ID
  .get(
    '/details/:id',
    [verifyToken],
    validationRule.validate('categoryId'),
    category.getCategoryById
  )

module.exports = router
