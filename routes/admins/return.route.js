const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')

const validation = require('../../validations/admins/return')
const returnController = require('../../controllers/admins/return.controller')

router.get('/list', [verifyToken], returnController.returnOrderList)
router.post('/update-status', [verifyToken], validation.validate('updateReturnStatus'), returnController.updateReturnStatus)

module.exports = router