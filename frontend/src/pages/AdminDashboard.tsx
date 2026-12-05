import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { fmtInr, fmtNotebookDate, splitItemAndAmount } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Row } from '../components/ui/Row';
import { Sheet } from '../components/ui/Sheet';
import { Amount } from '../components/ui/Amount';
import { Input } from '../components/ui/Input';
import { Avatar, HeroMetric, SectionHeader, StatusBadge } from '../components/ui/Notebook';

interface UserRecord {
  _id: string;
  username: string;
  email: string;
  role: 'admin' | 'client';
  isActive?: boolean;
}

interface RequestSplit {
  user?: { _id: string; username: string } | string;
  amountOwed: number;
}

interface ExpenseRequestRecord {
  _id: string;
  description: string;
  amount: number;
  splitType: 'equal' | 'custom';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  adminNote?: string;
  createdAt?: string;
  date?: string;
  requester?: { _id: string; username: string } | string;
  splits: RequestSplit[];
}

interface AdminSummary {
  totalVolume: number;
  expenseCount: number;
  settlementCount: number;
}

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

const PAGE_SIZE = 5;

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [requests, setRequests] = useState<ExpenseRequestRecord[]>([]);
  const [summary, setSummary] = useState<AdminSummary>({
    totalVolume: 0,
    expenseCount: 0,
    settlementCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [actionId, setActionId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ExpenseRequestRecord | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const loadData = async () => {
    setError('');
    try {
      const [usersRes, reqRes] = await Promise.all([
        api.get('/auth/users'),
        api.get('/expense-requests'),
      ]);
      setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
      setRequests(Array.isArray(reqRes.data) ? reqRes.data : []);

      try {
        const sumRes = await api.get('/expenses/admin-summary');
        setSummary({
          totalVolume: Number(sumRes.data?.totalVolume) || 0,
          expenseCount: Number(sumRes.data?.expenseCount) || 0,
          settlementCount: Number(sumRes.data?.settlementCount) || 0,
        });
      } catch (sumErr: any) {
        if (sumErr?.response?.status === 404) {
          const expRes = await api.get('/expenses');
          const list = Array.isArray(expRes.data) ? expRes.data : expRes.data?.items || [];
          const vol = list.reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);
          setSummary({
            totalVolume: vol,
            expenseCount: list.length,
            settlementCount: 0,
          });
        }
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => map.set(u._id, u.username));
    return map;
  }, [users]);

  const clients = useMemo(() => users.filter((u) => u.role === 'client'), [users]);
  const activeClients = useMemo(() => clients.filter((c) => c.isActive !== false), [clients]);
  const inactiveClients = useMemo(() => clients.filter((c) => c.isActive === false), [clients]);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0, all: requests.length };
    requests.forEach((r) => {
      if (r.status === 'pending') c.pending += 1;
      else if (r.status === 'approved') c.approved += 1;
      else if (r.status === 'rejected') c.rejected += 1;
    });
    return c;
  }, [requests]);

  const getRequesterId = (r: ExpenseRequestRecord) =>
    typeof r.requester === 'string' ? r.requester : r.requester?._id || '';

  const getRequesterName = useCallback((r: ExpenseRequestRecord) => {
    if (r.requester && typeof r.requester === 'object' && r.requester.username) {
      return r.requester.username;
    }
    return userNameById.get(getRequesterId(r)) || 'Member';
  }, [userNameById]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (payerFilter !== 'all' && getRequesterId(r) !== payerFilter) return false;
      if (!q) return true;
      const reqName = getRequesterName(r).toLowerCase();
      return r.description.toLowerCase().includes(q) || reqName.includes(q);
    });
  }, [requests, statusFilter, payerFilter, searchQuery, getRequesterName]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, payerFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE));
  const paginatedRequests = filteredRequests.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleApprove = async (id: string) => {
    setActionId(id);
    setError('');
    try {
      await api.put(`/expense-requests/${id}/approve`);
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to approve request.');
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionId(rejectTarget._id);
    setError('');
    try {
      await api.put(`/expense-requests/${rejectTarget._id}/reject`, {
        adminNote: rejectNote.trim() || undefined,
      });
      setRejectTarget(null);
      setRejectNote('');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to reject request.');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="nb-page">
      <HeroMetric
        label="Total recorded"
        amount={summary.totalVolume}
        subtitle={`${summary.expenseCount} expenses · ${counts.pending} pending · ${activeClients.length} active clients`}
      />

      {error && (
        <div
          className="mb-4 px-3 py-2.5 text-[14px]"
          style={{
            border: '1px solid var(--negative)',
            color: 'var(--negative)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          {error}
        </div>
      )}

      <SectionHeader
        title="Approval queue"
        actionLabel="Clients"
        onAction={() => navigate('/admin/clients')}
      />

      <div className="flex flex-wrap gap-2 mb-4">
        <Chip
          label={`Pending (${counts.pending})`}
          selected={statusFilter === 'pending'}
          onClick={() => setStatusFilter('pending')}
        />
        <Chip
          label={`Approved (${counts.approved})`}
          selected={statusFilter === 'approved'}
          onClick={() => setStatusFilter('approved')}
        />
        <Chip
          label={`Rejected (${counts.rejected})`}
          selected={statusFilter === 'rejected'}
          onClick={() => setStatusFilter('rejected')}
        />
        <Chip
          label={`All (${counts.all})`}
          selected={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <Input
          placeholder="Search description or member..."
          value={searchQuery}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
        />
        <select
          className="nb-select"
          value={payerFilter}
          onChange={(e) => setPayerFilter(e.target.value)}
          aria-label="Filter by member"
        >
          <option value="all">All members</option>
          {clients.map((c) => (
            <option key={c._id} value={c._id}>
              {c.username}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading requests...
        </p>
      ) : paginatedRequests.length === 0 ? (
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          No expense requests match these filters.
        </p>
      ) : (
        <div>
          {paginatedRequests.map((req, idx) => {
            const parsed = splitItemAndAmount(req.description);
            const payerName = getRequesterName(req);
            const dateLabel = fmtNotebookDate(req.createdAt || req.date);
            const splitNames = req.splits
              .map((s) => {
                const name =
                  typeof s.user === 'object' && s.user?.username
                    ? s.user.username
                    : userNameById.get(String(s.user || '')) || 'Member';
                return `${name} ${fmtInr(s.amountOwed)}`;
              })
              .join(' · ');

            return (
              <div
                key={req._id}
                className="py-3.5"
                style={{
                  borderBottom:
                    idx === paginatedRequests.length - 1 ? 'none' : '1px solid var(--line)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-[15px] font-medium truncate"
                      style={{ color: 'var(--ink)' }}
                    >
                      {parsed.name}
                    </div>
                    <div className="text-[13px] mt-0.5" style={{ color: 'var(--muted)' }}>
                      {payerName} · {dateLabel} ·{' '}
                      {req.splitType === 'custom' ? 'Custom' : 'Equally'}
                    </div>
                    {splitNames && (
                      <div className="text-[12px] mt-1" style={{ color: 'var(--muted)' }}>
                        {splitNames}
                      </div>
                    )}
                    {req.adminNote && (
                      <div className="text-[12px] mt-1" style={{ color: 'var(--muted)' }}>
                        Note: {req.adminNote}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <Amount amount={req.amount} />
                    <StatusBadge status={req.status} />
                  </div>
                </div>

                {req.status === 'pending' && (
                  <div className="flex gap-2 mt-3">
                    <Button
                      size="sm"
                      loading={actionId === req._id}
                      onClick={() => handleApprove(req._id)}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={actionId === req._id}
                      onClick={() => {
                        setRejectTarget(req);
                        setRejectNote('');
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            );
          })}

          {totalPages > 1 && (
            <div
              className="flex items-center justify-between pt-4 mt-2"
              style={{ borderTop: '1px solid var(--line)' }}
            >
              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {inactiveClients.length > 0 && (
        <>
          <SectionHeader
            title={`Suspended accounts (${inactiveClients.length})`}
            actionLabel="All clients"
            onAction={() => navigate('/admin/clients')}
          />
          <div>
            {inactiveClients.map((u, idx) => (
              <Row
                key={u._id}
                leading={<Avatar name={u.username} />}
                title={u.username}
                subtitle={u.email}
                trailing={<StatusBadge status="suspended" />}
                showDivider={idx < inactiveClients.length - 1}
                onClick={() => navigate(`/admin/user/${u._id}`)}
              />
            ))}
          </div>
        </>
      )}

      <Sheet
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject expense request"
      >
        {rejectTarget && (
          <form onSubmit={handleReject} className="space-y-4">
            <div className="text-[14px]" style={{ color: 'var(--muted)' }}>
              {splitItemAndAmount(rejectTarget.description).name} ·{' '}
              <span className="tabular font-medium" style={{ color: 'var(--ink)' }}>
                {fmtInr(rejectTarget.amount)}
              </span>
            </div>
            <Input
              label="Reason (optional)"
              placeholder="Add a note for the requester..."
              value={rejectNote}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRejectNote(e.target.value)}
            />
            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1"
                loading={actionId === rejectTarget._id}
              >
                Reject request
              </Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}
