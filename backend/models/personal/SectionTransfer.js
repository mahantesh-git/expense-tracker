const mongoose = require('mongoose');

const sectionTransferSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    cycle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PersonalCycle',
      required: true,
    },
    fromSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    toSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    date: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

sectionTransferSchema.index({ user: 1, cycle: 1, date: -1 });

module.exports = mongoose.model('PersonalSectionTransfer', sectionTransferSchema);
