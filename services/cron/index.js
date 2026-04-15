const cron = require('node-cron')

const { merchantSettlementCron } = require('./merchantSettlement.cron')
const { runPayoutQueueCron } = require('./payoutQueue.cron')
const { autoCancelUnpaidOrders } = require('./cron')

//  Every 3 minutes – cancel unpaid orders
cron.schedule('*/3 * * * *', async () => {
  console.log('⏳ Running autoCancelUnpaidOrders...')
  await autoCancelUnpaidOrders()
})

//  Every 1 hour – settlement (pending → available)
cron.schedule('0 * * * *', async () => {
  console.log('💰 Running merchantSettlementCron...')
  await merchantSettlementCron()
})

//  Every 15 minutes – process approved payouts
cron.schedule('*/15 * * * *', async () => {
  console.log('🏦 Running runPayoutQueueCron...')
  await runPayoutQueueCron()
})

console.log(' All enterprise cron jobs started')
