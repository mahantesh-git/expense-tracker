function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function escapeRegex(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseLimit(raw, fallback = 25, max = 500) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

function parseSeenIds(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Builds an index-friendly date cursor clause. When `seenIds` are provided alongside
 * `beforeDate`, entries matching `date === beforeDate` whose `_id` is not in `seenIds`
 * are still included so timestamp collisions never drop records across pages.
 */
function buildCursorFilter(beforeRaw, seenIdsRaw) {
  if (!beforeRaw) return null;
  const beforeDate = new Date(String(beforeRaw));
  if (Number.isNaN(beforeDate.getTime())) return null;

  const seenIds = parseSeenIds(seenIdsRaw);
  if (seenIds.length === 0) {
    return { date: { $lt: beforeDate } };
  }

  return {
    $or: [
      { date: { $lt: beforeDate } },
      { date: beforeDate, _id: { $nin: seenIds } },
    ],
  };
}

/**
 * Combines MongoDB aggregation buckets into the per-user net balance summary used
 * by Home and Balances without scanning or hydrating full collections on the client.
 */
function buildUserSummary({
  outgoingGroups = [],
  incomingGroups = [],
  paidSettlements = [],
  receivedSettlements = [],
  peerUsernamesById = new Map(),
  paidTotals = { total: 0, count: 0 },
  chargedTotals = { total: 0, count: 0 },
  recentExpenses = [],
}) {
  const peopleMap = new Map();

  function ensurePeer(id) {
    const key = String(id);
    if (!key) return null;
    if (!peopleMap.has(key)) {
      peopleMap.set(key, {
        userId: key,
        username: peerUsernamesById.get(key) || 'Unknown',
        net: 0,
        txCount: 0,
      });
    }
    return peopleMap.get(key);
  }

  for (const g of outgoingGroups) {
    const p = ensurePeer(g._id);
    if (!p) continue;
    p.net += Number(g.total) || 0;
    p.txCount += Number(g.count) || 0;
  }

  for (const g of incomingGroups) {
    const p = ensurePeer(g._id);
    if (!p) continue;
    p.net -= Number(g.total) || 0;
    p.txCount += Number(g.count) || 0;
  }

  for (const s of paidSettlements) {
    const p = ensurePeer(s._id);
    if (p) p.net += Number(s.total) || 0;
  }

  for (const s of receivedSettlements) {
    const p = ensurePeer(s._id);
    if (p) p.net -= Number(s.total) || 0;
  }

  const people = [];
  let owedToYou = 0;
  let youOwe = 0;

  for (const p of peopleMap.values()) {
    p.net = round2(p.net);
    if (p.net > 0.01) owedToYou += p.net;
    else if (p.net < -0.01) youOwe += Math.abs(p.net);
    people.push(p);
  }

  people.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  owedToYou = round2(owedToYou);
  youOwe = round2(youOwe);

  return {
    owedToYou,
    youOwe,
    net: round2(owedToYou - youOwe),
    people,
    recent: recentExpenses,
    totals: {
      paidUpfront: round2(paidTotals?.total || 0),
      paidCount: Number(paidTotals?.count || 0),
      chargedShare: round2(chargedTotals?.total || 0),
      chargedCount: Number(chargedTotals?.count || 0),
    },
  };
}

/**
 * Merges descending Expense and Settlement slices into a single cursor-paginated
 * ledger page without dropping boundary ties.
 */
function mergeLedgerPage({ expenses = [], settlements = [], limit = 25 }) {
  const combined = [];

  for (const e of expenses) {
    const splits = Array.isArray(e.splits) ? e.splits : [];
    const splitNames = splits
      .map((s) => (s.user && s.user.username ? s.user.username : 'Unknown'))
      .join(', ');
    combined.push({
      id: String(e._id),
      type: 'EXPENSE',
      date: new Date(e.date || e.createdAt || Date.now()).toISOString(),
      description: e.description || '',
      payer: e.payer && e.payer.username ? e.payer.username : 'Unknown',
      details: splitNames,
      amount: Number(e.amount) || 0,
      splits,
    });
  }

  for (const s of settlements) {
    const receiverName = s.receiver && s.receiver.username ? s.receiver.username : 'Unknown';
    combined.push({
      id: String(s._id),
      type: 'SETTLEMENT',
      date: new Date(s.date || s.createdAt || Date.now()).toISOString(),
      description: s.description || 'Net balance settlement',
      payer: s.payer && s.payer.username ? s.payer.username : 'Unknown',
      details: `Paid to ${receiverName}`,
      amount: Number(s.amount) || 0,
    });
  }

  combined.sort((a, b) => {
    const tDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (tDiff !== 0) return tDiff;
    return b.id.localeCompare(a.id);
  });

  const hasMore = combined.length > limit;
  const items = hasMore ? combined.slice(0, limit) : combined;
  const lastDate = items.length > 0 ? items[items.length - 1].date : null;
  const seenIds = lastDate
    ? items.filter((item) => item.date === lastDate).map((item) => item.id)
    : [];

  return {
    items,
    hasMore,
    nextCursor: hasMore ? lastDate : null,
    seenIds: hasMore ? seenIds : [],
  };
}

module.exports = {
  round2,
  escapeRegex,
  parseLimit,
  parseSeenIds,
  buildCursorFilter,
  buildUserSummary,
  mergeLedgerPage,
};
