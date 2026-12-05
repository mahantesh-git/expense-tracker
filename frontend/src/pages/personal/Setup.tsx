import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { personalApi } from '../../utils/personalApi';
import { fmtInr } from '../../utils/formatters';
import type { SectionDraft } from '../../types/personal';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { SectionHeader } from '../../components/ui/Notebook';

const DEFAULT_SECTIONS: SectionDraft[] = [
  { name: 'Rent', color: '#1B1A17', mode: 'amount', value: 0 },
  { name: 'Food', color: '#1B1A17', mode: 'amount', value: 0 },
  { name: 'Savings', color: '#1B1A17', mode: 'percent', value: 20 },
];

const Setup: React.FC = () => {
  const navigate = useNavigate();
  const [totalStr, setTotalStr] = useState('');
  const [sections, setSections] = useState<SectionDraft[]>(DEFAULT_SECTIONS);
  const [saveAsTemplate, setSaveAsTemplate] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    personalApi
      .getTemplate()
      .then((tpl) => {
        if (tpl.sections && tpl.sections.length > 0) {
          setSections(tpl.sections);
        }
      })
      .catch(() => {});
  }, []);

  const total = Math.max(0, parseFloat(totalStr) || 0);

  const computedAllocated = (sec: SectionDraft) =>
    sec.mode === 'percent'
      ? Math.round(((total * (sec.value || 0)) / 100) * 100) / 100
      : Math.round((sec.value || 0) * 100) / 100;

  const totalAllocated =
    Math.round(sections.reduce((sum, s) => sum + computedAllocated(s), 0) * 100) / 100;
  const unallocated = Math.round((total - totalAllocated) * 100) / 100;
  const isOver = unallocated < -0.001;
  const canSave = total > 0 && !isOver && sections.every((s) => s.name.trim().length > 0);

  const addSection = () => {
    setSections((prev) => [...prev, { name: '', color: '#1B1A17', mode: 'amount', value: 0 }]);
  };

  const updateSection = (idx: number, patch: Partial<SectionDraft>) => {
    setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeSection = (idx: number) => {
    setSections((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setError('');
    setLoading(true);
    try {
      await personalApi.createCycle({
        totalAmount: total,
        sections,
        saveAsTemplate,
      });
      navigate('/personal');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not create budget cycle.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="nb-page pb-28">
      <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
        Set up your month
      </h1>
      <p className="text-[14px] mt-1 mb-6" style={{ color: 'var(--muted)' }}>
        Enter your monthly total and split it into sections you name yourself.
      </p>

      <form onSubmit={handleSave} className="space-y-8">
        <div>
          <p className="text-[13px] mb-1" style={{ color: 'var(--muted)' }}>
            Total money this month
          </p>
          <div
            className="flex items-baseline gap-2 py-2"
            style={{ borderBottom: '1px solid var(--line-strong)' }}
          >
            <span className="text-[28px] font-medium" style={{ color: 'var(--muted)' }}>
              ₹
            </span>
            <input
              type="number"
              step="0.01"
              min="1"
              placeholder="0.00"
              value={totalStr}
              onChange={(e) => setTotalStr(e.target.value)}
              autoFocus
              required
              className="w-full bg-transparent border-0 outline-none tabular font-semibold"
              style={{
                fontSize: 36,
                letterSpacing: '-0.03em',
                color: 'var(--ink)',
              }}
            />
          </div>
        </div>

        <div>
          <SectionHeader
            title={`Sections (${sections.length})`}
            actionLabel="+ Add section"
            onAction={addSection}
          />
          <div className="nb-divider mt-1" />

          {sections.map((sec, idx) => {
            const rupeeAmt = computedAllocated(sec);
            return (
              <div
                key={idx}
                className="py-4 space-y-3"
                style={{ borderBottom: '1px solid var(--line)' }}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Section name (e.g., Rent, Food, Gym)"
                    value={sec.name}
                    onChange={(e) => updateSection(idx, { name: e.target.value })}
                    className="nb-input flex-1"
                    required
                  />
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSection(idx)}
                      aria-label="Remove section"
                      className="inline-flex items-center justify-center bg-transparent border-0 cursor-pointer"
                      style={{ minWidth: 44, minHeight: 44, color: 'var(--muted)' }}
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Chip
                    label="₹"
                    selected={sec.mode === 'amount'}
                    onClick={() => updateSection(idx, { mode: 'amount' })}
                  />
                  <Chip
                    label="%"
                    selected={sec.mode === 'percent'}
                    onClick={() => updateSection(idx, { mode: 'percent' })}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder={sec.mode === 'percent' ? '0 %' : '0.00'}
                    value={sec.value || ''}
                    onChange={(e) =>
                      updateSection(idx, { value: parseFloat(e.target.value) || 0 })
                    }
                    className="nb-input flex-1 min-w-[120px] tabular"
                  />
                  {sec.mode === 'percent' && (
                    <span className="text-[13px] tabular" style={{ color: 'var(--muted)' }}>
                      = {fmtInr(rupeeAmt)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <label
          className="flex items-center gap-3 text-[14px] cursor-pointer"
          style={{ color: 'var(--ink)' }}
        >
          <input
            type="checkbox"
            checked={saveAsTemplate}
            onChange={(e) => setSaveAsTemplate(e.target.checked)}
            className="w-4 h-4 cursor-pointer"
            style={{ accentColor: 'var(--ink)' }}
          />
          Save as my default for next month
        </label>

        {error && (
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {error}
          </p>
        )}

        {/* Sticky bottom footer */}
        <div
          className="fixed bottom-0 inset-x-0 z-30"
          style={{
            backgroundColor: 'var(--bg)',
            borderTop: '1px solid var(--line)',
          }}
        >
          <div
            className="w-full flex items-center justify-between gap-4 py-3"
            style={{ paddingLeft: 'var(--page-pad)', paddingRight: 'var(--page-pad)' }}
          >
            <div>
              <p className="text-[12px]" style={{ color: 'var(--muted)' }}>
                {isOver ? 'Overallocated' : 'Unallocated'}
              </p>
              <p className="text-[18px] font-semibold tabular" style={{ color: 'var(--ink)' }}>
                {fmtInr(unallocated)}
              </p>
            </div>
            <Button type="submit" size="lg" loading={loading} disabled={!canSave || loading}>
              Start month
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default Setup;
