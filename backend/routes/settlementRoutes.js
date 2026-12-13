const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Settlement = require('../models/Settlement');
const { protect, admin } = require('../middleware/auth');
const { sendEmail } = require('../utils/sendEmail');
const User = require('../models/User');
const { round2, parseLimit, buildCursorFilter } = require('../services/ledgerSummary');

// @route   POST /api/settlements
// @desc    Record a settlement (payment)
// @access  Private (Admin only)
// No transaction needed — single document write is already atomic.
router.post('/', protect, admin, async (req, res) => {
  try {
    const { payer, receiver, amount, description } = req.body || {};
    const parsedAmount = round2(amount);

    if (!mongoose.isValidObjectId(payer) || !mongoose.isValidObjectId(receiver)) {
      return res.status(400).json({ message: 'Valid payer and receiver IDs are required' });
    }
    if (String(payer) === String(receiver)) {
      return res.status(400).json({ message: 'Payer and receiver cannot be the same user' });
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ message: 'Settlement amount must be greater than zero' });
    }

    const cleanDescription =
      typeof description === 'string' && description.trim()
        ? description.trim()
        : 'Net balance settlement';

    const settlement = await Settlement.create({
      payer,
      receiver,
      amount: parsedAmount,
      description: cleanDescription
    });

    res.status(201).json(settlement);

    // Fire-and-forget email — response already sent, never blocks the client
    try {
      const [payerUser, receiverUser] = await Promise.all([
        User.findById(payer).select('username email').lean(),
        User.findById(receiver).select('username').lean(),
      ]);

      if (payerUser?.email) {
        const descText = cleanDescription ? ` for: "${cleanDescription}"` : '';
        const message = `Hello ${payerUser.username},\n\nYour payment of ₹${parsedAmount.toFixed(2)} to ${receiverUser?.username ?? 'the receiver'}${descText} has been successfully recorded and resolved by the admin.\n\nThank you!`;

        sendEmail({ email: payerUser.email, subject: 'Payment Resolved Confirmation', message })
          .then(() => console.log(`Settlement email sent to ${payerUser.email}`))
          .catch(err => console.error('Failed to send settlement email:', err));
      }
    } catch (emailError) {
      console.error('Failed to prepare settlement email:', emailError);
    }
  } catch (error) {
    console.error('Create settlement error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/settlements
// @desc    Get settlements (supports optional ?limit=25&before=&seenIds=)
// @access  Private (Admin gets all, Client gets their own)
router.get('/', protect, async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 25, 1000);
    const cursorClause = buildCursorFilter(req.query.before, req.query.seenIds);

    const clauses = [];
    if (req.user.role !== 'admin') {
      clauses.push({ $or: [{ payer: req.user._id }, { receiver: req.user._id }] });
    }
    if (cursorClause) {
      clauses.push(cursorClause);
    }

    const filter = clauses.length === 0 ? {} : (clauses.length === 1 ? clauses[0] : { $and: clauses });
    const query = Settlement.find(filter).sort({ date: -1, _id: -1 });
    if (limit !== null) {
      query.limit(limit + 1);
    }

    const docs = await query
      .populate('payer', 'username')
      .populate('receiver', 'username')
      .lean();

    if (limit === null) {
      return res.json(docs);
    }

    const hasMore = docs.length > limit;
    const items = hasMore ? docs.slice(0, limit) : docs;
    const lastDate = items.length > 0
      ? new Date(items[items.length - 1].date || items[items.length - 1].createdAt).toISOString()
      : null;
    const seenIds = lastDate
      ? items
          .filter((d) => new Date(d.date || d.createdAt).toISOString() === lastDate)
          .map((d) => String(d._id))
      : [];

    res.json({
      items,
      hasMore,
      nextCursor: hasMore ? lastDate : null,
      seenIds: hasMore ? seenIds : [],
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
