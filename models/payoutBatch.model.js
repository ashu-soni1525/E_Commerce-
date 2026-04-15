const mongoose = require("mongoose");
const { Schema } = mongoose;

const payoutBatchSchema = new Schema(
  {
    batchNumber: { type: String, required: true, unique: true },

    fileName: { type: String, required: true },
    filePath: { type: String, required: true },

    totalPayouts: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ["generated", "processing", "completed"],
      default: "generated",
    },

    payoutIds: [{ type: Schema.Types.ObjectId, ref: "Payout" }],

    generatedAt: { type: Date, default: Date.now },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("PayoutBatch", payoutBatchSchema);
