const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const Settlement = require('../../models/settlement.model') // optional but future use

const mongoose = require('mongoose')
const { responseData } = require('../../helpers/responseData')
const Order = require('../../models/order.model')

const inventoryService = require('../merchant/inventory.services') // ensure exists
const stripeService = require('../payment/stripe/stripe.service') // abstraction over Stripe SDK
const RefundModel = require('../../models/refund.model')
const Return = require('../../models/return.model')

const orderEvents = require('../../events/order.events')

const ObjectId = mongoose.Types.ObjectId

const EventLog = require('../../models/eventLog.model') // used for webhook idempotency
const logger = require('../../core/logger')
// const { PAYMENT_STATUS, ORDER_STATUS } = require('../../core/enums') || {
const { PAYMENT_STATUS, ORDER_STATUS } = {
  PAYMENT_STATUS: {
    PENDING: 'pending',
    AUTHORIZED: 'authorized',
    PAID: 'paid',
    FAILED: 'failed',
    REFUNDED: 'refunded',
    PARTIALLY_REFUNDED: 'partially_refunded',
    CHARGEBACK: 'chargeback'
  },
  ORDER_STATUS: {
    CREATED: 'created',
    CONFIRMED: 'confirmed',
    PROCESSING: 'processing',
    CANCELLED: 'cancelled'
  }
}

const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? ObjectId(id) : null)

/**
 * Find orders (parent+sub) by paymentIntentId (could be on parent or suborder)
 */

