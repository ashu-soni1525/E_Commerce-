require('dotenv').config()
const express = require('express')
const cors = require('cors')
const morgan = require('morgan')
const db = require('./models/index')
const path = require('path')
const app = express()
const http = require('http')
const server = http.createServer(app)

const { initSocket } = require('./sockets')
initSocket(server)

db.initialize()
require('./services/cron')
const corsOption = {
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  exposedHeaders: ['x-access-token']
}

// User route variables
const userRoutes = require('./routes/users/user.route')
const userStaticContentRoutes = require('./routes/users/staticcontent.route')
const userSavedAddressRoutes = require('./routes/users/address.route')
const userNotificationRoutes = require('./routes/users/notification.route')
const categoryMenuRoutes = require('./routes/users/categoryMenu.route')
const userBannerRoutes = require('./routes/users/banner.route')
const homepageRoutes = require('./routes/users/homepage.route')
const productRoutes = require('./routes/users/product.route')
const supportRoutes = require('./routes/users/support.route')
const userCouponsRoutes = require('./routes/users/coupon.route')
const reviewRoutes = require('./routes/users/review.route')
const userCheckoutRouter = require('./routes/users/checkout.route')
const userOrderRouter = require('./routes/users/order.route')
const userWebhookRouter = require('./routes/webhooks/stripeWebhook.routes')

const userAddToCart = require('./routes/users/cart.route')
const useWishlist = require('./routes/users/wishlist.route')
const userInventory = require('./routes/users/inventory.route')
const userCheckout = require('./routes/users/checkout.route')
// Admin route variable
const adminEmailTemplateRouter = require('./routes/admins/emailTemplate.route')
const adminUsersRouter = require('./routes/admins/users.route')
const adminsRouter = require('./routes/admins/admins.route')
const adminSubAdminRouter = require('./routes/admins/subAdmins.route')
const adminStaticContentRouter = require('./routes/admins/staticcontent.route')
const adminFaqRouter = require('./routes/admins/faq.route')
const adminSettingRouter = require('./routes/admins/setting.route')
const adminDashboardRouter = require('./routes/admins/dashboard.route')
const adminNotificationRouter = require('./routes/admins/notification.route')
const adminCategoryRouter = require('./routes/admins/category.route')
const adminBannerRouter = require('./routes/admins/banner.route')
const adminSubCategoryRouter = require('./routes/admins/subCategory.route')
const adminTestimonialRouter = require('./routes/admins/testimonial.route')
const adminEarningRouter = require('./routes/admins/earning.route')
const adminBrandRouter = require('./routes/admins/brand.route')
const adminAttributesRouter = require('./routes/admins/attributes.route')
const adminMerchantApprovalRouter = require('./routes/admins/merchantApproval.route')
const adminProductApprovalRouter = require('./routes/admins/productApproval.route')
const adminCouponRouter = require('./routes/admins/coupon.routes')
const adminPayoutRouter = require('./routes/admins/payout.routes')
const adminPayoutBatchRouter = require('./routes/admins/payoutBatch.routes')
const adminReturnRouter = require('./routes/admins/return.route')
const adminSettlementRouter = require('./routes/admins/settlement.routes')
const adminOrderRouter = require('./routes/admins/order.route')
const adminReturnQcRouter = require('./routes/admins/returnQc.route')
const adminCommissionRouter = require('./routes/admins/platformCommission.route')
const adminSupportRouter = require('./routes/admins/support.route')
const adminMerchantWalletRouter = require('./routes/admins/merchantWallet.routes')

const adminSubscriptionRouter = require('./routes/admins/subscription.route')

// merchant
const merchantUsersRouter = require('./routes/merchant/merchant.routes')
const merchantProductRouter = require('./routes/merchant/product.route')
const merchantVariantRouter = require('./routes/merchant/variant.routes')
const merchantInventoryRouter = require('./routes/merchant/inventory.routes')
const merchantWareHouseRouter = require('./routes/merchant/warehouse.routes')
const merchantSupportRouter = require('./routes/merchant/support.route')
const merchantReviewRoutes = require('./routes/merchant/review.routes')
const merchantOrderRoutes = require('./routes/merchant/order.routes')
const merchantWalletRoutes = require('./routes/merchant/wallet.routes')
const merchantPayoutRouter = require('./routes/merchant/payout.routes')
const merchantDashboardRouter = require('./routes/merchant/dashboard.route')
const merchantReturnQcRouter = require('./routes/merchant/returnQc.route')
const merchantNotificationRouter = require('./routes/merchant/notification.route')

