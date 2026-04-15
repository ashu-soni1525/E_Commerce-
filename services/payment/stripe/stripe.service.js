const Stripe = require('stripe')
const logger = require('../../../core/logger')
const Order = require('../../../models/order.model')
const EventLog = require('../../../models/eventLog.model')
const WarehouseStock = require('../../../models/warehouseStock.model')
const inventoryService = require('../../users/inventory.services')

const MerchantWallet = require('../../../models/merchantWallet.model')
const WalletTransaction = require('../../../models/walletTransaction.model')

const orderEvents = require('../../../events/order.events')
const walletEvents = require('../../../events/wallet.events')
const adminAlert = require('../../../alerts/adminAlert.service')
const commissionService = require('../../finance/commission.service')

const mongoose = require('mongoose')

const stripe = Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20'
})

function buildIdempotencyKey(prefix, orderId) {
  return `${prefix}_${orderId}_${Date.now()}`
}

async function verifyWebhookSignature(rawBody, signature) {
  try {
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    )
    return { ok: true, event }
  } catch (err) {
    logger.error('⚠ Stripe Webhook Signature Failed', err.message)
    return { ok: false, message: err.message }
  }
}

async function isEventProcessed(eventId) {
  const exists = await EventLog.findOne({ eventId })
  return !!exists
}

async function recordEventProcessed(event) {
  return EventLog.create({
    eventId: event.id,
    type: event.type,
    processedAt: new Date(),
    meta: event.data || {}
  })
}

function computeMerchantReceivable(order) {
  const base =
    Number(order.finalAmount || 0) ||
    Number(order.totalAmount || 0) ||
    Number(order.subTotal || 0) ||
    0

  // TODO: subtract platform commission / shipping markup when those fields exist
  return Math.max(0, base)
}

/**
 * Credit merchant's PENDING BALANCE when an order is paid.
 * This is STEP 1 of our settlement flow:
 *   Stripe payment success → order paid → merchantPending += netAmount
 */
async function creditMerchantOnOrderPaid(order, session) {
  try {
    if (!order || !order.merchantId) {
      // parent orders or platform-only orders may not have merchantId
      return
    }

    const merchantId = order.merchantId

    // 1) figure out how much this merchant should eventually receive
    const netAmount = computeMerchantReceivable(order)
    if (!netAmount) return

    // 2) ensure wallet exists
    const wallet = await getOrCreateMerchantWallet(merchantId, session)
    if (!wallet) return

    // 3) move money into pendingBalance (NOT available yet)
    wallet.pendingBalance = (wallet.pendingBalance || 0) + netAmount
    wallet.lastUpdatedAt = new Date()
    await wallet.save({ session })

    // 4) compute balance snapshot (total wallet exposure)
    const balanceAfter =
      (wallet.availableBalance || 0) +
      (wallet.pendingBalance || 0) +
      (wallet.reserveBalance || 0)

    // 5) create wallet transaction ledger entry
    await WalletTransaction.create(
      [
        {
          merchantId,
          type: 'order_credit', // enterprise-friendly type
          amount: netAmount,
          balanceAfter,
          referenceId: order._id,
          referenceType: 'order',
          description: `Order credit for order ${order._id.toString()} (pending)`
        }
      ],
      { session }
    )

    logger.info(
      `💰 Merchant wallet credited (PENDING). Merchant=${merchantId.toString()} Amount=${netAmount}`
    )
  } catch (err) {
    // Do NOT break payment flow if wallet write fails
    logger.error('Wallet credit on order paid failed (ignored):', err)
  }
}

async function createPaymentIntent({
  amount,
  currency = process.env.STRIPE_CURRENCY || 'inr',
  metadata = {},
  idempotencyKey,
  merchantId
}) {
  console.log('🚨 STRIPE INTENT CREATE PAYLOAD', {
    amount,
    currency,
    metadata,
    merchantId
  })
  try {
    console.log('CreatePaymentCall')
    if (!amount) throw new Error('AMOUNT_REQUIRED')

    const combinedMetadata = {
      ...metadata,

      // 🔥 REQUIRED FOR WEBHOOK → ORDER MAPPING
      subOrderId: metadata.subOrderId ? String(metadata.subOrderId) : '',
      parentOrderId: metadata.parentOrderId
        ? String(metadata.parentOrderId)
        : '',
      merchantId: merchantId ? String(merchantId) : '',

      system: 'waplia_ecommerce'
    }

    let payload = {
      amount: Math.round(amount),
      currency,
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: 'never'
      },
      metadata: combinedMetadata,
      description: metadata.orderId
        ? `Payment for Order ${metadata.orderId}`
        : `Payment Intent`
    }

    Object.keys(payload).forEach((k) => {
      if (!payload[k]) delete payload[k]
    })

    const intent = await stripe.paymentIntents.create(payload, {
      idempotencyKey
    })

    return {
      ok: true,
      id: intent.id,
      clientSecret: intent.client_secret,
      intent
    }
  } catch (err) {
    logger.error('Stripe Create PaymentIntent Error:', err)
    return { ok: false, message: err.message }
  }
}

