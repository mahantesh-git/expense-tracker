const express = require('express');
const router = express.Router();
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const { protect, admin } = require('../middleware/auth');
const mongoose = require('mongoose');
const {
  round2,
  escapeRegex,
  parseLimit,
  buildCursorFilter,
  buildUserSummary,
  mergeLedgerPage,
} = require('../services/ledgerSummary');

// @route   POST /api/expenses
// @desc    Create an expense directly (Admin only)
//          Clients must use POST /api/expense-requests instead.
// @access  Admin
router.post('/', protect, admin, async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { description, amount, splits, payer } = req.body || {};
    const parsedAmount = Number(amount);

    if (typeof description !== 'string' || !description.trim()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ message: 'Valid description is required' });
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ message: 'Amount must be greater than zero' });
    }
    if (!mongoose.isValidObjectId(payer)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ message: 'Valid payer ID is required' });
    }
    if (!Array.isArray(splits) || splits.length === 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ message: 'At least one split participant is required' });
    }

    const sanitizedSplits = [];
    for (const s of splits) {
      const owed = Number(s?.amountOwed);
      if (!s || !mongoose.isValidObjectId(s.user) || !Number.isFinite(owed) || owed < 0.01) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ message: 'Each split must have a valid user and positive amount' });
      }
      sanitizedSplits.push({ user: s.user, amountOwed: round2(owed) });
    }

    const expenseArray = await Expense.create([{
      description: description.trim(),
      amount: round2(parsedAmount),
      payer,
      splits: sanitizedSplits,
    }], { session });

    const expense = expenseArray[0];

    await session.commitTransaction();
    session.endSession();

    res.status(201).json(expense);
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('Create expense error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses/summary
// @desc    Aggregated balances, totals, and top 5 recent expenses for current user
// @access  Private
router.get('/summary', protect, async (req, res) => {
  try {
    const meId = new mongoose.Types.ObjectId(String(req.user._id));

    const [
      outgoingGroups,
      incomingGroups,
      paidSettlements,
      receivedSettlements,
      paidAgg,
      chargedAgg,
      recentExpenses,
    ] = await Promise.all([
      Expense.aggregate([
        { $match: { payer: meId } },
        { $unwind: '$splits' },
        { $match: { 'splits.user': { $ne: meId } } },
        { $group: { _id: '$splits.user', total: { $sum: '$splits.amountOwed' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { payer: { $ne: meId }, 'splits.user': meId } },
        { $unwind: '$splits' },
        { $match: { 'splits.user': meId } },
        { $group: { _id: '$payer', total: { $sum: '$splits.amountOwed' }, count: { $sum: 1 } } },
      ]),
      Settlement.aggregate([
        { $match: { payer: meId } },
        { $group: { _id: '$receiver', total: { $sum: '$amount' } } },
      ]),
      Settlement.aggregate([
        { $match: { receiver: meId } },
        { $group: { _id: '$payer', total: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { payer: meId } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { payer: { $ne: meId }, 'splits.user': meId } },
        { $unwind: '$splits' },
        { $match: { 'splits.user': meId } },
        { $group: { _id: null, total: { $sum: '$splits.amountOwed' }, count: { $sum: 1 } } },
      ]),
      Expense.find({
        $or: [{ payer: meId }, { 'splits.user': meId }],
      })
        .sort({ date: -1, _id: -1 })
        .limit(5)
        .populate('payer', 'username')
        .populate('splits.user', 'username')
        .lean(),
    ]);

    const peerIds = new Set();
    for (const g of outgoingGroups) if (g._id) peerIds.add(String(g._id));
    for (const g of incomingGroups) if (g._id) peerIds.add(String(g._id));
    for (const s of paidSettlements) if (s._id) peerIds.add(String(s._id));
    for (const s of receivedSettlements) if (s._id) peerIds.add(String(s._id));

    const peerUsers = peerIds.size > 0
      ? await User.find({ _id: { $in: Array.from(peerIds) } }).select('username').lean()
      : [];
    const peerUsernamesById = new Map(peerUsers.map((u) => [String(u._id), u.username]));

    const payload = buildUserSummary({
      outgoingGroups,
      incomingGroups,
      paidSettlements,
      receivedSettlements,
      peerUsernamesById,
      paidTotals: paidAgg[0] || { total: 0, count: 0 },
      chargedTotals: chargedAgg[0] || { total: 0, count: 0 },
      recentExpenses,
    });

    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses/admin-summary
// @desc    Aggregated total recorded volume & counts for admin console/ledger
// @access  Admin
router.get('/admin-summary', protect, admin, async (req, res) => {
  try {
    const [expAgg, settlementCount] = await Promise.all([
      Expense.aggregate([
        { $group: { _id: null, totalVolume: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Settlement.countDocuments({}),
    ]);

    res.json({
      totalVolume: round2(expAgg[0]?.totalVolume || 0),
      expenseCount: expAgg[0]?.count || 0,
      settlementCount,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses/with/:peerId
// @desc    Lazy-load expenses and settlements involving a specific peer
// @access  Private (Admin gets any user's records; Client gets shared records with peerId)
router.get('/with/:peerId', protect, async (req, res) => {
  try {
    const { peerId } = req.params;
    if (!mongoose.isValidObjectId(peerId)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }
    const peerObjId = new mongoose.Types.ObjectId(peerId);
    const meId = new mongoose.Types.ObjectId(String(req.user._id));

    let expenseFilter;
    let settlementFilter;

    if (req.user.role === 'admin') {
      expenseFilter = { $or: [{ payer: peerObjId }, { 'splits.user': peerObjId }] };
      settlementFilter = { $or: [{ payer: peerObjId }, { receiver: peerObjId }] };
    } else {
      expenseFilter = {
        $or: [
          { payer: meId, 'splits.user': peerObjId },
          { payer: peerObjId, 'splits.user': meId },
        ],
      };
      settlementFilter = {
        $or: [
          { payer: meId, receiver: peerObjId },
          { payer: peerObjId, receiver: meId },
        ],
      };
    }

    const [expenses, settlements] = await Promise.all([
      Expense.find(expenseFilter)
        .sort({ date: -1, _id: -1 })
        .populate('payer', 'username')
        .populate('splits.user', 'username')
        .lean(),
      Settlement.find(settlementFilter)
        .sort({ date: -1, _id: -1 })
        .populate('payer', 'username')
        .populate('receiver', 'username')
        .lean(),
    ]);

    res.json({ expenses, settlements });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses/ledger
// @desc    Combined paginated chronological ledger (Expenses + Settlements)
// @access  Private (Admin sees all, Client sees own)
router.get('/ledger', protect, async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 25, 1000) || 25;
    const typeFilter = String(req.query.type || 'all').toLowerCase();
    const q = String(req.query.q || '').trim();
    const cursorClause = buildCursorFilter(req.query.before, req.query.seenIds);

    const isAdmin = req.user.role === 'admin';
    const meId = new mongoose.Types.ObjectId(String(req.user._id));

    const expAnd = [];
    const settAnd = [];

    if (!isAdmin) {
      expAnd.push({ $or: [{ payer: meId }, { 'splits.user': meId }] });
      settAnd.push({ $or: [{ payer: meId }, { receiver: meId }] });
    }
    if (cursorClause) {
      expAnd.push(cursorClause);
      settAnd.push(cursorClause);
    }

    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      const matchingUsers = await User.find({ username: rx }).select('_id').lean();
      const userIds = matchingUsers.map((u) => u._id);

      const expOr = [{ description: rx }];
      const settOr = [{ description: rx }];
      if (userIds.length > 0) {
        expOr.push({ payer: { $in: userIds } }, { 'splits.user': { $in: userIds } });
        settOr.push({ payer: { $in: userIds } }, { receiver: { $in: userIds } });
      }
      expAnd.push({ $or: expOr });
      settAnd.push({ $or: settOr });
    }

    const expFilter = expAnd.length > 0 ? (expAnd.length === 1 ? expAnd[0] : { $and: expAnd }) : {};
    const settFilter = settAnd.length > 0 ? (settAnd.length === 1 ? settAnd[0] : { $and: settAnd }) : {};

    const fetchExpenses = typeFilter === 'settlement'
      ? Promise.resolve([])
      : Expense.find(expFilter)
          .sort({ date: -1, _id: -1 })
          .limit(limit + 1)
          .populate('payer', 'username')
          .populate('splits.user', 'username')
          .lean();

    const fetchSettlements = typeFilter === 'expense'
      ? Promise.resolve([])
      : Settlement.find(settFilter)
          .sort({ date: -1, _id: -1 })
          .limit(limit + 1)
          .populate('payer', 'username')
          .populate('receiver', 'username')
          .lean();

    const [expenses, settlements] = await Promise.all([fetchExpenses, fetchSettlements]);
    res.json(mergeLedgerPage({ expenses, settlements, limit }));
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses
// @desc    Get expenses (supports optional ?limit=25&before=&seenIds=&scope=all|paid|charged;
//          returns raw array when limit is omitted for full backward compatibility)
// @access  Private (Admin sees all, Client sees own)
router.get('/', protect, async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 25, 1000);
    const scope = String(req.query.scope || 'all').toLowerCase();
    const cursorClause = buildCursorFilter(req.query.before, req.query.seenIds);

    const clauses = [];
    if (req.user.role !== 'admin') {
      if (scope === 'paid') {
        clauses.push({ payer: req.user._id });
      } else if (scope === 'charged') {
        clauses.push({ payer: { $ne: req.user._id }, 'splits.user': req.user._id });
      } else {
        clauses.push({
          $or: [
            { payer: req.user._id },
            { 'splits.user': req.user._id }
          ]
        });
      }
    }
    if (cursorClause) {
      clauses.push(cursorClause);
    }

    const filter = clauses.length === 0 ? {} : (clauses.length === 1 ? clauses[0] : { $and: clauses });

    const query = Expense
      .find(filter)
      .sort({ date: -1, _id: -1 });

    if (limit !== null) {
      query.limit(limit + 1);
    }

    const docs = await query
      .populate('payer', 'username')
      .populate('splits.user', 'username')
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

    return res.json({
      items,
      hasMore,
      nextCursor: hasMore ? lastDate : null,
      seenIds: hasMore ? seenIds : [],
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/expenses/:id
// @desc    Update expense (Admin only)
router.put('/:id', protect, admin, async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ message: 'Invalid expense ID' });
    }
    const { description, amount, splits, payer } = req.body || {};
    const expense = await Expense.findById(req.params.id).session(session);

    if (expense) {
      if (description !== undefined) {
        if (typeof description !== 'string' || !description.trim()) {
          await session.abortTransaction();
          session.endSession();
          return res.status(400).json({ message: 'Valid description is required' });
        }
        expense.description = description.trim();
      }
      if (amount !== undefined) {
        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
          await session.abortTransaction();
          session.endSession();
          return res.status(400).json({ message: 'Amount must be greater than zero' });
        }
        expense.amount = round2(parsedAmount);
      }
      if (payer !== undefined) {
        if (!mongoose.isValidObjectId(payer)) {
          await session.abortTransaction();
          session.endSession();
          return res.status(400).json({ message: 'Valid payer ID is required' });
        }
        expense.payer = payer;
      }
      if (splits !== undefined) {
        if (!Array.isArray(splits) || splits.length === 0) {
          await session.abortTransaction();
          session.endSession();
          return res.status(400).json({ message: 'Splits must be a non-empty array' });
        }
        const sanitizedSplits = [];
        for (const s of splits) {
          const owed = Number(s?.amountOwed);
          if (!s || !mongoose.isValidObjectId(s.user) || !Number.isFinite(owed) || owed < 0.01) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({ message: 'Each split must have a valid user and positive amount' });
          }
          sanitizedSplits.push({ user: s.user, amountOwed: round2(owed) });
        }
        expense.splits = sanitizedSplits;
      }

      const updatedExpense = await expense.save({ session });

      await session.commitTransaction();
      session.endSession();

      res.json(updatedExpense);
    } else {
      await session.abortTransaction();
      session.endSession();
      res.status(404).json({ message: 'Expense not found' });
    }
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('Update expense error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
