const express = require('express')
const router = express.Router()

const { getData } = require('../../controllers/users/homepage.controller')

router
  .get('/getData', getData)

module.exports = router