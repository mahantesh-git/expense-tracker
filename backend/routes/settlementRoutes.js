const express = require('express');
const router = express.Router();
const Settlement = require('../models/Settlement');
const { protect, admin } = require('../middleware/auth');
const { sendEmail } = require('../utils/sendEmail');
const User = require('../models/User');
const { parseLimit, buildCursorFilter } = require('../services/ledgerSummary');

// @route   POST /api/settlements
// @desc    Record a settlement (payment)
// @access  Private (Admin only)
// No transaction needed — single document write is already atomic.
router.post('/', protect, admin, async (req, res) => {
  try {
    const { payer, receiver, amount, description } = req.body;

    const settlement = await Settlement.create({
      payer,
      receiver,
      amount,
      description: description || 'Net balance settlement'
    });

    res.status(201).json(settlement);

    // Fire-and-forget email — response already sent, never blocks the client
    try {
      const [payerUser, receiverUser] = await Promise.all([
        User.findById(payer).select('username email').lean(),
        User.findById(receiver).select('username').lean(),
      ]);

      if (payerUser?.email) {
        const descText = description ? ` for: "${description}"` : '';
        const message = `Hello ${payerUser.username},\n\nYour payment of ₹${amount} to ${receiverUser?.username ?? 'the receiver'}${descText} has been successfully recorded and resolved by the admin.\n\nThank you!`;

        sendEmail({ email: payerUser.email, subject: 'Payment Resolved Confirmation', message })
          .then(() => console.log(`Settlement email sent to ${payerUser.email}`))
          .catch(err => console.error('Failed to send settlement email:', err));
      }
    } catch (emailError) {
      console.error('Failed to prepare settlement email:', emailError);
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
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
