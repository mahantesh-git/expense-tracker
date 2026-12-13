const mongoose = require('mongoose');
const Cycle = require('../../models/personal/Cycle');
const PersonalExpense = require('../../models/personal/PersonalExpense');
const IncomeTopUp = require('../../models/personal/IncomeTopUp');
const SectionTransfer = require('../../models/personal/SectionTransfer');
const PlanTemplate = require('../../models/personal/PlanTemplate');
const {
  round2,
  resolveSectionAmounts,
  validateAllocation,
  buildCycleSummary,
} = require('../../services/allocation');

function defaultMonthBounds(refDate = new Date()) {
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const startDate = new Date(year, month, 1, 0, 0, 0, 0);
  const endDate = new Date(year, month + 1, 0, 23, 59, 59, 999);
  const label = `${year}-${String(month + 1).padStart(2, '0')}`;
  return { label, startDate, endDate };
}

async function aggregateSpentBySection(userId, cycleId) {
  return PersonalExpense.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(String(userId)),
        cycle: new mongoose.Types.ObjectId(String(cycleId)),
      },
    },
    { $group: { _id: '$sectionId', spent: { $sum: '$amount' } } },
  ]);
}

async function hydrateCycle(userId, cycleDoc) {
  const [spentRows, topUps, transfers] = await Promise.all([
    aggregateSpentBySection(userId, cycleDoc._id),
    IncomeTopUp.find({ user: userId, cycle: cycleDoc._id }).sort({ date: -1 }).lean(),
    SectionTransfer.find({ user: userId, cycle: cycleDoc._id }).sort({ date: -1 }).lean(),
  ]);

  const hydrated = buildCycleSummary(cycleDoc, spentRows);
  const now = new Date();
  const shouldPromptNewCycle = now > new Date(cycleDoc.endDate);

  return {
    ...hydrated,
    topUps,
    transfers,
    shouldPromptNewCycle,
  };
}

// POST /api/personal/cycles
exports.createCycle = async (req, res) => {
  try {
    const userId = req.user._id;
    const { totalAmount, sections: rawSections, label, startDate, endDate, saveAsTemplate } = req.body;

    const total = round2(totalAmount);
    if (!Number.isFinite(total) || total <= 0) {
      return res.status(400).json({ message: 'Total money must be greater than zero' });
    }

    let sourceSections = rawSections;
    if (!Array.isArray(sourceSections) || sourceSections.length === 0) {
      const tpl = await PlanTemplate.findOne({ user: userId }).lean();
      sourceSections = tpl?.sections || [];
    }

    const resolvedSections = resolveSectionAmounts(total, sourceSections);
    validateAllocation(total, resolvedSections);

    const bounds = defaultMonthBounds();
    const cycle = await Cycle.create({
      user: userId,
      label: label ? String(label).trim() : bounds.label,
      startDate: startDate ? new Date(startDate) : bounds.startDate,
      endDate: endDate ? new Date(endDate) : bounds.endDate,
      totalAmount: total,
      sections: resolvedSections,
    });

    if (saveAsTemplate && Array.isArray(rawSections)) {
      const templateSections = rawSections.map((s, index) => ({
        name: String(s.name).trim(),
        color: s.color || '#e03d52',
        mode: s.mode === 'percent' ? 'percent' : 'amount',
        value: round2(s.value !== undefined ? s.value : s.allocated || 0),
        order: index,
      }));
      await PlanTemplate.findOneAndUpdate(
        { user: userId },
        { user: userId, sections: templateSections },
        { upsert: true, new: true }
      );
    }

    const payload = await hydrateCycle(userId, cycle);
    res.status(201).json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to create cycle' });
  }
};

// GET /api/personal/cycles/current
exports.getCurrentCycle = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();

    let cycle = await Cycle.findOne({
      user: userId,
      startDate: { $lte: now },
      endDate: { $gte: now },
    })
      .sort({ startDate: -1 })
      .lean();

    if (!cycle) {
      cycle = await Cycle.findOne({ user: userId }).sort({ startDate: -1 }).lean();
    }

    if (!cycle) {
      return res.json({ cycle: null });
    }

    const payload = await hydrateCycle(userId, cycle);
    res.json({ cycle: payload });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load current cycle' });
  }
};

