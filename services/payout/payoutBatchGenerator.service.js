const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')

const Payout = require('../../models/payout.model')
const Merchant = require('../../models/merchant.model')
const PayoutBatch = require('../../models/payoutBatch.model')

const payoutBatchEvents = require('../../events/payoutBatch.events')

module.exports = {
  /**
   *  ENTERPRISE BANK BATCH GENERATOR
   * Converts QUEUED payouts → CSV → marks as PROCESSING
   */
  generateBankBatchFile: async () => {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      console.log('🚀 BANK BATCH GENERATION STARTED')

      //  Fetch all queued payouts
      const payouts = await Payout.find({
        status: { $in: ['queued', 'pending'] }
      })
        .populate('merchantId')
        .session(session)

      if (!payouts.length) {
        console.log(' No queued payouts to process')
        await session.commitTransaction()
        session.endSession()
        return null
      }

      //  Prepare CSV headers (Bank Format)
      const csvRows = []
      csvRows.push(
        [
          'Merchant Name',
          'Account Holder',
          'Account Number',
          'IFSC',
          'Amount',
          'Method',
          'Payout ID'
        ].join(',')
      )

      //  Build CSV rows
      for (const payout of payouts) {
        const merchant = payout.merchantId

        if (
          !merchant?.bankDetails?.accountNumber ||
          !merchant?.bankDetails?.ifsc
        ) {
          console.warn(`⚠️ Missing bank info for merchant ${merchant?._id}`)
          continue
        }

        const row = [
          merchant.name || '',
          merchant.bankDetails.accountHolderName,
          merchant.bankDetails.accountNumber,
          merchant.bankDetails.ifsc,
          payout.amount,
          payout.method,
          payout._id.toString()
        ]

        csvRows.push(row.join(','))

        //  Lock payout for bank processing
        payout.status = 'processing'
        payout.processingStartedAt = new Date()
        await payout.save({ session })
      }

      //  Ensure payout batch directory exists
      const batchDir = path.join(process.cwd(), 'payout_batches')
      if (!fs.existsSync(batchDir)) fs.mkdirSync(batchDir)

      //  Create batch file
      const fileName = `bank-payout-${Date.now()}.csv`
      const filePath = path.join(batchDir, fileName)

      fs.writeFileSync(filePath, csvRows.join('\n'))

      // After writing CSV file…

      // Calculate total amount of payouts
      const totalAmount = payouts.reduce((sum, p) => sum + p.amount, 0)

      // Create batch in DB
      // Create batch in DB correctly (must use array!)
      const [batch] = await PayoutBatch.create(
        [
          {
            batchNumber: `BATCH-${Date.now()}`,
            fileName,
            filePath,
            totalPayouts: payouts.length,
            totalAmount,
            payoutIds: payouts.map((p) => p._id),
            status: 'generated'
          }
        ],
        { session }
      )

      await session.commitTransaction()
      session.endSession()

      payoutBatchEvents.batchGenerated({
        batchId: batch._id,
        totalPayouts: payouts.length,
        totalAmount
      })

      console.log(`BANK BATCH SAVED IN DATABASE: ${batch._id}`)

      return {
        batchId: batch._id,
        fileName,
        filePath,
        totalPayouts: payouts.length,
        totalAmount
      }
    } catch (err) {
      await session.abortTransaction()
      session.endSession()
      console.error(' BANK BATCH GENERATION FAILED:', err.message)
      return null
    }
  },

  listBatches: async (req, res) => {
    try {
      const {
        page = 1,
        pageSize = 10,
        status,
        startDate,
        endDate,
        keyword,
        timezone = 0
      } = req.query || {}

      const q = {}

      /* STATUS FILTER */
      if (status) {
        q.status = status
      }

      /* KEYWORD SEARCH (batchNumber / fileName) */
      if (keyword) {
        q.$or = [
          { batchNumber: { $regex: keyword, $options: 'i' } },
          { fileName: { $regex: keyword, $options: 'i' } }
        ]
      }

      /* DATE RANGE FILTER (createdAt) */
      if (startDate || endDate) {
        q.createdAt = {}

        const tzOffsetMs = Number(timezone) * 60 * 1000

        if (startDate) {
          q.createdAt.$gte = new Date(
            new Date(startDate).getTime() - tzOffsetMs
          )
        }

        if (endDate) {
          q.createdAt.$lte = new Date(
            new Date(endDate).getTime() - tzOffsetMs + 86400000
          )
        }
      }

      const pageNum = Math.max(1, Number(page))
      const limitNum = Math.max(1, Number(pageSize))
      const skip = (pageNum - 1) * limitNum

      const [items, total] = await Promise.all([
        PayoutBatch.find(q)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        PayoutBatch.countDocuments(q)
      ])

      return res.json({
        success: true,
        message: 'BATCH_LIST',
        results: {
          items,
          page: pageNum,
          pageSize: limitNum,
          total
        }
      })
    } catch (err) {
      console.error('listBatches error:', err)
      return res.json({
        success: false,
        message: 'ERROR_OCCUR',
        error: err.message
      })
    }
  },

  getBatchDetails: async (req, res) => {
    const { batchId } = req.params

    const batch = await PayoutBatch.findById(batchId)
      .populate('payoutIds')
      .lean()

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'BATCH_NOT_FOUND'
      })
    }

    return res.json({
      success: true,
      message: 'BATCH_DETAILS',
      results: batch
    })
  }
}
