const { responseData } = require('../../helpers/responseData')
const orderService = require('../../services/admins/order.services')

module.exports = {
  //  Admin: Capture manual auth payment
  capturePayment: async (req, res) => {
    try {
      await orderService.capturePayment(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.json(responseData(msg, {}, req, false))
    }
  },

  //  Admin: Refund
  refundPayment: async (req, res) => {
    try {
      await orderService.refundPayment(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.json(responseData(msg, {}, req, false))
    }
  },

  /** ------------------------------------------
   * Webhook (from Stripe)
   * Webhook controller should verify signature first,
   * then pass event to this method.
   ------------------------------------------- */
  handleWebhookEvent: async (req, res) => {
    try {
      const event = req.stripeEvent // webhook controller sets this
      const result = await orderService.handleStripeEvent(event)

      // Stripe MUST receive 200 on success
      return res.status(200).send({ received: true, ...result })
    } catch (err) {
      return res.status(500).send({ error: err.message })
    }
  },

}
