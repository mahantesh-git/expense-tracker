import React, { useState } from 'react';
import { personalApi } from '../../utils/personalApi';
import { fmtInr } from '../../utils/formatters';
import type { PersonalCycle, PersonalSection } from '../../types/personal';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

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
    <Sheet open onClose={onClose} title="Move money between sections">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
            From
          </label>
          <select
            value={fromSectionId}
            onChange={(e) => setFromSectionId(e.target.value)}
            className="nb-select w-full"
          >
            {active.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({fmtInr(s.remaining, 0)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
            To
          </label>
          <select
            value={toSectionId}
            onChange={(e) => setToSectionId(e.target.value)}
            className="nb-select w-full"
          >
            {active.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({fmtInr(s.remaining, 0)})
              </option>
            ))}
          </select>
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
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {error}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Move money
        </Button>
      </form>
    </Sheet>
  );
};
