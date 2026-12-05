import React, { useState } from 'react';
import { personalApi } from '../../utils/personalApi';
import { fmtInr } from '../../utils/formatters';
import type { PersonalSection } from '../../types/personal';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { Input } from '../ui/Input';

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
    <Sheet open onClose={onClose} title="Add personal expense">
      <form onSubmit={handleSubmit} className="space-y-4">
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
            min="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
            required
            className="w-full bg-transparent border-0 outline-none tabular font-semibold"
            style={{ fontSize: 34, color: 'var(--ink)' }}
          />
        </div>

        <div>
          <p className="text-[13px] font-medium mb-2" style={{ color: 'var(--muted)' }}>
            Section
          </p>
          <div className="flex flex-wrap gap-2">
            {activeSections.map((sec) => (
              <Chip
                key={sec._id}
                label={`${sec.name} · ${fmtInr(sec.remaining, 0)}`}
                selected={sec._id === sectionId}
                onClick={() => setSectionId(sec._id)}
              />
            ))}
          </div>
        </div>

        <Input
          label="What was it for? (optional)"
          placeholder="e.g., Groceries, Metro"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {error && (
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {error}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Save expense
        </Button>
      </form>
    </Sheet>
  );
};
