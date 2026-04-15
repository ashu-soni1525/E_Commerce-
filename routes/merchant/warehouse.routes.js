const express = require('express')
const router = express.Router()

const warehouseController = require('../../controllers/merchant/warehouse.controller')
const { verifyToken } = require('../../middlewares/verifyToken')
const validationRule = require('../../validations/merchants/warehouse')

router.post(
  '/create',
  [verifyToken],
  validationRule.validate('createWarehouse'),
  warehouseController.createWarehouse
)

router.get(
  '/list',
  [verifyToken],
  validationRule.validate('warehouseList'),
  warehouseController.warehouseList
)

router.put(
  '/edit/:id',
  [verifyToken],
  validationRule.validate('editWarehouse'),
  warehouseController.editWarehouse
)

router.delete(
  '/delete/:id',
  [verifyToken],
  validationRule.validate('deleteWarehouse'),
  warehouseController.deleteWarehouse
)

router.put(
  '/restore/:id',
  [verifyToken],
  validationRule.validate('restoreWarehouse'),
  warehouseController.restoreWarehouse
)

router.post(
  '/update-stock',
  [verifyToken],
  validationRule.validate('updateWarehouseStock'),
  warehouseController.updateWarehouseStock
)

router.get(
  '/stock-list',
  [verifyToken],
  validationRule.validate('warehouseStockList'),
  warehouseController.warehouseStockList
)

router.get(
  '/details/:id',
  [verifyToken],
  validationRule.validate('warehouseDetails'),
  warehouseController.warehouseDetails
)

router.put(
  '/change-status/:id',
  [verifyToken],
  validationRule.validate('changeWarehouseStatus'),
  warehouseController.changeWarehouseStatus
)


module.exports = router
