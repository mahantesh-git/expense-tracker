import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { personalApi } from '../../utils/personalApi';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../../utils/formatters';
import type { PersonalCycle, PersonalExpense } from '../../types/personal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Row } from '../../components/ui/Row';
import { Amount } from '../../components/ui/Amount';
import { HeroMetric, ProgressBar, SectionHeader } from '../../components/ui/Notebook';
import { AddExpenseModal } from '../../components/personal/AddExpenseModal';
import { TransferModal } from '../../components/personal/TransferModal';

const SectionDetail: React.FC = () => {
  const { sectionId } = useParams<{ sectionId: string }>();
  const navigate = useNavigate();

  const [cycle, setCycle] = useState<PersonalCycle | null>(null);
  const [expenses, setExpenses] = useState<PersonalExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAlloc, setEditAlloc] = useState('');
  const [editColor, setEditColor] = useState('#1B1A17');
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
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
    return (
      <div className="nb-page">
        <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      </div>
    );
  }

  const section = cycle?.sections.find((s) => s._id === sectionId);
  if (!cycle || !section) {
    return (
      <div className="nb-page space-y-4">
        <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
          Section not found.
        </p>
        <Button variant="secondary" onClick={() => navigate('/personal')}>
          Back to Personal
        </Button>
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
    if (deleting) return;
    setDeleting(true);
    setError('');
    try {
      await personalApi.deleteSection(cycle._id, section._id, moveTargetId || undefined);
      navigate('/personal');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to delete section.');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    await personalApi.deleteExpense(id);
    loadData();
  };

  const frac = Math.min(1, Math.max(0, section.usedPct / 100));

  return (
    <div className="nb-page space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
          {section.name}
        </h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setEditName(section.name);
              setEditAlloc(String(section.allocated));
              setEditColor(section.color);
              setEditing((v) => !v);
              setShowDeleteConfirm(false);
              setError('');
            }}
            className="text-[14px] font-medium bg-transparent border-0 cursor-pointer p-0"
            style={{ minHeight: 36, color: 'var(--muted)' }}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setShowDeleteConfirm((v) => !v);
              setEditing(false);
              setError('');
            }}
            className="text-[14px] font-medium bg-transparent border-0 cursor-pointer p-0"
            style={{ minHeight: 36, color: 'var(--muted)' }}
          >
            Delete
          </button>
        </div>
      </div>

      <HeroMetric
        label={section.overspent ? `Overspent in ${section.name}` : `Remaining in ${section.name}`}
        amount={Math.abs(section.remaining)}
        subtitle={`${fmtInr(section.spent)} spent of ${fmtInr(section.allocated)} · ${section.usedPct}% used`}
      />

      <ProgressBar fraction={frac} muted={!section.overspent && section.remaining <= 0.005} />

      {section.overspent && otherActiveSections.length > 0 && (
        <Button variant="secondary" fullWidth onClick={() => setShowTransfer(true)}>
          Cover overspend ({fmtInr(Math.abs(section.remaining))})
        </Button>
      )}

      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="py-4 space-y-3"
          style={{
            borderTop: '1px solid var(--line)',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <p className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
            Edit section
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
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
          {error && (
            <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Save
            </Button>
          </div>
        </form>
      )}

      {showDeleteConfirm && (
        <div
          className="py-4 space-y-3"
          style={{
            borderTop: '1px solid var(--line)',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <p className="text-[14px]" style={{ color: 'var(--ink)' }}>
            {section.spent > 0
              ? 'This section has expenses and will be archived. '
              : 'This section has no expenses and will be removed. '}
            {section.remaining > 0 &&
              `Where should the leftover ${fmtInr(section.remaining)} go?`}
          </p>
          {section.remaining > 0 && (
            <select
              value={moveTargetId}
              onChange={(e) => setMoveTargetId(e.target.value)}
              className="nb-select w-full"
            >
              <option value="">Return to Unallocated</option>
              {otherActiveSections.map((s) => (
                <option key={s._id} value={s._id}>
                  Move to {s.name}
                </option>
              ))}
            </select>
          )}
          {error && (
            <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={deleting}
              onClick={() => setShowDeleteConfirm(false)}
            >
              Cancel
            </Button>
            <Button size="sm" loading={deleting} onClick={handleDeleteSection}>
              Confirm
            </Button>
          </div>
        </div>
      )}

      <Button size="lg" fullWidth onClick={() => setShowAddExpense(true)}>
        Add expense
      </Button>

      <div>
        <SectionHeader title={`Expenses (${expenses.length})`} />
        <div className="nb-divider" />
        {expenses.length === 0 ? (
          <p className="text-[14px] py-6" style={{ color: 'var(--muted)' }}>
            No expenses in {section.name} yet.
          </p>
        ) : (
          expenses.map((exp, i) => (
            <Row
              key={exp._id}
              showDivider={i < expenses.length - 1}
              title={exp.note ? cleanItemName(exp.note) : section.name}
              subtitle={fmtNotebookDate(exp.date)}
              trailing={
                <div className="flex items-center gap-2">
                  <Amount amount={exp.amount} />
                  <button
                    type="button"
                    onClick={() => handleDeleteExpense(exp._id)}
                    aria-label="Delete expense"
                    className="inline-flex items-center justify-center bg-transparent border-0 cursor-pointer"
                    style={{ minWidth: 36, minHeight: 36, color: 'var(--muted)' }}
                  >
                    <X size={16} />
                  </button>
                </div>
              }
            />
          ))
        )}
      </div>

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
          onUpdated={setCycle}
        />
      )}
    </div>
  );
};

export default SectionDetail;
