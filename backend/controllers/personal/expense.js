const Cycle = require('../../models/personal/Cycle');
const PersonalExpense = require('../../models/personal/PersonalExpense');
const { round2 } = require('../../services/allocation');

// POST /api/personal/expenses
exports.createExpense = async (req, res) => {
  try {
    const userId = req.user._id;
    const { cycleId, sectionId, note, date } = req.body;
    const amount = round2(req.body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Expense amount must be greater than zero' });
    }
    if (!sectionId) {
      return res.status(400).json({ message: 'Section is required' });
    }

    const cycle = cycleId
      ? await Cycle.findOne({ _id: cycleId, user: userId }).lean()
      : await Cycle.findOne({ user: userId }).sort({ startDate: -1 }).lean();

    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    const section = (cycle.sections || []).find(
      (s) => String(s._id) === String(sectionId) && !s.archived
    );
    if (!section) {
      return res.status(404).json({ message: 'Active section not found in this cycle' });
    }

    const expense = await PersonalExpense.create({
      user: userId,
      cycle: cycle._id,
      sectionId: section._id,
      amount,
      note: note ? String(note).trim() : '',
      date: date ? new Date(date) : new Date(),
    });

    res.status(201).json(expense);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to add personal expense' });
  }
};

// GET /api/personal/expenses
exports.listExpenses = async (req, res) => {
  try {
    const userId = req.user._id;
    const { cycleId, sectionId, limit } = req.query;

    const filter = { user: userId };
    if (cycleId) filter.cycle = cycleId;
    if (sectionId) filter.sectionId = sectionId;

    let query = PersonalExpense.find(filter).sort({ date: -1, createdAt: -1 });
    if (limit) query = query.limit(Math.min(200, Math.max(1, Number(limit) || 50)));

    const expenses = await query.lean();
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ message: 'Failed to load expenses' });
  }
};

// PATCH /api/personal/expenses/:id
exports.updateExpense = async (req, res) => {
  try {
    const userId = req.user._id;
    const expense = await PersonalExpense.findOne({ _id: req.params.id, user: userId });
    if (!expense) return res.status(404).json({ message: 'Expense not found' });

    if (req.body.amount !== undefined) {
      const amount = round2(req.body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ message: 'Expense amount must be greater than zero' });
      }
      expense.amount = amount;
    }

    if (req.body.sectionId !== undefined) {
      const cycle = await Cycle.findOne({ _id: expense.cycle, user: userId }).lean();
      const target = cycle?.sections?.find(
        (s) => String(s._id) === String(req.body.sectionId) && !s.archived
      );
      if (!target) {
        return res.status(404).json({ message: 'Target section not found' });
      }
      expense.sectionId = target._id;
    }

    if (req.body.note !== undefined) expense.note = String(req.body.note).trim();
    if (req.body.date !== undefined) expense.date = new Date(req.body.date);

    await expense.save();
    res.json(expense);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to update expense' });
  }
};

// DELETE /api/personal/expenses/:id
exports.deleteExpense = async (req, res) => {
  try {
    const deleted = await PersonalExpense.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) return res.status(404).json({ message: 'Expense not found' });
    res.json({ deleted: true, _id: String(deleted._id) });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete expense' });
  }
};
