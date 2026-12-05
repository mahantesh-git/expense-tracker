import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Row } from '../components/ui/Row';
import { Amount } from '../components/ui/Amount';
import { HeroMetric } from '../components/ui/Notebook';

const IWasChargedPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [totalCharged, setTotalCharged] = useState(0);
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
        api.get('/expenses?limit=25&scope=charged'),
      ]);
      const data = pageRes.data;
      if (Array.isArray(data)) {
        const charged = data.filter(
          (e: any) =>
            e.payer?._id !== user._id &&
            e.splits?.some((s: any) => s.user?._id === user._id)
        );
        const tot = charged.reduce((acc: number, e: any) => {
          const mine = e.splits?.find((s: any) => s.user?._id === user._id);
          return acc + (mine?.amountOwed || 0);
        }, 0);
        setExpenses(charged);
        setTotalCharged(tot);
        setTotalCount(charged.length);
        setHasMore(false);
      } else {
        const items: any[] = data.items || [];
        setExpenses(items);
        setHasMore(Boolean(data.hasMore));
        setNextCursor(data.nextCursor || null);
        setSeenIds(data.seenIds || []);
        const totals = sumRes?.data?.totals;
        const fallbackSum = items.reduce((acc, e) => {
          const mine = e.splits?.find((s: any) => s.user?._id === user._id);
          return acc + (mine?.amountOwed || 0);
        }, 0);
        setTotalCharged(totals?.chargedShare ?? fallbackSum);
        setTotalCount(totals?.chargedCount ?? items.length);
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
      const params = new URLSearchParams({ limit: '25', scope: 'charged', before: nextCursor });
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
    doc.text('Charged - Expense Report', 14, 15);
    const tableData = expenses.map((exp) => {
      const mySplit = exp.splits?.find((s: any) => s.user?._id === user?._id);
      return [
        fmtNotebookDate(exp.date),
        cleanItemName(exp.description),
        exp.payer?.username || 'Unknown',
        `Rs. ${exp.amount.toFixed(2)}`,
        `Rs. ${(mySplit?.amountOwed || 0).toFixed(2)}`,
      ];
    });
    autoTable(doc, {
      head: [['Date', 'Description', 'Payer', 'Total Bill', 'My Share']],
      body: tableData,
      startY: 20,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [27, 26, 23] },
    });
    doc.save(`charged-report-${new Date().toISOString().split('T')[0]}.pdf`);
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
        <Chip label="You paid" selected={false} onClick={() => navigate('/client/paid')} />
        <Chip label="Charged" selected onClick={() => {}} />
        <Chip label="Ledger" selected={false} onClick={() => navigate('/client/ledger')} />
      </div>

      {loading ? (
        <p className="text-[14px] py-8" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      ) : (
        <>
          <HeroMetric
            label="Your share of bills"
            amount={totalCharged}
            color={totalCharged > 0.01 ? 'var(--negative)' : 'var(--ink)'}
            subtitle={`${totalCount} ${totalCount === 1 ? 'expense' : 'expenses'}`}
          />

          {expenses.length === 0 ? (
            <p className="text-[14px] py-4" style={{ color: 'var(--muted)' }}>
              No charges recorded yet.
            </p>
          ) : (
            <div>
              <div className="nb-divider" />
              {expenses.map((exp, i) => {
                const isOpen = !!expanded[exp._id];
                const mySplit = exp.splits?.find((s: any) => s.user?._id === user?._id);
                const myAmt = mySplit?.amountOwed || 0;

                return (
                  <div key={exp._id}>
                    <Row
                      showDivider={!isOpen && i < expenses.length - 1}
                      title={cleanItemName(exp.description)}
                      subtitle={`${exp.payer?.username || 'Someone'} paid · ${fmtNotebookDate(
                        exp.date
                      )}`}
                      trailing={
                        <div className="flex flex-col items-end">
                          <Amount
                            amount={-myAmt}
                            signed
                            tone={myAmt > 0.01 ? 'negative' : 'neutral'}
                          />
                          <span className="text-[12px] tabular" style={{ color: 'var(--muted)' }}>
                            of {fmtInr(exp.amount)}
                          </span>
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
                        {(exp.splits || []).map((s: any, idx: number) => {
                          const isMe = s.user?._id === user?._id;
                          return (
                            <div key={idx} className="flex items-center justify-between py-0.5">
                              <span
                                className="text-[13px]"
                                style={{
                                  color: isMe ? 'var(--ink)' : 'var(--muted)',
                                  fontWeight: isMe ? 600 : 400,
                                }}
                              >
                                {isMe ? 'You' : s.user?.username || 'Unknown'}
                              </span>
                              <Amount
                                amount={s.amountOwed}
                                tone={isMe ? 'negative' : 'neutral'}
                                className="text-[13px] font-medium"
                              />
                            </div>
                          );
                        })}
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

export default IWasChargedPage;
