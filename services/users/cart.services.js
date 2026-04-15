const Cart = require('../../models/cart.model')
const Product = require('../../models/product.model')
const Variant = require('../../models/variant.model')
const Warehouse = require('../../models/warehouse.model')
const WarehouseStock = require('../../models/warehouseStock.model')

const mongoose = require('mongoose')

function resolveImage(img) {
  if (!img) return ''

  // full URL (cloudinary / cdn / http)
  if (/^https?:\/\//.test(img)) return img

  const base = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''
  return base + img
}


function computeTotals(cart) {
  const subtotal = (cart.items || []).reduce((acc, it) => {
    return acc + Number(it.price) * Number(it.quantity)
  }, 0)

  //   const discount = Number(cart.discount || 0);
  //   const totalPayable = subtotal - discount;

  cart.subTotal = subtotal
  //   cart.totalAmount = totalPayable;

  return {
    items: cart.items.length,
    subtotal
    // totalPayable
  }
}

async function getMerchantWarehouseIds(merchantId) {
  const warehouses = await Warehouse.find({
    merchantId,
    deletedAt: null
  }).select('_id')

  return warehouses.map((w) => w._id)
}

/* ============================================================
    CHECK IF PRODUCT EXISTS IN ANY MERCHANT WAREHOUSE
============================================================ */
async function isProductAvailableInWarehouses(
  productId,
  variantId,
  merchantId,
  requiredQty
) {
  const query = {
    productId,
    merchantId,
    variantId,
    deletedAt: null
  }

  const result = await WarehouseStock.aggregate([
    { $match: query },
    {
      $addFields: {
        availableStock: {
          $max: [
            0,
            {
              $subtract: [
                '$stock',
                {
                  $add: ['$reservedStock', '$allocatedStock']
                }
              ]
            }
          ]
        }
      }
    },
    {
      $match: { availableStock: { $gte: requiredQty } }
    },
    {
      $sort: { availableStock: -1 }
    }
  ])

  return result.length > 0 ? result[0].availableStock : 0
}

/* ============================================================
    GET AVAILABLE STOCK FROM ALL WAREHOUSES OF MERCHANT
============================================================ */
async function getWarehouseStock(productId, variantId, merchantId) {
  const warehouseIds = await getMerchantWarehouseIds(merchantId)
  if (!warehouseIds.length) return 0

  const query = {
    productId,
    warehouseId: { $in: warehouseIds },
    deletedAt: null
  }

  if (variantId) query.variantId = variantId

  const stocks = await WarehouseStock.find(query)

  if (!stocks.length) return 0

  let total = 0
  stocks.forEach((s) => {
    const freeStock = Number(s.stock) - Number(s.reservedStock || 0)
    total += freeStock
  })

  return total
}

async function formatCart(cart) {
  const populated = await Cart.findById(cart._id)
    .populate({
      path: 'items.productId',
      select: 'title price mrp images attributes merchantId'
    })
    .populate({
      path: 'items.variantId',
      select: 'price mrp images attributes'
    })

  const summary = computeTotals(populated)

  const basePath = process.env.IMAGE_PATH || '' // e.g., https://cdn.com/uploads/

  const items = populated.items.map((it) => {
    const prod = it.productId || {}
    const variant = it.variantId || {}

    // 🔥 PICK FIRST IMAGE (Variant > Product)
    let rawImage =
      (variant.images && variant.images[0]) ||
      (prod.images && prod.images[0]) ||
      ''

    // 🔥 APPLY SAME LOGIC AS AGGREGATION PIPELINE
    // const thumbnail =
    //   !rawImage || rawImage === '' || rawImage === null
    //     ? ''
    //     : basePath + rawImage

    const thumbnail = resolveImage(rawImage)

    const attributes = variant.attributes?.length
      ? variant.attributes
      : prod.attributes || []

    return {
      _id: it._id,
      productId: prod._id,
      variantId: variant._id || null,
      quantity: it.quantity,
      price: it.price,
      mrp: it.mrpAtAdd,
      title: prod.title,
      thumbnail, // ✅ now full image URL like "/uploads/image.jpg"
      attributes
    }
  })

  return {
    _id: populated._id,
    userId: populated.userId,
    items,
    summary
  }
}

module.exports = {
  list: async (req) => {
    const userId = req.user?._id
    if (!userId) return { success: false, key: 'LOGIN_REQUIRED', data: {} }

    let cart = await Cart.findOne({ userId })

    if (!cart) {
      return {
        success: true,
        key: 'CART_FETCHED',
        data: {
          _id: null,
          userId,
          items: [],
          summary: { items: 0, subtotal: 0 }
        }
      }
    }

    computeTotals(cart)
    await cart.save()

    const data = await formatCart(cart)
    return { success: true, key: 'CART_FETCHED', data }
  },

  add: async (req) => {
    const userId = req.user?._id
    let { productId, variantId, quantity = 1 } = req.body

    if (!userId) return { success: false, key: 'LOGIN_REQUIRED', data: {} }

    if (!mongoose.Types.ObjectId.isValid(productId))
      return { success: false, key: 'INVALID_PRODUCT_ID', data: {} }

    if (!mongoose.Types.ObjectId.isValid(variantId)) variantId = null
    else variantId = mongoose.Types.ObjectId(variantId)

    productId = mongoose.Types.ObjectId(productId)

    const product = await Product.findById(productId)
    if (!product) return { success: false, key: 'PRODUCT_NOT_FOUND', data: {} }

    let variant = null
    if (variantId) {
      variant = await Variant.findOne({
        _id: variantId,
        productId,
        status: 'active',
        deletedAt: null
      })

      if (!variant) return { success: false, key: 'INVALID_VARIANT', data: {} }
    }

    const merchantId = product.merchantId

    /* ---- NEW CONDITION 1: CHECK MERCHANT → WAREHOUSES ---- */
    const merchantWarehouses = await getMerchantWarehouseIds(merchantId)
    if (!merchantWarehouses.length) {
      return {
        success: false,
        key: 'MERCHANT_ID_MISMATCH',
        data: { message: 'Merchant does not have any warehouses.' }
      }
    }

    /* ---- NEW CONDITION 2: PRODUCT MUST EXIST IN WAREHOUSES ---- */
    const availableStock = await isProductAvailableInWarehouses(
      productId,
      variantId,
      merchantId,
      quantity
    )

    if (availableStock <= 0) {
      return {
        success: false,
        key: 'PRODUCT_NOT_AVAILABLE',
        data: { message: 'Product is not available in merchant warehouses.' }
      }
    }

    let cart = await Cart.findOne({ userId })
    if (!cart) cart = await Cart.create({ userId, items: [] })

    const idx = cart.items.findIndex(
      (i) =>
        String(i.productId) === String(productId) &&
        String(i.variantId || '') === String(variantId || '')
    )

    if (idx > -1) {
      const newQty = cart.items[idx].quantity + Number(quantity)

      if (newQty > availableStock)
        return {
          success: false,
          key: 'OUT_OF_STOCK',
          data: { available: availableStock }
        }

      cart.items[idx].quantity = newQty
    } else {
      if (quantity > availableStock)
        return {
          success: false,
          key: 'OUT_OF_STOCK',
          data: { available: availableStock }
        }

      cart.items.push({
        productId,
        variantId: variantId || null,
        quantity,
        price: variant ? variant.price : product.price,
        mrpAtAdd: variant ? variant.mrp : product.mrp
      })
    }

    computeTotals(cart)
    await cart.save()

    const data = await formatCart(cart)
    return { success: true, key: 'CART_UPDATED', data }
  },

  update: async (req) => {
    const userId = req.user?._id
    const cartItemId = req.params.cartItemId
    const { quantity } = req.body

    if (!userId) return { success: false, key: 'LOGIN_REQUIRED', data: {} }

    if (!cartItemId)
      return { success: false, key: 'CART_ITEM_ID_REQUIRED', data: {} }

    const cart = await Cart.findOne({ userId })
    if (!cart) return { success: false, key: 'CART_EMPTY', data: {} }

    const itemIndex = cart.items.findIndex(
      (item) => String(item._id) === String(cartItemId)
    )

    if (itemIndex === -1)
      return { success: false, key: 'ITEM_NOT_FOUND', data: {} }

    const cartItem = cart.items[itemIndex]
    const product = await Product.findById(cartItem.productId)
    const merchantId = product.merchantId
    const variantId = cartItem.variantId
    const productId = cartItem.productId

    // Validate warehouse availability
    const availableStock = await isProductAvailableInWarehouses(
      productId,
      variantId,
      merchantId,
      quantity
    )

    if (quantity > availableStock) {
      return {
        success: false,
        key: 'OUT_OF_STOCK',
        data: { available: availableStock }
      }
    }

    // Update or Remove item
    if (quantity <= 0) {
      cart.items.splice(itemIndex, 1)
    } else {
      cart.items[itemIndex].quantity = quantity
    }

    computeTotals(cart)
    await cart.save()

    const data = await formatCart(cart)
    return { success: true, key: 'CART_UPDATED', data }
  },
  remove: async (req) => {
    const userId = req.user?._id
    const cartItemId = req.params.cartItemId

    if (!userId) return { success: false, key: 'LOGIN_REQUIRED', data: {} }

    if (!cartItemId)
      return { success: false, key: 'CART_ITEM_ID_REQUIRED', data: {} }

    const cart = await Cart.findOne({ userId })
    if (!cart) return { success: false, key: 'CART_EMPTY', data: {} }

    cart.items = cart.items.filter(
      (item) => String(item._id) !== String(cartItemId)
    )

    computeTotals(cart)
    await cart.save()

    const data = await formatCart(cart)
    return { success: true, key: 'ITEM_REMOVED', data }
  },
  clearCart: async (req) => {
    const userId = req.user?._id

    if (!userId) return { success: false, key: 'LOGIN_REQUIRED', data: {} }

    const cart = await Cart.findOne({ userId })

    if (!cart) return { success: false, key: 'CART_EMPTY', data: {} }

    // remove all items
    cart.items = []
    cart.subTotal = 0
    cart.totalAmount = 0
    cart.discount = 0

    await cart.save()

    return {
      success: true,
      key: 'CART_CLEARED',
      data: {
        _id: cart._id,
        items: [],
        summary: {
          items: 0,
          subtotal: 0,
          totalPayable: 0
        }
      }
    }
  }
}
