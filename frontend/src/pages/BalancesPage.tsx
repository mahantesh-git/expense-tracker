import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Row } from '../components/ui/Row';
import { Amount } from '../components/ui/Amount';
import { Avatar, HeroMetric, SectionHeader } from '../components/ui/Notebook';

interface PersonSummary {
  userId: string;
  username: string;
  net: number;
  txCount: number;
}

interface PeerTxn {
  desc: string;
  amount: number;
  type: 'owes_you' | 'you_owe';
  date?: string;
}

const BalancesPage = () => {
  const { user } = useAuth();
  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [owedTotal, setOwedTotal] = useState(0);
  const [oweTotal, setOweTotal] = useState(0);
  const [netTotal, setNetTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loadingPeer, setLoadingPeer] = useState<Record<string, boolean>>({});
  const [peerTxns, setPeerTxns] = useState<Record<string, PeerTxn[]>>({});

  const fetchSummary = useCallback(async () => {
    if (!user?._id) return;
    setError('');
    try {
      const res = await api.get('/expenses/summary').catch(async (err) => {
        if (err?.response?.status !== 404) throw err;
        const [expRes, settRes] = await Promise.all([
          api.get('/expenses'),
          api.get('/settlements'),
        ]);
        const exps: any[] = expRes.data || [];
        const setts: any[] = settRes.data || [];
        const map: Record<string, PersonSummary> = {};
        const ensure = (id: string, name: string) => {
          if (!map[id]) map[id] = { userId: id, username: name, net: 0, txCount: 0 };
          return map[id];
        };
        exps.forEach((exp) => {
          if (exp.payer?._id === user._id) {
            exp.splits?.forEach((s: any) => {
              if (s.user?._id && s.user._id !== user._id) {
                const p = ensure(s.user._id, s.user.username || 'Unknown');
                p.net += s.amountOwed;
                p.txCount += 1;
              }
            });
          } else {
            const mine = exp.splits?.find((s: any) => s.user?._id === user._id);
            if (mine && exp.payer?._id) {
              const p = ensure(exp.payer._id, exp.payer.username || 'Unknown');
              p.net -= mine.amountOwed;
              p.txCount += 1;
            }
          }
        });
        setts.forEach((sett) => {
          if (sett.payer?._id === user._id && sett.receiver?._id) {
            ensure(sett.receiver._id, sett.receiver.username || 'Unknown').net += sett.amount;
          } else if (sett.receiver?._id === user._id && sett.payer?._id) {
            ensure(sett.payer._id, sett.payer.username || 'Unknown').net -= sett.amount;
          }
        });
        const list = Object.values(map)
          .map((p) => ({ ...p, net: Math.round(p.net * 100) / 100 }))
          .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
        const owed = list.filter((p) => p.net > 0.01).reduce((s, p) => s + p.net, 0);
        const owe = list.filter((p) => p.net < -0.01).reduce((s, p) => s + Math.abs(p.net), 0);
        return {
          data: {
            owedToYou: Math.round(owed * 100) / 100,
            youOwe: Math.round(owe * 100) / 100,
            net: Math.round((owed - owe) * 100) / 100,
            people: list,
          },
        };
      });

      const d = res.data || {};
      setPeople(d.people || []);
      setOwedTotal(d.owedToYou || 0);
      setOweTotal(d.youOwe || 0);
      setNetTotal(d.net || 0);
      setPeerTxns({});
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not load balances.');
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const togglePeer = async (person: PersonSummary) => {
    const nextOpen = !expanded[person.userId];
    setExpanded((prev) => ({ ...prev, [person.userId]: nextOpen }));

    if (nextOpen && !peerTxns[person.userId] && !loadingPeer[person.userId] && user?._id) {
      setLoadingPeer((prev) => ({ ...prev, [person.userId]: true }));
      try {
        const res = await api.get(`/expenses/with/${person.userId}`).catch(async (err) => {
          if (err?.response?.status !== 404) throw err;
          const [expRes, settRes] = await Promise.all([
            api.get('/expenses'),
            api.get('/settlements'),
          ]);
          return { data: { expenses: expRes.data || [], settlements: settRes.data || [] } };
        });

        const txns: PeerTxn[] = [];
        for (const exp of res.data?.expenses || []) {
          if (exp.payer?._id === user._id) {
            for (const s of exp.splits || []) {
              if (s.user?._id === person.userId) {
                txns.push({
                  desc: exp.description,
                  amount: s.amountOwed,
                  type: 'owes_you',
                  date: exp.date,
                });
              }
            }
          } else if (exp.payer?._id === person.userId) {
            const mine = exp.splits?.find((s: any) => s.user?._id === user._id);
            if (mine) {
              txns.push({
                desc: exp.description,
                amount: mine.amountOwed,
                type: 'you_owe',
                date: exp.date,
              });
            }
          }
        }
        setPeerTxns((prev) => ({ ...prev, [person.userId]: txns }));
      } finally {
        setLoadingPeer((prev) => ({ ...prev, [person.userId]: false }));
      }
    }
  };

  const getActiveTransactions = (person: PersonSummary, type: 'owes_you' | 'you_owe') => {
    const all = (peerTxns[person.userId] || [])
      .filter((t) => t.type === type)
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    let remaining = Math.round(Math.abs(person.net) * 100) / 100;
    const active: PeerTxn[] = [];
    for (const t of all) {
      if (remaining <= 0.005) break;
      if (t.amount <= remaining + 0.01) {
        active.push(t);
        remaining = Math.round((remaining - t.amount) * 100) / 100;
      } else {
        active.push({ ...t, amount: remaining });
        remaining = 0;
        break;
      }
    }
    return active;
  };

  const exportToPDF = () => {
    const doc = new jsPDF('landscape');
    doc.text('My Balances Report', 14, 15);
    const tableData = people.map((b) => {
      const status = b.net > 0.01 ? 'Owes you' : b.net < -0.01 ? 'You owe' : 'Settled';
      return [b.username, `Rs. ${Math.abs(b.net).toFixed(2)}`, status, String(b.txCount)];
    });
    autoTable(doc, {
      head: [['User', 'Net Balance', 'Status', 'Shared Expenses']],
      body: tableData,
      startY: 20,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [27, 26, 23] },
    });
    doc.save(`balances-report-${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const owedToYou = people.filter((b) => b.net > 0.01);
  const youOwe = people.filter((b) => b.net < -0.01);
  const settled = people.filter((b) => Math.abs(b.net) <= 0.01);

  const renderPersonRow = (
    b: PersonSummary,
    isPositive: boolean,
    type: 'owes_you' | 'you_owe',
    showDivider: boolean
  ) => {
    const isOpen = !!expanded[b.userId];
    const isPeerLoading = !!loadingPeer[b.userId];
    const hasLoaded = peerTxns[b.userId] !== undefined;
    const activeTxns = getActiveTransactions(b, type);

    let sub = 'Tap to view details';
    if (isOpen && hasLoaded && !isPeerLoading) {
      sub = `${activeTxns.length} unsettled ${activeTxns.length === 1 ? 'item' : 'items'}`;
    } else if (b.txCount > 0) {
      sub = `${b.txCount} shared · tap to view unsettled`;
    }

    return (
      <div key={b.userId}>
        <Row
          showDivider={!isOpen && showDivider}
          leading={<Avatar name={b.username} size={36} />}
          title={b.username}
          subtitle={sub}
          trailing={
            <div className="flex items-center gap-1.5">
              <Amount
                amount={Math.abs(b.net)}
                tone={isPositive ? 'positive' : 'negative'}
              />
              {isOpen ? (
                <ChevronUp size={16} style={{ color: 'var(--muted)' }} />
              ) : (
                <ChevronDown size={16} style={{ color: 'var(--muted)' }} />
              )}
            </div>
          }
          onClick={() => togglePeer(b)}
        />
        {isOpen && (
          <div
            className="pl-12 pb-3 space-y-1.5"
            style={{
              borderBottom: showDivider ? '1px solid var(--line)' : 'none',
            }}
          >
            {isPeerLoading ? (
              <p className="text-[13px] py-1" style={{ color: 'var(--muted)' }}>
                Loading…
              </p>
            ) : activeTxns.length === 0 ? (
              <p className="text-[13px] py-1" style={{ color: 'var(--muted)' }}>
                No direct transactions.
              </p>
            ) : (
              activeTxns.map((tx, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 py-1">
                  <span className="text-[13px] truncate" style={{ color: 'var(--muted)' }}>
                    {cleanItemName(tx.desc)}
                    {tx.date ? ` · ${fmtNotebookDate(tx.date)}` : ''}
                  </span>
                  <Amount
                    amount={tx.amount}
                    tone={isPositive ? 'positive' : 'negative'}
                    className="text-[13px] font-medium shrink-0"
                  />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="nb-page space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
          Balances
        </h1>
        <Button variant="secondary" size="sm" onClick={exportToPDF}>
          Export PDF
        </Button>
      </div>

      {loading ? (
        <p className="text-[14px] py-8" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      ) : error ? (
        <div className="space-y-4">
          <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
            {error}
          </p>
          <Button variant="secondary" onClick={fetchSummary}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <HeroMetric
            label={netTotal > 0.01 ? "You're owed" : netTotal < -0.01 ? 'You owe' : 'All settled'}
            amount={Math.abs(netTotal)}
            color={
              netTotal > 0.01
                ? 'var(--positive)'
                : netTotal < -0.01
                ? 'var(--negative)'
                : 'var(--ink)'
            }
            subtitle={`${fmtInr(owedTotal)} owed to you · ${fmtInr(oweTotal)} you owe`}
          />

          {owedToYou.length > 0 && (
            <div>
              <SectionHeader title="You're owed" />
              <div className="nb-divider" />
              {owedToYou.map((b, i) =>
                renderPersonRow(b, true, 'owes_you', i < owedToYou.length - 1)
              )}
            </div>
          )}

          {youOwe.length > 0 && (
            <div>
              <SectionHeader title="You owe" />
              <div className="nb-divider" />
              {youOwe.map((b, i) => renderPersonRow(b, false, 'you_owe', i < youOwe.length - 1))}
            </div>
          )}

          {settled.length > 0 && (
            <div>
              <SectionHeader title="Settled" />
              <div className="nb-divider" />
              {settled.map((b, i) => (
                <Row
                  key={b.userId}
                  showDivider={i < settled.length - 1}
                  leading={<Avatar name={b.username} size={32} />}
                  title={b.username}
                  subtitle={
                    b.txCount > 0
                      ? `${b.txCount} ${b.txCount === 1 ? 'expense' : 'expenses'}`
                      : 'All settled'
                  }
                  trailing={
                    <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                      Settled
                    </span>
                  }
                />
              ))}
            </div>
          )}

          {owedToYou.length === 0 && youOwe.length === 0 && settled.length === 0 && (
            <p className="text-[14px] py-4" style={{ color: 'var(--muted)' }}>
              You're all settled up with everyone.
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default BalancesPage;