// GET /api/personal/cycles
exports.listCycles = async (req, res) => {
  try {
    const userId = req.user._id;
    const cycles = await Cycle.find({ user: userId }).sort({ startDate: -1 }).lean();
    if (cycles.length === 0) return res.json([]);

    const cycleIds = cycles.map((c) => c._id);
    const spentAgg = await PersonalExpense.aggregate([
      {
        $match: {
          user: new mongoose.Types.ObjectId(String(userId)),
          cycle: { $in: cycleIds },
        },
      },
      { $group: { _id: '$cycle', totalSpent: { $sum: '$amount' } } },
    ]);

    const spentByCycle = new Map(spentAgg.map((r) => [String(r._id), round2(r.totalSpent)]));

    const list = cycles.map((c) => {
      const total = round2(c.totalAmount);
      const totalSpent = spentByCycle.get(String(c._id)) || 0;
      const activeSections = (c.sections || []).filter((s) => !s.archived).length;
      return {
        _id: String(c._id),
        label: c.label,
        startDate: c.startDate,
        endDate: c.endDate,
        totalAmount: total,
        totalSpent,
        remaining: round2(total - totalSpent),
        sectionCount: activeSections,
      };
    });

    res.json(list);
  } catch (error) {
    res.status(500).json({ message: 'Failed to list cycles' });
  }
};

// GET /api/personal/cycles/:id
exports.getCycleById = async (req, res) => {
  try {
    const cycle = await Cycle.findOne({ _id: req.params.id, user: req.user._id }).lean();
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    const payload = await hydrateCycle(req.user._id, cycle);
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Failed to load cycle' });
  }
};

// PATCH /api/personal/cycles/:id/total
exports.updateCycleTotal = async (req, res) => {
  try {
    const userId = req.user._id;
    const { totalAmount, rescaleFromTemplate } = req.body;
    const newTotal = round2(totalAmount);

    if (!Number.isFinite(newTotal) || newTotal <= 0) {
      return res.status(400).json({ message: 'Total money must be greater than zero' });
    }

    const cycle = await Cycle.findOne({ _id: req.params.id, user: userId });
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    if (rescaleFromTemplate) {
      const tpl = await PlanTemplate.findOne({ user: userId }).lean();
      if (tpl?.sections?.length) {
        const tplByName = new Map(tpl.sections.map((s) => [s.name.toLowerCase(), s]));
        cycle.sections.forEach((sec) => {
          if (sec.archived) return;
          const match = tplByName.get(sec.name.toLowerCase());
          if (match && match.mode === 'percent') {
            sec.allocated = round2((newTotal * match.value) / 100);
          }
        });
      }
    }

    validateAllocation(newTotal, cycle.sections);
    cycle.totalAmount = newTotal;
    await cycle.save();

    const payload = await hydrateCycle(userId, cycle);
    res.json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to update total' });
  }
};

// POST /api/personal/cycles/:id/topup
exports.addTopUp = async (req, res) => {
  try {
    const userId = req.user._id;
    const amount = round2(req.body.amount);
    const note = req.body.note ? String(req.body.note).trim() : '';
    const date = req.body.date ? new Date(req.body.date) : new Date();

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Top-up amount must be greater than zero' });
    }

    const cycle = await Cycle.findOneAndUpdate(
      { _id: req.params.id, user: userId },
      { $inc: { totalAmount: amount } },
      { new: true }
    );
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    await IncomeTopUp.create({
      user: userId,
      cycle: cycle._id,
      amount,
      note,
      date,
    });

    const payload = await hydrateCycle(userId, cycle);
    res.status(201).json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to add top-up' });
  }
};

// POST /api/personal/cycles/:id/sections
exports.addSection = async (req, res) => {
  try {
    const userId = req.user._id;
    const cycle = await Cycle.findOne({ _id: req.params.id, user: userId });
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    const { name, color, mode, value, allocated } = req.body || {};
    const [newSection] = resolveSectionAmounts(cycle.totalAmount, [
      { name, color, mode, value, allocated, order: cycle.sections.length },
    ]);

    cycle.sections.push(newSection);
    validateAllocation(cycle.totalAmount, cycle.sections);
    await cycle.save();

    const payload = await hydrateCycle(userId, cycle);
    res.status(201).json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to add section' });
  }
};

