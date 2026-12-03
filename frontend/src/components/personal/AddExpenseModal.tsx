import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { personalApi } from '../../utils/personalApi';
import type { PersonalSection } from '../../types/personal';

interface Props {
  cycleId: string;
  sections: PersonalSection[];
  defaultSectionId?: string;
  onClose: () => void;
  onSaved: () => void;
}

export const AddExpenseModal: React.FC<Props> = ({
  cycleId,
  sections,
  defaultSectionId,
  onClose,
  onSaved,
}) => {
  const activeSections = sections.filter((s) => !s.archived);
  const [amount, setAmount] = useState('');
  const [sectionId, setSectionId] = useState(defaultSectionId || activeSections[0]?._id || '');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }
    if (!sectionId) {
      setError('Select a section.');
      return;
    }

    setLoading(true);
    try {
      await personalApi.createExpense({
        cycleId,
        sectionId,
        amount: num,
        note: note.trim() || undefined,
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to save expense.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-4"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            Add personal expense
          </h3>
          <button type="button" onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
            required
          />

          <div>
            <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
              Section
            </label>
            <div className="flex flex-wrap gap-2">
              {activeSections.map((sec) => {
                const selected = sec._id === sectionId;
                return (
                  <button
                    key={sec._id}
                    type="button"
                    onClick={() => setSectionId(sec._id)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-all"
                    style={{
                      background: selected ? 'var(--accent-dim)' : 'var(--bg-raised)',
                      border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                      color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: sec.color }} />
                    <span>{sec.name}</span>
                    <span style={{ color: sec.remaining < 0 ? 'var(--color-danger)' : 'var(--text-muted)' }}>
                      ₹{sec.remaining.toFixed(0)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Note (optional)"
            placeholder="e.g., Groceries, Metro card"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          {error && (
            <p className="text-xs" style={{ color: 'var(--color-danger)' }}>
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Save expense
          </Button>
        </form>
      </div>
    </div>
  );
};
