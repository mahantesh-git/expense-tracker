import React, { useState } from 'react';
import api from '../utils/api';
import { fmtInr } from '../utils/formatters';
import { Sheet } from './ui/Sheet';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { Input } from './ui/Input';
import { SectionHeader } from './ui/Notebook';

export interface PeerUser {
  _id: string;
  username: string;
}

interface AddExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  peers: PeerUser[];
  onSubmitted: () => void;
}

export const AddExpenseSheet: React.FC<AddExpenseSheetProps> = ({
  open,
  onClose,
  peers,
  onSubmitted,
}) => {
  const [amountStr, setAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [splitType, setSplitType] = useState<'equal' | 'custom'>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const total = parseFloat(amountStr) || 0;
  const allSelected = peers.length > 0 && selectedIds.length === peers.length;
  const equalShare =
    selectedIds.length > 0 && total > 0 ? total / (selectedIds.length + 1) : null;

  const customSum = selectedIds.reduce(
    (sum, uid) => sum + (parseFloat(customAmounts[uid] || '0') || 0),
    0
  );
  const customWarn = splitType === 'custom' && total > 0 && customSum > total + 0.01;

  let summaryLine = 'Select people to calculate each share';
  if (selectedIds.length > 0) {
    if (splitType === 'equal') {
      summaryLine = `You + ${selectedIds.length} ${
        selectedIds.length === 1 ? 'person' : 'people'
      } · ${equalShare != null ? fmtInr(equalShare) : '₹0.00'} each`;
    } else if (customWarn) {
      summaryLine = `Others owe ${fmtInr(customSum)} — exceeds total (${fmtInr(total)})`;
    } else {
      const yourShare = Math.max(0, total - customSum);
      summaryLine = `Others owe ${fmtInr(customSum)} · Your share ${fmtInr(yourShare)}`;
    }
  }

  const togglePeer = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
      setCustomAmounts({});
    } else {
      setSelectedIds(peers.map((p) => p._id));
    }
  };

  const reset = () => {
    setAmountStr('');
    setDescription('');
    setSplitType('equal');
    setSelectedIds([]);
    setCustomAmounts({});
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (total <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!description.trim()) {
      setError('Enter what the expense was for.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one person to split with.');
      return;
    }

    let splits: { user: string; amountOwed: number }[] = [];
    if (splitType === 'equal') {
      const share = Number((total / (selectedIds.length + 1)).toFixed(2));
      splits = selectedIds.map((uid) => ({ user: uid, amountOwed: share }));
    } else {
      splits = selectedIds.map((uid) => ({
        user: uid,
        amountOwed: Number((parseFloat(customAmounts[uid] || '0') || 0).toFixed(2)),
      }));
      const othersTotal = splits.reduce((acc, s) => acc + s.amountOwed, 0);
      if (othersTotal > total + 0.01) {
        setError(`Custom shares (${fmtInr(othersTotal)}) exceed ${fmtInr(total)}.`);
        return;
      }
      if (othersTotal < 0.01) {
        setError('Enter at least ₹0.01 for custom participants.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await api.post('/expense-requests', {
        description: description.trim(),
        amount: total,
        splitType,
        splits,
      });
      reset();
      onSubmitted();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add expense">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Large underline amount input */}
        <div
          className="flex items-baseline gap-2 py-3"
          style={{ borderBottom: '1px solid var(--line-strong)' }}
        >
          <span className="text-[32px] font-medium" style={{ color: 'var(--muted)' }}>
            ₹
          </span>
          <input
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            autoFocus
            className="w-full bg-transparent border-0 outline-none tabular font-semibold"
            style={{
              fontSize: 40,
              letterSpacing: '-0.03em',
              color: 'var(--ink)',
            }}
          />
        </div>

        <Input
          label="What was it for?"
          placeholder="Dinner, groceries, cab fare"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div>
          <p className="text-[15px] font-semibold mb-2" style={{ color: 'var(--ink)' }}>
            Split
          </p>
          <div className="flex flex-wrap gap-2">
            <Chip
              label="Equally"
              selected={splitType === 'equal'}
              onClick={() => setSplitType('equal')}
            />
            <Chip
              label="Custom amounts"
              selected={splitType === 'custom'}
              onClick={() => setSplitType('custom')}
            />
          </div>
        </div>

        <div>
          <SectionHeader
            title="People"
            actionLabel={peers.length > 0 ? (allSelected ? 'Clear all' : 'Select all') : undefined}
            onAction={peers.length > 0 ? toggleSelectAll : undefined}
          />
          <div className="mt-2">
            {peers.length === 0 ? (
              <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                No other active participants found.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {peers.map((p) => (
                  <Chip
                    key={p._id}
                    label={p.username}
                    selected={selectedIds.includes(p._id)}
                    onClick={() => togglePeer(p._id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {splitType === 'custom' && selectedIds.length > 0 && (
          <div className="space-y-2">
            {selectedIds.map((uid) => {
              const peer = peers.find((p) => p._id === uid);
              return (
                <div key={uid} className="flex items-center justify-between gap-3">
                  <span className="text-[14px] font-medium truncate" style={{ color: 'var(--ink)' }}>
                    {peer?.username || 'User'}
                  </span>
                  <div className="w-32">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="₹ 0.00"
                      value={customAmounts[uid] || ''}
                      onChange={(e) =>
                        setCustomAmounts((prev) => ({ ...prev, [uid]: e.target.value }))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p
          className="text-[13px] tabular"
          style={{ color: customWarn ? 'var(--negative)' : 'var(--muted)' }}
        >
          {summaryLine}
        </p>

        {error && (
          <p className="text-[13px]" style={{ color: 'var(--negative)' }}>
            {error}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth loading={submitting}>
          Send for approval
        </Button>
      </form>
    </Sheet>
  );
};
