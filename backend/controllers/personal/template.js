const PlanTemplate = require('../../models/personal/PlanTemplate');
const { round2 } = require('../../services/allocation');

// GET /api/personal/template
exports.getTemplate = async (req, res) => {
  try {
    const tpl = await PlanTemplate.findOne({ user: req.user._id }).lean();
    res.json(tpl || { sections: [] });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load template' });
  }
};

// PUT /api/personal/template
exports.upsertTemplate = async (req, res) => {
  try {
    const rawSections = Array.isArray(req.body.sections) ? req.body.sections : [];
    const sections = rawSections.map((s, idx) => {
      const name = String(s.name || '').trim();
      if (!name) throw new Error(`Section at position ${idx + 1} requires a name`);
      const value = round2(s.value ?? 0);
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`Section "${name}" must have a non-negative value`);
      }
      return {
        name,
        color: s.color || '#e03d52',
        mode: s.mode === 'percent' ? 'percent' : 'amount',
        value,
        order: idx,
      };
    });

    const tpl = await PlanTemplate.findOneAndUpdate(
      { user: req.user._id },
      { user: req.user._id, sections },
      { upsert: true, new: true }
    ).lean();

    res.json(tpl);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to save template' });
  }
};
