import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { Row } from '../components/ui/Row';
import { Sheet } from '../components/ui/Sheet';
import { Input } from '../components/ui/Input';
import { Avatar, HeroMetric, SectionHeader, StatusBadge } from '../components/ui/Notebook';

interface UserRecord {
  _id: string;
  username: string;
  email: string;
  role: 'admin' | 'client';
  isActive?: boolean;
}

type StatusView = 'all' | 'active' | 'suspended';

export default function AdminClients() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusView, setStatusView] = useState<StatusView>('all');

  const [addOpen, setAddOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchUsers = async () => {
    setError('');
    try {
      const res = await api.get('/auth/users');
      const list = Array.isArray(res.data) ? res.data : [];
      setUsers(list.filter((u: UserRecord) => u.role === 'client'));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load clients.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const activeCount = useMemo(
    () => users.filter((u) => u.isActive !== false).length,
    [users]
  );
  const suspendedCount = users.length - activeCount;

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const isAct = u.isActive !== false;
      if (statusView === 'active' && !isAct) return false;
      if (statusView === 'suspended' && isAct) return false;
      if (!q) return true;
      return u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [users, search, statusView]);

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    if (!username.trim() || !email.trim()) {
      setFormError('Enter both username and email.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.post('/auth/register', {
        username: username.trim(),
        email: email.trim(),
      });
      setAddOpen(false);
      setUsername('');
      setEmail('');
      setNotice(res.data?.message || 'Client added.');
      await fetchUsers();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || 'Could not add client.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="nb-page">
      <HeroMetric
        label="Active clients"
        textOverride={String(activeCount)}
        subtitle={`${suspendedCount} suspended · ${users.length} total accounts`}
      />

      <Button fullWidth size="lg" onClick={() => { setFormError(''); setAddOpen(true); }}>
        Add client
      </Button>

      {notice && (
        <div
          className="mt-4 px-3 py-2.5 text-[14px]"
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
          className="mt-4 px-3 py-2.5 text-[14px]"
          style={{
            border: '1px solid var(--negative)',
            color: 'var(--negative)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          {error}
        </div>
      )}

      <SectionHeader title="Directory" />

      <div className="flex flex-wrap gap-2 mb-4">
        <Chip
          label={`All (${users.length})`}
          selected={statusView === 'all'}
          onClick={() => setStatusView('all')}
        />
        <Chip
          label={`Active (${activeCount})`}
          selected={statusView === 'active'}
          onClick={() => setStatusView('active')}
        />
        <Chip
          label={`Suspended (${suspendedCount})`}
          selected={statusView === 'suspended'}
          onClick={() => setStatusView('suspended')}
        />
      </div>

      <div className="mb-3">
        <Input
          placeholder="Search name or email..."
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading clients...
        </p>
      ) : filteredClients.length === 0 ? (
        <p className="py-6 text-[14px]" style={{ color: 'var(--muted)' }}>
          No clients found.
        </p>
      ) : (
        <div>
          {filteredClients.map((client, idx) => (
            <Row
              key={client._id}
              leading={<Avatar name={client.username} />}
              title={client.username}
              subtitle={client.email}
              trailing={
                client.isActive === false ? (
                  <StatusBadge status="suspended" />
                ) : (
                  <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
                    View
                  </span>
                )
              }
              showDivider={idx < filteredClients.length - 1}
              onClick={() => navigate(`/admin/user/${client._id}`)}
            />
          ))}
        </div>
      )}

      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add client"
      >
        <form onSubmit={handleAddClient} className="space-y-4">
          {formError && (
            <div
              className="px-3 py-2 text-[13px]"
              style={{
                border: '1px solid var(--negative)',
                color: 'var(--negative)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {formError}
            </div>
          )}
          <Input
            label="Name"
            placeholder="e.g. rahul"
            value={username}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsername(e.target.value)}
            required
          />
          <Input
            label="Email"
            type="email"
            placeholder="client@example.com"
            value={email}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            required
          />
          <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
            Login details and password setup instructions are sent to this email.
          </p>
          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={creating}>
              Add client
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
