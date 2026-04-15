const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/users/support')

const {
  addLead
} = require('../../controllers/users/support.controller')

router
  .post('/addLead', [verifyToken], validationRule.validate('addLead'), addLead)

module.exports = router
