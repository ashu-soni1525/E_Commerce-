const express = require('express')
const router = express.Router()

const { verifyToken } = require('../../middlewares/verifyToken')
const merchantNotificationCtrl =
  require('../../services/merchant/notification.services')

router.get(
  '/',
  verifyToken,
  merchantNotificationCtrl.notificationList
)

router.post(
  '/toggle',
  verifyToken,
  merchantNotificationCtrl.notificationToggle
)

module.exports = router
