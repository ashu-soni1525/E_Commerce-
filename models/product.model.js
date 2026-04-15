  const mongoose = require("mongoose");

  const WarrantySchema = new mongoose.Schema(
    {
      duration: { type: String, default: null }, // e.g., "12 Months"
      type: { type: String, default: "manufacturer" }, // manufacturer / seller
    },
    { _id: false }
  );

  const ManufacturerDetailsSchema = new mongoose.Schema(
    {
      name: { type: String, default: null },
      address: { type: String, default: null },
    },
    { _id: false }
  );

  const DimensionSchema = new mongoose.Schema(
    {
      length: { type: Number, default: 0 },
      width: { type: Number, default: 0 },
      height: { type: Number, default: 0 },
    },
    { _id: false }
  );

  const AttributeItemSchema = new mongoose.Schema(
    {
      attributeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Attribute",
        required: true,
      },
      // value: { type: String, required: true },
      value: { type: mongoose.Schema.Types.Mixed, required: true },
    },
    { _id: false }
  );

  const ProductSchema = new mongoose.Schema(
    {
      merchantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Merchant",
        required: true,
        index: true,
      },

      title: { type: String, required: true, trim: true },
      slug: { type: String, required: true, unique: true },

      description: { type: String, required: true },
      shortDescription: { type: String, default: "" },

      type: {
        type: String,
        enum: ["simple", "variable"], 
        default: "simple",
      },

      categoryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
        required: true,
        index: true,
      },

      brandId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Brand",
        required: true,
        index: true,
      },

      images: [{ type: String }], 

      videoUrl: { type: String, default: null },

      price: { type: Number, default: 0 },
      mrp: { type: Number, default: 0 },
      discountPercent: { type: Number, default: 0 },

      stockType: {
        type: String,
        enum: ["count", "infinite", "out_of_stock"],
        default: "count",
      },

      stock: { type: Number, default: 0 },

      rating: {
        rating: { type: Number, default: 0 },
        totalReviews: { type: Number, default: 0 }
      },

      sellerSKU: { type: String, default: null },
      barcode: { type: String, default: null }, // UPC, EAN, GTIN

      hsnCode: { type: String, default: null },
      gstPercent: { type: Number, default: 0 },
      countryOfOrigin: { type: String, default: null },

      attributes: [AttributeItemSchema], // [ { attributeId, value } ]

      warranty: { type: WarrantySchema, default: null },

      manufacturerDetails: {
        type: ManufacturerDetailsSchema,
        default: null,
      },

      tags: [{ type: String }],
      keyFeatures: [{ type: String }],

      material: { type: String, default: "" },
      ingredients: { type: String, default: "" },
      expiryDate: { type: Date, default: null },

      safetyWarning: { type: String, default: "" },
      careInstructions: { type: String, default: "" },

      weight: { type: Number, default: 0 },
      packageWeight: { type: Number, default: 0 },

      dimensions: { type: DimensionSchema, default: {} },
      packageDimensions: { type: DimensionSchema, default: {} },

      procurementSLA: { type: Number, default: 1 }, // dispatch time in days

      returnable: { type: Boolean, default: true },
      replaceable: { type: Boolean, default: true },
      returnWindow: { type: Number, default: 7 }, // number of days

      status: {
        type: String,
        enum: ["active", "inactive", "pending", "rejected"],
        default: "active",
      },

      approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
      approvedAt: { type: Date, default: null },

      deletedAt: { type: Date, default: null },
      deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

      metaTitle: { type: String, default: null },
      metaDescription: { type: String, default: null },
      metaKeywords: { type: String, default: null },
    },
    { timestamps: true }
  );

  ProductSchema.virtual('calculatedStock').get(function () {
  return this.stockType === 'count' ? this.stock : Infinity
})

ProductSchema.virtual('totalAvailableStock', {
  ref: 'WarehouseStock',
  localField: '_id',
  foreignField: 'productId',
  justOne: false,
  options: { match: { deletedAt: null } }
})



  ProductSchema.index({ title: "text", slug: "text", tags: "text" });
  ProductSchema.index({ categoryId: 1, brandId: 1 });
  ProductSchema.index({ merchantId: 1 });
  ProductSchema.index({ status: 1 });
  ProductSchema.index({ deletedAt: 1 });

  module.exports = mongoose.model("Product", ProductSchema);
