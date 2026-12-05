import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationDropdown } from './ui/NotificationDropdown';
import { Avatar } from './ui/Notebook';

const CLIENT_TABS = [
  { label: 'Home', path: '/client' },
  { label: 'Requests', path: '/client/requests' },
  { label: 'Balances', path: '/client/balances' },
  { label: 'Activity', path: '/client/paid' },
  { label: 'Personal', path: '/personal' },
];

const ADMIN_TABS = [
  { label: 'Console', path: '/admin' },
  { label: 'Clients', path: '/admin/clients' },
  { label: 'Ledger', path: '/admin/ledger' },
  { label: 'Personal', path: '/personal' },
];

const SUB_ROUTES = [
  '/admin/user/',
  '/admin/ledger',
  '/admin/clients',
  '/admin/settings',
  '/client/paid',
  '/client/charged',
  '/client/balances',
  '/client/requests',
  '/client/ledger',
  '/client/settings',
  '/personal/',
];

interface ShellProps {
  children: React.ReactNode;
}

export const Shell = ({ children }: ShellProps) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBtn, setShowInstallBtn] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBtn(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', () => {
      setShowInstallBtn(false);
      setDeferredPrompt(null);
    });

    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
    if (isIOS || isSafari) setShowInstallBtn(true);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowInstallBtn(false);
        setDeferredPrompt(null);
      }
    } else {
      alert(
        'To install this app:\n\n' +
          'Android Chrome/Edge: Menu -> Add to Home screen\n' +
          'iOS Safari: Share -> Add to Home Screen\n' +
          'Desktop Chrome/Edge: Install icon in the address bar'
      );
    }
  };

  if (!user) return <>{children}</>;

  const isAdmin = user.role === 'admin';
  const isClient = user.role === 'client';
  const tabs = isAdmin ? ADMIN_TABS : CLIENT_TABS;

  const isSubRoute = SUB_ROUTES.some(
    (r) => location.pathname.startsWith(r) && location.pathname !== '/admin'
  );

  const handleBack = () => {
    if (location.pathname.startsWith('/personal/')) navigate('/personal');
    else if (location.pathname.startsWith('/admin/user/')) navigate('/admin/clients');
    else if (isAdmin) navigate('/admin');
    else navigate('/client');
  };

  const isTabActive = (path: string) => {
    if (path === '/client') return location.pathname === '/client';
    if (path === '/admin') return location.pathname === '/admin';
    if (path === '/client/paid') {
      return (
        location.pathname.startsWith('/client/paid') ||
        location.pathname.startsWith('/client/charged') ||
        location.pathname.startsWith('/client/ledger')
      );
    }
    return location.pathname.startsWith(path);
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
    >
      {/* Top editorial bar */}
      <header
        className="sticky top-0 z-30"
        style={{
          backgroundColor: 'var(--bg)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div
          className="w-full flex items-center justify-between gap-3"
          style={{ height: 56, padding: '0 var(--page-pad)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {isSubRoute && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="inline-flex items-center gap-1.5 bg-transparent border-0 cursor-pointer p-0"
                style={{ minHeight: 44, minWidth: 32, color: 'var(--muted)' }}
              >
                <ArrowLeft size={18} />
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate(isAdmin ? '/admin' : '/client')}
              className="flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer shrink-0"
              style={{ minHeight: 44 }}
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-semibold"
                style={{
                  border: '1px solid var(--line-strong)',
                  color: 'var(--ink)',
                }}
              >
                ₹
              </span>
              <span
                className="text-[16px] font-semibold tracking-tight"
                style={{ color: 'var(--ink)' }}
              >
                Expense Tracker
              </span>
              {isAdmin && (
                <span className="text-[13px] font-medium" style={{ color: 'var(--muted)' }}>
                  · Admin
                </span>
              )}
            </button>
          </div>

          {/* Desktop inline text tabs */}
          {(isClient || isAdmin) && (
            <nav className="hidden md:flex items-center gap-4">
              {tabs.map((tab) => {
                const active = isTabActive(tab.path);
                return (
                  <button
                    key={tab.path}
                    type="button"
                    onClick={() => navigate(tab.path)}
                    className="bg-transparent border-0 cursor-pointer px-1 text-[14px]"
                    style={{
                      minHeight: 44,
                      fontWeight: active ? 600 : 400,
                      color: active ? 'var(--ink)' : 'var(--muted)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right actions */}
          <div className="flex items-center gap-1 shrink-0">
            {showInstallBtn && (
              <button
                type="button"
                onClick={handleInstallClick}
                title="Install App"
                className="inline-flex items-center gap-1.5 bg-transparent cursor-pointer px-2.5 text-[13px] font-medium"
                style={{
                  minHeight: 36,
                  borderRadius: 'var(--radius-chip)',
                  border: '1px solid var(--line-strong)',
                  color: 'var(--ink)',
                }}
              >
                <Download size={13} />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <NotificationDropdown />

            <button
              type="button"
              onClick={() => navigate(isAdmin ? '/admin/settings' : '/client/settings')}
              title="Profile & Settings"
              className="inline-flex items-center justify-center bg-transparent border-0 cursor-pointer p-1"
              style={{ minWidth: 44, minHeight: 44 }}
            >
              <Avatar name={user.username || 'U'} size={30} />
            </button>

            <button
              type="button"
              onClick={logout}
              className="hidden sm:inline-flex items-center bg-transparent border-0 cursor-pointer text-[13px] font-medium px-2"
              style={{ minHeight: 44, color: 'var(--muted)' }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 pb-20 md:pb-8">{children}</main>

      {/* Mobile simple text bottom tabs */}
      {(isClient || isAdmin) && (
        <nav
          className="fixed bottom-0 inset-x-0 z-30 md:hidden"
          style={{
            backgroundColor: 'var(--bg)',
            borderTop: '1px solid var(--line)',
            paddingBottom: 'env(safe-area-inset-bottom, 0)',
          }}
        >
          <div className="flex items-center h-[52px]">
            {tabs.map((tab) => {
              const active = isTabActive(tab.path);
              return (
                <button
                  key={tab.path}
                  type="button"
                  onClick={() => navigate(tab.path)}
                  className="flex-1 flex items-center justify-center bg-transparent border-0 cursor-pointer text-[13px] truncate px-1"
                  style={{
                    minHeight: 44,
                    fontWeight: active ? 600 : 400,
                    color: active ? 'var(--ink)' : 'var(--muted)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
};