module.exports = {
  /**
   * capturePayment
   * For capture_method=manual flows. Admin triggers capture by orderId or paymentIntentId.
   * This calls Stripe capture and updates DB accordingly.
   */
  capturePayment: async (req, res) => {
    try {
      const { paymentIntentId, orderId } = req.body || {}
      if (!paymentIntentId && !orderId)
        return res.json(responseData('INVALID_CAPTURE_PARAMS', {}, req, false))

      // find PI if only orderId provided
      let paymentIntent = paymentIntentId
      if (!paymentIntent) {
        const order = await Order.findById(toObjectId(orderId)).lean()
        if (!order || !order.paymentIntentId)
          return res.json(
            responseData('PAYMENT_INTENT_NOT_FOUND', {}, req, false)
          )
        paymentIntent = order.paymentIntentId
      }

      // call stripe capture
      const captured = await stripeService.capturePaymentIntent(paymentIntent)
      if (!captured || !captured.id) {
        return res.json(
          responseData('STRIPE_CAPTURE_FAILED', captured || {}, req, false)
        )
      }

      // update DB: mark as paid/authorized depending on flow
      const session = await mongoose.startSession()
      try {
        session.startTransaction()
        // update order(s) with capture info
        const order = await Order.findOne({
          paymentIntentId: paymentIntent
        }).session(session)
        if (order) {
          await Order.updateOne(
            { _id: order._id },
            {
              $set: {
                paymentStatus: PAYMENT_STATUS.PAID,
                status: ORDER_STATUS.CONFIRMED
              },
              $push: {
                statusHistory: {
                  status: ORDER_STATUS.CONFIRMED,
                  comment: 'Payment captured',
                  createdAt: new Date()
                }
              }
            }
          ).session(session)

          // confirm stock
          // await inventoryService.confirmOrderStock(
          //   {},
          //   { orderId: order._id },
          //   { session }
          // )
        } else {
          // if not on a single order, try to find parent with metadata
          const parent = await Order.findOne({
            'paymentMeta.paymentIntents.paymentIntentId': paymentIntent
          }).session(session)
          if (parent) {
            await Order.updateOne(
              { _id: parent._id },
              {
                $set: {
                  paymentStatus: PAYMENT_STATUS.PAID,
                  status: ORDER_STATUS.CONFIRMED
                },
                $push: {
                  statusHistory: {
                    status: ORDER_STATUS.CONFIRMED,
                    comment: 'Payment captured (parent)',
                    createdAt: new Date()
                  }
                }
              }
            ).session(session)
            // await inventoryService.confirmOrderStock(
            //   {},
            //   { orderId: parent._id },
            //   { session }
            // )
          }
        }

        await session.commitTransaction()
        session.endSession()
      } catch (dbErr) {
        try {
          await session.abortTransaction()
        } catch (e) {}
        session.endSession()
        logger && logger.error('DB update failed after capture', dbErr)
        return res.json(
          responseData('ERROR_OCCUR', dbErr.message || dbErr, req, false)
        )
      }

      return res.json(responseData('PAYMENT_CAPTURED', captured, req, true))
    } catch (err) {
      logger && logger.error('capturePayment error', err)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  refundPayment: async (req, res) => {
    const session = await mongoose.startSession()
    try {
      const { returnId } = req.params
      const { reason } = req.body || {}

      if (!mongoose.Types.ObjectId.isValid(returnId)) {
        return res.json(responseData('INVALID_RETURN_ID', {}, req, false))
      }

      session.startTransaction()

      /* ======================================================
       1. LOAD RETURN (SOURCE OF TRUTH)
    ====================================================== */
      const returnDoc = await Return.findById(returnId).session(session)
      if (!returnDoc) {
        await session.abortTransaction()
        return res.json(responseData('RETURN_NOT_FOUND', {}, req, false))
      }

      const subOrderId = returnDoc.subOrderId

      /* ======================================================
       2. LOAD ORDER
    ====================================================== */
      const order = await Order.findById(subOrderId).session(session)
      if (!order) {
        await session.abortTransaction()
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
      }

      if (!order.chargeIds?.length) {
        await session.abortTransaction()
        return res.json(responseData('CHARGE_NOT_FOUND', {}, req, false))
      }

      const chargeId = order.chargeIds[0]

      /* ======================================================
       3. CALCULATE REFUND AMOUNT (FROM RETURN ITEMS)
    ====================================================== */
      const refundMajor = returnDoc.items.reduce(
        (sum, i) => sum + Number(i.refundAmount || 0),
        0
      )

      if (refundMajor <= 0) {
        await session.abortTransaction()
        return res.json(responseData('INVALID_REFUND_AMOUNT', {}, req, false))
      }

      const refundMinor = Math.round(refundMajor * 100)

      /* ======================================================
       4. STRIPE REFUND
    ====================================================== */
      const stripeResult = await stripeService.createRefund({
        chargeId,
        amountMinor: refundMinor,
        reason: reason || 'requested_by_customer'
      })

      if (!stripeResult?.ok || !stripeResult.refund) {
        await session.abortTransaction()
        return res.json(
          responseData('STRIPE_REFUND_FAILED', stripeResult || {}, req, false)
        )
      }

      const refund = stripeResult.refund

      /* ======================================================
       5. UPDATE ORDER
    ====================================================== */
      order.refunds.push({
        id: refund.id,
        amount: refundMinor,
        reason,
        createdAt: new Date()
      })

      order.refundedAmountMinor =
        Number(order.refundedAmountMinor || 0) + refundMinor

      order.totalRefundedAmount = order.refundedAmountMinor / 100
      
      // ------------------------------
      // DERIVE ORDER STATUS FROM ITEMS
      // ------------------------------
      const totalItems = order.items.length

      const returnedItemCount = order.items.filter(
        (it) => it.return?.returnId
      ).length

      if (returnedItemCount === totalItems) {
        order.status = 'returned'
      } else if (returnedItemCount > 0) {
        order.status = 'partially_returned'
      } else {
        // do not downgrade delivered order
        order.status = order.status
      }

      // Payment status logic
      if (order.refundedAmountMinor >= order.finalAmount * 100) {
        order.paymentStatus = 'refunded'
      } else {
        order.paymentStatus = 'partially_refunded'
      }

      if (order.isSettled === true) {
        order.meta = order.meta || {}
        order.meta.refundAfterSettlement = true
      }

      await order.save({ session })

      /* ======================================================
       6. WALLET ADJUSTMENT (ENTERPRISE SAFE)
    ====================================================== */
      const wallet = await MerchantWallet.findOne({
        merchantId: order.merchantId
      }).session(session)

      if (wallet) {
        wallet.availableBalance = Math.max(
          0,
          wallet.availableBalance - refundMajor
        )

        const balanceBefore = wallet.availableBalance + refundMajor

        const balanceAfter = wallet.availableBalance

        await wallet.save({ session })

        await WalletTransaction.create(
          [
            {
              merchantId: order.merchantId,
              type: 'refund_deduction',
              direction: 'debit',
              amount: refundMajor,
              balanceBefore,
              balanceAfter,
              referenceId: order._id,
              referenceType: 'order',
              description: `Refund for order ${order.orderNumber}`
            }
          ],
          { session }
        )
      }

      /* ======================================================
       7. UPDATE RETURN (AUTO COMPLETE)
    ====================================================== */
      for (const item of returnDoc.items) {
        item.payment = {
          refundId: refund.id,
          refundAmount: item.refundAmount,
          refundedAt: new Date()
        }
        item.status = 'COMPLETED'
        item.statusHistory.push({
          status: 'COMPLETED',
          updatedAt: new Date()
        })
      }

      returnDoc.status = 'completed'
      await returnDoc.save({ session })

      /* ======================================================
       8. EVENT LOG
    ====================================================== */
      await EventLog.create(
        [
          {
            eventId: `refund_${refund.id}`,
            type: 'refund',
            processedAt: new Date(),
            meta: {
              refundId: refund.id,
              returnId,
              orderId: order._id
            }
          }
        ],
        { session }
      )

      await session.commitTransaction()
      session.endSession()

      return res.json(
        responseData('REFUND_COMPLETED', { refundId: refund.id }, req, true)
      )
    } catch (err) {
      await session.abortTransaction()
      session.endSession()
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  /**
   * webhookEventHandler helper
   * Called by controller to route incoming stripe webhook events to handlers in this service.
   * It verifies idempotency (EventLog) and routes to the functions above.
   *
   * event: raw stripe event object
   */
  handleStripeEvent: async (event) => {
    try {
      // Basic routing
      const type = event.type
      if (type === 'payment_intent.succeeded') {
        return await module.exports.handlePaymentIntentSucceeded(event)
      } else if (
        type === 'payment_intent.payment_failed' ||
        type === 'charge.failed'
      ) {
        return await module.exports.handlePaymentIntentFailed(event)
      } else if (type === 'charge.refunded') {
        // Optionally update DB refunds; stripe will deliver charge.refunded
        const charge = event.data.object
        // you can fetch paymentIntent id via charge.payment_intent
        const paymentIntentId = charge.payment_intent
        // Mark refunds similarly to refundPayment path (but prefer using stripe service to look up refund)
        // For brevity: create EventLog only (detailed refund handling happens in refundPayment)
        await EventLog.create({
          eventId: event.id,
          type,
          processedAt: new Date(),
          meta: { charge: charge.id }
        })
        return { ok: true }
      } else if (
        type === 'charge.dispute.created' ||
        type.startsWith('dispute.')
      ) {
        // mark order(s) as CHARGEBACK and notify admin
        // find paymentIntent or charge and mark order/payment as CHARGEBACK
        const charge = event.data.object
        const paymentIntentId = charge.payment_intent
        const order = await Order.findOne({ paymentIntentId })
        if (order) {
          await Order.updateOne(
            { _id: order._id },
            {
              $set: {
                paymentStatus: PAYMENT_STATUS.CHARGEBACK,
                status: ORDER_STATUS.CANCELLED
              },
              $push: {
                statusHistory: {
                  status: ORDER_STATUS.CANCELLED,
                  comment: 'Chargeback initiated',
                  createdAt: new Date()
                }
              }
            }
          )
        }
        await EventLog.create({
          eventId: event.id,
          type,
          processedAt: new Date(),
          meta: { charge: charge.id }
        })
        return { ok: true }
      } else {
        // unknown event: log and ack (Stripe retries are harmless)
        await EventLog.create({
          eventId: event.id,
          type,
          processedAt: new Date(),
          meta: { note: 'unhandled_event' }
        })
        logger && logger.info('Unhandled stripe event type', type)
        return { ok: true }
      }
    } catch (err) {
      logger && logger.error('handleStripeEvent error', err)
      throw err
    }
  }
}
