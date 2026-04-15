// /routes/admins/settlement.routes.js
const express = require('express')
const router = express.Router()
const { verifyToken } = require('../../middlewares/verifyToken')
const settlementController = require('../../controllers/admins/settlement.controller')

// GET list of settlements (filters: merchantId, status, from, to, page, limit)
router.get('/', [verifyToken], settlementController.listSettlements)

// GET specific settlement details
router.get('/:id', [verifyToken], settlementController.getSettlement)

// Optional: export CSV for current filter set
router.get('/export/csv', [verifyToken], settlementController.exportCsv)

module.exports = router
