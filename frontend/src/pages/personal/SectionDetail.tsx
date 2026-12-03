import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2, Pencil, ArrowLeftRight } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { personalApi } from '../../utils/personalApi';
import type { PersonalCycle, PersonalExpense } from '../../types/personal';
import { AddExpenseModal } from '../../components/personal/AddExpenseModal';
import { TransferModal } from '../../components/personal/TransferModal';
import { SectionColorPicker } from '../../components/personal/SectionColorPicker';

const SectionDetail: React.FC = () => {
  const { sectionId } = useParams<{ sectionId: string }>();
  const navigate = useNavigate();

  const [cycle, setCycle] = useState<PersonalCycle | null>(null);
  const [expenses, setExpenses] = useState<PersonalExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAlloc, setEditAlloc] = useState('');
  const [editColor, setEditColor] = useState('#e03d52');
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [moveTargetId, setMoveTargetId] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const current = await personalApi.getCurrentCycle();
      setCycle(current);
      if (current && sectionId) {
        const list = await personalApi.listExpenses({ cycleId: current._id, sectionId });
        setExpenses(list);
      }
    } finally {
      setLoading(false);
    }
  }, [sectionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return <div className="p-6 text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</div>;
  }

  const section = cycle?.sections.find((s) => s._id === sectionId);
  if (!cycle || !section) {
    return (
      <div className="p-4 md:p-6 w-full">
        <p className="text-sm mb-3" style={{ color: 'var(--text-secondary)' }}>Section not found.</p>
        <Button variant="secondary" onClick={() => navigate('/personal')}>Back to Personal</Button>
      </div>
    );
  }

  const otherActiveSections = cycle.sections.filter((s) => !s.archived && s._id !== section._id);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const updated = await personalApi.updateSection(cycle._id, section._id, {
        name: editName.trim(),
        allocated: parseFloat(editAlloc),
        color: editColor,
      });
      setCycle(updated);
      setEditing(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to update section.');
    }
  };

  const handleDeleteSection = async () => {
    setError('');
    try {
      await personalApi.deleteSection(cycle._id, section._id, moveTargetId || undefined);
      navigate('/personal');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to delete section.');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Delete this expense?')) return;
    await personalApi.deleteExpense(id);
    loadData();
  };

  return (
    <div className="p-4 md:p-6 w-full space-y-5 page-enter">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-4 h-4 rounded-full shrink-0" style={{ background: section.color }} />
            <div>
              <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {section.name}
              </h1>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Spent ₹{section.spent.toFixed(2)} of ₹{section.allocated.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditName(section.name);
                setEditAlloc(String(section.allocated));
                setEditColor(section.color);
                setEditing((v) => !v);
              }}
            >
              <Pencil size={14} />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowDeleteConfirm((v) => !v)}>
              <Trash2 size={14} />
            </Button>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span
            className="text-lg font-bold"
            style={{ color: section.overspent ? 'var(--color-danger)' : 'var(--color-success)' }}
          >
            {section.overspent
              ? `Overspent by ₹${Math.abs(section.remaining).toFixed(2)}`
              : `₹${section.remaining.toFixed(2)} remaining`}
          </span>

          {section.overspent && otherActiveSections.length > 0 && (
            <Button variant="danger" size="sm" onClick={() => setShowTransfer(true)}>
              <ArrowLeftRight size={13} /> Cover overspend
            </Button>
          )}
        </div>

        {editing && (
          <form onSubmit={handleSaveEdit} className="mt-4 pt-4 border-t space-y-3" style={{ borderColor: 'var(--border)' }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
              <Input
                label="Allocated (₹)"
                type="number"
                step="0.01"
                min="0"
                value={editAlloc}
                onChange={(e) => setEditAlloc(e.target.value)}
                required
              />
            </div>
            <SectionColorPicker
              label="Colour"
              value={editColor}
              onChange={setEditColor}
            />
            {error && <p className="text-xs" style={{ color: 'var(--color-danger)' }}>{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">Save</Button>
            </div>
          </form>
        )}

        {showDeleteConfirm && (
          <div className="mt-4 pt-4 border-t space-y-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {section.spent > 0
                ? 'This section has expenses and will be archived. '
                : 'This section has no expenses and will be removed. '}
              {section.remaining > 0 &&
                `Where should the leftover ₹${section.remaining.toFixed(2)} go?`}
            </p>
            {section.remaining > 0 && (
              <select
                value={moveTargetId}
                onChange={(e) => setMoveTargetId(e.target.value)}
                className="select-field w-full"
              >
                <option value="">Return to Unallocated</option>
                {otherActiveSections.map((s) => (
                  <option key={s._id} value={s._id}>
                    Move to {s.name}
                  </option>
                ))}
              </select>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setShowDeleteConfirm(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDeleteSection}>
                Confirm
              </Button>
            </div>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          Expenses ({expenses.length})
        </h2>
        <Button size="sm" onClick={() => setShowAddExpense(true)}>
          <Plus size={14} /> Add expense
        </Button>
      </div>

      {expenses.length === 0 ? (
        <Card>
          <p className="text-sm text-center py-6" style={{ color: 'var(--text-muted)' }}>
            No expenses in {section.name} yet.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {expenses.map((exp) => (
            <div
              key={exp._id}
              className="flex items-center justify-between p-3.5 rounded-xl"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
            >
              <div className="min-w-0 mr-3">
                <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                  {exp.note || section.name}
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {new Date(exp.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  ₹{exp.amount.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteExpense(exp._id)}
                  style={{ color: 'var(--text-muted)' }}
                  title="Delete"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddExpense && (
        <AddExpenseModal
          cycleId={cycle._id}
          sections={cycle.sections}
          defaultSectionId={section._id}
          onClose={() => setShowAddExpense(false)}
          onSaved={loadData}
        />
      )}

      {showTransfer && (
        <TransferModal
          cycleId={cycle._id}
          sections={cycle.sections}
          defaultToSectionId={section._id}
          defaultAmount={Math.abs(section.remaining)}
          onClose={() => setShowTransfer(false)}
          onUpdated={(updated) => setCycle(updated)}
        />
      )}
    </div>
  );
};

export default SectionDetail;
