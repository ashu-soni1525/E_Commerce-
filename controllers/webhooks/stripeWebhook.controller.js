
const stripeService = require('../../services/payment/stripe/stripe.service')
const orderService = require('../../services/users/order.services')
const { responseData } = require('../../helpers/responseData')

module.exports = {
  handleStripeWebhook: async (req, res) => {
    try {
      const signature = req.headers['stripe-signature']

      if (!signature) {
        return res
          .status(400)
          .json(responseData('WEBHOOK_SIGNATURE_MISSING', {}, req, false))
      }

      // VERIFY STRIPE SIGNATURE (RAW BODY)
      const verification = await stripeService.verifyWebhookSignature(
        req.body, // MUST be raw buffer
        signature
      )

      if (!verification.ok) {
        return res
          .status(400)
          .json(
            responseData(
              'INVALID_WEBHOOK_SIGNATURE',
              verification.message,
              req,
              false
            )
          )
      }

      const event = verification.event

      // ROUTE EVENT TO ORDER SERVICE
      // await orderService.handleStripeEvent(event)

      // set reserve stock to allocated
      await stripeService.processWebhookEvent(event)

      // Always ACK Stripe
      return res.status(200).json({ received: true })
    } catch (error) {
      console.error('Stripe webhook error:', error)
      return res
        .status(400)
        .json(responseData('WEBHOOK_ERROR', error.message, req, false))
    }
  }
}
