// /controllers/admins/settlement.controller.js
const { responseData } = require('../../helpers/responseData')
const settlementService = require('../../services/admins/settlement.services')

module.exports = {
  listSettlements: async (req, res) => {
    try {
      const result = await settlementService.listSettlements(req)
      return res.json(responseData('LIST_FETCHED_SUCCESSFULLY', result, req, true))
    } catch (err) {
      console.error('listSettlements error:', err)
      return res.status(422).json(responseData(err.message || 'ERROR_OCCUR', {}, req, false))
    }
  },

  getSettlement: async (req, res) => {
    try {
      const result = await settlementService.getSettlement(req)
      if (!result) return res.json(responseData('SETTLEMENT_NOT_FOUND', {}, req, false))
      return res.json(responseData('GET_DATA', result, req, true))
    } catch (err) {
      console.error('getSettlement error:', err)
      return res.status(422).json(responseData(err.message || 'ERROR_OCCUR', {}, req, false))
    }
  },

  exportCsv: async (req, res) => {
    try {
      const csvBuffer = await settlementService.exportCsv(req)
      if (!csvBuffer) return res.json(responseData('NO_DATA_TO_EXPORT', {}, req, false))

      res.setHeader('Content-Type', 'text/csv')
      res.setHeader('Content-Disposition', `attachment; filename="settlements-${Date.now()}.csv"`)
      return res.send(csvBuffer)
    } catch (err) {
      console.error('exportCsv error:', err)
      return res.status(422).json(responseData(err.message || 'ERROR_OCCUR', {}, req, false))
    }
  }
}
