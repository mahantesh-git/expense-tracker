const mongoose = require('mongoose');

const personalExpenseSchema = new mongoose.Schema(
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
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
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
      maxlength: 160,
    },
    date: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

personalExpenseSchema.index({ user: 1, cycle: 1, date: -1 });

module.exports = mongoose.model('PersonalExpense', personalExpenseSchema);
