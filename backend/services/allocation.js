const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const toAmount = (total, pct) => round2((Number(total) * Number(pct)) / 100);

/**
 * Convert incoming section drafts ({ name, color, mode, value, allocated })
 * into concrete rupee allocations for a cycle snapshot.
 */
function resolveSectionAmounts(total, rawSections = []) {
  const safeTotal = round2(total);
  if (!Number.isFinite(safeTotal) || safeTotal < 0) {
    throw new Error('Total amount must be a non-negative number');
  }

  return rawSections.map((sec, index) => {
    const name = String(sec.name || '').trim();
    if (!name) {
      throw new Error(`Section at position ${index + 1} requires a name`);
    }

    const mode = sec.mode === 'percent' ? 'percent' : 'amount';
    const rawValue = sec.allocated !== undefined ? Number(sec.allocated) : Number(sec.value);
    if (!Number.isFinite(rawValue) || rawValue < 0) {
      throw new Error(`Section "${name}" must have a non-negative amount`);
    }

    const allocated = mode === 'percent' ? toAmount(safeTotal, rawValue) : round2(rawValue);

    return {
      ...(sec._id ? { _id: sec._id } : {}),
      name,
      allocated,
      color: sec.color || '#e03d52',
      order: typeof sec.order === 'number' ? sec.order : index,
      archived: Boolean(sec.archived),
    };
  });
}

/**
 * Ensure sum of allocated sections (including archived sections whose
 * allocation was trimmed to their historical spend) never exceeds total.
 */
function validateAllocation(total, sections = []) {
  const safeTotal = round2(total);
  if (!Number.isFinite(safeTotal) || safeTotal < 0) {
    throw new Error('Total amount must be a non-negative number');
  }

  const allocated = round2(
    sections.reduce((sum, s) => sum + round2(s.allocated || 0), 0)
  );

  if (allocated > safeTotal + 0.001) {
    const overBy = round2(allocated - safeTotal);
    throw new Error(`Over-allocated by ₹${overBy.toFixed(2)}`);
  }

  return {
    allocated,
    unallocated: round2(safeTotal - allocated),
  };
}

/**
 * Merge a Cycle document (plain object or Mongoose doc) with aggregated spend rows.
 */
function buildCycleSummary(cycleDoc, spentRows = []) {
  const cycle = typeof cycleDoc.toObject === 'function' ? cycleDoc.toObject() : cycleDoc;
  const spentMap = new Map(
    spentRows.map((row) => [String(row._id), round2(row.spent || 0)])
  );

  const sections = (cycle.sections || [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((sec) => {
      const id = String(sec._id);
      const allocated = round2(sec.allocated || 0);
      const spent = spentMap.get(id) || 0;
      const remaining = round2(allocated - spent);
      const usedPct = allocated > 0 ? Math.round((spent / allocated) * 100) : spent > 0 ? 100 : 0;

      return {
        ...sec,
        _id: id,
        allocated,
        spent,
        remaining,
        usedPct,
        overspent: remaining < -0.001,
      };
    });

  const total = round2(cycle.totalAmount || 0);
  const allocated = round2(sections.reduce((sum, s) => sum + s.allocated, 0));
  const totalSpent = round2(sections.reduce((sum, s) => sum + s.spent, 0));

  return {
    _id: String(cycle._id),
    label: cycle.label,
    startDate: cycle.startDate,
    endDate: cycle.endDate,
    totalAmount: total,
    sections,
    summary: {
      total,
      allocated,
      unallocated: round2(total - allocated),
      totalSpent,
      remaining: round2(total - totalSpent),
    },
  };
}

module.exports = {
  round2,
  toAmount,
  resolveSectionAmounts,
  validateAllocation,
  buildCycleSummary,
};
