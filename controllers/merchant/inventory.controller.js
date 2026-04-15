// controllers/merchant/inventory.controller.js
const InventoryService = require('../../services/merchant/inventory.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  updateStock: async (req, res) => {
    try {
      const result = await InventoryService.updateStock({ req, user: req.user }, req.body)
      return res.json(result)
    } catch (err) {
      console.error('controller.updateStock error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  bulkUpdateStock: async (req, res) => {
    try {
      const result = await InventoryService.bulkUpdateStock({ req, user: req.user }, req.body.items || [])
      return res.json(result)
    } catch (err) {
      console.error('controller.bulkUpdateStock error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  reserveStock: async (req, res) => {
    try {
      const result = await InventoryService.reserveStock({ req, user: req.user }, req.body)
      return res.json(result)
    } catch (err) {
      console.error('controller.reserveStock error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  releaseStock: async (req, res) => {
    try {
      const result = await InventoryService.releaseStock({ req, user: req.user }, req.body)
      return res.json(result)
    } catch (err) {
      console.error('controller.releaseStock error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  confirmStock: async (req, res) => {
    try {
      const result = await InventoryService.confirmStock({ req, user: req.user }, req.body)
      return res.json(result)
    } catch (err) {
      console.error('controller.confirmStock error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  getStockLog: async (req, res) => {
    try {
      const result = await InventoryService.getStockLog({ req, user: req.user }, req.query)
      return res.json(result)
    } catch (err) {
      console.error('controller.getStockLog error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  lowStockAlerts: async (req, res) => {
    try {
      const result = await InventoryService.lowStockAlerts({ req, user: req.user }, req.query)
      return res.json(result)
    } catch (err) {
      console.error('controller.lowStockAlerts error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  },

  adjustWarehouseStock: async (req, res) => {
    try {
      const result = await InventoryService.adjustWarehouseStock({ req, user: req.user }, req.body)
      return res.json(result)
    } catch (err) {
      console.error('controller.adjustWarehouseStock error =>', err)
      return res.json(responseData('ERROR_OCCUR', {}, req, false))
    }
  }
}
