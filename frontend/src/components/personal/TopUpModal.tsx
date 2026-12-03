import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { personalApi } from '../../utils/personalApi';
import type { PersonalCycle } from '../../types/personal';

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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-4"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            {mode === 'topup' ? 'Add extra income' : 'Edit total money'}
          </h3>
          <button type="button" onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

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
              placeholder="e.g., Bonus, freelance"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          ) : (
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={rescale}
                onChange={(e) => setRescale(e.target.checked)}
              />
              Rescale percentage-based sections from my saved template
            </label>
          )}

          {error && (
            <p className="text-xs" style={{ color: 'var(--color-danger)' }}>
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {mode === 'topup' ? 'Add to Unallocated' : 'Update total'}
          </Button>
        </form>
      </div>
    </div>
  );
};
