import React, { useState } from 'react';
import { personalApi } from '../../utils/personalApi';
import { fmtInr } from '../../utils/formatters';
import type { PersonalCycle } from '../../types/personal';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface Props {
  cycleId: string;
  unallocated: number;
  onClose: () => void;
  onUpdated: (cycle: PersonalCycle) => void;
}

export const AddSectionModal: React.FC<Props> = ({ cycleId, unallocated, onClose, onUpdated }) => {
  const [name, setName] = useState('');
  const [allocated, setAllocated] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const num = parseFloat(allocated);
    if (!name.trim()) {
      setError('Enter a section name.');
      return;
    }
    if (!Number.isFinite(num) || num < 0) {
      setError('Enter a valid non-negative allocation.');
      return;
    }

    setLoading(true);
    try {
      const updated = await personalApi.addSection(cycleId, {
        name: name.trim(),
        allocated: num,
        color: '#1B1A17',
      });
      onUpdated(updated);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to add section.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title="New section">
      <p className="text-[13px] mb-4 tabular" style={{ color: 'var(--muted)' }}>
        Available unallocated: {fmtInr(unallocated)}
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Section name"
          placeholder="e.g., Trip fund, Gym, Groceries"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          required
        />

        <Input
          label="Allocated amount (₹)"
          type="number"
          step="0.01"
          min="0"
          placeholder="0.00"
          value={allocated}
          onChange={(e) => setAllocated(e.target.value)}
          required
        />

        {error && (
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {error}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading}>
          Add section
        </Button>
      </form>
    </Sheet>
  );
};