async function retrievePaymentIntent(paymentIntentId) {
  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId)
    return { ok: true, intent }
  } catch (err) {
    return { ok: false, message: err.message }
  }
}

async function cancelPaymentIntent(paymentIntentId) {
  try {
    const intent = await stripe.paymentIntents.cancel(paymentIntentId)
    return { ok: true, intent }
  } catch (err) {
    return { ok: false, message: err.message }
  }
}

/**
 * Flexible Create Refund helper
 *
 * Accepts:
 *  - { order, amount, reason }             // adminRefund usage (amount in major unit)
 *  - { chargeId, amountMinor, reason }     // order.services usage (amountMinor in paise)
 *  - { paymentIntentId, amountMinor, reason }
 *
 * Returns { ok: true, refund } or { ok: false, message }
 */
async function createRefund({
  order,
  amount,
  reason,
  chargeId,
  amountMinor,
  paymentIntentId
} = {}) {
  try {
    // Compute refund payload
    const payload = {}

    // Prefer explicit chargeId if provided (caller may pass chargeId)
    if (chargeId) {
      payload.charge = chargeId
    } else if (paymentIntentId) {
      payload.payment_intent = paymentIntentId
    } else if (order && order.paymentIntentId) {
      payload.payment_intent = order.paymentIntentId
    } else if (order && order.chargeIds && order.chargeIds.length) {
      // fallback: use first charge id on order
      payload.charge = order.chargeIds[0]
    }

    // Determine amount in minor units (Stripe wants integer minor currency units)
    if (typeof amountMinor === 'number' && amountMinor > 0) {
      payload.amount = Math.round(amountMinor) // already minor units
    } else if (typeof amount === 'number' && amount > 0) {
      // caller passed amount in major unit (e.g., INR rupees)
      payload.amount = Math.round(amount * 100)
    } else if (order) {
      // If no amount provided, refund full charge (Stripe interprets omitted amount as full refund)
      // leave payload.amount undefined (full refund)
    }

    if (reason) payload.reason = reason

    // validate we have at least charge or payment_intent
    if (!payload.charge && !payload.payment_intent) {
      return { ok: false, message: 'MISSING_CHARGE_OR_PAYMENT_INTENT' }
    }

    // call Stripe
    const refund = await stripe.refunds.create(payload)
    return { ok: true, refund }
  } catch (err) {
    logger && logger.error('Stripe createRefund error:', err)
    return { ok: false, message: err.message || String(err) }
  }
}

async function releaseReservedStock(order, session) {
  for (const item of order.items) {
    const ws = await WarehouseStock.findOne({
      productId: item.productId,
      variantId: item.variantId || null,
      warehouseId: item.warehouseId,
      merchantId: item.merchantId
    }).session(session)

    if (!ws) continue

    ws.reservedStock -= item.quantity
    ws.lastUpdated = new Date()

    await ws.save({ session })
  }
}

async function restockOnRefund(order, session) {
  for (const item of order.items) {
    const ws = await WarehouseStock.findOne({
      productId: item.productId,
      variantId: item.variantId || null,
      warehouseId: item.warehouseId,
      merchantId: item.merchantId
    }).session(session)

    if (!ws) continue

    ws.allocatedStock -= item.quantity
    ws.stock += item.quantity
    ws.lastUpdated = new Date()

    await ws.save({ session })
  }
}

