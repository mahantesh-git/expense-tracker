import React, { useState } from 'react';
import { personalApi } from '../../utils/personalApi';
import type { PersonalCycle } from '../../types/personal';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface Props {
  cycle: PersonalCycle;
  mode: 'topup' | 'editTotal';
  onClose: () => void;
  onUpdated: (cycle: PersonalCycle) => void;
}

export const TopUpModal: React.FC<Props> = ({ cycle, mode, onClose, onUpdated }) => {
  const [amount, setAmount] = useState(mode === 'editTotal' ? String(cycle.totalAmount) : '');
  const [note, setNote] = useState('');
  const [rescale, setRescale] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }

    setLoading(true);
    try {
      const updated =
        mode === 'topup'
          ? await personalApi.addTopUp(cycle._id, { amount: num, note: note.trim() || undefined })
          : await personalApi.updateTotal(cycle._id, {
              totalAmount: num,
              rescaleFromTemplate: rescale,
            });
      onUpdated(updated);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Update failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={mode === 'topup' ? 'Add extra income' : 'Edit total money'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={mode === 'topup' ? 'Extra amount (₹)' : 'New total amount (₹)'}
          type="number"
          step="0.01"
          min="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          autoFocus
          required
        />

        {mode === 'topup' ? (
          <Input
            label="Source / note (optional)"
            placeholder="Bonus, freelance"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        ) : (
          <label
            className="flex items-center gap-2.5 text-[14px] cursor-pointer"
            style={{ color: 'var(--ink)' }}
          >
            <input
              type="checkbox"
              checked={rescale}
              onChange={(e) => setRescale(e.target.checked)}
              className="w-4 h-4 cursor-pointer"
              style={{ accentColor: 'var(--ink)' }}
            />
            Rescale percentage-based sections from saved template
          </label>
        )}

        {error && (
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {error}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {mode === 'topup' ? 'Add to unallocated' : 'Update total'}
        </Button>
      </form>
    </Sheet>
  );
};
