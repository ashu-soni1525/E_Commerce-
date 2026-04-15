// models/cart.model.js
const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema(
  {
    // keep mongoose auto _id for each item (remove _id:false)
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Variant",
      default: null
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    price: {
      type: Number,
      required: true,
    }
  },
  { timestamps: false } 
);

const cartSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: [cartItemSchema],

    subTotal: {
      type: String,
      default: 0,
    },

    // totalAmount: {
    //   type: String,
    //   default: 0,
    // },

    // discount: {
    //   type: Number,
    //   default: 0,
    // },
  },
  { timestamps: true }
);

cartSchema.index({ userId: 1 });

module.exports = mongoose.model("Cart", cartSchema);
