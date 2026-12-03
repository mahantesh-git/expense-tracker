import React, { useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { personalApi } from '../../utils/personalApi';
import type { PersonalCycle, PersonalSection } from '../../types/personal';

interface Props {
  cycleId: string;
  sections: PersonalSection[];
  defaultToSectionId?: string;
  defaultAmount?: number;
  onClose: () => void;
  onUpdated: (cycle: PersonalCycle) => void;
}

export const TransferModal: React.FC<Props> = ({
  cycleId,
  sections,
  defaultToSectionId,
  defaultAmount,
  onClose,
  onUpdated,
}) => {
  const active = sections.filter((s) => !s.archived);
  const donors = active.filter((s) => s._id !== defaultToSectionId && s.remaining > 0);
  const [fromSectionId, setFromSectionId] = useState(donors[0]?._id || active[0]?._id || '');
  const [toSectionId, setToSectionId] = useState(defaultToSectionId || active[1]?._id || '');
  const [amount, setAmount] = useState(defaultAmount ? defaultAmount.toFixed(2) : '');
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
    if (!fromSectionId || !toSectionId || fromSectionId === toSectionId) {
      setError('Choose two different sections.');
      return;
    }

    setLoading(true);
    try {
      const updated = await personalApi.transfer(cycleId, {
        fromSectionId,
        toSectionId,
        amount: num,
      });
      onUpdated(updated);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Transfer failed.');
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
            Move money between sections
          </h3>
          <button type="button" onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                From
              </label>
              <select
                value={fromSectionId}
                onChange={(e) => setFromSectionId(e.target.value)}
                className="select-field w-full"
              >
                {active.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} (₹{s.remaining.toFixed(0)})
                  </option>
                ))}
              </select>
            </div>
            <ArrowRight size={16} className="mb-2.5" style={{ color: 'var(--text-muted)' }} />
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                To
              </label>
              <select
                value={toSectionId}
                onChange={(e) => setToSectionId(e.target.value)}
                className="select-field w-full"
              >
                {active.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} (₹{s.remaining.toFixed(0)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />

          {error && (
            <p className="text-xs" style={{ color: 'var(--color-danger)' }}>
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Move money
          </Button>
        </form>
      </div>
    </div>
  );
};
