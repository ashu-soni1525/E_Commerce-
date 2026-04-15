const { responseData } = require('../../helpers/responseData')
const warehouseService = require('../../services/merchant/warehouse.services')

module.exports = {
  createWarehouse: async (req, res) => {
    try {
      await warehouseService.createWarehouse(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  warehouseList: async (req, res) => {
    try {
      await warehouseService.warehouseList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  editWarehouse: async (req, res) => {
    try {
      await warehouseService.editWarehouse(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  deleteWarehouse: async (req, res) => {
    try {
      await warehouseService.deleteWarehouse(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  restoreWarehouse: async (req, res) => {
    try {
      await warehouseService.restoreWarehouse(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  updateWarehouseStock: async (req, res) => {
    try {
      await warehouseService.updateWarehouseStock(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  warehouseStockList: async (req, res) => {
    try {
      await warehouseService.warehouseStockList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },

  warehouseDetails: async (req, res) => {
    try {
      await warehouseService.warehouseDetails(req, res)
    } catch (err) {
      return res.status(422).json(responseData(err.message, {}, req))
    }
  },

  changeWarehouseStatus: async (req, res) => {
    try {
      await warehouseService.changeWarehouseStatus(req, res)
    } catch (err) {
      return res.status(422).json(responseData(err.message, {}, req))
    }
  }
}
