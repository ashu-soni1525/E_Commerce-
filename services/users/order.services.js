const mongoose = require('mongoose')
const moment = require('moment')
const { responseData } = require('../../helpers/responseData')
const Order = require('../../models/order.model')
const Return = require('../../models/return.model')
const CancelOrder = require('../../models/cancellation.model')

const MerchantWallet = require('../../models/merchantWallet.model')
const WalletTransaction = require('../../models/walletTransaction.model')
const { calculateCommission } = require('../finance/commission.service')
const PlatformCommission = require('../../models/platformCommission.model')
const RefundModel = require('../../models/refund.model')

const returnEvents = require('../../events/return.events')
const orderEvents = require('../../events/order.events')

const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

const inventoryService = require('./inventory.services') // ensure exists
const stripeService = require('../payment/stripe/stripe.service') // abstraction over Stripe SDK
const { isEmpty } = require('lodash')
const { cancelAllowedStatus } = require('../../helpers/constant')
// const config = require('../../config')
const { generateCartChecksum } = require('../../helpers/helper') // optional helper

const ObjectId = mongoose.Types.ObjectId

const Merchant = require('../../models/merchant.model')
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

// NOTE: This file depends on:
//  *  - ../payments/stripe.service (stripeService)
//  *  - ../users/inventory.services (inventoryService)
//  *  - models: Order, Merchant, EventLog
//  *
//  * The service tries to be idempotent and transactional where possible.

const isValidId = (id) => id && ObjectId.isValid(id)
const toObjectId = (id) => (isValidId(id) ? ObjectId(id) : null)

/**
 * Find orders (parent+sub) by paymentIntentId (could be on parent or suborder)
 */
async function findOrdersByPaymentIntent(paymentIntentId) {
  // search parent and suborders
  const parent = await Order.findOne({ paymentIntentId }).lean()
  if (parent) return { parent, suborders: [] }

  // maybe paymentIntentId stored on suborder
  const sub = await Order.findOne({ paymentIntentId }).lean()
  if (!sub) return null

  let parentOrder = null
  if (sub.parentOrderId)
    parentOrder = await Order.findById(sub.parentOrderId).lean()
  return { parent: parentOrder, suborders: [sub] }
}

