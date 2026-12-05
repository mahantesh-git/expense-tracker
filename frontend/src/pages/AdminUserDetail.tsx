import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../utils/api';
import { cleanItemName, fmtInr, fmtNotebookDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Row } from '../components/ui/Row';
import { Sheet } from '../components/ui/Sheet';
import { Amount } from '../components/ui/Amount';
import { Input } from '../components/ui/Input';
import { Avatar, HeroMetric, SectionHeader } from '../components/ui/Notebook';

interface UserRecord {
  _id: string;
  username: string;
  email: string;
  role: 'admin' | 'client';
  isActive?: boolean;
}

interface ExpenseDoc {
  _id: string;
  description: string;
  amount: number;
  date?: string;
  createdAt?: string;
  payer: { _id: string; username: string } | string;
  splits: Array<{
    user: { _id: string; username: string } | string;
    amountOwed: number;
  }>;
}

interface SettlementDoc {
  _id: string;
  amount: number;
  date?: string;
  createdAt?: string;
  payer: { _id: string; username: string } | string;
  receiver: { _id: string; username: string } | string;
}

interface PeerBalance {
  peerId: string;
  username: string;
  net: number;
}

export default function AdminUserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseDoc[]>([]);
  const [settlements, setSettlements] = useState<SettlementDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add Expense Sheet state
  const [addOpen, setAddOpen] = useState(false);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [splitType, setSplitType] = useState<'equal' | 'custom'>('equal');
  const [selectedPeers, setSelectedPeers] = useState<string[]>([]);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [expSubmitting, setExpSubmitting] = useState(false);
  const [expError, setExpError] = useState('');

  // Reset Password Sheet state (2-step OTP)
  const [resetOpen, setResetOpen] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');

  // Settle confirmation Sheet
  const [settleTarget, setSettleTarget] = useState<PeerBalance | null>(null);
  const [settling, setSettling] = useState(false);

  const [togglingStatus, setTogglingStatus] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setError('');
    try {
      const usersRes = await api.get('/auth/users');
      const allUsers: UserRecord[] = Array.isArray(usersRes.data) ? usersRes.data : [];
      setUsers(allUsers);

      try {
        const withRes = await api.get(`/expenses/with/${id}`);
        setExpenses(Array.isArray(withRes.data?.expenses) ? withRes.data.expenses : []);
        setSettlements(Array.isArray(withRes.data?.settlements) ? withRes.data.settlements : []);
      } catch (withErr: any) {
        if (withErr?.response?.status === 404) {
          const [expRes, settRes] = await Promise.all([
            api.get('/expenses'),
            api.get('/settlements'),
          ]);
          const allExp: ExpenseDoc[] = Array.isArray(expRes.data)
            ? expRes.data
            : expRes.data?.items || [];
          const allSett: SettlementDoc[] = Array.isArray(settRes.data) ? settRes.data : [];
          setExpenses(
            allExp.filter((e) => {
              const pId = typeof e.payer === 'object' ? e.payer?._id : e.payer;
              if (String(pId) === id) return true;
              return (e.splits || []).some((s) => {
                const sId = typeof s.user === 'object' ? s.user?._id : s.user;
                return String(sId) === id;
              });
            })
          );
          setSettlements(
            allSett.filter((s) => {
              const pId = typeof s.payer === 'object' ? s.payer?._id : s.payer;
              const rId = typeof s.receiver === 'object' ? s.receiver?._id : s.receiver;
              return String(pId) === id || String(rId) === id;
            })
          );
        } else {
          throw withErr;
        }
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load client details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const targetUser = useMemo(() => users.find((u) => u._id === id) || null, [users, id]);
  const activeClients = useMemo(
    () => users.filter((u) => u.role === 'client' && u.isActive !== false),
    [users]
  );

  useEffect(() => {
    if (addOpen && id) {
      setSelectedPeers(activeClients.map((c) => c._id));
      setExpError('');
    }
  }, [addOpen, id, activeClients]);

  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => map.set(u._id, u.username));
    return map;
  }, [users]);

  const getId = (ref: { _id: string } | string | undefined) =>
    !ref ? '' : typeof ref === 'string' ? ref : String(ref._id || '');

  const getName = useCallback(
    (ref: { _id: string; username?: string } | string | undefined) => {
      if (!ref) return 'Member';
      if (typeof ref === 'object' && ref.username) return ref.username;
      return userNameById.get(getId(ref)) || 'Member';
    },
    [userNameById]
  );

  const { paidExpenses, chargedExpenses, totalPaidUpfront, totalOwedShare, balances, netOverall } =
    useMemo(() => {
      if (!id) {
        return {
          paidExpenses: [] as ExpenseDoc[],
          chargedExpenses: [] as ExpenseDoc[],
          totalPaidUpfront: 0,
          totalOwedShare: 0,
          balances: [] as PeerBalance[],
          netOverall: 0,
        };
      }

      const paid: ExpenseDoc[] = [];
      const charged: ExpenseDoc[] = [];
      const map = new Map<string, PeerBalance>();
      let paidSum = 0;
      let shareSum = 0;

      const addDelta = (peerId: string, username: string, delta: number) => {
        if (!peerId || peerId === id) return;
        const cur = map.get(peerId) || { peerId, username, net: 0 };
        cur.net = Math.round((cur.net + delta) * 100) / 100;
        map.set(peerId, cur);
      };

      for (const exp of expenses) {
        const payerId = getId(exp.payer);
        const payerName = getName(exp.payer);

        if (payerId === id) {
          paid.push(exp);
          paidSum += Number(exp.amount) || 0;
          for (const s of exp.splits || []) {
            const sId = getId(s.user);
            if (sId === id) {
              shareSum += Number(s.amountOwed) || 0;
            } else {
              addDelta(sId, getName(s.user), Number(s.amountOwed) || 0);
            }
          }
        } else {
          for (const s of exp.splits || []) {
            if (getId(s.user) === id) {
              charged.push(exp);
              const amt = Number(s.amountOwed) || 0;
              shareSum += amt;
              addDelta(payerId, payerName, -amt);
            }
          }
        }
      }

      for (const sett of settlements) {
        const payerId = getId(sett.payer);
        const receiverId = getId(sett.receiver);
        const amt = Number(sett.amount) || 0;
        if (payerId === id && receiverId !== id) {
          // targetUser paid peer -> reduces what targetUser owes (+amt)
          addDelta(receiverId, getName(sett.receiver), amt);
        } else if (receiverId === id && payerId !== id) {
          // peer paid targetUser -> reduces what peer owes (-amt)
          addDelta(payerId, getName(sett.payer), -amt);
        }
      }

      const nonZero = Array.from(map.values())
        .filter((b) => Math.abs(b.net) > 0.01)
        .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
      const overall = nonZero.reduce((sum, b) => sum + b.net, 0);

      return {
        paidExpenses: paid,
        chargedExpenses: charged,
        totalPaidUpfront: Math.round(paidSum * 100) / 100,
        totalOwedShare: Math.round(shareSum * 100) / 100,
        balances: nonZero,
        netOverall: Math.round(overall * 100) / 100,
      };
    }, [expenses, settlements, id, getName]);

  const togglePeer = (peerId: string) => {
    setSelectedPeers((prev) =>
      prev.includes(peerId) ? prev.filter((x) => x !== peerId) : [...prev, peerId]
    );
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setExpError('');

    const total = parseFloat(expAmount);
    if (!expDesc.trim()) {
      setExpError('Enter a description.');
      return;
    }
    if (!total || total <= 0) {
      setExpError('Enter a valid amount greater than zero.');
      return;
    }
    if (selectedPeers.length === 0) {
      setExpError('Select at least one person to split with.');
      return;
    }

    let splits: Array<{ user: string; amountOwed: number }> = [];
    if (splitType === 'equal') {
      const share = Math.round((total / selectedPeers.length) * 100) / 100;
      const remainder = Math.round((total - share * selectedPeers.length) * 100) / 100;
      splits = selectedPeers.map((uid, idx) => ({
        user: uid,
        amountOwed: idx === 0 ? Math.round((share + remainder) * 100) / 100 : share,
      }));
    } else {
      splits = selectedPeers.map((uid) => ({
        user: uid,
        amountOwed: parseFloat(customAmounts[uid] || '0') || 0,
      }));
      const sum = splits.reduce((acc, s) => acc + s.amountOwed, 0);
      if (Math.abs(sum - total) > 0.05) {
        setExpError(`Custom splits (${fmtInr(sum)}) must add up to ${fmtInr(total)}.`);
        return;
      }
    }

    setExpSubmitting(true);
    try {
      await api.post('/expenses', {
        description: expDesc.trim(),
        amount: total,
        payer: id,
        splits,
      });
      setAddOpen(false);
      setExpDesc('');
      setExpAmount('');
      setCustomAmounts({});
      setNotice('Expense recorded.');
      await loadData();
    } catch (err: any) {
      setExpError(err?.response?.data?.message || 'Could not save expense.');
    } finally {
      setExpSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!id || !targetUser) return;
    setTogglingStatus(true);
    setError('');
    setNotice('');
    try {
      await api.patch(`/auth/users/${id}/status`);
      setNotice(targetUser.isActive === false ? 'Client reactivated.' : 'Client suspended.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not update status.');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleSendOtp = async () => {
    if (!targetUser) return;
    setResetBusy(true);
    setResetError('');
    try {
      await api.post(`/auth/reset-password-otp/${targetUser.email}`);
      setOtpSent(true);
    } catch (err: any) {
      setResetError(err?.response?.data?.message || 'Could not send verification code.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !targetUser) return;
    if (!otpCode.trim() || !newPassword.trim()) {
      setResetError('Enter both the code and new password.');
      return;
    }
    setResetBusy(true);
    setResetError('');
    try {
      await api.put(`/auth/reset-password/${id}`, {
        newPassword: newPassword.trim(),
        otp: otpCode.trim(),
        email: targetUser.email,
      });
      setResetOpen(false);
      setOtpSent(false);
      setOtpCode('');
      setNewPassword('');
      setNotice(`Password reset for ${targetUser.username}.`);
    } catch (err: any) {
      setResetError(err?.response?.data?.message || 'Failed to reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmSettle = async () => {
    if (!id || !settleTarget) return;
    setSettling(true);
    setError('');
    try {
      const amount = Math.abs(settleTarget.net);
      const payer = settleTarget.net > 0 ? settleTarget.peerId : id;
      const receiver = settleTarget.net > 0 ? id : settleTarget.peerId;
      await api.post('/settlements', { payer, receiver, amount });
      setSettleTarget(null);
      setNotice('Balance settled.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to record settlement.');
    } finally {
      setSettling(false);
    }
  };

  if (loading) {
    return (
      <div className="nb-page">
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading client details...
        </p>
      </div>
    );
  }

  if (!targetUser) {
    return (
      <div className="nb-page">
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin/clients')}>
          ← Back to clients
        </Button>
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          Client not found.
        </p>
      </div>
    );
  }

  const isActive = targetUser.isActive !== false;

  return (
    <div className="nb-page">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin/clients')}>
          ← Clients
        </Button>
        <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
          {targetUser.email}
        </span>
      </div>

      <HeroMetric
        label={`${targetUser.username} · ${isActive ? 'Active' : 'Suspended'}`}
        amount={totalPaidUpfront}
        subtitle={`Paid upfront · Charged share ${fmtInr(totalOwedShare)} · Net ${
          netOverall >= 0 ? 'owed' : 'owes'
        } ${fmtInr(Math.abs(netOverall))}`}
      />

      {notice && (
        <div
          className="mb-4 px-3 py-2.5 text-[14px]"
          style={{
            border: '1px solid var(--line-strong)',
            color: 'var(--ink)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          {notice}
        </div>
      )}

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

      <div className="space-y-2.5">
        <Button fullWidth size="lg" onClick={() => setAddOpen(true)}>
          Add expense (paid by {targetUser.username})
        </Button>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => {
              setOtpSent(false);
              setOtpCode('');
              setNewPassword('');
              setResetError('');
              setResetOpen(true);
            }}
          >
            Reset password
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            loading={togglingStatus}
            onClick={handleToggleStatus}
          >
            {isActive ? 'Suspend account' : 'Reactivate account'}
          </Button>
        </div>
      </div>

      <SectionHeader title="Balances" />
      {balances.length === 0 ? (
        <p className="py-3 text-[14px]" style={{ color: 'var(--muted)' }}>
          Settled with everyone.
        </p>
      ) : (
        <div>
          {balances.map((b, idx) => (
            <Row
              key={b.peerId}
              leading={<Avatar name={b.username} />}
              title={b.username}
              subtitle={
                b.net > 0
                  ? `Owes ${targetUser.username}`
                  : `${targetUser.username} owes`
              }
              trailing={
                <div className="flex items-center gap-2">
                  <Amount
                    amount={b.net}
                    signed
                    tone={b.net > 0 ? 'positive' : 'negative'}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSettleTarget(b)}
                  >
                    Settle
                  </Button>
                </div>
              }
              showDivider={idx < balances.length - 1}
            />
          ))}
        </div>
      )}

      <SectionHeader title={`Paid (${paidExpenses.length})`} />
      {paidExpenses.length === 0 ? (
        <p className="py-3 text-[14px]" style={{ color: 'var(--muted)' }}>
          No expenses paid directly.
        </p>
      ) : (
        <div>
          {paidExpenses.map((exp, idx) => (
            <Row
              key={exp._id}
              title={cleanItemName(exp.description)}
              subtitle={`${fmtNotebookDate(exp.date || exp.createdAt)} · ${
                (exp.splits || []).length
              } people`}
              trailing={<Amount amount={exp.amount} />}
              showDivider={idx < paidExpenses.length - 1}
            />
          ))}
        </div>
      )}

      <SectionHeader title={`Charged (${chargedExpenses.length})`} />
      {chargedExpenses.length === 0 ? (
        <p className="py-3 text-[14px]" style={{ color: 'var(--muted)' }}>
          No charges from others.
        </p>
      ) : (
        <div>
          {chargedExpenses.map((exp, idx) => {
            const mySplit = (exp.splits || []).find((s) => getId(s.user) === id);
            const shareAmt = Number(mySplit?.amountOwed) || 0;
            return (
              <Row
                key={exp._id}
                title={cleanItemName(exp.description)}
                subtitle={`${fmtNotebookDate(exp.date || exp.createdAt)} · Paid by ${getName(
                  exp.payer
                )}`}
                trailing={<Amount amount={-shareAmt} signed tone="negative" />}
                showDivider={idx < chargedExpenses.length - 1}
              />
            );
          })}
        </div>
      )}

      {/* Add expense paid by this client */}
      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={`Add expense (${targetUser.username})`}
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          {expError && (
            <div
              className="px-3 py-2 text-[13px]"
              style={{
                border: '1px solid var(--negative)',
                color: 'var(--negative)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {expError}
            </div>
          )}

          <div>
            <label
              className="block text-[13px] mb-1.5"
              style={{ color: 'var(--muted)' }}
            >
              Amount (INR)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              className="w-full bg-transparent text-[32px] font-semibold tabular outline-none pb-2"
              style={{
                color: 'var(--ink)',
                borderBottom: '1px solid var(--line-strong)',
              }}
              required
            />
          </div>

          <Input
            label="What was it for?"
            placeholder="Groceries, electricity, dinner..."
            value={expDesc}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setExpDesc(e.target.value)}
            required
          />

          <div className="flex gap-2">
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

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                Split between
              </span>
              <button
                type="button"
                className="text-[13px] font-medium"
                style={{ color: 'var(--ink)' }}
                onClick={() =>
                  setSelectedPeers(
                    selectedPeers.length === activeClients.length
                      ? []
                      : activeClients.map((c) => c._id)
                  )
                }
              >
                {selectedPeers.length === activeClients.length ? 'Clear all' : 'Select all'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeClients.map((c) => (
                <Chip
                  key={c._id}
                  label={c.username}
                  selected={selectedPeers.includes(c._id)}
                  onClick={() => togglePeer(c._id)}
                />
              ))}
            </div>
          </div>

          {splitType === 'custom' && selectedPeers.length > 0 && (
            <div className="space-y-2 pt-1">
              {selectedPeers.map((uid) => (
                <div key={uid} className="flex items-center justify-between gap-3">
                  <span className="text-[14px]" style={{ color: 'var(--ink)' }}>
                    {userNameById.get(uid) || 'Member'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={customAmounts[uid] || ''}
                    onChange={(e) =>
                      setCustomAmounts((prev) => ({ ...prev, [uid]: e.target.value }))
                    }
                    className="nb-input w-32 text-right tabular"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={expSubmitting}>
              Save expense
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Reset Password Sheet */}
      <Sheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={`Reset password · ${targetUser.username}`}
      >
        <div className="space-y-4">
          {resetError && (
            <div
              className="px-3 py-2 text-[13px]"
              style={{
                border: '1px solid var(--negative)',
                color: 'var(--negative)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {resetError}
            </div>
          )}

          {!otpSent ? (
            <>
              <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
                Send a verification code to{' '}
                <span style={{ color: 'var(--ink)' }}>{targetUser.email}</span> before
                setting a new password.
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setResetOpen(false)}
                >
                  Cancel
                </Button>
                <Button className="flex-1" loading={resetBusy} onClick={handleSendOtp}>
                  Send code
                </Button>
              </div>
            </>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <Input
                label="Verification code"
                placeholder="Enter 6-digit OTP"
                value={otpCode}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOtpCode(e.target.value)}
                required
              />
              <Input
                label="New password"
                type="password"
                placeholder="Minimum 6 characters"
                value={newPassword}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPassword(e.target.value)}
                required
              />
              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setResetOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1" loading={resetBusy}>
                  Update password
                </Button>
              </div>
            </form>
          )}
        </div>
      </Sheet>

      {/* Settle confirmation Sheet */}
      <Sheet
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title="Record settlement"
      >
        {settleTarget && (
          <div className="space-y-4">
            <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
              {settleTarget.net > 0
                ? `${settleTarget.username} pays ${targetUser.username}`
                : `${targetUser.username} pays ${settleTarget.username}`}{' '}
              <span className="tabular font-semibold" style={{ color: 'var(--ink)' }}>
                {fmtInr(Math.abs(settleTarget.net))}
              </span>
              .
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setSettleTarget(null)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                loading={settling}
                onClick={handleConfirmSettle}
              >
                Confirm settlement
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
