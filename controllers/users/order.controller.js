const { responseData } = require('../../helpers/responseData')
const orderService = require('../../services/users/order.services')

module.exports = {
  //  User: Create Stripe PaymentIntent(s)
  createPaymentIntent: async (req, res) => {
    try {
      await orderService.createPaymentForOrder(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.json(responseData(msg, {}, req, false))
    }
  },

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






  orderList: async (req, res) => {
    try {
      await orderService.orderList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  orderDetail: async (req, res) => {
    try {
      await orderService.orderDetail(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  returnOrder: async (req, res) => {
    try {
      await orderService.returnOrder(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  returnOrderList: async (req, res) => {
    try {
      await orderService.returnOrderList(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
  returnOrderDetail: async (req, res) => {
    try {
      await orderService.returnOrderDetail(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  },
    cancelOrder: async (req, res) => {
    try {
      await orderService.cancelOrder(req, res)
    } catch (err) {
      const msg = err.message || 'SOMETHING_WENT_WRONG'
      return res.status(422).json(responseData(msg, {}, req))
    }
  }

}
