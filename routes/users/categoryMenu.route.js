const express = require('express')
const router = express.Router()

const {
  categoryTree
} = require('../../controllers/users/categoryMenu.controller')

router.get('/tree', categoryTree)

module.exports = router
