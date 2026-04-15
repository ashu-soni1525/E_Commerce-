const express = require('express')
const router = express.Router()
const dashboardController = require('../../controllers/merchant/dashboard.controller')
const { verifyToken } = require('../../middlewares/verifyToken')

router.get('/dashboard', [verifyToken], dashboardController.dashboard)
router.get('/graph', [verifyToken], dashboardController.graphManager)

module.exports = router
