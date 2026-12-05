const inrTwoDecimals = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrZeroDecimals = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Formats money with Indian grouping, 2 decimals, and real minus sign (−₹59.33). */
export function fmtInr(value: number, decimals: 0 | 2 = 2): string {
  const v = Number(value) || 0;
  const abs = Math.abs(v);
  const formatted = `₹${(decimals === 0 ? inrZeroDecimals : inrTwoDecimals).format(abs)}`;
  return v < -0.0001 ? `−${formatted}` : formatted;
}

/** Formats signed money (+₹45.50 / −₹59.33). */
export function fmtSignedInr(value: number, decimals: 0 | 2 = 2): string {
  const v = Number(value) || 0;
  if (v > 0.0001) return `+${fmtInr(v, decimals)}`;
  if (v < -0.0001) return fmtInr(v, decimals);
  return fmtInr(0, decimals);
}

/** Formats dates as "Today", "Yesterday", else "5 Dec". */
export function fmtNotebookDate(input: string | Date | undefined | null, now = new Date()): string {
  if (!input) return '';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';

  const localDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((today - localDay) / 86400000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Formats cycle label such as "2026-12" into "Dec 2026". */
export function fmtCycleLabel(raw: string): string {
  const m = /^(\d{4})-(\d{1,2})$/.exec(String(raw || '').trim());
  if (!m) return raw;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (!Number.isFinite(y) || mo < 1 || mo > 12) return raw;
  return new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

function capitalizePhrase(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Splits raw "curd-15.0" into { name: "Curd", amount: 15.0 }. */
export function splitItemAndAmount(raw: string): { name: string; amount: number | null } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { name: 'Expense', amount: null };
  const match = /^(.+?)\s*-\s*(\d+(?:\.\d+)?)\s*$/.exec(trimmed);
  if (match) {
    const name = capitalizePhrase(match[1].trim());
    const amount = Number(match[2]);
    return { name: name || 'Expense', amount: Number.isFinite(amount) ? amount : null };
  }
  return { name: capitalizePhrase(trimmed), amount: null };
}

/** Cleans raw item strings like "curd-15.0" or "tea-10.0 milk-25.0" into "Curd" or "Tea, Milk". */
export function cleanItemName(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'Expense';
  const multi = [...trimmed.matchAll(/([A-Za-z][A-Za-z0-9\s/&]*?)\s*-\s*(\d+(?:\.\d+)?)/g)];
  if (multi.length > 0) {
    const names = multi.map((m) => capitalizePhrase(m[1].trim())).filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }
  return splitItemAndAmount(trimmed).name;
}