// PATCH /api/personal/cycles/:id/sections/:sectionId
exports.updateSection = async (req, res) => {
  try {
    const userId = req.user._id;
    const cycle = await Cycle.findOne({ _id: req.params.id, user: userId });
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    const section = cycle.sections.id(req.params.sectionId);
    if (!section) return res.status(404).json({ message: 'Section not found' });

    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ message: 'Section name cannot be empty' });
      section.name = name;
    }
    if (req.body.allocated !== undefined) {
      const allocated = round2(req.body.allocated);
      if (!Number.isFinite(allocated) || allocated < 0) {
        return res.status(400).json({ message: 'Allocated amount must be non-negative' });
      }
      section.allocated = allocated;
    }
    if (req.body.color !== undefined) section.color = String(req.body.color);
    if (typeof req.body.order === 'number') section.order = req.body.order;

    validateAllocation(cycle.totalAmount, cycle.sections);
    await cycle.save();

    const payload = await hydrateCycle(userId, cycle);
    res.json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to update section' });
  }
};

// DELETE /api/personal/cycles/:id/sections/:sectionId
exports.deleteSection = async (req, res) => {
  try {
    const userId = req.user._id;
    const moveToSectionId = req.query.moveToSectionId || req.body?.moveToSectionId || null;

    const cycle = await Cycle.findOne({ _id: req.params.id, user: userId });
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    const section = cycle.sections.id(req.params.sectionId);
    if (!section) return res.status(404).json({ message: 'Section not found' });

    const spentRows = await aggregateSpentBySection(userId, cycle._id);
    const spentRow = spentRows.find((r) => String(r._id) === String(section._id));
    const spent = round2(spentRow?.spent || 0);
    const leftover = round2(Math.max(0, section.allocated - spent));

    if (moveToSectionId && leftover > 0) {
      if (String(moveToSectionId) === String(section._id)) {
        return res.status(400).json({ message: 'Cannot move leftover balance to the same section' });
      }
      const target = cycle.sections.id(moveToSectionId);
      if (!target || target.archived) {
        return res.status(404).json({ message: 'Target section not found' });
      }
      target.allocated = round2(target.allocated + leftover);
      await SectionTransfer.create({
        user: userId,
        cycle: cycle._id,
        fromSectionId: section._id,
        toSectionId: target._id,
        amount: leftover,
      });
    }

    if (spent > 0) {
      // Archive and lock allocated to historical spend so Unallocated stays exact
      section.archived = true;
      section.allocated = spent;
    } else {
      cycle.sections.pull({ _id: section._id });
    }

    validateAllocation(cycle.totalAmount, cycle.sections);
    await cycle.save();

    const payload = await hydrateCycle(userId, cycle);
    res.json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to delete section' });
  }
};

// POST /api/personal/cycles/:id/transfer
exports.transferBetweenSections = async (req, res) => {
  try {
    const userId = req.user._id;
    const { fromSectionId, toSectionId } = req.body;
    const amount = round2(req.body.amount);

    if (!fromSectionId || !toSectionId) {
      return res.status(400).json({ message: 'Source and destination sections are required' });
    }
    if (String(fromSectionId) === String(toSectionId)) {
      return res.status(400).json({ message: 'Cannot transfer to the same section' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Transfer amount must be greater than zero' });
    }

    const cycle = await Cycle.findOne({ _id: req.params.id, user: userId });
    if (!cycle) return res.status(404).json({ message: 'Cycle not found' });

    const fromSec = cycle.sections.id(fromSectionId);
    const toSec = cycle.sections.id(toSectionId);
    if (!fromSec || fromSec.archived || !toSec || toSec.archived) {
      return res.status(404).json({ message: 'Section not found or archived' });
    }

    const spentRows = await aggregateSpentBySection(userId, cycle._id);
    const fromSpent = round2(
      spentRows.find((r) => String(r._id) === String(fromSec._id))?.spent || 0
    );
    const fromRemaining = round2(fromSec.allocated - fromSpent);

    if (amount > fromRemaining + 0.001) {
      return res.status(400).json({
        message: `${fromSec.name} only has ₹${Math.max(0, fromRemaining).toFixed(2)} remaining to move`,
      });
    }

    fromSec.allocated = round2(fromSec.allocated - amount);
    toSec.allocated = round2(toSec.allocated + amount);

    validateAllocation(cycle.totalAmount, cycle.sections);
    await cycle.save();

    await SectionTransfer.create({
      user: userId,
      cycle: cycle._id,
      fromSectionId: fromSec._id,
      toSectionId: toSec._id,
      amount,
    });

    const payload = await hydrateCycle(userId, cycle);
    res.status(201).json(payload);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to transfer funds' });
  }
};
