import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  History as HistoryIcon,
  ArrowLeftRight,
  Wallet,
  Pencil,
  CalendarPlus,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import AnimatedNumber from '../../components/ui/AnimatedNumber';
import { SkeletonStats } from '../../components/ui/Skeleton';
import { personalApi } from '../../utils/personalApi';
import type { PersonalCycle, PersonalSection } from '../../types/personal';
import { AddExpenseModal } from '../../components/personal/AddExpenseModal';
import { TransferModal } from '../../components/personal/TransferModal';
import { TopUpModal } from '../../components/personal/TopUpModal';
import { AddSectionModal } from '../../components/personal/AddSectionModal';

const PersonalHome: React.FC = () => {
  const navigate = useNavigate();
  const [cycle, setCycle] = useState<PersonalCycle | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showAddSection, setShowAddSection] = useState(false);
  const [topUpMode, setTopUpMode] = useState<'topup' | 'editTotal' | null>(null);
  const [transferTarget, setTransferTarget] = useState<PersonalSection | null>(null);

  const fetchCycle = useCallback(async () => {
    try {
      const current = await personalApi.getCurrentCycle();
      setCycle(current);
    } catch (err) {
      console.error('Failed to fetch personal cycle', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCycle();
  }, [fetchCycle]);

  if (loading) {
    return (
      <div className="p-4 md:p-6 w-full space-y-6">
        <SkeletonStats count={4} />
      </div>
    );
  }

  if (!cycle) {
    return (
      <div className="p-4 md:p-6 w-full page-enter">
        <Card accent className="text-center py-12 space-y-4">
          <div
            className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center"
            style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
          >
            <Wallet size={22} />
          </div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Personal Budget
          </h1>
          <p className="text-sm max-w-sm mx-auto" style={{ color: 'var(--text-secondary)' }}>
            Private to you — admins cannot see this section. Enter your monthly total and split it into your own custom sections.
          </p>
          <Button size="lg" onClick={() => navigate('/personal/setup')}>
            Set up your first month
          </Button>
        </Card>
      </div>
    );
  }

  const activeSections = cycle.sections.filter((s) => !s.archived);

  return (
    <div className="p-4 md:p-6 w-full space-y-6 pb-24 page-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="section-label">Personal · {cycle.label}</p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5" style={{ color: 'var(--text-primary)' }}>
            My Budget
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setTopUpMode('topup')}>
            <Plus size={14} /> Top-up
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/personal/history')}>
            <HistoryIcon size={14} /> History
          </Button>
        </div>
      </div>

      {/* New cycle prompt */}
      {cycle.shouldPromptNewCycle && (
        <div
          className="p-4 rounded-xl flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'var(--accent-dim)', border: '1px solid var(--accent)' }}
        >
          <div className="flex items-center gap-2.5">
            <CalendarPlus size={18} style={{ color: 'var(--accent)' }} />
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              Your cycle ({cycle.label}) has ended. Start a new month?
            </p>
          </div>
          <Button size="sm" onClick={() => navigate('/personal/setup')}>
            Start new month
          </Button>
        </div>
      )}

      {/* Top Summary Card */}
      <Card accent>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Total</p>
              <button
                type="button"
                onClick={() => setTopUpMode('editTotal')}
                style={{ color: 'var(--text-muted)' }}
                title="Edit total"
              >
                <Pencil size={11} />
              </button>
            </div>
            <p className="text-xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
              <AnimatedNumber value={cycle.summary.total} prefix="₹" duration={450} />
            </p>
          </div>

          <div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Spent</p>
            <p className="text-xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
              <AnimatedNumber value={cycle.summary.totalSpent} prefix="₹" duration={450} />
            </p>
          </div>

          <div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Remaining</p>
            <p
              className="text-xl font-bold mt-1"
              style={{
                color: cycle.summary.remaining < 0 ? 'var(--color-danger)' : 'var(--color-success)',
              }}
            >
              <AnimatedNumber value={cycle.summary.remaining} prefix="₹" duration={450} />
            </p>
          </div>

          <div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Unallocated</p>
            <p className="text-xl font-bold mt-1" style={{ color: 'var(--color-warning)' }}>
              <AnimatedNumber value={cycle.summary.unallocated} prefix="₹" duration={450} />
            </p>
          </div>
        </div>
      </Card>

      {/* Sections */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Sections ({activeSections.length})
          </h2>
          <div className="flex items-center gap-2">
            {activeSections.length >= 2 && (
              <Button variant="ghost" size="sm" onClick={() => setTransferTarget(activeSections[0])}>
                <ArrowLeftRight size={13} /> Move money
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setShowAddSection(true)}>
              <Plus size={13} /> Add section
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          {activeSections.map((sec) => {
            const barPct = Math.min(100, Math.max(0, sec.usedPct));
            return (
              <div
                key={sec._id}
                onClick={() => navigate(`/personal/section/${sec._id}`)}
                className="glass-panel card-hover p-4 cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ background: sec.color }}
                    />
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {sec.name}
                    </p>
                  </div>
                  <span
                    className="text-sm font-bold shrink-0"
                    style={{ color: sec.overspent ? 'var(--color-danger)' : 'var(--color-success)' }}
                  >
                    {sec.overspent
                      ? `−₹${Math.abs(sec.remaining).toFixed(2)}`
                      : `₹${sec.remaining.toFixed(2)} left`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-raised)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${barPct}%`,
                      background: sec.overspent ? 'var(--color-danger)' : sec.color,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <span>
                    ₹{sec.spent.toFixed(2)} / ₹{sec.allocated.toFixed(2)}
                  </span>
                  <span>{sec.usedPct}%</span>
                </div>

                {sec.overspent && activeSections.length >= 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTransferTarget(sec);
                    }}
                    className="w-full py-1.5 px-3 rounded-lg text-xs font-medium text-center transition-colors"
                    style={{
                      background: 'rgba(248,113,113,0.12)',
                      color: 'var(--color-danger)',
                      border: '1px solid rgba(248,113,113,0.3)',
                    }}
                  >
                    Move ₹{Math.abs(sec.remaining).toFixed(2)} from another section
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating + Expense button */}
      {activeSections.length > 0 && (
        <button
          type="button"
          onClick={() => setShowAddExpense(true)}
          className="fixed bottom-20 md:bottom-8 right-5 z-40 flex items-center gap-2 px-4 py-3 rounded-full text-sm font-semibold text-white shadow-lg transition-transform active:scale-95"
          style={{ background: 'var(--accent)' }}
        >
          <Plus size={18} /> Expense
        </button>
      )}

      {showAddExpense && (
        <AddExpenseModal
          cycleId={cycle._id}
          sections={cycle.sections}
          onClose={() => setShowAddExpense(false)}
          onSaved={fetchCycle}
        />
      )}

      {showAddSection && (
        <AddSectionModal
          cycleId={cycle._id}
          unallocated={cycle.summary.unallocated}
          onClose={() => setShowAddSection(false)}
          onUpdated={setCycle}
        />
      )}

      {topUpMode && (
        <TopUpModal
          cycle={cycle}
          mode={topUpMode}
          onClose={() => setTopUpMode(null)}
          onUpdated={setCycle}
        />
      )}

      {transferTarget && (
        <TransferModal
          cycleId={cycle._id}
          sections={cycle.sections}
          defaultToSectionId={transferTarget.overspent ? transferTarget._id : undefined}
          defaultAmount={transferTarget.overspent ? Math.abs(transferTarget.remaining) : undefined}
          onClose={() => setTransferTarget(null)}
          onUpdated={setCycle}
        />
      )}
    </div>
  );
};

export default PersonalHome;
