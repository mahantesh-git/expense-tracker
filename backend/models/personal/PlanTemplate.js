const mongoose = require('mongoose');

const templateSectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    color: {
      type: String,
      default: '#e03d52',
    },
    mode: {
      type: String,
      enum: ['amount', 'percent'],
      default: 'amount',
    },
    value: {
      type: Number,
      required: true,
      min: 0,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const planTemplateSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    sections: [templateSectionSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('PersonalPlanTemplate', planTemplateSchema);
