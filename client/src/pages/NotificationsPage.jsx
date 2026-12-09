import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

export function NotificationsPage() {
  const { refreshNotificationsCount } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      await refreshNotificationsCount();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleMarkRead = async (notificationId) => {
    await api.markNotificationRead(notificationId);
    await load();
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await load();
  };

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display flex items-center gap-2 text-3xl font-bold text-white">
            <Bell className="h-7 w-7 text-blue-400" /> Notification Centre
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Privacy-safe alerts for AI matches, verification challenges, and administrator recovery approvals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter(filter === 'all' ? 'unread' : 'all')}
            className="btn-secondary text-xs"
          >
            {filter === 'all' ? 'Show Unread Only' : 'Show All'}
          </button>
          <button type="button" onClick={handleMarkAll} className="btn-primary text-xs">
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </button>
        </div>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-400">
          Loading notifications...
        </div>
      ) : visible.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-400">
          You are all caught up. No notifications to display.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => (
            <div
              key={n.notificationId}
              className={`glass-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center ${
                !n.isRead ? 'border-blue-500/45' : 'opacity-80'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  {!n.isRead && (
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-400" aria-label="Unread" />
                  )}
                  <span className="font-mono-code text-[11px] uppercase text-violet-300">
                    {n.type.replaceAll('_', ' ')}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <h2 className="mt-1 text-sm font-bold text-white">{n.title}</h2>
                <p className="mt-0.5 text-xs text-slate-300">{n.message}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {n.actionUrl && n.actionUrl !== '/notifications' && (
                  <Link to={n.actionUrl} className="btn-secondary text-xs">
                    Open <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.notificationId)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-blue-400 hover:text-white"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
