import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { personalApi } from '../../utils/personalApi';
import { fmtCycleLabel, fmtInr } from '../../utils/formatters';
import type { CycleListItem, PersonalCycle } from '../../types/personal';
import { ProgressBar } from '../../components/ui/Notebook';

const History: React.FC = () => {
  const [cycles, setCycles] = useState<CycleListItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, PersonalCycle>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    personalApi
      .listCycles()
      .then(setCycles)
      .finally(() => setLoading(false));
  }, []);

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (!details[id]) {
      const full = await personalApi.getCycleById(id);
      setDetails((prev) => ({ ...prev, [id]: full }));
    }
  };

  return (
    <div className="nb-page space-y-6">
      <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
        Budget history
      </h1>

      {loading ? (
        <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      ) : cycles.length === 0 ? (
        <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
          No cycles recorded yet.
        </p>
      ) : (
        <div>
          <div className="nb-divider" />
          {cycles.map((c) => {
            const isOpen = expandedId === c._id;
            const detail = details[c._id];
            const remLabel =
              c.remaining < 0
                ? `−${fmtInr(Math.abs(c.remaining))}`
                : `${fmtInr(c.remaining)} left`;

            return (
              <div key={c._id} style={{ borderBottom: '1px solid var(--line)' }}>
                <button
                  type="button"
                  onClick={() => toggleExpand(c._id)}
                  className="w-full py-4 flex items-center justify-between gap-3 text-left bg-transparent border-0 cursor-pointer"
                  style={{ minHeight: 44 }}
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                      {fmtCycleLabel(c.label)}
                    </p>
                    <p className="text-[13px] tabular mt-0.5" style={{ color: 'var(--muted)' }}>
                      {fmtInr(c.totalSpent)} of {fmtInr(c.totalAmount)} · {c.sectionCount} sections
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[14px] font-semibold tabular" style={{ color: 'var(--ink)' }}>
                      {remLabel}
                    </span>
                    {isOpen ? (
                      <ChevronUp size={16} style={{ color: 'var(--muted)' }} />
                    ) : (
                      <ChevronDown size={16} style={{ color: 'var(--muted)' }} />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="pb-4 pt-2 space-y-3" style={{ borderTop: '1px solid var(--line)' }}>
                    {!detail ? (
                      <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                        Loading breakdown…
                      </p>
                    ) : (
                      detail.sections.map((s) => {
                        const frac = s.allocated > 0 ? Math.min(1, s.spent / s.allocated) : 0;
                        return (
                          <div key={s._id} className="space-y-1.5">
                            <div className="flex items-center justify-between text-[13px]">
                              <span style={{ color: 'var(--ink)' }}>
                                {s.name}
                                {s.archived ? ' (archived)' : ''}
                              </span>
                              <span className="tabular" style={{ color: 'var(--muted)' }}>
                                {fmtInr(s.spent)} / {fmtInr(s.allocated)}
                              </span>
                            </div>
                            <ProgressBar fraction={frac} muted={!s.overspent && s.remaining <= 0.005} />
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default History;
