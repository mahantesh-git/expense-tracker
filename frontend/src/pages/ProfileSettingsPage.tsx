import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Avatar, SectionHeader } from '../components/ui/Notebook';

const ProfileSettingsPage = () => {
  const { user, logout } = useAuth();

  const [username, setUsername] = useState('');
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameMsg, setUsernameMsg] = useState('');

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');

  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('expense_tracker_dark_mode') === 'true'
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => setUsername(res.data.username || ''))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggleDarkMode = (next: boolean) => {
    setDarkMode(next);
    localStorage.setItem('expense_tracker_dark_mode', next ? 'true' : 'false');
    if (next) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  };

  const saveUsername = async () => {
    const trimmed = username.trim();
    if (trimmed.length < 3) {
      setUsernameMsg('Username must be at least 3 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
      setUsernameMsg('Only letters, numbers, dots, underscores, and hyphens allowed.');
      return;
    }
    setUsernameSaving(true);
    setUsernameMsg('');
    try {
      await api.patch('/auth/profile', { username: trimmed });
      setUsernameMsg('Username updated. Sign in again to refresh everywhere.');
    } catch (e: any) {
      setUsernameMsg(e?.response?.data?.message || 'Failed to update username.');
    } finally {
      setUsernameSaving(false);
    }
  };

  const changePassword = async () => {
    if (!currentPwd) {
      setPwdMsg('Enter your current password.');
      return;
    }
    if (newPwd.length < 6) {
      setPwdMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMsg('New passwords do not match.');
      return;
    }
    if (newPwd === currentPwd) {
      setPwdMsg('New password must differ from current password.');
      return;
    }
    setPwdSaving(true);
    setPwdMsg('');
    try {
      await api.post('/auth/change-password', {
        currentPassword: currentPwd,
        newPassword: newPwd,
      });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPwdMsg('Password changed successfully.');
    } catch (e: any) {
      setPwdMsg(e?.response?.data?.message || 'Failed to change password.');
    } finally {
      setPwdSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="nb-page">
        <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
          Loading…
        </p>
      </div>
    );
  }

  return (
    <div className="nb-page space-y-8">
      <div className="flex items-center gap-4">
        <Avatar name={user?.username || 'U'} size={48} />
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            {user?.username}
          </h1>
          <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
            {user?.role === 'admin' ? 'Administrator' : 'Client'}
          </p>
        </div>
      </div>

      {/* Appearance */}
      <div>
        <SectionHeader title="Appearance" />
        <div className="nb-divider" />
        <label
          className="flex items-center justify-between gap-4 py-3 cursor-pointer"
          style={{ borderBottom: '1px solid var(--line)', minHeight: 44 }}
        >
          <div>
            <p className="text-[15px] font-medium" style={{ color: 'var(--ink)' }}>
              Dark theme
            </p>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Invert paper and ink tones
            </p>
          </div>
          <input
            type="checkbox"
            checked={darkMode}
            onChange={(e) => toggleDarkMode(e.target.checked)}
            className="w-5 h-5 cursor-pointer"
            style={{ accentColor: 'var(--ink)' }}
          />
        </label>
      </div>

      {/* Username */}
      <div className="space-y-3">
        <SectionHeader title="Username" />
        <Input
          label="Display name"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setUsernameMsg('');
          }}
          placeholder="e.g. john_doe"
        />
        {usernameMsg && (
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {usernameMsg}
          </p>
        )}
        <Button
          fullWidth
          loading={usernameSaving}
          disabled={usernameSaving || !username.trim() || username.trim() === user?.username}
          onClick={saveUsername}
        >
          Save username
        </Button>
      </div>

      {/* Password */}
      <div className="space-y-3">
        <SectionHeader title="Change password" />
        <Input
          label="Current password"
          type="password"
          value={currentPwd}
          onChange={(e) => {
            setCurrentPwd(e.target.value);
            setPwdMsg('');
          }}
          placeholder="Enter current password"
        />
        <Input
          label="New password"
          type="password"
          value={newPwd}
          onChange={(e) => {
            setNewPwd(e.target.value);
            setPwdMsg('');
          }}
          placeholder="Min 6 characters"
        />
        <Input
          label="Confirm password"
          type="password"
          value={confirmPwd}
          onChange={(e) => {
            setConfirmPwd(e.target.value);
            setPwdMsg('');
          }}
          placeholder="Repeat new password"
        />
        {pwdMsg && (
          <p className="text-[13px]" style={{ color: 'var(--ink)' }}>
            {pwdMsg}
          </p>
        )}
        <Button variant="secondary" fullWidth loading={pwdSaving} onClick={changePassword}>
          Update password
        </Button>
      </div>

      <div className="pt-2">
        <Button variant="secondary" fullWidth onClick={logout}>
          Sign out
        </Button>
      </div>
    </div>
  );
};

export default ProfileSettingsPage;
