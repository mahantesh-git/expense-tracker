const mongoose = require('mongoose');

const incomeTopUpSchema = new mongoose.Schema(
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
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    date: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

incomeTopUpSchema.index({ user: 1, cycle: 1, date: -1 });

module.exports = mongoose.model('PersonalIncomeTopUp', incomeTopUpSchema);
