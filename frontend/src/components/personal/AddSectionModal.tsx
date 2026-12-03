import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SectionColorPicker } from './SectionColorPicker';
import { personalApi } from '../../utils/personalApi';
import { type PersonalCycle } from '../../types/personal';

interface Props {
  cycleId: string;
  unallocated: number;
  onClose: () => void;
  onUpdated: (cycle: PersonalCycle) => void;
}

export const AddSectionModal: React.FC<Props> = ({ cycleId, unallocated, onClose, onUpdated }) => {
  const [name, setName] = useState('');
  const [allocated, setAllocated] = useState('');
  const [color, setColor] = useState('#e03d52');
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
        color,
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-4"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            New section
          </h3>
          <button type="button" onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Available unallocated: <strong style={{ color: 'var(--text-primary)' }}>₹{unallocated.toFixed(2)}</strong>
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

          <div>
            <SectionColorPicker
              label="Colour"
              value={color}
              onChange={setColor}
            />
          </div>

          {error && (
            <p className="text-xs" style={{ color: 'var(--color-danger)' }}>
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Add section
          </Button>
        </form>
      </div>
    </div>
  );
};
