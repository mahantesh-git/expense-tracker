import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { SectionColorPicker } from '../../components/personal/SectionColorPicker';
import { personalApi } from '../../utils/personalApi';
import { SECTION_COLORS, type SectionDraft } from '../../types/personal';

const DEFAULT_SECTIONS: SectionDraft[] = [
  { name: 'Rent', color: SECTION_COLORS[0], mode: 'amount', value: 0 },
  { name: 'Food', color: SECTION_COLORS[1], mode: 'amount', value: 0 },
  { name: 'Savings', color: SECTION_COLORS[2], mode: 'percent', value: 20 },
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
    const nextColor = SECTION_COLORS[sections.length % SECTION_COLORS.length];
    setSections((prev) => [...prev, { name: '', color: nextColor, mode: 'amount', value: 0 }]);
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
    <div className="p-4 md:p-6 w-full pb-32 page-enter">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Set up your month
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          Enter your total money and split it into sections you name yourself.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card accent>
          <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
            Total money this month
          </label>
          <div className="relative">
            <span
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              ₹
            </span>
            <input
              type="number"
              step="0.01"
              min="1"
              placeholder="0.00"
              value={totalStr}
              onChange={(e) => setTotalStr(e.target.value)}
              className="input-field pl-9 text-2xl font-bold"
              autoFocus
              required
            />
          </div>
        </Card>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Sections
            </h2>
            <Button type="button" variant="secondary" size="sm" onClick={addSection}>
              <Plus size={14} /> Add section
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4">
          {sections.map((sec, idx) => {
            const rupeeAmt = computedAllocated(sec);
            return (
              <Card key={idx} className="space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Section name (e.g., Rent, Home, Gym)"
                    value={sec.name}
                    onChange={(e) => updateSection(idx, { name: e.target.value })}
                    className="input-field flex-1"
                    required
                  />
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSection(idx)}
                      className="p-2 rounded-lg transition-colors"
                      style={{ color: 'var(--text-muted)' }}
                      title="Remove section"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="tab-pill">
                    {(['amount', 'percent'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateSection(idx, { mode: m })}
                        className={`tab-pill-item ${sec.mode === m ? 'active' : ''}`}
                      >
                        {m === 'amount' ? '₹' : '%'}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex-1 min-w-[120px]">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={sec.mode === 'percent' ? '0 %' : '0.00'}
                      value={sec.value || ''}
                      onChange={(e) => updateSection(idx, { value: parseFloat(e.target.value) || 0 })}
                      className="input-field"
                    />
                  </div>

                  {sec.mode === 'percent' && (
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      = ₹{rupeeAmt.toFixed(2)}
                    </span>
                  )}
                </div>

                <div className="pt-1">
                  <SectionColorPicker
                    value={sec.color}
                    onChange={(color) => updateSection(idx, { color })}
                  />
                </div>
              </Card>
            );
          })}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
          <input
            type="checkbox"
            checked={saveAsTemplate}
            onChange={(e) => setSaveAsTemplate(e.target.checked)}
          />
          Save as my default for next month
        </label>

        {error && (
          <p className="text-xs" style={{ color: 'var(--color-danger)' }}>
            {error}
          </p>
        )}

        {/* Sticky footer */}
        <div
          className="fixed bottom-16 md:bottom-0 left-0 right-0 z-30 p-4 border-t"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="w-full px-0 md:px-2 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Unallocated
              </p>
              <p
                className="text-lg font-bold"
                style={{ color: isOver ? 'var(--color-danger)' : 'var(--color-success)' }}
              >
                ₹{unallocated.toFixed(2)}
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
