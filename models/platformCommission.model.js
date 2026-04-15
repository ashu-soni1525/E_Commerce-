const mongoose = require("mongoose");

const platformCommissionSchema = new mongoose.Schema(
  {
    commissionPercentage: { type: Number, default: 10 }, // 10%
    gatewayFeePercentage: { type: Number, default: 2 },  // 2%
    gstPercentage: { type: Number, default: 0 },         // optional
    tdsPercentage: { type: Number, default: 0 },         // optional

    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

module.exports = mongoose.model("PlatformCommission", platformCommissionSchema);
