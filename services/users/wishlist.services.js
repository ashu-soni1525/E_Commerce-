const Wishlist = require("../../models/wishlist.model");
const Product = require("../../models/product.model");
const Variant = require("../../models/variant.model");

/* ---------------- IMAGE HELPER ---------------- */
const attachImagePathsToDoc = (doc = {}) => {
  const IMAGE_PATH = process.env.IMAGE_PATH || "";
  const images = Array.isArray(doc.images) ? doc.images : [];

  const fullImages = images.map(img =>
    img && img !== "" ? IMAGE_PATH + img : ""
  );

  return {
    ...doc,
    images: fullImages,
    thumbnail: fullImages.length ? fullImages[0] : ""
  };
};

/* ---------------- SERVICE EXPORT ---------------- */
module.exports = {
  /* ---------------- LIST WISHLIST ---------------- */
  list: async (req) => {
    const userId = req.user?._id;

    const wishlist = await Wishlist.findOne({ userId })
      .populate("items.productId")
      .populate("items.variantId");

    if (!wishlist)
      return { success: true, key: "WISHLIST_FETCHED", data: { items: [] } };

    // Format images for each item
    const formattedItems = wishlist.items.map(item => {
      const prod = item.productId ? attachImagePathsToDoc(item.productId.toObject()) : {};
      const variant = item.variantId ? attachImagePathsToDoc(item.variantId.toObject()) : {};

      // Pick variant thumbnail first, else product thumbnail
      const thumbnail = variant.thumbnail || prod.thumbnail || "";

      return {
        _id: item._id,
        productId: prod._id,
        variantId: variant._id || null,
        title: prod.title,
        price: variant.price || prod.price,
        mrp: variant.mrp || prod.mrp,
        thumbnail,
        productImages: prod.images || [],
        variantImages: variant.images || []
      };
    });

    return {
      success: true,
      key: "WISHLIST_FETCHED",
      data: { ...wishlist.toObject(), items: formattedItems }
    };
  },

  /* ---------------- ADD ---------------- */
  add: async (req) => {
    const userId = req.user?._id;
    const { productId, variantId } = req.body;

    if (!userId)
      return { success: false, key: "LOGIN_REQUIRED", data: {} };

    if (!productId)
      return { success: false, key: "PRODUCT_ID_REQUIRED", data: {} };

    const product = await Product.findById(productId);
    if (!product)
      return { success: false, key: "PRODUCT_NOT_FOUND", data: {} };

    let finalVariant = null;

    // SIMPLE PRODUCT → variantId must not exist
    if (product.type === "simple") {
      if (variantId)
        return {
          success: false,
          key: "INVALID_VARIANT",
          data: { message: "Simple product cannot have variantId." }
        };
    }

    // VARIABLE PRODUCT → variantId required
    if (product.type === "variable") {
      if (!variantId)
        return {
          success: false,
          key: "VARIANT_ID_REQUIRED",
          data: { message: "Variant ID required for variable product." }
        };

      finalVariant = await Variant.findOne({
        _id: variantId,
        productId,
        status: "active",
        deletedAt: null
      });

      if (!finalVariant)
        return { success: false, key: "INVALID_VARIANT", data: {} };
    }

    // Fetch wishlist or create new
    let wishlist = await Wishlist.findOne({ userId });
    if (!wishlist) wishlist = await Wishlist.create({ userId, items: [] });

    // Check duplicate entry
    const exists = wishlist.items.some(
      item =>
        String(item.productId) === String(productId) &&
        String(item.variantId || "") === String(finalVariant?._id || "")
    );

    if (exists)
      return { success: false, key: "ALREADY_IN_WISHLIST", data: {} };

    // Add item
    wishlist.items.push({
      productId,
      variantId: finalVariant ? finalVariant._id : null
    });

    await wishlist.save();

    const updated = await Wishlist.findById(wishlist._id)
      .populate("items.productId")
      .populate("items.variantId");

    return {
      success: true,
      key: "WISHLIST_UPDATED",
      data: updated
    };
  },

  /* ---------------- REMOVE ---------------- */
  remove: async (req) => {
    const userId = req.user?._id;
    const { productId, variantId } = req.body;

    if (!userId)
      return { success: false, key: "LOGIN_REQUIRED", data: {} };

    const wishlist = await Wishlist.findOne({ userId });

    if (!wishlist)
      return { success: false, key: "WISHLIST_EMPTY", data: {} };

    const before = wishlist.items.length;

    wishlist.items = wishlist.items.filter(
      item =>
        !(
          String(item.productId) === String(productId) &&
          String(item.variantId || "") === String(variantId || "")
        )
    );

    if (wishlist.items.length === before)
      return { success: false, key: "ITEM_NOT_FOUND", data: {} };

    await wishlist.save();

    const updated = await Wishlist.findById(wishlist._id)
      .populate("items.productId")
      .populate("items.variantId");

    return {
      success: true,
      key: "ITEM_REMOVED_FROM_WISHLIST",
      data: updated
    };
  }
};
