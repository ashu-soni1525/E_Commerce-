// routes/merchant/inventory.routes.js
const express = require('express')

const { verifyToken } = require('../../middlewares/verifyToken')
const merchantValidation = require('../../validations/merchants/inventory')
const validationRule = require('../../validations/merchants/product')

const InventoryController = require('../../controllers/merchant/inventory.controller')

const router = express.Router()

// Merchant must be authenticated

// ========== STOCK MANAGEMENT ========== merchant
router.post(
  '/update',
  [verifyToken],
  validationRule.validate('updateStock'),
  InventoryController.updateStock //update stock for spefic variant merhcnat menuuly
)

router.post(
  '/bulk-update',
  [verifyToken],
  validationRule.validate('bulkUpdateStock'),
  InventoryController.bulkUpdateStock // all stock update at one time like excel csv
)

// ========== ORDER RELATED ========== user
router.post(
  '/reserve',
  [verifyToken],
  validationRule.validate('reserveStock'),
  InventoryController.reserveStock //if userr orderr then prodcut stock to revese store means for dispatch rready
)

router.post(
  '/release',
  [verifyToken],
  validationRule.validate('releaseStock'),
  InventoryController.releaseStock //if release stock fail like payment then reserve stock dec. to normal stock inc.
)

router.post(
  '/confirm',
  [verifyToken],
  validationRule.validate('confirmStock'),
  InventoryController.confirmStock //if order confrom then reserve stock dec. (reserce temp)
)

// ========== LOGS & ALERTS ========== cron 
router.get(
  '/logs',
  [verifyToken],
  validationRule.validate('stockLog'),
  InventoryController.getStockLog //stock update history with quantity
)

router.get(
  '/low-stock-alerts',
  [verifyToken],
  validationRule.validate('lowStockAlerts'),
  InventoryController.lowStockAlerts // show only list low stock upoming like 3 / 2
)

// ========== WAREHOUSE ========== ADMIN
router.post(
  '/warehouse/adjust',
  [verifyToken],
  validationRule.validate('adjustWarehouseStock'),
  InventoryController.adjustWarehouseStock // transfer stock A warehouse to B warrehouse
)

module.exports = router