module.exports = {
  createPaymentForOrder: async (req, res) => {
    try {
      const userId = req.user?._id
      const { parentOrderId, idempotencyKey: providedKey } = req.body || {}

      if (!userId) return res.json(responseData('UNAUTHORIZED', {}, req, false))
      if (!parentOrderId || !isValidId(parentOrderId))
        return res.json(responseData('INVALID_PARENT_ORDER', {}, req, false))

      const parentOrder = await Order.findById(toObjectId(parentOrderId)).lean()
      if (!parentOrder)
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))

      // if already paid/authorized, return existing paymentMeta
      if (
        parentOrder.paymentStatus === PAYMENT_STATUS.PAID ||
        parentOrder.paymentStatus === PAYMENT_STATUS.AUTHORIZED
      ) {
        return res.json(
          responseData(
            'ORDER_ALREADY_PAID_OR_AUTHORIZED',
            parentOrder.paymentMeta || {},
            req,
            true
          )
        )
      }

      // collect suborders
      const subOrderIds = Array.isArray(parentOrder.subOrders)
        ? parentOrder.subOrders
        : []
      const suborders = subOrderIds.length
        ? await Order.find({ _id: { $in: subOrderIds } }).lean()
        : []

      console.log(
        '📄 SUBORDERS FROM DB (BEFORE STRIPE)',
        suborders.map((o) => ({
          orderId: o._id.toString(),
          subTotal: o.subTotal,
          shippingAmount: o.shippingAmount,
          discountAmount: o.discountAmount,
          totalAmount: o.totalAmount,
          finalAmount: o.finalAmount
        }))
      )

      // prepare targets: if no suborders, treat parent as single-charge suborder
      const chargeTargets = (suborders.length ? suborders : [parentOrder])
        .map((s) => {
          const payable = Math.max(
            0,
            Number(
              (
                s.finalAmount ??
                s.subTotal + s.shippingAmount - (s.discountAmount || 0)
              ).toFixed(2)
            )
          )
          if (payable <= 0) {
            return {
              orderId: s._id.toString(),
              merchantId: s.merchantId ? s.merchantId.toString() : null,
              amount: 0,
              skipPayment: true
            }
          }

          console.log('💳 STRIPE PAYABLE CALC', {
            orderId: s._id.toString(),
            subTotal: s.subTotal,
            shipping: s.shippingAmount,
            discount: s.discountAmount,
            finalAmount: s.finalAmount,
            computedPayable: payable,
            stripeAmount: Math.round(payable * 100)
          })

          return {
            orderId: s._id.toString(),
            merchantId: s.merchantId ? s.merchantId.toString() : null,
            amount: Math.round(payable * 100), // amount in paise/cents
            currency: (
              s.currency ||
              parentOrder.currency ||
              'INR'
            ).toLowerCase(),
            metadata: {
              parentOrderId: parentOrder._id.toString(),
              subOrderId: s._id.toString(),
              userId: userId.toString()
            }
          }
        })
        .filter(Boolean)

      // generate idempotency key if not provided
      const cartKey = providedKey || `checkout_${userId}_${parentOrder._id}`

      // Use stripeService to create PaymentIntents per target. stripeService should be idempotent when given same key
      const paymentIntentResults = []

      // for (const t of chargeTargets) {
      //   const pi = await stripeService.createPaymentIntent({
      //     amount: t.amount,
      //     currency: t.currency,
      //     metadata: { ...t.metadata, merchantId: t.merchantId },

      //     // FIXED: UNIQUE IDEMPOTENCY KEY
      //     idempotencyKey: `${cartKey}_${t.orderId}_${Date.now()}`,

      //     merchantId: t.merchantId
      //   })

      //   if (!pi.ok) {
      //     logger.error('❌ STRIPE FAILED:', pi.message)
      //     return res.json(responseData('STRIPE_PI_FAILED', pi, req, false))
      //   }

      //   paymentIntentResults.push({
      //     orderId: t.orderId,
      //     merchantId: t.merchantId,
      //     paymentIntentId: pi.id,
      //     clientSecret: pi.clientSecret,
      //     amount: t.amount
      //   })
      // }

      for (const t of chargeTargets.filter((t) => !t.skipPayment)) {
        const pi = await stripeService.createPaymentIntent({
          amount: t.amount,
          currency: t.currency,
          metadata: { ...t.metadata, merchantId: t.merchantId },
          idempotencyKey: `${cartKey}_${t.orderId}`,
          merchantId: t.merchantId
        })

        if (!pi.ok) {
          return res.json(responseData('STRIPE_PI_FAILED', pi, req, false))
        }

        paymentIntentResults.push({
          orderId: t.orderId,
          merchantId: t.merchantId,
          paymentIntentId: pi.id,
          clientSecret: pi.clientSecret,
          amount: t.amount
        })
      }

      // console.log('INTENT--', paymentIntentResults)
      logger.info(
        '✅ FINAL PAYMENT INTENT RESULTS:',
        JSON.stringify(paymentIntentResults, null, 2)
      )

      // persist paymentIntent info into DB in a transaction
      const session = await mongoose.startSession()
      try {
        session.startTransaction()
        // Save payment metadata on parent and related suborders
        await Order.updateOne(
          { _id: parentOrder._id },
          {
            $set: {
              paymentProvider: 'stripe',
              paymentMeta: {
                paymentIntents: paymentIntentResults.map((p) => ({
                  orderId: p.orderId,
                  paymentIntentId: p.paymentIntentId,
                  amount: p.amount
                })),
                idempotencyKey: cartKey
              },
              paymentAttemptAt: new Date()
            }
          }
        ).session(session)

        // attach per-suborder PI (if suborder exists)
        for (const pi of paymentIntentResults) {
          await Order.updateOne(
            { _id: toObjectId(pi.orderId) },
            {
              $set: {
                paymentProvider: 'stripe',
                paymentIntentId: pi.paymentIntentId,
                paymentMeta: { amount: pi.amount },
                paymentAttemptAt: new Date()
              }
            }
          ).session(session)
        }

        await session.commitTransaction()
        session.endSession()
      } catch (dbErr) {
        try {
          await session.abortTransaction()
        } catch (e) {}
        session.endSession()
        logger &&
          logger.error(
            'DB update after PI creation failed; attempting to cancel payment intents',
            dbErr
          )

        // attempt to cancel created PaymentIntents to avoid orphaned intents (best-effort)
        try {
          for (const pi of paymentIntentResults) {
            await stripeService.cancelPaymentIntent(pi.paymentIntentId, {
              reason: 'db_failure_cleanup'
            })
          }
        } catch (cancelErr) {
          logger &&
            logger.error(
              'Failed to cancel payment intents after DB failure',
              cancelErr
            )
        }

        return res.json(
          responseData('ERROR_OCCUR', dbErr.message || dbErr, req, false)
        )
      }

      if (!paymentIntentResults.length) {
        return res.json(
          responseData('NO_PAYMENT_INTENTS_CREATED', {}, req, false)
        )
      }

      // Return client secrets to the controller for client confirmation
      return res.json(
        responseData(
          'PAYMENT_INTENTS_CREATED',
          {
            parentOrderId: parentOrder._id,
            paymentIntents: paymentIntentResults.map((p) => ({
              orderId: p.orderId,
              paymentIntentId: p.paymentIntentId,
              clientSecret: p.clientSecret,
              amount: p.amount
            }))
          },
          req,
          true
        )
      )
    } catch (err) {
      logger && logger.error('createPaymentForOrder error', err)
      return res.json(
        responseData('ERROR_OCCUR', err.message || err, req, false)
      )
    }
  },

  handlePaymentIntentSucceeded: async (event) => {
    try {
      const evtId = event.id
      const pi = event?.data?.object
      if (!pi) throw new Error('INVALID_EVENT_PAYLOAD')

      // 🔒 Idempotency
      const existing = await EventLog.findOne({ eventId: evtId }).lean()
      if (existing) {
        logger?.info('Stripe event already processed', evtId)
        return { ok: true, message: 'EVENT_ALREADY_PROCESSED' }
      }

      const paymentIntentId = pi.id

      // 🔍 Find order (sub or parent)
      let order = await Order.findOne({ paymentIntentId })
      if (!order) {
        order = await Order.findOne({
          'paymentMeta.paymentIntents.paymentIntentId': paymentIntentId
        })
      }

      if (!order) {
        logger?.warn('No order found for paymentIntent', paymentIntentId)
        await EventLog.create({
          eventId: evtId,
          type: event.type,
          processedAt: new Date(),
          meta: { note: 'no_order_found', paymentIntentId }
        })
        return { ok: false, message: 'ORDER_NOT_FOUND' }
      }

      const session = await mongoose.startSession()

      try {
        session.startTransaction()

        // 🔍 Try suborder first
        const suborder = await Order.findOne({ paymentIntentId }).session(
          session
        )

        if (suborder) {
          /**
           * ================================
           * COMMISSION CALCULATION FIRST
           * ================================
           */
          const orderAmount = Number(suborder.finalAmount || 0)

          const { commission, gatewayFee, gst, tds, merchantPayable } =
            await calculateCommission(orderAmount)

          const activeCommission = await PlatformCommission.findOne({
            isActive: true
          }).lean()

          /**
           * ================================
           * ORDER STATUS UPDATE
           * ================================
           */
          await Order.updateOne(
            { _id: suborder._id },
            {
              $set: {
                paymentStatus: PAYMENT_STATUS.PAID,
                status: ORDER_STATUS.CONFIRMED,
                financials: {
                  commission: {
                    percentage: activeCommission?.commissionPercentage || 0,
                    amount: commission
                  },
                  gatewayFee: {
                    percentage: activeCommission?.gatewayFeePercentage || 0,
                    amount: gatewayFee
                  },
                  gst: {
                    percentage: activeCommission?.gstPercentage || 0,
                    amount: gst
                  },
                  tds: {
                    percentage: activeCommission?.tdsPercentage || 0,
                    amount: tds
                  },
                  merchantPayable
                }
              },
              $push: {
                statusHistory: {
                  status: ORDER_STATUS.CONFIRMED,
                  comment: 'Payment succeeded (stripe)',
                  createdAt: new Date()
                }
              }
            }
          ).session(session)

          /**
           * ================================
           *  INVENTORY CONFIRM
           * ================================
           */
          await inventoryService.confirmOrderStock(
            {},
            { orderId: suborder._id },
            { session }
          )

          /**
           * ================================
           *  MERCHANT WALLET CREDIT
           * ================================
           */
          let wallet = await MerchantWallet.findOne({
            merchantId: suborder.merchantId
          }).session(session)

          //  CAPTURE BALANCE BEFORE CHANGE
          const balanceBefore =
            (wallet?.availableBalance || 0) +
            (wallet?.pendingBalance || 0) +
            (wallet?.reserveBalance || 0)

          if (!wallet) {
            const created = await MerchantWallet.create(
              [
                {
                  merchantId: suborder.merchantId,
                  pendingBalance: merchantPayable,
                  availableBalance: 0,
                  reserveBalance: 0
                }
              ],
              { session }
            )
            wallet = created[0]
          } else {
            wallet.pendingBalance += merchantPayable
            await wallet.save({ session })
          }

          //  BALANCE AFTER UPDATE
          const balanceAfter =
            (wallet.availableBalance || 0) +
            (wallet.pendingBalance || 0) +
            (wallet.reserveBalance || 0)

          //  WALLET TRANSACTION (SCHEMA SAFE)
          await WalletTransaction.create(
            [
              {
                merchantId: suborder.merchantId,
                type: 'order_credit',
                direction: 'credit', //  REQUIRED
                amount: merchantPayable,
                balanceBefore, //  REQUIRED
                balanceAfter,
                referenceId: suborder._id,
                referenceType: 'order',
                description:
                  'Order credited after commission & gateway deduction'
              }
            ],
            { session }
          )

          /**
           * ================================
           *  PARENT ORDER CHECK
           * ================================
           */
          if (suborder.parentOrderId) {
            const parent = await Order.findById(suborder.parentOrderId).session(
              session
            )
            if (parent) {
              const siblings = await Order.find({
                _id: { $in: parent.subOrders }
              }).session(session)

              const allPaid = siblings.every(
                (s) =>
                  s.paymentStatus === PAYMENT_STATUS.PAID ||
                  s._id.equals(suborder._id)
              )

              if (allPaid) {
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
                        comment: 'All suborders paid',
                        createdAt: new Date()
                      }
                    }
                  }
                ).session(session)
              }
            }
          }
        } else {
          /**
           * ================================
           *  PARENT ONLY PAYMENT
           * ================================
           */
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
                  comment: 'Payment succeeded (stripe)',
                  createdAt: new Date()
                }
              }
            }
          ).session(session)

          await inventoryService.confirmOrderStock(
            {},
            { orderId: order._id },
            { session }
          )
        }

        /**
         * ================================
         *  EVENT LOG
         * ================================
         */
        await EventLog.create(
          [
            {
              eventId: evtId,
              type: event.type,
              processedAt: new Date(),
              meta: { paymentIntentId }
            }
          ],
          { session }
        )

        await session.commitTransaction()
        session.endSession()

        return { ok: true, message: 'PAYMENT_HANDLED' }
      } catch (err) {
        await session.abortTransaction()
        session.endSession()
        logger?.error('handlePaymentIntentSucceeded transactional error', err)
        throw err
      }
    } catch (err) {
      logger?.error('handlePaymentIntentSucceeded error', err)
      throw err
    }
  },

  /**
   * handlePaymentIntentFailed
   * Called by webhook when payment_intent.payment_failed or similar occurs.
   * Releases reservations and marks orders failed.
   */
  handlePaymentIntentFailed: async (event) => {
    try {
      const evtId = event.id
      const pi = event.data && event.data.object ? event.data.object : null
      if (!pi) throw new Error('INVALID_EVENT_PAYLOAD')

      // idempotency check
      const existing = await EventLog.findOne({ eventId: evtId }).lean()
      if (existing) {
        logger && logger.info('Stripe failure event already processed', evtId)
        return { ok: true, message: 'EVENT_ALREADY_PROCESSED' }
      }

      const paymentIntentId = pi.id
      // Find linked order(s)
      let order = await Order.findOne({ paymentIntentId: paymentIntentId })
      if (!order)
        order = await Order.findOne({
          'paymentMeta.paymentIntents.paymentIntentId': paymentIntentId
        })

      if (!order) {
        logger &&
          logger.warn(
            'No order found for failed paymentIntent',
            paymentIntentId
          )
        await EventLog.create({
          eventId: evtId,
          type: event.type,
          processedAt: new Date(),
          meta: { note: 'no_order_found', paymentIntentId }
        })
        return { ok: false, message: 'ORDER_NOT_FOUND' }
      }

      const session = await mongoose.startSession()
      try {
        session.startTransaction()

        // If this PI belongs to a suborder, mark that suborder failed
        const suborder = await Order.findOne({
          paymentIntentId: paymentIntentId
        }).session(session)
        if (suborder) {
          await Order.updateOne(
            { _id: suborder._id },
            {
              $set: {
                paymentStatus: PAYMENT_STATUS.FAILED,
                status: ORDER_STATUS.CANCELLED
              },
              $push: {
                statusHistory: {
                  status: ORDER_STATUS.CANCELLED,
                  comment: 'Payment failed',
                  createdAt: new Date()
                }
              }
            }
          ).session(session)

          // release reserved stock for that suborder
          await inventoryService.releaseOrderStock(
            {},
            { orderId: suborder._id },
            { session }
          )
        } else {
          // treat parent-level failure
          await Order.updateOne(
            { _id: order._id },
            {
              $set: {
                paymentStatus: PAYMENT_STATUS.FAILED,
                status: ORDER_STATUS.CANCELLED
              },
              $push: {
                statusHistory: {
                  status: ORDER_STATUS.CANCELLED,
                  comment: 'Payment failed',
                  createdAt: new Date()
                }
              }
            }
          ).session(session)

          await inventoryService.releaseOrderStock(
            {},
            { orderId: order._id },
            { session }
          )
        }

        // Persist event processed
        await EventLog.create(
          [
            {
              eventId: evtId,
              type: event.type,
              processedAt: new Date(),
              meta: { paymentIntentId }
            }
          ],
          { session }
        )

        await session.commitTransaction()
        session.endSession()
        return { ok: true, message: 'PAYMENT_FAILED_HANDLED' }
      } catch (procErr) {
        try {
          await session.abortTransaction()
        } catch (e) {}
        session.endSession()
        logger &&
          logger.error('handlePaymentIntentFailed transactional error', procErr)
        throw procErr
      }
    } catch (err) {
      logger && logger.error('handlePaymentIntentFailed error', err)
      throw err
    }
  },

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
          await inventoryService.confirmOrderStock(
            {},
            { orderId: order._id },
            { session }
          )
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
            await inventoryService.confirmOrderStock(
              {},
              { orderId: parent._id },
              { session }
            )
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

  /**
   * refundPayment
   * Admin-initiated refund by orderId or chargeId.
   * body: { orderId?, chargeId?, amount (in minor unit), reason?, metadata? }
   */
  refundPayment: async (req, res) => {
    try {
      const { orderId, chargeId, amount, reason } = req.body || {}

      if (!orderId && !chargeId) {
        return res.json(responseData('INVALID_REFUND_PARAMS', {}, req, false))
      }

      // Identify Order + Charge
      let targetOrder = null
      let targetChargeId = chargeId || null

      if (orderId) {
        targetOrder = await Order.findById(toObjectId(orderId)).lean()
        if (!targetOrder) {
          return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
        }

        // Prefer chargeIds saved on order
        if (!targetChargeId) {
          targetChargeId =
            (targetOrder.chargeIds &&
              targetOrder.chargeIds.length &&
              targetOrder.chargeIds[0]) ||
            null
        }
      }

      if (!targetChargeId) {
        return res.json(responseData('CHARGE_NOT_FOUND', {}, req, false))
      }

      //  Determine Refund Amount (minor units)
      let refundAmountMinor = 0

      if (typeof amount === 'number' && amount > 0) {
        refundAmountMinor = Math.round(amount) // already minor units
      } else if (targetOrder) {
        const alreadyRefunded = Number(targetOrder.refundedAmountMinor || 0)
        const orderTotalMinor = Math.round(
          Number(targetOrder.finalAmount || targetOrder.totalAmount || 0) * 100
        )

        refundAmountMinor = orderTotalMinor - alreadyRefunded

        if (refundAmountMinor <= 0) {
          return res.json(responseData('NOTHING_TO_REFUND', {}, req, false))
        }
      } else {
        return res.json(responseData('INVALID_REFUND_AMOUNT', {}, req, false))
      }

      //  Stripe Refund
      const stripeResult = await stripeService.createRefund({
        chargeId: targetChargeId,
        amountMinor: refundAmountMinor,
        reason
      })

      if (!stripeResult?.ok || !stripeResult.refund) {
        return res.json(
          responseData('STRIPE_REFUND_FAILED', stripeResult || {}, req, false)
        )
      }

      const refund = stripeResult.refund
      const refundMinor = Number(refund.amount || refundAmountMinor)

      //  DB Transaction (atomic)
      const session = await mongoose.startSession()
      try {
        session.startTransaction()

        // Reload inside transaction
        const order = targetOrder
          ? await Order.findById(targetOrder._id).session(session)
          : await Order.findOne({ chargeIds: targetChargeId }).session(session)

        if (!order) {
          await session.abortTransaction()
          session.endSession()
          return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
        }

        const orderTotalMajor = Number(
          order.finalAmount || order.totalAmount || 0
        )
        const orderTotalMinor = Math.round(orderTotalMajor * 100)

        const prevRefundMinor = Number(order.refundedAmountMinor || 0)
        let newRefundedMinor = prevRefundMinor + refundMinor

        if (newRefundedMinor > orderTotalMinor)
          newRefundedMinor = orderTotalMinor // hard cap

        // 4.1 Update order refund history
        const refundRecord = {
          id: refund.id,
          amount: refundMinor,
          reason: reason || refund.reason || '',
          createdAt: new Date()
        }

        if (!Array.isArray(order.refunds)) order.refunds = []
        order.refunds.push(refundRecord)
        order.refundedAmountMinor = newRefundedMinor

        if (newRefundedMinor >= orderTotalMinor) {
          order.paymentStatus = PAYMENT_STATUS.REFUNDED
          order.status = ORDER_STATUS.CANCELLED
        } else {
          order.paymentStatus = PAYMENT_STATUS.PARTIALLY_REFUNDED
        }

        await order.save({ session })

        // 4.2 Adjust Merchant Wallet
        if (order.merchantId) {
          const wallet = await MerchantWallet.findOne({
            merchantId: order.merchantId
          }).session(session)

          if (wallet) {
            const merchantGrossMajor = Number(
              order.merchantNetAmount || order.finalAmount || 0
            )
            const baseMajor = orderTotalMajor || merchantGrossMajor || 0

            let merchantShareMajor = 0

            if (baseMajor > 0) {
              merchantShareMajor =
                (merchantGrossMajor / baseMajor) * (refundMinor / 100)
            }

            if (!merchantShareMajor || merchantShareMajor < 0) {
              merchantShareMajor = refundMinor / 100
            }

            const settlement = order.settlementStatus || 'none'

            if (settlement === 'none') {
              wallet.pendingBalance = Math.max(
                0,
                wallet.pendingBalance - merchantShareMajor
              )
            } else {
              wallet.availableBalance = Math.max(
                0,
                wallet.availableBalance - merchantShareMajor
              )
            }

            await wallet.save({ session })

            const balanceAfter =
              Number(wallet.availableBalance || 0) +
              Number(wallet.pendingBalance || 0) +
              Number(wallet.reserveBalance || 0)

            await WalletTransaction.create(
              [
                {
                  merchantId: order.merchantId,
                  type: 'refund_deduction',
                  amount: merchantShareMajor,
                  balanceAfter,
                  referenceId: order._id,
                  referenceType: 'order',
                  description: `Refund deduction for order ${order._id}`
                }
              ],
              { session }
            )
          }
        }

        // 4.3 Create Refund Document (NEW)
        const refundDoc = await RefundModel.create(
          [
            {
              refundId: refund.id,
              chargeId: targetChargeId,
              paymentIntentId: order.paymentIntentId || null,
              orderId: order._id,
              merchantId: order.merchantId || null,
              amountMinor: refundMinor,
              amountMajor: refundMinor / 100,
              currency: refund.currency || 'INR',
              status: refund.status || 'succeeded',
              meta: { stripe: refund }
            }
          ],
          { session }
        )

        // 4.4 Link Refund to Return Items (optional)
        try {
          const relatedReturn = await Return.findOne({
            subOrderId: order._id
          }).session(session)

          if (relatedReturn) {
            for (const item of relatedReturn.items) {
              if (!item.payment) item.payment = {}

              if (!item.payment.refundId) {
                item.payment.refundId = refundDoc[0]._id
                item.payment.refundAmount = refundMinor / 100
                item.status =
                  item.status === 'REQUESTED' ? 'REFUND_INITIATED' : item.status
              }
            }
            await relatedReturn.save({ session })
          }
        } catch (errLink) {
          logger.error('Refund linking to Return failed (ignored):', errLink)
        }

        // 4.5 Log Event
        await EventLog.create(
          [
            {
              eventId: `refund_${refund.id}`,
              type: 'refund',
              processedAt: new Date(),
              meta: {
                chargeId: targetChargeId,
                refundId: refund.id,
                orderId: order._id,
                amountMinor: refundMinor
              }
            }
          ],
          { session }
        )

        await session.commitTransaction()
        session.endSession()

        return res.json(responseData('REFUND_CREATED', { refund }, req, true))
      } catch (dbErr) {
        await session.abortTransaction()
        session.endSession()
        return res.json(
          responseData('ERROR_OCCUR', dbErr.message || dbErr, req, false)
        )
      }
    } catch (err) {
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
  },

  orderList: async (req, res) => {
    try {
      let userId = req.user._id

      const orderList = await Order.aggregate([
        {
          $match: {
            userId: mongoose.Types.ObjectId(userId),
            orderType: 'parent'
          }
        },
        { $sort: { createdAt: -1 } },
        { $unwind: '$items' },
        {
          $lookup: {
            from: 'orders',
            localField: 'subOrders',
            foreignField: '_id',
            as: 'subOrderDocs'
          }
        },
        {
          $set: {
            orderId: '$_id',
            matchedSub: {
              $first: {
                $filter: {
                  input: '$subOrderDocs',
                  as: 'sub',
                  cond: {
                    $in: [
                      '$items.productId',
                      {
                        $map: {
                          input: { $ifNull: ['$$sub.items', []] },
                          as: 'sitem',
                          in: '$$sitem.productId'
                        }
                      }
                    ]
                  }
                }
              }
            }
          }
        },
        {
          $lookup: {
            from: 'attributes',
            let: { itemAttrs: '$items.attributes' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $in: [
                      '$_id',
                      {
                        $map: {
                          input: { $ifNull: ['$$itemAttrs', []] },
                          as: 'attr',
                          in: {
                            $cond: [
                              {
                                $eq: [{ $type: '$$attr.attributeId' }, 'string']
                              },
                              { $toObjectId: '$$attr.attributeId' },
                              '$$attr.attributeId'
                            ]
                          }
                        }
                      }
                    ]
                  }
                }
              }
            ],
            as: 'variantAttributes'
          }
        },
        {
          $set: {
            items: {
              $mergeObjects: [
                '$items',
                { status: '$matchedSub.status' },
                { paymentStatus: '$matchedSub.paymentStatus' },
                { shippingStatus: '$matchedSub.shippingStatus' },
                { image: { $concat: [MEDIA_BASE, '$items.image'] } },
                {
                  attributes: {
                    $map: {
                      input: '$items.attributes',
                      as: 'attr',
                      in: {
                        $mergeObjects: [
                          '$$attr',
                          {
                            $let: {
                              vars: {
                                matchedAttr: {
                                  $first: {
                                    $filter: {
                                      input: '$variantAttributes',
                                      as: 'vAttr',
                                      cond: {
                                        $eq: [
                                          '$$vAttr._id',
                                          {
                                            $cond: [
                                              {
                                                $eq: [
                                                  {
                                                    $type: '$$attr.attributeId'
                                                  },
                                                  'string'
                                                ]
                                              },
                                              {
                                                $toObjectId:
                                                  '$$attr.attributeId'
                                              },
                                              '$$attr.attributeId'
                                            ]
                                          }
                                        ]
                                      }
                                    }
                                  }
                                }
                              },
                              in: {
                                name: {
                                  $ifNull: ['$$matchedAttr.name', '$$attr.name']
                                },
                                value: {
                                  $ifNull: [
                                    '$$matchedAttr.value',
                                    '$$attr.value'
                                  ]
                                }
                              }
                            }
                          }
                        ]
                      }
                    }
                  }
                },
                { orderId: '$_id' },
                { createdAt: '$createdAt' }
              ]
            }
          }
        },
        { $replaceRoot: { newRoot: '$items' } }
      ])

      return res.json(responseData('GET_LIST', orderList, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  orderDetail: async (req, res) => {
    try {
      let userId = req.user._id
      let { orderId, productId, variantId } = req.params

      if (!mongoose.Types.ObjectId.isValid(orderId)) {
        return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      } else {
        variantId = mongoose.Types.ObjectId(variantId)
      }
      const productIdObj = mongoose.Types.ObjectId(productId)
      const userIdObj = mongoose.Types.ObjectId(userId)
      const orderIdObj = mongoose.Types.ObjectId(orderId)

      let pipeline = [
        {
          $match: {
            parentOrderId: orderIdObj,
            userId: userIdObj
          }
        },
        {
          $addFields: {
            otherProducts: {
              $map: {
                input: {
                  $filter: {
                    input: '$items',
                    as: 'it',
                    cond: {
                      $expr: {
                        $or: [
                          { $ne: ['$$it.productId', productIdObj] },
                          {
                            $cond: {
                              if: variantId,
                              then: { $ne: ['$$it.variantId', variantId] },
                              else: { $ne: ['$$it.variantId', null] }
                            }
                          }
                        ]
                      }
                    }
                  }
                },
                as: 'op',
                in: {
                  productId: '$$op.productId',
                  variantId: '$$op.variantId',
                  productName: '$$op.productName',
                  image: { $concat: [MEDIA_BASE, '$$op.image'] },
                  status: '$status'
                }
              }
            }
          }
        },
        {
          $match: {
            items: {
              $elemMatch: {
                productId: productIdObj,
                variantId: variantId
              }
            }
          }
        },
        {
          $unwind: '$items'
        },
        {
          $match: {
            'items.productId': productIdObj,
            $expr: {
              $eq: ['$items.variantId', variantId]
            }
          }
        },

        {
          $set: {
            'items.image': { $concat: [MEDIA_BASE, '$items.image'] }
          }
        },
        {
          $lookup: {
            from: 'attributes',
            localField: 'items.attributes.attributeId',
            foreignField: '_id',
            as: 'attrDocs'
          }
        },
        {
          $set: {
            'items.attributes': {
              $map: {
                input: '$items.attributes',
                as: 'attr',
                in: {
                  attributeId: '$$attr.attributeId',
                  value: '$$attr.value',
                  name: {
                    $let: {
                      vars: {
                        match: {
                          $arrayElemAt: [
                            {
                              $filter: {
                                input: '$attrDocs',
                                as: 'ad',
                                cond: {
                                  $eq: ['$$ad._id', '$$attr.attributeId']
                                }
                              }
                            },
                            0
                          ]
                        }
                      },
                      in: '$$match.name'
                    }
                  }
                }
              }
            }
          }
        }
      ]

      if (!variantId) {
        pipeline.push(
          {
            $lookup: {
              from: 'products',
              localField: 'items.productId',
              foreignField: '_id',
              as: 'lookupDetails'
            }
          },
          { $unwind: '$lookupDetails' },
          {
            $addFields: {
              'items.isReturnable': '$lookupDetails.returnable',
              'items.isReplaceable': '$lookupDetails.replaceable'
            }
          },
          { $unset: 'lookupDetails' }
        )
      } else {
        pipeline.push(
          {
            $lookup: {
              from: 'variants',
              let: { pId: '$items.productId', vId: '$items.variantId' },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ['$productId', '$$pId'] },
                        { $eq: ['$_id', '$$vId'] }
                      ]
                    }
                  }
                }
              ],
              as: 'lookupDetails'
            }
          },
          { $unwind: '$lookupDetails' },
          {
            $addFields: {
              'items.isReturnable': '$lookupDetails.isReturnable',
              'items.isReplaceable': '$lookupDetails.isReplaceable'
            }
          },
          { $unset: 'lookupDetails' }
        )
      }

      pipeline.push(
        {
          $lookup: {
            from: 'reviews',
            let: {
              targetUserId: '$userId',
              targetOrderId: '$items.orderId',
              targetProductId: '$items.productId',
              targetVariantId: '$items.variantId'
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$userId', '$$targetUserId'] },
                      { $eq: ['$productId', '$$targetProductId'] },
                      { $eq: ['$orderId', '$$targetOrderId'] },
                      {
                        $cond: {
                          if: '$$targetVariantId',
                          then: { $eq: ['$variantId', '$$targetVariantId'] },
                          else: { $eq: ['$variantId', null] }
                        }
                      }
                    ]
                  }
                }
              },
              {
                $project: {
                  _id: 1,
                  rating: 1,
                  review: 1,
                  createdAt: 1
                }
              }
            ],
            as: 'reviewDocs'
          }
        },
        {
          $addFields: {
            'items.isReviewed': {
              $gt: [{ $size: '$reviewDocs' }, 0]
            },
            'items.review': {
              $cond: {
                if: { $gt: [{ $size: '$reviewDocs' }, 0] },
                then: { $arrayElemAt: ['$reviewDocs', 0] },
                else: null
              }
            },
            'items.isReturned': {
              $ne: [{ $ifNull: ['$items.return.returnId', null] }, null]
            }
          }
        },

        {
          $lookup: {
            from: 'orders',
            let: {
              currentOrderId: '$_id',
              targetProductId: '$items.productId'
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$parentOrderId', '$$currentOrderId'] },
                      { $eq: ['$orderType', 'suborder'] },
                      { $in: ['$$targetProductId', '$items.productId'] }
                    ]
                  }
                }
              }
            ],
            as: 'subOrderDocs'
          }
        },
        {
          $replaceRoot: {
            newRoot: {
              otherProducts: '$otherProducts',
              product: '$items',

              order: {
                _id: '$_id',
                orderType: '$orderType',
                shippingAddress: '$shippingAddress',
                billingAddress: '$billingAddress',
                totalAmount: '$totalAmount',
                subTotal: '$subTotal',
                finalAmount: '$finalAmount',
                discountAmount: '$discountAmount',
                couponCode: '$couponCode',
                paymentMethod: '$paymentMethod',
                paymentStatus: '$paymentStatus',
                shippingMethod: '$shippingMethod',
                shippingStatus: '$shippingStatus',
                status: '$status',
                placedAt: '$placedAt',
                createdAt: '$createdAt',
                returnExpiry: {
                  $dateAdd: {
                    startDate: '$deliveredAt',
                    unit: 'day',
                    amount: 7
                  }
                }
              }
            }
          }
        }
      )

      const orderDetail = await Order.aggregate(pipeline)

      if (isEmpty(orderDetail)) {
        return res.json(responseData('LIST_EMPTY', {}, req, false))
      }

      return res.json(responseData('GET_LIST', orderDetail, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  returnOrder: async (req, res) => {
    try {
      let {
        orderId,
        productId,
        customerReasonCode,
        customerComment,
        preferredRefundType,
        resolutionType,
        quantityRequest,
        variantId
      } = req.body
      let userId = req.user._id

      let returnDoc = null

      quantityRequest = Number(quantityRequest)

      if (!mongoose.Types.ObjectId.isValid(orderId)) {
        return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      } else {
        variantId = mongoose.Types.ObjectId(variantId)
      }

      if (resolutionType === 'REFUND' && !preferredRefundType) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      let deliveryData = await Order.findOne({
        parentOrderId: mongoose.Types.ObjectId(orderId),
        'items.productId': mongoose.Types.ObjectId(productId),
        'items.variantId': variantId
      })

      if (!deliveryData?._id || !deliveryData?.deliveredAt) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
      }

      const currentTime = moment()
      const timeDifference = currentTime.diff(
        deliveryData?.deliveredAt,
        'seconds'
      )

      if (timeDifference > 604800) {
        // 7 days = 604800 seconds
        return res.json(
          responseData('RETURN_REQUEST_TIME_EXPIRED', {}, req, false)
        )
      }

      if (
        customerComment != '' &&
        (customerComment?.length < 20 || customerComment?.length > 500)
      ) {
        return res.json(responseData('RETURN_COMMENT_INVALID', {}, req, false))
      }

      // let pipeline = [
      //   {
      //     $match: {
      //       _id: mongoose.Types.ObjectId(orderId),
      //       userId: mongoose.Types.ObjectId(userId)
      //     }
      //   },
      //   {
      //     $lookup: {
      //       from: 'orders',
      //       let: {
      //         parentOrderId: '$_id',
      //         targetProductId: mongoose.Types.ObjectId(productId),
      //         targetVariantId: variantId
      //       },
      //       pipeline: [
      //         {
      //           $match: {
      //             $expr: {
      //               $and: [
      //                 { $eq: ['$orderType', 'suborder'] },
      //                 { $eq: ['$parentOrderId', '$$parentOrderId'] },
      //                 {
      //                   $anyElementTrue: {
      //                     $map: {
      //                       input: '$items',
      //                       as: 'item',
      //                       in: {
      //                         $and: [
      //                           {
      //                             $eq: ['$$item.productId', '$$targetProductId']
      //                           },
      //                           {
      //                             $or: [
      //                               {
      //                                 $and: [
      //                                   { $eq: ['$$targetVariantId', null] },
      //                                   { $eq: ['$$item.variantId', null] }
      //                                 ]
      //                               },
      //                               {
      //                                 $eq: [
      //                                   '$$item.variantId',
      //                                   '$$targetVariantId'
      //                                 ]
      //                               }
      //                             ]
      //                           }
      //                         ]
      //                       }
      //                     }
      //                   }
      //                 }
      //               ]
      //             }
      //           }
      //         },
      //         {
      //           $addFields: {
      //             items: {
      //               $filter: {
      //                 input: '$items',
      //                 as: 'item',
      //                 cond: {
      //                   $and: [
      //                     { $eq: ['$$item.productId', '$$targetProductId'] },
      //                     {
      //                       $or: [
      //                         {
      //                           $and: [
      //                             { $eq: ['$$targetVariantId', null] },
      //                             { $eq: ['$$item.variantId', null] }
      //                           ]
      //                         },
      //                         { $eq: ['$$item.variantId', '$$targetVariantId'] }
      //                       ]
      //                     }
      //                   ]
      //                 }
      //               }
      //             }
      //           }
      //         }
      //       ],
      //       as: 'matchingSuborders'
      //     }
      //   }
      // ]

      // if (!variantId) {
      //   pipeline.push(
      //     {
      //       $lookup: {
      //         from: 'products',
      //         localField: 'matchingSuborders.items.productId',
      //         foreignField: '_id',
      //         as: 'lookupDetails'
      //       }
      //     },
      //     { $unwind: '$lookupDetails' },
      //     {
      //       $addFields: {
      //         'matchingSuborders.items.isReturnable':
      //           '$lookupDetails.returnable',
      //         'matchingSuborders.items.isReplaceable':
      //           '$lookupDetails.replaceable'
      //       }
      //     },
      //     { $unset: 'lookupDetails' }
      //   )
      // } else {
      //   pipeline.push(
      //     {
      //       $lookup: {
      //         from: 'variants',
      //         let: { pId: mongoose.Types.ObjectId(productId), vId: variantId },
      //         pipeline: [
      //           {
      //             $match: {
      //               $expr: {
      //                 $and: [
      //                   { $eq: ['$productId', '$$pId'] },
      //                   { $eq: ['$_id', '$$vId'] }
      //                 ]
      //               }
      //             }
      //           }
      //         ],
      //         as: 'lookupDetails'
      //       }
      //     },
      //     { $unwind: '$lookupDetails' },
      //     {
      //       $addFields: {
      //         'matchingSuborders.items.isReturnable':
      //           '$lookupDetails.isReturnable',
      //         'matchingSuborders.items.isReplaceable':
      //           '$lookupDetails.isReplaceable'
      //       }
      //     },
      //     { $unset: 'lookupDetails' }
      //   )
      // }

      // pipeline.push({
      //   $project: {
      //     _id: 0,
      //     items: {
      //       $arrayElemAt: ['$matchingSuborders.items', 0]
      //     },
      //     subOrderId: { $arrayElemAt: ['$matchingSuborders._id', 0] },
      //     parentOrderId: '$_id',
      //     shippingAddress: 1
      //   }
      // })

      let pipeline = [
        {
          $match: {
            _id: mongoose.Types.ObjectId(orderId),
            userId: mongoose.Types.ObjectId(userId)
          }
        },
        {
          $lookup: {
            from: 'orders',
            let: {
              parentOrderId: '$_id',
              targetProductId: mongoose.Types.ObjectId(productId),
              targetVariantId: variantId
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$orderType', 'suborder'] },
                      { $eq: ['$parentOrderId', '$$parentOrderId'] },
                      {
                        $anyElementTrue: {
                          $map: {
                            input: '$items',
                            as: 'item',
                            in: {
                              $and: [
                                {
                                  $eq: ['$$item.productId', '$$targetProductId']
                                },
                                {
                                  $or: [
                                    {
                                      $and: [
                                        { $eq: ['$$targetVariantId', null] },
                                        { $eq: ['$$item.variantId', null] }
                                      ]
                                    },
                                    {
                                      $eq: [
                                        '$$item.variantId',
                                        '$$targetVariantId'
                                      ]
                                    }
                                  ]
                                }
                              ]
                            }
                          }
                        }
                      }
                    ]
                  }
                }
              },
              {
                $addFields: {
                  items: {
                    $filter: {
                      input: '$items',
                      as: 'item',
                      cond: {
                        $and: [
                          { $eq: ['$$item.productId', '$$targetProductId'] },
                          {
                            $or: [
                              {
                                $and: [
                                  { $eq: ['$$targetVariantId', null] },
                                  { $eq: ['$$item.variantId', null] }
                                ]
                              },
                              { $eq: ['$$item.variantId', '$$targetVariantId'] }
                            ]
                          }
                        ]
                      }
                    }
                  }
                }
              }
            ],
            as: 'matchingSuborders'
          }
        }
      ]

      if (!variantId) {
        pipeline.push(
          {
            $lookup: {
              from: 'products',
              localField: 'matchingSuborders.items.productId',
              foreignField: '_id',
              as: 'lookupDetails'
            }
          },
          { $unwind: '$lookupDetails' },
          {
            $addFields: {
              'matchingSuborders.items.isReturnable':
                '$lookupDetails.returnable',
              'matchingSuborders.items.isReplaceable':
                '$lookupDetails.replaceable'
            }
          },
          { $unset: 'lookupDetails' }
        )
      } else {
        pipeline.push(
          {
            $lookup: {
              from: 'variants',
              let: { pId: mongoose.Types.ObjectId(productId), vId: variantId },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ['$productId', '$$pId'] },
                        { $eq: ['$_id', '$$vId'] }
                      ]
                    }
                  }
                }
              ],
              as: 'lookupDetails'
            }
          },
          { $unwind: '$lookupDetails' },
          {
            $addFields: {
              'matchingSuborders.items.isReturnable':
                '$lookupDetails.isReturnable',
              'matchingSuborders.items.isReplaceable':
                '$lookupDetails.isReplaceable'
            }
          },
          { $unset: 'lookupDetails' }
        )
      }

      pipeline.push({
        $project: {
          _id: 0,
          items: {
            $arrayElemAt: ['$matchingSuborders.items', 0]
          },
          subOrderId: { $arrayElemAt: ['$matchingSuborders._id', 0] },
          parentOrderId: '$_id',
          shippingAddress: 1,
          totalParentItems: 1,
          totalAmount: { $arrayElemAt: ['$matchingSuborders.totalAmount', 0] },
          discountAmount: {
            $arrayElemAt: ['$matchingSuborders.discountAmount', 0]
          }
        }
      })

      let queryResult = await Order.aggregate(pipeline)

      if (isEmpty(queryResult)) {
        return res.json(responseData('ORDER_NOT_FOUND', {}, req, false))
      }

      queryResult = queryResult[0]
      queryResult.items = [...queryResult.items]

      let refundAmount =
        queryResult.items[0].price *
        queryResult.items[0].quantity *
        ((queryResult.totalAmount - queryResult.discountAmount) /
          queryResult.totalAmount)

      // return res.json({ queryResult, refundAmount })

      if (!queryResult.items[0].isReturnable && resolutionType == 'REFUND') {
        return res.json(responseData('REFUND_NOT_ALLOWED', {}, req, false))
      }

      if (
        !queryResult.items[0].isReplaceable &&
        resolutionType == 'REPLACEMENT'
      ) {
        return res.json(responseData('REPLACEMENT_NOT_ALLOWED', {}, req, false))
      }

      let images = []
      if (req.files) {
        if (req.files.images) {
          images = req.files.images.map((f) => f.path)
        }
      }

      let items = {
        ...queryResult.items[0],
        images,
        resolutionType,
        customerReasonCode: customerReasonCode,
        customerComment,
        refundAmount,
        preferredRefundType:
          resolutionType === 'REFUND' ? preferredRefundType : '',
        maxQuantity: queryResult.items[0].quantity
      }

      if (quantityRequest > items.maxQuantity) {
        return res.json(responseData('INVALID_QUANTITY', {}, req, false))
      }

      const existReturnProduct = await Return.findOne({
        userId: mongoose.Types.ObjectId(userId),
        subOrderId: queryResult.subOrderId,
        'items.productId': items.productId,
        'items.variantId': variantId
      })

      if (existReturnProduct != null) {
        return res.json(responseData('RETURN_EXISTS', {}, req, true))
      }

      const result = await Return.findOneAndUpdate(
        {
          userId: mongoose.Types.ObjectId(userId),
          subOrderId: mongoose.Types.ObjectId(queryResult.subOrderId)
        },
        {
          $push: { items: items },
          $set: {
            status: 'requested'
          }
        }
      )

      if (result?._id) {
        returnDoc = result

        await Order.updateOne(
          {
            _id: mongoose.Types.ObjectId(queryResult.subOrderId),
            'items.productId': mongoose.Types.ObjectId(productId),
            'items.variantId': variantId
          },
          {
            $set: {
              'items.$[item].return.returnId': mongoose.Types.ObjectId(
                result._id
              ),
              'items.$[item].return.resolutionType': items.resolutionType,
              'items.$[item].return.returnStatus': 'requested'
            }
          },
          {
            arrayFilters: [
              {
                'item.productId': mongoose.Types.ObjectId(productId),
                'item.variantId': variantId
              }
            ]
          }
        )
      }

      if (!result?._id) {
        let dataToInsert = {
          userId: mongoose.Types.ObjectId(userId),
          parentOrderId: queryResult.parentOrderId,
          subOrderId: queryResult.subOrderId,
          pickup: { required: true, address: queryResult.shippingAddress },
          items: [items]
        }

        returnDoc = await Return.create(dataToInsert)

        await Order.updateOne(
          {
            _id: mongoose.Types.ObjectId(queryResult.subOrderId),
            'items.productId': items.productId,
            'items.variantId': variantId
          },
          {
            $set: {
              'items.$[item].return.returnId': mongoose.Types.ObjectId(
                returnDoc._id
              ),
              'items.$[item].return.resolutionType': items.resolutionType,
              'items.$[item].return.returnStatus': 'requested'
            }
          },
          {
            arrayFilters: [
              {
                'item.productId': mongoose.Types.ObjectId(productId),
                'item.variantId': variantId
              }
            ]
          }
        )
      }

      // 🔔 SOCKET EMITS — AFTER RETURN IS SAVED (CORRECT)
      returnEvents.returnRequested({
        userId: req.user._id,
        merchantId: items.merchantId,
        returnDoc
      })

      return res.json(responseData('RETURN_REQUESTED', {}, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  returnOrderList: async (req, res) => {
    try {
      let userId = req.user._id

      const returnList = await Return.find({
        userId: mongoose.Types.ObjectId(userId)
      }).sort({ updatedAt: -1 })

      if (isEmpty(returnList)) {
        return res.json(responseData('LIST_EMPTY', {}, req, false))
      }

      return res.json(responseData('GET_LIST', returnList, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  returnOrderDetail: async (req, res) => {
    try {
      let userId = req.user._id
      let { id } = req.params

      if (!mongoose.Types.ObjectId(id)) {
        return res.json(responseData('INVALID_RETURN_ID', {}, req, false))
      }

      const returnDetail = await Return.find({
        userId: mongoose.Types.ObjectId(userId),
        _id: mongoose.Types.ObjectId(id)
      }).sort({ updatedAt: -1 })

      if (isEmpty(returnDetail)) {
        return res.json(responseData('LIST_EMPTY', {}, req, false))
      }

      return res.json(responseData('GET_LIST', returnDetail, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  cancelOrder: async (req, res) => {
    let session = null
    try {
      let { orderId, productId, variantId } = req.params
      let { reasonCode, reason } = req.body
      let userId = req._id

      if (!mongoose.Types.ObjectId.isValid(orderId)) {
        return res.json(responseData('INVALID_ORDER_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      if (!mongoose.Types.ObjectId.isValid(variantId)) {
        variantId = null
      } else {
        variantId = mongoose.Types.ObjectId(variantId)
      }
      productId = mongoose.Types.ObjectId(productId)
      userId = mongoose.Types.ObjectId(userId)
      orderId = mongoose.Types.ObjectId(orderId)

      if (reason != '' && (reason?.length < 10 || reason?.length > 300)) {
        return res.json(responseData('CANCEL_COMMENT_INVALID', {}, req, false))
      }

      let orderData = await Order.aggregate([
        {
          $match: {
            parentOrderId: new mongoose.Types.ObjectId(orderId),
            orderType: 'suborder',
            items: {
              $elemMatch: {
                productId: productId,
                $or: [{ variantId: variantId }, { variantId: null }]
              }
            }
          }
        },
        {
          $project: {
            order: '$$ROOT',
            items: {
              $filter: {
                input: '$items',
                as: 'item',
                cond: {
                  $and: [
                    { $eq: ['$$item.productId', productId] },
                    {
                      $cond: {
                        if: variantId,
                        then: { $eq: ['$$item.variantId', variantId] },
                        else: { $eq: ['$$item.variantId', null] }
                      }
                    }
                  ]
                }
              }
            }
          }
        },
        {
          $replaceRoot: {
            newRoot: {
              $mergeObjects: ['$order', { items: '$items' }]
            }
          }
        },
        {
          $match: {
            items: { $ne: [] }
          }
        }
      ])

      if (isEmpty(orderData)) {
        return res.json(responseData('LIST_EMPTY', {}, req, false))
      }

      orderData = orderData[0]

      if (
        !cancelAllowedStatus.includes(orderData?.status) ||
        (orderData?.items[0].cancellation &&
          orderData?.items[0].cancellation?.cancellationStatus !== 'none')
      ) {
        return res.json(
          responseData('CANCELLATION_NOT_ALLOWED', {}, req, false)
        )
      }

      const now = new Date()

      session = await mongoose.connection.startSession()

      session.startTransaction()

      let cancel = await CancelOrder.create(
        [
          {
            subOrderId: orderData._id,
            parentOrderId: orderData.parentOrderId || null,
            productId,
            variantId,
            userId: orderData.userId,
            reasonCode: reasonCode,
            reason: reason || null
          }
        ],
        { session }
      )

      cancel = cancel[0]

      if (orderData.paymentMethod !== 'COD') {
        await Promise.all([
          CancelOrder.findByIdAndUpdate(
            cancel._id,
            {
              status: 'requested',
              completedAt: null,
              approvedAt: null
            },
            { session, new: true }
          ),
          await Order.findOneAndUpdate(
            {
              _id: orderData._id
            },
            {
              $set: {
                'items.$[item].cancellation': {
                  cancellationId: cancel._id,
                  cancellationType: 'REFUND',
                  cancellationStatus: 'requested'
                }
              }
            },
            {
              session,
              arrayFilters: [
                {
                  'item.productId': productId,
                  'item.variantId': variantId
                }
              ],
              new: true
            }
          )
        ])

        response = 'CANCELLATION_REQUESTED'

        // inventory cannot be released yet
      } else {
        await Promise.all([
          CancelOrder.findByIdAndUpdate(
            cancel._id,
            {
              status: 'completed',
              completedAt: new Date(),
              approvedAt: now
            },
            { session, new: true }
          ),
          await Order.findOneAndUpdate(
            {
              _id: orderData._id
            },
            {
              $set: {
                'items.$[item].cancellation': {
                  cancellationId: cancel._id,
                  cancellationType: 'NONE',
                  cancellationStatus: 'completed'
                }
              }
            },
            {
              session,
              arrayFilters: [
                {
                  'item.productId': productId,
                  'item.variantId': variantId
                }
              ],
              new: true
            }
          )
        ])

        response = 'CANCELLED'

        // inventory can be realsed safely

        await inventoryService.releaseProductStock(
          {},
          { orderId: orderData._id, productId, variantId },
          { session }
        )
      }

      orderEvents.orderCancelled({
        userId,
        merchantId: orderData.items[0].merchantId,
        orderData,
        reason
      })

      await session.commitTransaction()
      session.endSession()
      return res.json(responseData(response, {}, req, true))
    } catch (error) {
      try {
        await session.abortTransaction()
      } catch (e) {}
      session.endSession()
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
