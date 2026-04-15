const express = require('express')
const router = express.Router()

const { listBanner } = require('../../controllers/users/banner.controller')

router
  .get('/list', listBanner)

module.exports = router