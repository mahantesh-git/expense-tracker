import { useState, useEffect, useRef } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import { fmtNotebookDate } from '../../utils/formatters';
import { Sheet } from './Sheet';
import { Row } from './Row';

interface Notification {
  _id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  relatedRequestId?: string;
}

export const NotificationDropdown = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const prevNotifIds = useRef<Set<string>>(new Set());
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const fetchNotifications = async () => {
    try {
      const [notifsRes, countRes] = await Promise.all([
        api.get('/notifications'),
        api.get('/notifications/unread-count'),
      ]);
      const fetched: Notification[] = notifsRes.data || [];
      setNotifications(fetched);
      setUnreadCount(countRes.data?.count || 0);

      const newToasts: Notification[] = [];
      fetched.forEach((n) => {
        if (!n.read && !prevNotifIds.current.has(n._id)) {
          if (prevNotifIds.current.size > 0) newToasts.push(n);
        }
      });

      if (newToasts.length > 0) {
        setToasts((prev) => [...prev, ...newToasts]);
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => !newToasts.find((nt) => nt._id === t._id)));
        }, 5000);
      }

      prevNotifIds.current = new Set(fetched.map((n) => n._id));
    } catch {
      // ignore transient poll failures
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 20000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read) {
      handleMarkAsRead(notification._id);
    }
    setIsOpen(false);

    if (notification.type === 'request_submitted') {
      navigate('/admin');
    } else if (notification.type === 'request_approved' || notification.type === 'request_rejected') {
      navigate('/client/requests');
    }
  };

  const listBody =
    notifications.length === 0 ? (
      <p className="text-[14px] py-8 text-center" style={{ color: 'var(--muted)' }}>
        All caught up — no notifications.
      </p>
    ) : (
      <div>
        {unreadCount > 0 && (
          <div className="flex justify-end pb-2">
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              className="text-[13px] font-medium bg-transparent border-0 cursor-pointer"
              style={{ minHeight: 36, color: 'var(--muted)' }}
            >
              Mark all read
            </button>
          </div>
        )}
        <div className="nb-divider" />
        {notifications.map((n, i) => (
          <Row
            key={n._id}
            showDivider={i < notifications.length - 1}
            onClick={() => handleNotificationClick(n)}
            title={
              <span style={{ fontWeight: n.read ? 400 : 600 }}>
                {n.title}
              </span>
            }
            subtitle={n.message}
            trailing={
              <span className="text-[12px]" style={{ color: 'var(--muted)' }}>
                {fmtNotebookDate(n.createdAt)}
              </span>
            }
          />
        ))}
      </div>
    );

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-label="Notifications"
          className="relative inline-flex items-center justify-center bg-transparent border-0 cursor-pointer"
          style={{ minWidth: 44, minHeight: 44, color: 'var(--ink)' }}
        >
          <Bell size={19} />
          {unreadCount > 0 && (
            <span
              className="absolute top-1.5 right-1.5 flex items-center justify-center text-[10px] font-semibold px-1"
              style={{
                minWidth: 16,
                height: 16,
                borderRadius: 'var(--radius-chip)',
                backgroundColor: 'var(--ink)',
                color: 'var(--bg)',
              }}
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* Mobile sheet */}
        <div className="sm:hidden">
          <Sheet open={isOpen} onClose={() => setIsOpen(false)} title="Notifications">
            {listBody}
          </Sheet>
        </div>

        {/* Desktop clean editorial panel */}
        {isOpen && (
          <div
            className="hidden sm:block absolute right-0 mt-2 w-80 max-h-[420px] overflow-y-auto z-50 p-4"
            style={{
              backgroundColor: 'var(--bg)',
              border: '1px solid var(--line-strong)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <div className="flex items-center justify-between pb-2">
              <span className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                Notifications
              </span>
            </div>
            {listBody}
          </div>
        )}
      </div>

      {/* Subtle top notification banner */}
      {toasts.length > 0 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-full max-w-sm px-4">
          {toasts.map((toast) => (
            <button
              key={`toast-${toast._id}`}
              type="button"
              onClick={() => {
                handleNotificationClick(toast);
                setToasts((prev) => prev.filter((t) => t._id !== toast._id));
              }}
              className="w-full text-left p-4 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg)',
                border: '1px solid var(--line-strong)',
                borderRadius: 'var(--radius-btn)',
                color: 'var(--ink)',
              }}
            >
              <p className="text-[14px] font-semibold">{toast.title}</p>
              <p className="text-[13px] mt-0.5 line-clamp-2" style={{ color: 'var(--muted)' }}>
                {toast.message}
              </p>
            </button>
          ))}
        </div>
      )}
    </>
  );
};
