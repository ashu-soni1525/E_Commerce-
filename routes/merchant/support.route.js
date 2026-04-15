const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/merchants/support')

const {
  addLead
} = require('../../controllers/merchant/support.controller')

router
  .post('/addLead', [verifyToken], validationRule.validate('addLead'), addLead)

module.exports = router