async function processWebhookEvent(event) {
  const session = await mongoose.startSession()
  session.startTransaction()

  let refundedOrder = null
  let paidOrder = null

  try {
    if (await isEventProcessed(event.id)) {
      return { ok: true, duplicate: true }
    }

    switch (event.type) {
      case 'payment_intent.succeeded': {
        const pi = event.data.object
        const subOrderId = pi.metadata.subOrderId
        const parentOrderId = pi.metadata.parentOrderId

        if (!subOrderId) {
          throw new Error('SUB_ORDER_ID_MISSING_IN_METADATA')
        }

        const order = await Order.findById(subOrderId).session(session)
        if (!order) throw new Error('SUB_ORDER_NOT_FOUND')

        order.paymentStatus = 'paid'
        order.status = 'confirmed'
        order.paymentIntentId = pi.id
        order.chargeIds = pi.latest_charge ? [pi.latest_charge] : []
        order.paymentAttemptAt = new Date()

        paidOrder = order

        order.statusHistory.push({
          status: 'confirmed',
          comment: 'Payment received via Stripe',
          createdAt: new Date()
        })

        if (!order.paymentMeta) order.paymentMeta = {}
        order.paymentMeta.paymentIntent = pi

        await inventoryService.confirmOrderStock(
          {},
          { orderId: order._id },
          { session }
        )

        const commissionResult = await commissionService.calculateCommission(
          Number(order.finalAmount || order.totalAmount || 0)
        )

        order.financials = {
          commission: {
            percentage: commissionResult.commissionPercentage || 0,
            amount: commissionResult.commission
          },
          gatewayFee: {
            percentage: commissionResult.gatewayFeePercentage || 0,
            amount: commissionResult.gatewayFee
          },
          gst: {
            percentage: commissionResult.gstPercentage || 0,
            amount: commissionResult.gst
          },
          tds: {
            percentage: commissionResult.tdsPercentage || 0,
            amount: commissionResult.tds
          },
          merchantPayable: commissionResult.merchantPayable
        }

        await creditMerchantOnOrderPaid(order, session)

        await order.save({ session })

        if (parentOrderId) {
          const unpaid = await Order.countDocuments({
            parentOrderId,
            paymentStatus: { $ne: 'paid' }
          }).session(session)

          if (unpaid === 0) {
            await Order.updateOne(
              { _id: parentOrderId },
              {
                $set: {
                  paymentStatus: 'paid',
                  status: 'confirmed',
                  updatedAt: new Date()
                },
                $push: {
                  statusHistory: {
                    status: 'confirmed',
                    comment: 'All suborders paid via Stripe',
                    createdAt: new Date()
                  }
                }
              }
            ).session(session)
          }
        }

        break
      }

      case 'payment_intent.payment_failed': {
        const pi = event.data.object
        const orderId = pi.metadata.subOrderId || pi.metadata.orderId

        const order = await Order.findById(orderId).session(session)
        if (!order) throw new Error('ORDER_NOT_FOUND')

        order.paymentStatus = 'failed'
        order.status = 'cancelled'

        order.statusHistory.push({
          status: 'cancelled',
          comment: 'Payment failed',
          createdAt: new Date()
        })

        // await releaseReservedStock(order, session)
        await order.save({ session })

        let failedOrder = order

        if (failedOrder) {
          orderEvents.paymentFailed({
            userId: failedOrder.userId,
            order: failedOrder
          })
        }

        break
      }

      case 'charge.refunded': {
        const charge = event.data.object
        const order = await Order.findOne({
          chargeIds: charge.id
        }).session(session)

        if (order) {
          order.paymentStatus = 'refunded'
          order.status = 'returned'

          // await restockOnRefund(order, session)
          await order.save({ session })
        }

        refundedOrder = order

        break
      }
    }

    await recordEventProcessed(event)
    await session.commitTransaction()

    // 🔥 STEP 3: EMIT EVENTS (AFTER COMMIT ONLY)

    if (paidOrder) {
      orderEvents.orderPaid({
        userId: paidOrder.userId,
        merchantId: paidOrder.merchantId,
        order: paidOrder
      })

      walletEvents.walletPendingCredit({
        merchantId: paidOrder.merchantId,
        amount: computeMerchantReceivable(paidOrder),
        orderId: paidOrder._id
      })
    }

    // for merchant
    // await socketEmitter.emitToMerchant({
    //   merchantId: order.merchantId,
    //   event: 'MERCHANT_ORDER_PAID',
    //   title: 'Order paid',
    //   description: `Order ${order.orderNumber} has been paid`,
    //   payload: {
    //     orderId: order._id,
    //     amount: order.finalAmount
    //   }
    // })

    if (refundedOrder) {
      orderEvents.refundCompleted({
        userId: refundedOrder.userId,
        order: refundedOrder
      })
    }

    return { ok: true }
  } catch (err) {
    try {
      await session.abortTransaction()
    } catch (_) {}

    const nonCriticalEvents = [
      'refund.updated',
      'charge.refund.updated',
      'charge.updated'
    ]

    const severity = nonCriticalEvents.includes(event?.type)
      ? 'warning'
      : 'critical'

    await adminAlert.create({
      type: 'SYSTEM_ALERT',
      title:
        severity === 'critical'
          ? 'Stripe webhook failed'
          : 'Stripe webhook warning',
      description: err.message,
      meta: {
        code: 'STRIPE_WEBHOOK_ERROR',
        stripeEvent: event?.type,
        eventId: event?.id,
        severity
      }
    })

    console.error(`Stripe webhook ${severity}:`, event?.type, err.message)

    return { ok: false, message: err.message }
  }
}

module.exports = {
  createPaymentIntent,
  retrievePaymentIntent,
  cancelPaymentIntent,
  createRefund,
  verifyWebhookSignature,
  processWebhookEvent
}