app.get('/', (req, res) => {
  res.send(`API is Running on Port ${process.env.PORT}`)
})
app.use(cors(corsOption)).use(morgan('dev'))

app
  .use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.set('Pragma', 'no-cache')
    res.set('Expires', '0')
    next()
  })

  .use(
    require('express-session')({
      secret: 'keyboard cat',
      resave: false,
      saveUninitialized: false
    })
  )

  .use('/v1/user/webhook', userWebhookRouter)

  .use(express.json())
  .use(express.urlencoded({ extended: true }))
  .use(express.static('public'))
  .use(express.static(path.join(__dirname, 'public')))

  .use('/v1/admin/user', adminUsersRouter)
  .use('/v1/admin/subAdmin', adminSubAdminRouter)
  .use('/v1/admin/static-content', adminStaticContentRouter)
  .use('/v1/admin/faq', adminFaqRouter)
  .use('/v1/admin', adminsRouter, adminDashboardRouter)
  .use('/v1/admin/setting', adminSettingRouter)
  .use('/v1/admin/email-template', adminEmailTemplateRouter)
  .use('/v1/admin/notification', adminNotificationRouter)
  .use('/v1/admin/category', adminCategoryRouter)
  .use('/v1/admin/banner', adminBannerRouter)
  .use('/v1/admin/sub-category', adminSubCategoryRouter)
  .use('/v1/admin/testimonial', adminTestimonialRouter)
  .use('/v1/admin/subscription', adminSubscriptionRouter)
  .use('/v1/admin/earning', adminEarningRouter)
  .use('/v1/admin/brand', adminBrandRouter)
  .use('/v1/admin/attributes', adminAttributesRouter)
  .use('/v1/admin/merchant', adminMerchantApprovalRouter)
  .use('/v1/admin/product/approval', adminProductApprovalRouter)
  .use('/v1/admin/coupons', adminCouponRouter)
  .use('/v1/admin/payouts', adminPayoutRouter)
  .use('/v1/admin/payout-batch', adminPayoutBatchRouter)
  .use('/v1/admin/return', adminReturnRouter)
  .use('/v1/admin/settlements', adminSettlementRouter)
  .use('/v1/admin/order', adminOrderRouter)
  .use('/v1/admin/returns', adminReturnQcRouter)
  .use('/v1/admin/commission', adminCommissionRouter)
  .use('/v1/admin/support', adminSupportRouter)
  .use('/v1/admin/merchant-wallet', adminMerchantWalletRouter)

  // Merchant
  .use('/v1/merchant/user', merchantUsersRouter)
  .use('/v1/merchant/product', merchantProductRouter)
  .use('/v1/merchant/variant', merchantVariantRouter)
  .use('/v1/merchant/inventory', merchantInventoryRouter)
  .use('/v1/merchant/warehouse', merchantWareHouseRouter)
  .use('/v1/merchant/support', merchantSupportRouter)
  .use('/v1/merchant/review', merchantReviewRoutes)
  .use('/v1/merchant/order', merchantOrderRoutes)
  .use('/v1/merchant/wallet', merchantWalletRoutes)
  .use('/v1/merchant/payouts', merchantPayoutRouter)
  .use('/v1/merchant', merchantDashboardRouter)
  .use('/v1/merchant/returns', merchantReturnQcRouter)
  .use('/v1/merchant/notifications', merchantNotificationRouter)

  // User Routes
  .use('/v1/user', userRoutes)
  .use('/v1/user/notification', userNotificationRoutes)
  .use('/v1/user/staticcontent', userStaticContentRoutes)
  .use('/v1/user/address', userSavedAddressRoutes)
  .use('/v1/user/categoryMenu', categoryMenuRoutes)
  .use('/v1/user/banner', userBannerRoutes)
  .use('/v1/user/homepage', homepageRoutes)
  .use('/v1/user/product', productRoutes)
  .use('/v1/user/support', supportRoutes)
  .use('/v1/user/coupons', userCouponsRoutes)
  .use('/v1/user/cart', userAddToCart)
  .use('/v1/user/wishlist', useWishlist)
  .use('/v1/user/inventory', userInventory)
  .use('/v1/user/checkout', userCheckoutRouter)
  .use('/v1/user/review', reviewRoutes)
  .use('/v1/user/order', userOrderRouter)
  // .use('/v1/user/webhook', userWebhookRouter)
  .use(function (req, res) {
    res.status(404).json({
      status: 404,
      message: "Sorry can't find that!",
      data: {}
    })
  })

server.listen(process.env.PORT, () => {
  console.log('Server is running at PORT', process.env.PORT)
})
