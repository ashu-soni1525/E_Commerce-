````bash
.
├── src
│   ├── api
│   │   ├── user
│   │   │   ├── controllers
│   │   │   │   ├── auth.controller.js
│   │   │   │   ├── user.controller.js
│   │   │   │   ├── cart.controller.js
│   │   │   │   ├── checkout.controller.js      # create-intent, confirm, retry
│   │   │   │   ├── order.controller.js         # user order tracking
│   │   │   │   └── address.controller.js
│   │   │   ├── routes
│   │   │   │   ├── auth.routes.js
│   │   │   │   ├── user.routes.js
│   │   │   │   ├── cart.routes.js
│   │   │   │   ├── checkout.routes.js
│   │   │   │   └── order.routes.js
│   │   │   └── validators
│   │   │       ├── checkout.validator.js
│   │   │       └── order.validator.js
│   │   │
│   │   ├── merchant
│   │   │   ├── controllers
│   │   │   │   ├── merchant.controller.js
│   │   │   │   ├── merchant.order.controller.js   # suborders
│   │   │   │   ├── product.controller.js
│   │   │   │   ├── inventory.controller.js
│   │   │   │   └── payout.controller.js           # Stripe Connect payouts
│   │   │   ├── routes
│   │   │   │   ├── merchant.routes.js
│   │   │   │   ├── merchant.order.routes.js
│   │   │   │   ├── product.routes.js
│   │   │   │   ├── inventory.routes.js
│   │   │   │   └── payout.routes.js
│   │   │   └── validators
│   │   │       ├── product.validator.js
│   │   │       └── order.validator.js
│   │   │
│   │   ├── admin
│   │   │   ├── controllers
│   │   │   │   ├── admin.controller.js
│   │   │   │   ├── admin.order.controller.js      # dispute/refund/chargeback
│   │   │   │   ├── coupon.controller.js
│   │   │   │   ├── category.controller.js
│   │   │   │   ├── analytics.controller.js
│   │   │   │   └── merchant.approval.controller.js
│   │   │   ├── routes
│   │   │   │   ├── admin.routes.js
│   │   │   │   ├── admin.order.routes.js
│   │   │   │   ├── coupon.routes.js
│   │   │   │   ├── category.routes.js
│   │   │   │   └── merchant.approval.routes.js
│   │   │   └── validators
│   │   │       ├── coupon.validator.js
│   │   │       └── category.validator.js
│   │   │
│   │   ├── payments
│   │   │   ├── controllers
│   │   │   │   ├── stripe.controller.js           # create-intent, refund, etc.
│   │   │   │   └── stripe.webhook.controller.js   # webhook entrypoint
│   │   │   ├── routes
│   │   │   │   └── stripe.routes.js
│   │   │   └── services
│   │   │       ├── stripe.service.js              # core abstractions
│   │   │       └── connect.service.js             # merchant payouts, onboarding
│   │   │
│   │   └── system
│   │       └── health.routes.js                   # liveness / readiness
│   │
│   ├── services
│   │   ├── order.service.js
│   │   ├── payment.service.js
│   │   ├── inventory.service.js
│   │   ├── coupon.service.js
│   │   ├── email.service.js
│   │   ├── sms.service.js
│   │   └── eventLog.service.js                    # webhook processed events
│   │
│   ├── models
│   │   ├── user.model.js
│   │   ├── merchant.model.js                      # contains stripeAccountId
│   │   ├── admin.model.js
│   │   ├── order.model.js                         # parent + suborder schema
│   │   ├── product.model.js
│   │   ├── inventory.model.js
│   │   ├── coupon.model.js
│   │   ├── eventLog.model.js                      # stripe events idempotency
│   │   └── payout.model.js
│   │
│   ├── core
│   │   ├── error.js
│   │   ├── logger.js
│   │   ├── response.js
│   │   ├── constants.js
│   │   ├── enums.js
│   │   └── utils.js
│   │
│   ├── middlewares
│   │   ├── auth
│   │   │   ├── user.auth.js
│   │   │   ├── merchant.auth.js
│   │   │   └── admin.auth.js
│   │   ├── validation.js
│   │   └── stripeWebhookVerify.js
│   │
│   ├── config
│   │   ├── index.js
│   │   ├── db.js
│   │   ├── stripe.js
│   │   └── env.js
│   │
│   ├── migrations
│   │   ├── 001_fix_order_type_parent_link.js
│   │   ├── 002_add_payment_fields.js
│   │   └── README.md
│   │
│   ├── tests
│   │   ├── unit
│   │   │   ├── payments
│   │   │   │   ├── create_intent.test.js
│   │   │   │   └── webhook_success.test.js
│   │   │   └── orders
│   │   │       ├── parent_suborder_link.test.js
│   │   ├── integration
│   │   │   ├── checkout_flow.test.js
│   │   │   ├── refund_flow.test.js
│   │   │   └── dispute_flow.test.js
│   │   └── mocks
│   │       └── stripe_events.json
│   │
│   ├── app.js
│   ├── server.js
│   └── index.js
│
├── .env.example
├── package.json
├── README.md
└── scripts
    ├── seed.js
    ├── migrate.sh
    ├── rollback.sh
    └── daily-reconciliation.js

````