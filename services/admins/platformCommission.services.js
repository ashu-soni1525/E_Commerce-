const mongoose = require('mongoose')
const PlatformCommission = require('../../models/platformCommission.model')

exports.createCommission = async (payload, adminId) => {
  const session = await mongoose.startSession()

  try {
    session.startTransaction()

    // 1️⃣ Deactivate existing active config
    await PlatformCommission.updateMany(
      { isActive: true },
      { $set: { isActive: false } },
      { session }
    )

    // 2️⃣ Create new active commission
    const commission = await PlatformCommission.create(
      [
        {
          commissionPercentage: payload.commissionPercentage,
          gatewayFeePercentage: payload.gatewayFeePercentage,
          gstPercentage: payload.gstPercentage || 0,
          tdsPercentage: payload.tdsPercentage || 0,
          isActive: true
        }
      ],
      { session }
    )

    await session.commitTransaction()
    session.endSession()

    return commission[0]
  } catch (err) {
    await session.abortTransaction()
    session.endSession()
    throw err
  }
}

exports.getActiveCommission = async () => {
  const config = await PlatformCommission.findOne({ isActive: true }).lean()
  if (!config) throw new Error('NO_ACTIVE_COMMISSION')
  return config
}

exports.listHistory = async () => {
  return PlatformCommission.find()
    .sort({ createdAt: -1 })
    .lean()
}
