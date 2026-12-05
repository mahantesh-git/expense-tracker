import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Row } from '../components/ui/Row';
import { Sheet } from '../components/ui/Sheet';
import { Amount } from '../components/ui/Amount';
import { Input } from '../components/ui/Input';
import { HeroMetric, SectionHeader } from '../components/ui/Notebook';

interface LedgerSplit {
  user?: { _id?: string; username?: string } | string;
  amountOwed: number;
}

interface LedgerEntry {
  id: string;
  type: 'EXPENSE' | 'SETTLEMENT';
  date: string;
  description: string;
  payer: string;
  details: string;
  amount: number;
  splits?: LedgerSplit[];
}

type TypeFilter = 'all' | 'expense' | 'settlement';

const PAGE_LIMIT = 25;

export default function AdminLedger() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isClient = user?.role === 'client';

  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const hasLoadedRef = useRef(false);
  const reqSeqRef = useRef(0);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [useFallback, setUseFallback] = useState(false);

  const [heroStats, setHeroStats] = useState<{
    totalVolume: number;
    expenseCount: number;
    settlementCount: number;
  }>({ totalVolume: 0, expenseCount: 0, settlementCount: 0 });

  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchInput.trim()), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  const mapRawToLedger = useCallback((expList: any[], settList: any[]): LedgerEntry[] => {
    const myId = user?._id ? String(user._id) : '';
    const out: LedgerEntry[] = [];

    for (const e of expList) {
      const payerId = typeof e.payer === 'object' ? String(e.payer?._id || '') : String(e.payer || '');
      const splits: LedgerSplit[] = Array.isArray(e.splits) ? e.splits : [];
      if (isClient && myId) {
        const involved =
          payerId === myId ||
          splits.some((s) => {
            const sid = typeof s.user === 'object' ? String(s.user?._id || '') : String(s.user || '');
            return sid === myId;
          });
        if (!involved) continue;
      }
      const splitNames = splits
        .map((s) => (typeof s.user === 'object' && s.user?.username ? s.user.username : 'Member'))
        .join(', ');
      out.push({
        id: String(e._id),
        type: 'EXPENSE',
        date: new Date(e.date || e.createdAt || Date.now()).toISOString(),
        description: e.description || '',
        payer: typeof e.payer === 'object' && e.payer?.username ? e.payer.username : 'Member',
        details: splitNames || 'Shared',
        amount: Number(e.amount) || 0,
        splits,
      });
    }

    for (const s of settList) {
      const payerId = typeof s.payer === 'object' ? String(s.payer?._id || '') : String(s.payer || '');
      const receiverId =
        typeof s.receiver === 'object' ? String(s.receiver?._id || '') : String(s.receiver || '');
      if (isClient && myId && payerId !== myId && receiverId !== myId) continue;
      const receiverName =
        typeof s.receiver === 'object' && s.receiver?.username ? s.receiver.username : 'Member';
      out.push({
        id: String(s._id),
        type: 'SETTLEMENT',
        date: new Date(s.date || s.createdAt || Date.now()).toISOString(),
        description: s.description || 'Balance settlement',
        payer: typeof s.payer === 'object' && s.payer?.username ? s.payer.username : 'Member',
        details: `Paid to ${receiverName}`,
        amount: Number(s.amount) || 0,
      });
    }

    out.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return out;
  }, [isClient, user?._id]);

  const fetchHero = useCallback(async () => {
    try {
      if (isClient) {
        const res = await api.get('/expenses/summary');
        const paid = Number(res.data?.totals?.paidUpfront) || 0;
        const charged = Number(res.data?.totals?.chargedShare) || 0;
        setHeroStats({
          totalVolume: paid + charged,
          expenseCount:
            (Number(res.data?.totals?.paidCount) || 0) +
            (Number(res.data?.totals?.chargedCount) || 0),
          settlementCount: 0,
        });
      } else {
        const res = await api.get('/expenses/admin-summary');
        setHeroStats({
          totalVolume: Number(res.data?.totalVolume) || 0,
          expenseCount: Number(res.data?.expenseCount) || 0,
          settlementCount: Number(res.data?.settlementCount) || 0,
        });
      }
    } catch {
      // Fallback handled inside fetchFirstPage if needed
    }
  }, [isClient]);

  const fetchFirstPage = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    if (hasLoadedRef.current) {
      setSearching(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_LIMIT),
        type: typeFilter,
      });
      if (debouncedQuery) params.set('q', debouncedQuery);

      const res = await api.get(`/expenses/ledger?${params.toString()}`);
      if (seq !== reqSeqRef.current) return;
      hasLoadedRef.current = true;
      setUseFallback(false);
      setEntries(Array.isArray(res.data?.items) ? res.data.items : []);
      setHasMore(Boolean(res.data?.hasMore));
      setNextCursor(res.data?.nextCursor || null);
      setSeenIds(Array.isArray(res.data?.seenIds) ? res.data.seenIds : []);
    } catch (err: any) {
      if (seq !== reqSeqRef.current) return;
      if (err?.response?.status === 404) {
        setUseFallback(true);
        try {
          const [expRes, settRes] = await Promise.all([
            api.get('/expenses'),
            api.get('/settlements'),
          ]);
          if (seq !== reqSeqRef.current) return;
          hasLoadedRef.current = true;
          const expList = Array.isArray(expRes.data) ? expRes.data : expRes.data?.items || [];
          const settList = Array.isArray(settRes.data) ? settRes.data : [];
          const combined = mapRawToLedger(expList, settList);
          setEntries(combined);
          setHasMore(false);
          setHeroStats({
            totalVolume: expList.reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0),
            expenseCount: expList.length,
            settlementCount: settList.length,
          });
        } catch (fbErr: any) {
          setError(fbErr?.response?.data?.message || 'Failed to load ledger.');
        }
      } else {
        setError(err?.response?.data?.message || 'Failed to load ledger.');
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  }, [typeFilter, debouncedQuery, mapRawToLedger]);

  useEffect(() => {
    fetchHero();
  }, [fetchHero]);

  useEffect(() => {
    fetchFirstPage();
  }, [fetchFirstPage]);

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore || useFallback) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_LIMIT),
        type: typeFilter,
        before: nextCursor,
      });
      if (debouncedQuery) params.set('q', debouncedQuery);
      if (seenIds.length > 0) params.set('seenIds', seenIds.join(','));

      const res = await api.get(`/expenses/ledger?${params.toString()}`);
      const nextItems: LedgerEntry[] = Array.isArray(res.data?.items) ? res.data.items : [];
      setEntries((prev) => [...prev, ...nextItems]);
      setHasMore(Boolean(res.data?.hasMore));
      setNextCursor(res.data?.nextCursor || null);
      setSeenIds(Array.isArray(res.data?.seenIds) ? res.data.seenIds : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load more entries.');
    } finally {
      setLoadingMore(false);
    }
  };

  const visibleEntries = useMemo(() => {
    if (!useFallback) return entries;
    const q = debouncedQuery.toLowerCase();
    return entries.filter((item) => {
      if (typeFilter === 'expense' && item.type !== 'EXPENSE') return false;
      if (typeFilter === 'settlement' && item.type !== 'SETTLEMENT') return false;
      if (!q) return true;
      return (
        item.description.toLowerCase().includes(q) ||
        item.payer.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q)
      );
    });
  }, [entries, useFallback, typeFilter, debouncedQuery]);

  const fetchForExport = async (): Promise<LedgerEntry[]> => {
    if (!hasMore || useFallback) return visibleEntries;
    const params = new URLSearchParams({
      limit: '1000',
      type: typeFilter,
    });
    if (debouncedQuery) params.set('q', debouncedQuery);
    const res = await api.get(`/expenses/ledger?${params.toString()}`);
    return Array.isArray(res.data?.items) ? res.data.items : visibleEntries;
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const list = await fetchForExport();
      const header = ['Date', 'Type', 'Description', 'Payer', 'Details', 'Amount'];
      const rows = list.map((item) => [
        fmtNotebookDate(item.date),
        item.type === 'SETTLEMENT' ? 'Settlement' : 'Expense',
        cleanItemName(item.description),
        item.payer,
        item.details,
        item.amount.toFixed(2),
      ]);
      const csv = [header, ...rows]
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setExportOpen(false);
    } catch {
      setError('Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      const list = await fetchForExport();
      const doc = new jsPDF();
      doc.setFontSize(16);
      doc.text('Expense Tracker — Ledger', 14, 18);
      doc.setFontSize(10);
      doc.text(`Generated ${new Date().toLocaleDateString('en-IN')}`, 14, 24);

      autoTable(doc, {
        startY: 30,
        head: [['Date', 'Type', 'Description', 'Payer', 'Details', 'Amount (INR)']],
        body: list.map((item) => [
          fmtNotebookDate(item.date),
          item.type === 'SETTLEMENT' ? 'Settlement' : 'Expense',
          cleanItemName(item.description),
          item.payer,
          item.details,
          fmtInr(item.amount),
        ]),
        styles: { fontSize: 9 },
      });

      doc.save(`ledger-${new Date().toISOString().slice(0, 10)}.pdf`);
      setExportOpen(false);
    } catch {
      setError('Failed to export PDF.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="nb-page">
      {isClient && (
        <div className="flex flex-wrap gap-2 mb-5">
          <Chip label="You paid" selected={false} onClick={() => navigate('/client/paid')} />
          <Chip label="Charged" selected={false} onClick={() => navigate('/client/charged')} />
          <Chip label="Ledger" selected onClick={() => {}} />
        </div>
      )}

      <HeroMetric
        label={isClient ? 'Shared activity volume' : 'Total recorded'}
        amount={heroStats.totalVolume}
        subtitle={
          isClient
            ? `${heroStats.expenseCount} shared expenses`
            : `${heroStats.expenseCount} expenses · ${heroStats.settlementCount} settlements`
        }
      />

      {error && (
        <div
          className="mb-4 px-3 py-2.5 text-[14px]"
          style={{
            border: '1px solid var(--negative)',
            color: 'var(--negative)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          {error}
        </div>
      )}

      <SectionHeader
        title="Ledger"
        actionLabel="Export"
        onAction={() => setExportOpen(true)}
      />

      <div className="flex flex-wrap gap-2 mb-4">
        <Chip label="All" selected={typeFilter === 'all'} onClick={() => setTypeFilter('all')} />
        <Chip
          label="Expenses"
          selected={typeFilter === 'expense'}
          onClick={() => setTypeFilter('expense')}
        />
        <Chip
          label="Settlements"
          selected={typeFilter === 'settlement'}
          onClick={() => setTypeFilter('settlement')}
        />
      </div>

      <div className="mb-3">
        <Input
          placeholder="Search descriptions or people..."
          value={searchInput}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
        />
      </div>

      {searching && (
        <p className="pb-2 text-[12px]" style={{ color: 'var(--muted)' }}>
          Updating...
        </p>
      )}

      {loading ? (
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading ledger...
        </p>
      ) : visibleEntries.length === 0 ? (
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          No ledger entries match your filter.
        </p>
      ) : (
        <div>
          {visibleEntries.map((entry, idx) => {
            const title = cleanItemName(entry.description);
            const dateStr = fmtNotebookDate(entry.date);
            const subtitle =
              entry.type === 'SETTLEMENT'
                ? `${dateStr} · ${entry.payer} settled · ${entry.details}`
                : `${dateStr} · ${entry.payer} paid · ${entry.details}`;

            return (
              <Row
                key={`${entry.type}-${entry.id}`}
                title={title}
                subtitle={subtitle}
                trailing={<Amount amount={entry.amount} />}
                showDivider={idx < visibleEntries.length - 1}
                onClick={() => setSelectedEntry(entry)}
              />
            );
          })}

          {hasMore && !useFallback && (
            <div className="pt-4">
              <Button
                fullWidth
                variant="secondary"
                loading={loadingMore}
                onClick={handleLoadMore}
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}

      <Sheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export ledger"
      >
        <div className="space-y-3">
          <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
            Downloads all entries matching your current filter ({typeFilter}).
          </p>
          <Button fullWidth loading={exporting} onClick={handleExportCSV}>
            Download CSV
          </Button>
          <Button
            fullWidth
            variant="secondary"
            loading={exporting}
            onClick={handleExportPDF}
          >
            Download PDF
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry ? cleanItemName(selectedEntry.description) : 'Entry details'}
      >
        {selectedEntry && (
          <div className="space-y-3">
            <div
              className="flex items-center justify-between py-2"
              style={{ borderBottom: '1px solid var(--line)' }}
            >
              <span className="text-[14px]" style={{ color: 'var(--muted)' }}>
                {selectedEntry.type === 'SETTLEMENT' ? 'Settlement' : 'Expense'} ·{' '}
                {fmtNotebookDate(selectedEntry.date)}
              </span>
              <Amount amount={selectedEntry.amount} className="text-[18px]" />
            </div>

            <div className="text-[14px]" style={{ color: 'var(--ink)' }}>
              Paid by <span className="font-semibold">{selectedEntry.payer}</span>
            </div>

            {selectedEntry.type === 'SETTLEMENT' ? (
              <div className="text-[14px]" style={{ color: 'var(--muted)' }}>
                {selectedEntry.details}
              </div>
            ) : (
              selectedEntry.splits &&
              selectedEntry.splits.length > 0 && (
                <div>
                  <div className="text-[13px] mb-2" style={{ color: 'var(--muted)' }}>
                    Split breakdown
                  </div>
                  {selectedEntry.splits.map((s, idx) => {
                    const name =
                      typeof s.user === 'object' && s.user?.username ? s.user.username : 'Member';
                    return (
                      <Row
                        key={`${name}-${idx}`}
                        title={name}
                        trailing={<Amount amount={Number(s.amountOwed) || 0} />}
                        showDivider={idx < (selectedEntry.splits?.length || 0) - 1}
                      />
                    );
                  })}
                </div>
              )
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
