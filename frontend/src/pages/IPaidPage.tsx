import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { cleanItemName, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Row } from '../components/ui/Row';
import { Amount } from '../components/ui/Amount';
import { HeroMetric } from '../components/ui/Notebook';

const IPaidPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [totalPaid, setTotalPaid] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const fetchInitial = useCallback(async () => {
    if (!user?._id) return;
    setLoading(true);
    try {
      const [sumRes, pageRes] = await Promise.all([
        api.get('/expenses/summary').catch(() => null),
        api.get('/expenses?limit=25&scope=paid'),
      ]);
      const data = pageRes.data;
      if (Array.isArray(data)) {
        const mine = data.filter((e: any) => e.payer?._id === user._id);
        setExpenses(mine);
        setTotalPaid(mine.reduce((a, e) => a + (e.amount || 0), 0));
        setTotalCount(mine.length);
        setHasMore(false);
      } else {
        setExpenses(data.items || []);
        setHasMore(Boolean(data.hasMore));
        setNextCursor(data.nextCursor || null);
        setSeenIds(data.seenIds || []);
        const totals = sumRes?.data?.totals;
        setTotalPaid(totals?.paidUpfront ?? (data.items || []).reduce((a: number, e: any) => a + (e.amount || 0), 0));
        setTotalCount(totals?.paidCount ?? (data.items || []).length);
      }
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  useEffect(() => {
    fetchInitial();
  }, [fetchInitial]);

  const loadMore = async () => {
    if (loadingMore || !hasMore || !nextCursor) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: '25', scope: 'paid', before: nextCursor });
      if (seenIds.length > 0) params.set('seenIds', seenIds.join(','));
      const res = await api.get(`/expenses?${params.toString()}`);
      setExpenses((prev) => [...prev, ...(res.data.items || [])]);
      setHasMore(Boolean(res.data.hasMore));
      setNextCursor(res.data.nextCursor || null);
      setSeenIds(res.data.seenIds || []);
    } finally {
      setLoadingMore(false);
    }
  };

  const exportToPDF = () => {
    const doc = new jsPDF('landscape');
    doc.text('You Paid - Expense Report', 14, 15);
    const tableData = expenses.map((exp) => {
      const otherSplits = exp.splits?.filter((s: any) => s.user?._id !== user?._id) || [];
      const owed = otherSplits.reduce((a: number, s: any) => a + s.amountOwed, 0);
      const splitDetails = otherSplits
        .map((s: any) => `${s.user?.username}: Rs. ${s.amountOwed.toFixed(2)}`)
        .join(', ');
      return [
        fmtNotebookDate(exp.date),
        cleanItemName(exp.description),
        `Rs. ${exp.amount.toFixed(2)}`,
        `Rs. ${owed.toFixed(2)}`,
        splitDetails || 'No splits',
      ];
    });
    autoTable(doc, {
      head: [['Date', 'Description', 'Total Amount', 'Owed To You', 'Split Details']],
      body: tableData,
      startY: 20,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [27, 26, 23] },
    });
    doc.save(`you-paid-report-${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="nb-page space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
          Activity
        </h1>
        <Button variant="secondary" size="sm" onClick={exportToPDF}>
          Export PDF
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Chip label="You paid" selected onClick={() => {}} />
        <Chip label="Charged" selected={false} onClick={() => navigate('/client/charged')} />
        <Chip label="Ledger" selected={false} onClick={() => navigate('/client/ledger')} />
      </div>

      {loading ? (
        <p className="text-[14px] py-8" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      ) : (
        <>
          <HeroMetric
            label="You paid upfront"
            amount={totalPaid}
            subtitle={`${totalCount} ${totalCount === 1 ? 'expense' : 'expenses'}`}
          />

          {expenses.length === 0 ? (
            <p className="text-[14px] py-4" style={{ color: 'var(--muted)' }}>
              No payments recorded yet.
            </p>
          ) : (
            <div>
              <div className="nb-divider" />
              {expenses.map((exp, i) => {
                const isOpen = !!expanded[exp._id];
                const otherSplits =
                  exp.splits?.filter((s: any) => s.user?._id !== user?._id) || [];
                const owedToMe = otherSplits.reduce(
                  (a: number, s: any) => a + (s.amountOwed || 0),
                  0
                );

                return (
                  <div key={exp._id}>
                    <Row
                      showDivider={!isOpen && i < expenses.length - 1}
                      title={cleanItemName(exp.description)}
                      subtitle={`${fmtNotebookDate(exp.date)}${
                        otherSplits.length > 0 ? ` · ${otherSplits.length} owe you` : ''
                      }`}
                      trailing={
                        <div className="flex flex-col items-end">
                          <Amount amount={exp.amount} />
                          {owedToMe > 0.01 && (
                            <Amount
                              amount={owedToMe}
                              signed
                              tone="positive"
                              className="text-[12px] font-medium"
                            />
                          )}
                        </div>
                      }
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [exp._id]: !prev[exp._id] }))
                      }
                    />
                    {isOpen && (
                      <div
                        className="pl-4 pb-3 space-y-1.5"
                        style={{
                          borderBottom:
                            i < expenses.length - 1 ? '1px solid var(--line)' : 'none',
                        }}
                      >
                        {otherSplits.length === 0 ? (
                          <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                            No split participants
                          </p>
                        ) : (
                          otherSplits.map((s: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between py-0.5">
                              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                                {s.user?.username || 'Unknown'}
                              </span>
                              <Amount
                                amount={s.amountOwed}
                                tone="positive"
                                className="text-[13px] font-medium"
                              />
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {hasMore && (
                <div className="pt-4">
                  <Button
                    variant="secondary"
                    fullWidth
                    loading={loadingMore}
                    onClick={loadMore}
                  >
                    Load more
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default IPaidPage;
