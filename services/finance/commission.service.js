const PlatformCommission = require('../../models/platformCommission.model')

/**
 * Calculates:
 * - platform commission
 * - payment gateway fee
 * - GST / TDS (future-ready)
 * - merchant payable amount
 */
const calculateCommission = async (orderAmount) => {
  const config = await PlatformCommission.findOne({ isActive: true }).lean()

  const commissionPerc = config?.commissionPercentage || 0
  const gatewayPerc = config?.gatewayFeePercentage || 0
  const gstPerc = config?.gstPercentage || 0
  const tdsPerc = config?.tdsPercentage || 0

  const commission = (orderAmount * commissionPerc) / 100
  const gatewayFee = (orderAmount * gatewayPerc) / 100
  const gst = (orderAmount * gstPerc) / 100
  const tds = (orderAmount * tdsPerc) / 100

  console.log("COMM", commission);
  console.log("GATEWAY", gatewayFee)

  const merchantPayable =
    orderAmount - (commission + gatewayFee + gst + tds)

    console.log("COMMISSION--M", merchantPayable)

  return {
    commission: Number(commission.toFixed(2)),
    gatewayFee: Number(gatewayFee.toFixed(2)),
    gst: Number(gst.toFixed(2)),
    tds: Number(tds.toFixed(2)),
    merchantPayable: Number(merchantPayable.toFixed(2))
  }
}

module.exports = {
  calculateCommission
}
