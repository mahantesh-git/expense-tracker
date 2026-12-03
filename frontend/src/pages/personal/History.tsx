import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { personalApi } from '../../utils/personalApi';
import type { CycleListItem, PersonalCycle } from '../../types/personal';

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
    <div className="p-4 md:p-6 w-full space-y-5 page-enter">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Budget History
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          Past cycles and section breakdowns
        </p>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : cycles.length === 0 ? (
        <Card>
          <p className="text-sm text-center py-6" style={{ color: 'var(--text-muted)' }}>
            No cycles recorded yet.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {cycles.map((c) => {
            const isOpen = expandedId === c._id;
            const detail = details[c._id];
            return (
              <Card key={c._id} className="space-y-3">
                <button
                  type="button"
                  onClick={() => toggleExpand(c._id)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <div>
                    <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {c.label}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      Spent ₹{c.totalSpent.toFixed(2)} of ₹{c.totalAmount.toFixed(2)} · {c.sectionCount} sections
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className="text-sm font-bold"
                      style={{ color: c.remaining < 0 ? 'var(--color-danger)' : 'var(--color-success)' }}
                    >
                      ₹{c.remaining.toFixed(2)} left
                    </span>
                    <ChevronDown
                      size={16}
                      style={{
                        color: 'var(--text-muted)',
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                        transition: 'transform 0.18s ease',
                      }}
                    />
                  </div>
                </button>

                {isOpen && detail && (
                  <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                    {detail.sections.map((s) => (
                      <div key={s._id} className="flex items-center justify-between text-xs py-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
                          <span style={{ color: 'var(--text-primary)' }}>
                            {s.name} {s.archived ? '(archived)' : ''}
                          </span>
                        </div>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          ₹{s.spent.toFixed(2)} / ₹{s.allocated.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default History;
