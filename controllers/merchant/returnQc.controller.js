const returnQcService = require('../../services/merchant/returnQc.services')
const { responseData } = require('../../helpers/responseData')

const mongoose = require('mongoose')

module.exports = {
  updateReturnQc: async (req, res) => {
    try {
      const { returnId } = req.params
      let { qcStatus, productId, variantId } = req.body
      const merchantId = req.user._id

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      } else {
        productId = mongoose.Types.ObjectId(productId)
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      } else {
        variantId = mongoose.Types.ObjectId(variantId)
      }

      const result = await returnQcService.processReturnQc({
        returnId,
        qcStatus,
        productId,
        variantId,
        merchantId
      })

      return res.json(responseData('RETURN_QC_UPDATED', result, req, true))
    } catch (err) {
      console.log(err)
      return res.json(
        responseData(err.message || 'RETURN_QC_FAILED', {}, req, false)
      )
    }
  },

  returnList: async (req, res) => {
    try {
      const merchantId = req.user._id
      let {
        searchTerm,
        page = 1,
        pageSize = 10,
        startDate,
        endDate
      } = req.query

      page = Number(page)
      pageSize = Number(pageSize)

      const skip = (page - 1) * pageSize

      const result = await returnQcService.returnList({
        searchTerm,
        page,
        pageSize,
        skip,
        merchantId,
        startDate,
        endDate
      })

      if (result[0].docs.length == 0) {
        return res.json(responseData('EMPTY_LIST', [], req, true))
      }

      return res.json(responseData('GET_LIST', result, req, true))
    } catch (err) {
      console.log(err)
      return res.json(
        responseData(err.message || 'RETURN_QC_FAILED', {}, req, false)
      )
    }
  }
}
