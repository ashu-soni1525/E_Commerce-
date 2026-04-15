/**
 * Stripe Payment Controller
 * Handles user payment initiation, admin payment operations,
 * and delegates logic to stripe.service.js
 */

const { responseData } = require('../../helpers/responseData');
const stripeService = require('../../services/payment/stripe/stripe.service');
const Order = require('../../models/order.model');

module.exports = {

  /* ----------------------------------------------------
     USER: Create PaymentIntent for a single suborder
  ---------------------------------------------------- */
  createPaymentIntent: async (req, res) => {
    try {
      const { orderId } = req.body;
      const userId = req.user?._id;

      if (!orderId) {
        return res.json(responseData('ORDER_ID_REQUIRED', {}, req, false));
      }

      const order = await Order.findOne({
        _id: orderId,
        userId,
        deletedAt: null
      });

      if (!order) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false));
      }

      const result = await stripeService.createPaymentIntent({
        order,
        amount: order.finalAmount,
        customerEmail: order.shippingAddress?.email
      });

      if (!result.ok) {
        return res.json(responseData('STRIPE_PI_FAILED', result.message, req, false));
      }

      return res.json(
        responseData('STRIPE_PAYMENT_INTENT_CREATED', result.intent, req, true)
      );
    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', error.message, req, false));
    }
  },

  /* ----------------------------------------------------
     USER: Retrieve PaymentIntent status
  ---------------------------------------------------- */
  getPaymentIntent: async (req, res) => {
    try {
      const { paymentIntentId } = req.params;

      const result = await stripeService.retrievePaymentIntent(paymentIntentId);
      if (!result.ok) {
        return res.json(responseData('STRIPE_RETRIEVE_FAILED', result.message, req, false));
      }

      return res.json(responseData('GET_STRIPE_PI', result.intent, req, true));

    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', error.message, req, false));
    }
  },

  /* ----------------------------------------------------
     ADMIN: Refund a payment
  ---------------------------------------------------- */
  adminRefund: async (req, res) => {
    try {
      const { orderId, amount, reason } = req.body;

      const order = await Order.findOne({ _id: orderId });
      if (!order) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false));
      }

      if (!order.paymentIntentId) {
        return res.json(responseData('NO_PAYMENT_INTENT_FOUND', {}, req, false));
      }

      const result = await stripeService.createRefund({
        order,
        amount,
        reason
      });

      if (!result.ok) {
        return res.json(responseData('REFUND_FAILED', result.message, req, false));
      }

      return res.json(
        responseData('REFUND_SUCCESS', result.refund, req, true)
      );

    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', error.message, req, false));
    }
  },

  /* ----------------------------------------------------
     ADMIN: Cancel PaymentIntent
  ---------------------------------------------------- */
  cancelPaymentIntent: async (req, res) => {
    try {
      const { paymentIntentId } = req.body;

      const result = await stripeService.cancelPaymentIntent(paymentIntentId);
      if (!result.ok) {
        return res.json(responseData('STRIPE_CANCEL_FAILED', result.message, req, false));
      }

      return res.json(
        responseData('STRIPE_PI_CANCELLED', result.intent, req, true)
      );

    } catch (error) {
      return res.json(responseData('ERROR_OCCUR', error.message, req, false));
    }
  }

};
