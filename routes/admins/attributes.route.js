const express = require('express')
const router = express.Router()
const validationRule = require('../../validations/admins/attributes')
const { verifyToken } = require('../../middlewares/verifyToken')
const attribute = require('../../controllers/admins/attribute.controller')

router
  // Create Attribute 
  .post(
    '/create',
    [verifyToken],
    validationRule.validate('createAttribute'),
    attribute.createAttribute
  )

  // Update Attribute
  .put(
    '/update/:id',
    [verifyToken],
    validationRule.validate('updateAttribute'),
    attribute.updateAttribute
  )

  // Delete Attribute
  .delete(
    '/delete/:id',
    [verifyToken],
    validationRule.validate('attributeId'),
    attribute.deleteAttribute
  )

  // Attribute List
  .get(
    '/list',
    [verifyToken],
    attribute.attributeList
  )

  // Attribute Details
  .get(
    '/details/:id',
    [verifyToken],
    validationRule.validate('attributeId'),
    attribute.attributeDetails
  )

  // Change Attribute Status
  .put(
    '/change-status/:id',
    [verifyToken],
    validationRule.validate('changeStatus'),
    attribute.changeStatus
  )

module.exports = router
