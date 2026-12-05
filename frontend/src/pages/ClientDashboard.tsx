import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Row } from '../components/ui/Row';
import { Amount } from '../components/ui/Amount';
import { Avatar, HeroMetric, SectionHeader } from '../components/ui/Notebook';
import { AddExpenseSheet, type PeerUser } from '../components/AddExpenseSheet';

interface PersonSummary {
  userId: string;
  username: string;
  net: number;
  txCount: number;
}

interface SummaryState {
  owedToYou: number;
  youOwe: number;
  net: number;
  people: PersonSummary[];
  recent: any[];
}

const EMPTY_SUMMARY: SummaryState = {
  owedToYou: 0,
  youOwe: 0,
  net: 0,
  people: [],
  recent: [],
};

const greetingText = () => {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
};

const ClientDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<SummaryState>(EMPTY_SUMMARY);
  const [peers, setPeers] = useState<PeerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [banner, setBanner] = useState('');

  const computeFallbackSummary = useCallback(async (meId: string): Promise<SummaryState> => {
    const [expRes, settRes] = await Promise.all([api.get('/expenses'), api.get('/settlements')]);
    const expenses: any[] = expRes.data || [];
    const settlements: any[] = settRes.data || [];
    const map: Record<string, PersonSummary> = {};

    const ensure = (id: string, name: string) => {
      if (!map[id]) map[id] = { userId: id, username: name, net: 0, txCount: 0 };
      return map[id];
    };

    expenses.forEach((exp) => {
      if (exp.payer?._id === meId) {
        exp.splits?.forEach((s: any) => {
          if (s.user?._id && s.user._id !== meId) {
            const p = ensure(s.user._id, s.user.username || 'Unknown');
            p.net += s.amountOwed;
            p.txCount += 1;
          }
        });
      } else {
        const mine = exp.splits?.find((s: any) => s.user?._id === meId);
        if (mine && exp.payer?._id) {
          const p = ensure(exp.payer._id, exp.payer.username || 'Unknown');
          p.net -= mine.amountOwed;
          p.txCount += 1;
        }
      }
    });

    settlements.forEach((sett) => {
      if (sett.payer?._id === meId && sett.receiver?._id) {
        ensure(sett.receiver._id, sett.receiver.username || 'Unknown').net += sett.amount;
      } else if (sett.receiver?._id === meId && sett.payer?._id) {
        ensure(sett.payer._id, sett.payer.username || 'Unknown').net -= sett.amount;
      }
    });

    const people = Object.values(map)
      .map((p) => ({ ...p, net: Math.round(p.net * 100) / 100 }))
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    const owedToYou = people.filter((p) => p.net > 0.01).reduce((s, p) => s + p.net, 0);
    const youOwe = people.filter((p) => p.net < -0.01).reduce((s, p) => s + Math.abs(p.net), 0);

    return {
      owedToYou: Math.round(owedToYou * 100) / 100,
      youOwe: Math.round(youOwe * 100) / 100,
      net: Math.round((owedToYou - youOwe) * 100) / 100,
      people,
      recent: expenses.slice(0, 5),
    };
  }, []);

  const fetchData = useCallback(
    async (showLoader = false) => {
      if (!user?._id) return;
      if (showLoader) setLoading(true);
      setError('');
      try {
        const [sumRes, peersRes] = await Promise.all([
          api.get('/expenses/summary').catch(async (err) => {
            if (err?.response?.status === 404) {
              return { data: await computeFallbackSummary(user._id) };
            }
            throw err;
          }),
          api.get('/auth/peers'),
        ]);
        setSummary(sumRes.data || EMPTY_SUMMARY);
        setPeers((peersRes.data || []).filter((u: any) => u._id !== user._id));
      } catch (err: any) {
        setError(err?.response?.data?.message || 'Could not load balances.');
      } finally {
        setLoading(false);
      }
    },
    [user?._id, computeFallbackSummary]
  );

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => {
      if (!document.hidden) fetchData(false);
    }, 45000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const meId = user?._id || '';
  const activePeople = summary.people.filter((p) => Math.abs(p.net) > 0.01);
  const heroLabel =
    summary.net > 0.01 ? "You're owed" : summary.net < -0.01 ? 'You owe' : 'All settled';
  const heroColor =
    summary.net > 0.01
      ? 'var(--positive)'
      : summary.net < -0.01
      ? 'var(--negative)'
      : 'var(--ink)';

  return (
    <div className="nb-page space-y-8">
      {/* Greeting + avatar */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
            {greetingText()},
          </p>
          <h1
            className="text-[24px] font-semibold tracking-tight"
            style={{ color: 'var(--ink)' }}
          >
            {user?.username || 'there'}
          </h1>
        </div>
        <Avatar name={user?.username || 'U'} size={40} />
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
          <Button variant="secondary" onClick={() => fetchData(true)}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <HeroMetric
            label={heroLabel}
            amount={Math.abs(summary.net)}
            color={heroColor}
            subtitle={`${fmtInr(summary.owedToYou)} owed to you · ${fmtInr(summary.youOwe)} you owe`}
            onClickSubtitle={() => navigate('/client/balances')}
          />

          <Button size="lg" fullWidth onClick={() => setSheetOpen(true)}>
            Add expense
          </Button>

          {banner && (
            <div
              className="p-3 text-[14px]"
              style={{
                border: '1px solid var(--line-strong)',
                borderRadius: 'var(--radius-btn)',
                color: 'var(--ink)',
              }}
            >
              {banner}
            </div>
          )}

          {/* People list */}
          <div>
            <SectionHeader
              title="People"
              actionLabel="Balances"
              onAction={() => navigate('/client/balances')}
            />
            <div className="mt-1">
              {activePeople.length === 0 ? (
                <p className="text-[14px] py-4" style={{ color: 'var(--muted)' }}>
                  You're settled up with everyone.
                </p>
              ) : (
                activePeople.slice(0, 5).map((p, i, arr) => {
                  const isPositive = p.net > 0;
                  const baseLabel = isPositive ? 'owes you' : 'you owe';
                  const sub =
                    p.txCount > 0
                      ? `${baseLabel} · ${p.txCount} ${p.txCount === 1 ? 'expense' : 'expenses'}`
                      : baseLabel;
                  return (
                    <Row
                      key={p.userId}
                      showDivider={i < arr.length - 1}
                      leading={<Avatar name={p.username} size={36} />}
                      title={p.username}
                      subtitle={sub}
                      trailing={
                        <Amount
                          amount={Math.abs(p.net)}
                          tone={isPositive ? 'positive' : 'negative'}
                        />
                      }
                      onClick={() => navigate('/client/balances')}
                    />
                  );
                })
              )}
            </div>
          </div>

          {/* Recent list */}
          <div>
            <SectionHeader
              title="Recent"
              actionLabel="Activity"
              onAction={() => navigate('/client/paid')}
            />
            <div className="mt-1">
              {summary.recent.length === 0 ? (
                <p className="text-[14px] py-4" style={{ color: 'var(--muted)' }}>
                  No shared expenses yet.
                </p>
              ) : (
                summary.recent.map((exp, i, arr) => {
                  const iPaid = exp.payer?._id === meId;
                  const impact = iPaid
                    ? (exp.splits || [])
                        .filter((s: any) => s.user?._id !== meId)
                        .reduce((acc: number, s: any) => acc + (s.amountOwed || 0), 0)
                    : -(
                        exp.splits?.find((s: any) => s.user?._id === meId)?.amountOwed || 0
                      );
                  const tone =
                    impact > 0.01 ? 'positive' : impact < -0.01 ? 'negative' : 'neutral';

                  return (
                    <Row
                      key={exp._id}
                      showDivider={i < arr.length - 1}
                      title={cleanItemName(exp.description)}
                      subtitle={`${iPaid ? 'You paid' : `${exp.payer?.username || 'Someone'} paid`} · ${fmtNotebookDate(
                        exp.date
                      )}`}
                      trailing={<Amount amount={impact} signed tone={tone} />}
                      onClick={() => navigate(iPaid ? '/client/paid' : '/client/charged')}
                    />
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      <AddExpenseSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        peers={peers}
        onSubmitted={() => {
          setBanner('Expense sent for approval.');
          setTimeout(() => setBanner(''), 4000);
          fetchData(false);
        }}
      />
    </div>
  );
};

export default ClientDashboard;
