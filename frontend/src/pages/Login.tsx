import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import api from '../utils/api';

const Login = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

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

          <div className="pt-2">
            <Button type="submit" size="lg" fullWidth loading={loading}>
              Sign in
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Login;
