const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    allocated: {
      type: Number,
      required: true,
      min: 0,
    },
    color: {
      type: String,
      default: '#e03d52',
    },
    order: {
      type: Number,
      default: 0,
    },
    archived: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const cycleSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    sections: [sectionSchema],
  },
  { timestamps: true }
);

cycleSchema.index({ user: 1, startDate: -1 });

module.exports = mongoose.model('PersonalCycle', cycleSchema);
