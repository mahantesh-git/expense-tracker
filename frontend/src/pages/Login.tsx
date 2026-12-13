import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Sheet } from '../components/ui/Sheet';
import api from '../utils/api';

const Login = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot password sheet state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'verify'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const { data } = await api.post('/auth/login', { username, password });
      login(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{
        backgroundColor: 'var(--bg)',
        color: 'var(--ink)',
        padding: 'var(--s-24) var(--page-pad)',
      }}
    >
      <div className="w-full max-w-[400px]">
        <div className="flex items-center gap-3 mb-6">
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center text-[16px] font-semibold"
            style={{
              border: '1px solid var(--line-strong)',
              color: 'var(--ink)',
            }}
          >
            ₹
          </span>
          <span className="text-[16px] font-semibold" style={{ color: 'var(--ink)' }}>
            Expense Tracker
          </span>
        </div>

        <h1
          className="text-[34px] font-semibold leading-tight"
          style={{ color: 'var(--ink)', letterSpacing: '-0.02em' }}
        >
          Sign in
        </h1>
        <p className="text-[15px] mt-1 mb-8" style={{ color: 'var(--muted)' }}>
          Shared expenses and personal monthly budgets in one quiet notebook.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Username"
            placeholder="Enter username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            required
            autoComplete="username"
          />

          <div className="relative">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 bottom-1 inline-flex items-center justify-center bg-transparent border-0 cursor-pointer"
              style={{ width: 40, height: 38, color: 'var(--muted)' }}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {notice && (
            <div
              className="p-3 text-[14px]"
              style={{
                border: '1px solid var(--positive)',
                borderRadius: 'var(--radius-btn)',
                color: 'var(--positive)',
              }}
            >
              {notice}
            </div>
          )}

          {error && (
            <div
              className="p-3 text-[14px]"
              style={{
                border: '1px solid var(--line-strong)',
                borderRadius: 'var(--radius-btn)',
                color: 'var(--ink)',
              }}
            >
              {error}
            </div>
          )}

          <div className="pt-2 space-y-3">
            <Button type="submit" size="lg" fullWidth loading={loading}>
              Sign in
            </Button>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setForgotStep('email');
                  setResetOtp('');
                  setResetNewPwd('');
                  setResetError('');
                  setForgotOpen(true);
                }}
                className="bg-transparent border-0 cursor-pointer text-[14px] font-medium px-2"
                style={{ minHeight: 44, color: 'var(--muted)' }}
              >
                Forgot password?
              </button>
            </div>
          </div>
        </form>
      </div>

      <Sheet
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset password"
      >
        {forgotStep === 'email' ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setResetError('');
              setResetBusy(true);
              try {
                await api.post('/auth/forgot-password', { email: resetEmail.trim() });
                setForgotStep('verify');
              } catch (err: any) {
                setResetError(err.response?.data?.message || 'Could not send verification code.');
              } finally {
                setResetBusy(false);
              }
            }}
            className="space-y-4"
          >
            <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
              Enter your account email to receive a 6-digit verification code. Also works with an invite setup code.
            </p>
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={resetEmail}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setResetEmail(e.target.value)}
              required
            />
            {resetError && (
              <p className="text-[13px]" style={{ color: 'var(--negative)' }}>
                {resetError}
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={() => setForgotOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" loading={resetBusy}>
                Send code
              </Button>
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setResetError('');
                  setForgotStep('verify');
                }}
                className="bg-transparent border-0 cursor-pointer text-[13px]"
                style={{ color: 'var(--muted)' }}
              >
                Already have a code?
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setResetError('');
              if (resetNewPwd.trim().length < 6) {
                setResetError('Password must be at least 6 characters.');
                return;
              }
              setResetBusy(true);
              try {
                const { data } = await api.post('/auth/reset-password', {
                  email: resetEmail.trim(),
                  otp: resetOtp.trim(),
                  newPassword: resetNewPwd,
                });
                setForgotOpen(false);
                setNotice(data?.message || 'Password updated. You can now sign in.');
              } catch (err: any) {
                setResetError(err.response?.data?.message || 'Failed to reset password.');
              } finally {
                setResetBusy(false);
              }
            }}
            className="space-y-4"
          >
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={resetEmail}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setResetEmail(e.target.value)}
              required
            />
            <Input
              label="Verification code"
              placeholder="6-digit code"
              value={resetOtp}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setResetOtp(e.target.value)}
              required
            />
            <Input
              label="New password"
              type="password"
              placeholder="Minimum 6 characters"
              value={resetNewPwd}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setResetNewPwd(e.target.value)}
              required
            />
            {resetError && (
              <p className="text-[13px]" style={{ color: 'var(--negative)' }}>
                {resetError}
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={() => setForgotStep('email')}
              >
                Back
              </Button>
              <Button type="submit" className="flex-1" loading={resetBusy}>
                Update password
              </Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
};

export default Login;
