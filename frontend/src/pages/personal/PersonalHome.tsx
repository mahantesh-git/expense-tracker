import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { personalApi } from '../../utils/personalApi';
import { fmtCycleLabel, fmtInr } from '../../utils/formatters';
import type { PersonalCycle, PersonalSection } from '../../types/personal';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/Notebook';
import { AddExpenseModal } from '../../components/personal/AddExpenseModal';
import { TransferModal } from '../../components/personal/TransferModal';
import { TopUpModal } from '../../components/personal/TopUpModal';
import { AddSectionModal } from '../../components/personal/AddSectionModal';

const PersonalHome: React.FC = () => {
  const navigate = useNavigate();
  const [cycle, setCycle] = useState<PersonalCycle | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showAddSection, setShowAddSection] = useState(false);
  const [topUpMode, setTopUpMode] = useState<'topup' | 'editTotal' | null>(null);
  const [transferTarget, setTransferTarget] = useState<PersonalSection | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const fetchCycle = useCallback(async () => {
    try {
      const current = await personalApi.getCurrentCycle();
      setCycle(current);
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCycle();
  }, [fetchCycle]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (loading) {
    return (
      <div className="nb-page">
        <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      </div>
    );
  }

  if (!cycle) {
    return (
      <div className="nb-page space-y-6">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            Personal budget
          </h1>
          <p className="text-[15px] mt-2" style={{ color: 'var(--muted)' }}>
            Private to you — admins cannot see this section. Set your monthly total and split it
            into your own sections.
          </p>
        </div>
        <Button size="lg" fullWidth onClick={() => navigate('/personal/setup')}>
          Set up your first month
        </Button>
      </div>
    );
  }

  const activeSections = cycle.sections.filter((s) => !s.archived);
  const cycleLabel = fmtCycleLabel(cycle.label);
  const overspent = cycle.summary.remaining < 0;
  const remainingLabel = overspent ? `Overspent · ${cycleLabel}` : `Left to spend · ${cycleLabel}`;
  const hasUnallocated = Math.abs(cycle.summary.unallocated) >= 0.01;
  const heroSubtitle = hasUnallocated
    ? `${fmtInr(cycle.summary.totalSpent)} spent of ${fmtInr(cycle.summary.total)} · ${fmtInr(
        cycle.summary.unallocated
      )} unallocated`
    : `${fmtInr(cycle.summary.totalSpent)} spent of ${fmtInr(cycle.summary.total)}`;

  return (
    <div className="nb-page space-y-6">
      {/* Eyebrow + Top-up + overflow */}
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-medium" style={{ color: 'var(--muted)' }}>
            {remainingLabel}
          </span>
          <div className="flex items-center gap-3 relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setTopUpMode('topup')}
              className="text-[14px] font-medium bg-transparent border-0 cursor-pointer p-0"
              style={{ minHeight: 36, color: 'var(--muted)' }}
            >
              Top-up
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Budget actions"
              className="inline-flex items-center justify-center bg-transparent border-0 cursor-pointer p-0"
              style={{ minWidth: 36, minHeight: 36, color: 'var(--muted)' }}
            >
              <MoreHorizontal size={20} />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 top-10 w-40 z-30 py-1"
                style={{
                  backgroundColor: 'var(--bg)',
                  border: '1px solid var(--line-strong)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setTopUpMode('editTotal');
                  }}
                  className="w-full text-left px-4 py-2.5 text-[14px] bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  Edit total
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/personal/history');
                  }}
                  className="w-full text-left px-4 py-2.5 text-[14px] bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  History
                </button>
              </div>
            )}
          </div>
        </div>

        <p
          className="tabular font-semibold mt-1"
          style={{
            fontSize: 'clamp(40px, 11vw, 52px)',
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
            color: 'var(--ink)',
          }}
        >
          {fmtInr(overspent ? Math.abs(cycle.summary.remaining) : cycle.summary.remaining)}
        </p>

        <p
          onClick={() => setTopUpMode('editTotal')}
          className="text-[14px] tabular mt-2 cursor-pointer"
          style={{ color: 'var(--muted)' }}
        >
          {heroSubtitle}
        </p>
      </div>

      {activeSections.length > 0 && (
        <Button size="lg" fullWidth onClick={() => setShowAddExpense(true)}>
          Add expense
        </Button>
      )}

      {cycle.shouldPromptNewCycle && (
        <div
          className="py-3 flex items-center justify-between gap-3"
          style={{
            borderTop: '1px solid var(--line)',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <p className="text-[14px]" style={{ color: 'var(--ink)' }}>
            Cycle ({cycleLabel}) has ended. Start a new month?
          </p>
          <Button size="sm" onClick={() => navigate('/personal/setup')}>
            New month
          </Button>
        </div>
      )}

      {/* Sections list */}
      <div className="pt-2">
        <div className="flex items-center justify-between gap-3 pb-2">
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
            Sections ({activeSections.length})
          </h2>
          <div className="flex items-center gap-4">
            {activeSections.length >= 2 && (
              <button
                type="button"
                onClick={() => setTransferTarget(activeSections[0])}
                className="text-[14px] font-medium bg-transparent border-0 cursor-pointer p-0"
                style={{ minHeight: 36, color: 'var(--muted)' }}
              >
                Move
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddSection(true)}
              className="text-[14px] font-medium bg-transparent border-0 cursor-pointer p-0"
              style={{ minHeight: 36, color: 'var(--muted)' }}
            >
              Add section
            </button>
          </div>
        </div>

        <div className="nb-divider" />

        {activeSections.map((sec) => {
          const pct = Math.min(1, Math.max(0, sec.usedPct / 100));
          const exhausted = !sec.overspent && sec.remaining <= 0.005;
          const rightText = sec.overspent
            ? `−${fmtInr(Math.abs(sec.remaining))} over`
            : `${fmtInr(sec.remaining)} left`;

          return (
            <div
              key={sec._id}
              onClick={() => navigate(`/personal/section/${sec._id}`)}
              className="py-4 cursor-pointer space-y-2"
              style={{ borderBottom: '1px solid var(--line)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                  {sec.name}
                </p>
                <span
                  className="text-[15px] font-semibold tabular shrink-0"
                  style={{ color: exhausted ? 'var(--muted)' : 'var(--ink)' }}
                >
                  {rightText}
                </span>
              </div>

              <ProgressBar fraction={pct} muted={exhausted} />

              <div
                className="flex items-center justify-between text-[13px] tabular"
                style={{ color: 'var(--muted)' }}
              >
                <span>
                  {fmtInr(sec.spent)} of {fmtInr(sec.allocated)}
                </span>
                <span>{sec.overspent ? `${sec.usedPct}% · over budget` : `${sec.usedPct}%`}</span>
              </div>

              {sec.overspent && activeSections.length >= 2 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTransferTarget(sec);
                  }}
                  className="text-[14px] font-medium bg-transparent border-0 cursor-pointer p-0 pt-1"
                  style={{ color: 'var(--muted)' }}
                >
                  Move {fmtInr(Math.abs(sec.remaining))} from another section
                </button>
              )}
            </div>
          );
        })}
      </div>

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
