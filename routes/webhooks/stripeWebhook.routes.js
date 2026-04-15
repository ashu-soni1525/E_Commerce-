const express = require('express');
const router = express.Router();

const stripeWebhookCtrl = require('../../controllers/webhooks/stripeWebhook.controller');

// RAW BODY REQUIRED (MUST BE ABOVE JSON PARSER IN SERVER)
router.post(
  '/stripe',
  express.raw({ type: 'application/json' }),
  stripeWebhookCtrl.handleStripeWebhook
);

module.exports = router;
