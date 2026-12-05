import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Amount } from '../components/ui/Amount';
import { Sheet } from '../components/ui/Sheet';
import { HeroMetric, StatusBadge } from '../components/ui/Notebook';
import { AddExpenseSheet, type PeerUser } from '../components/AddExpenseSheet';

const ClientRequestsPage = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState<any[]>([]);
  const [peers, setPeers] = useState<PeerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const fetchRequests = useCallback(async (includePeers = false) => {
    try {
      if (includePeers) {
        const [reqRes, peerRes] = await Promise.all([
          api.get('/expense-requests'),
          api.get('/auth/peers'),
        ]);
        setRequests(reqRes.data || []);
        setPeers((peerRes.data || []).filter((u: any) => u._id !== user?._id));
      } else {
        const res = await api.get('/expense-requests');
        setRequests(res.data || []);
      }
    } catch {
      // ignore poll error
    } finally {
      setLoading(false);
    }
  }, [user?._id]);

  useEffect(() => {
    fetchRequests(true);
    const interval = setInterval(() => {
      if (!document.hidden) fetchRequests(false);
    }, 45000);
    return () => clearInterval(interval);
  }, [fetchRequests]);

  const confirmCancel = async () => {
    if (!confirmCancelId) return;
    const id = confirmCancelId;
    setCancellingId(id);
    try {
      await api.delete(`/expense-requests/${id}`);
      setRequests((prev) => prev.filter((r) => r._id !== id));
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  };

  const pendingList = requests.filter((r) => r.status === 'pending');
  const pendingTotal = pendingList.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  const counts = {
    all: requests.length,
    pending: pendingList.length,
    approved: requests.filter((r) => r.status === 'approved').length,
    rejected: requests.filter((r) => r.status === 'rejected').length,
  };

  const filtered = filter === 'all' ? requests : requests.filter((r) => r.status === filter);
  const heroSubtitle =
    counts.pending > 0
      ? `${counts.pending} pending · ${counts.all} total requests`
      : `No requests waiting · ${counts.approved} approved · ${counts.rejected} rejected`;

  return (
    <div className="nb-page space-y-6">
      <HeroMetric label="Pending approval" amount={pendingTotal} subtitle={heroSubtitle} />

      <Button size="lg" fullWidth onClick={() => setSheetOpen(true)}>
        Add expense
      </Button>

      <div className="flex flex-wrap gap-2">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
          <Chip
            key={f}
            label={`${f.charAt(0).toUpperCase() + f.slice(1)} (${counts[f]})`}
            selected={filter === f}
            onClick={() => setFilter(f)}
          />
        ))}
      </div>

      {loading ? (
        <p className="text-[14px] py-8" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-[14px] py-8" style={{ color: 'var(--muted)' }}>
          {filter === 'all' ? 'No expense requests yet.' : `No ${filter} requests.`}
        </p>
      ) : (
        <div>
          <div className="nb-divider" />
          {filtered.map((req) => {
            const splitSum = (req.splits || []).reduce(
              (acc: number, s: any) => acc + (s.amountOwed || 0),
              0
            );
            const yourShare = Math.max(0, (req.amount || 0) - splitSum);
            const splitParts = (req.splits || [])
              .map((s: any) => `${s.user?.username || 'Unknown'} ${fmtInr(s.amountOwed || 0)}`)
              .join(', ');
            const splitLine =
              yourShare > 0.01 && splitParts
                ? `Your share ${fmtInr(yourShare)} · ${splitParts}`
                : splitParts;

            return (
              <div
                key={req._id}
                className="py-4 space-y-2"
                style={{ borderBottom: '1px solid var(--line)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium" style={{ color: 'var(--ink)' }}>
                      {cleanItemName(req.description)}
                    </p>
                    <p className="text-[13px] mt-0.5" style={{ color: 'var(--muted)' }}>
                      {fmtNotebookDate(req.createdAt)} ·{' '}
                      {req.splitType === 'equal' ? 'Equally' : 'Custom'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Amount amount={req.amount} />
                    <StatusBadge status={req.status} />
                  </div>
                </div>

                {splitLine && (
                  <p className="text-[12px] tabular" style={{ color: 'var(--muted)' }}>
                    {splitLine}
                  </p>
                )}

                {req.status === 'rejected' && req.adminNote && (
                  <p className="text-[12px]" style={{ color: 'var(--muted)' }}>
                    Note: {req.adminNote}
                  </p>
                )}

                {req.status === 'pending' && (
                  <div className="pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmCancelId(req._id)}
                      disabled={cancellingId === req._id}
                    >
                      {cancellingId === req._id ? 'Cancelling…' : 'Cancel request'}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Sheet
        open={confirmCancelId !== null}
        onClose={() => setConfirmCancelId(null)}
        title="Cancel request?"
      >
        <p className="text-[14px] mb-6" style={{ color: 'var(--muted)' }}>
          Withdraw this pending expense request before an admin reviews it.
        </p>
        <div className="flex gap-3">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setConfirmCancelId(null)}
          >
            Keep
          </Button>
          <Button
            fullWidth
            loading={cancellingId !== null}
            onClick={confirmCancel}
          >
            Withdraw
          </Button>
        </div>
      </Sheet>

      <AddExpenseSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        peers={peers}
        onSubmitted={() => fetchRequests(false)}
      />
    </div>
  );
};

export default ClientRequestsPage;
