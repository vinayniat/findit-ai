import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Compass,
  PackageCheck,
  PlusCircle,
  ShieldQuestion,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ConfidenceMeter } from '../components/ConfidenceMeter.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getDashboard()
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-300">
          Loading detective dashboard...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-6 text-sm text-rose-300">
          {error || 'Unable to load dashboard.'}
        </div>
      </div>
    );
  }

  const { kpis, myLostReports, myFoundReports, aiMatchSuggestions, recentNotifications, recoveryProgress } = data;

  const statCards = [
    { label: 'My Lost Reports', value: myLostReports.length, sub: `${kpis.systemLostCount} campus total`, tone: 'text-blue-300' },
    { label: 'My Found Reports', value: myFoundReports.length, sub: `${kpis.systemFoundCount} campus total`, tone: 'text-violet-300' },
    { label: 'Potential Matches', value: kpis.potentialMatches, sub: 'AI-linked candidates', tone: 'text-cyan-300' },
    { label: 'Verified Matches', value: kpis.verifiedMatches, sub: 'Passed verification', tone: 'text-emerald-300' },
    { label: 'Items Recovered', value: kpis.itemsRecovered, sub: 'Completed handoffs', tone: 'text-emerald-400' },
    { label: 'Pending Verifications', value: kpis.pendingVerifications, sub: 'Action or review needed', tone: 'text-amber-300' },
  ];

  const chartData = [
    { stage: 'Lost', count: myLostReports.length },
    { stage: 'Found', count: myFoundReports.length },
    { stage: 'Matches', count: kpis.potentialMatches },
    { stage: 'Verified', count: kpis.verifiedMatches },
    { stage: 'Recovered', count: kpis.itemsRecovered },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Welcome, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track your lost &amp; found submissions, AI match suggestions, verification requests, and recoveries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/report-lost" className="btn-primary text-xs">
            <PlusCircle className="h-4 w-4" /> Report Lost Item
          </Link>
          <Link to="/report-found" className="btn-secondary text-xs">
            <Compass className="h-4 w-4" /> Report Found Item
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {statCards.map((card) => (
          <div key={card.label} className="glass-card rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-400">{card.label}</p>
            <p className={`font-display mt-2 text-2xl font-bold ${card.tone}`}>{card.value}</p>
            <p className="mt-1 text-[11px] text-slate-500">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* AI Match Suggestions */}
        <section className="glass-card rounded-2xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
              <Sparkles className="h-5 w-5 text-violet-400" /> AI Match Suggestions
            </h2>
            <Link to="/matches" className="text-xs font-semibold text-blue-300 hover:text-blue-200">
              View All Matches →
            </Link>
          </div>

          {aiMatchSuggestions.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
              No AI match suggestions yet. Submit a lost or found report to run the Matching Detective.
            </p>
          ) : (
            <div className="space-y-3">
              {aiMatchSuggestions.map((m) => (
                <Link
                  key={m.matchId}
                  to={`/matches/${m.matchId}`}
                  className="block rounded-xl border border-slate-800/90 bg-slate-950/50 p-4 transition hover:border-blue-500/45"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-code text-xs text-blue-300">{m.matchId}</span>
                      <p className="text-sm font-semibold text-white">
                        {m.lostItem?.itemName} ↔ {m.foundItem?.itemName}
                      </p>
                    </div>
                    <StatusBadge status={m.classification} />
                  </div>
                  <div className="mt-3">
                    <ConfidenceMeter score={m.confidenceScore} label="Overall Match Score" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Pipeline Funnel Chart & Notifications */}
        <div className="space-y-6 lg:col-span-5">
          <section className="glass-card rounded-2xl p-6">
            <h2 className="font-display mb-4 text-lg font-bold text-white">Your Recovery Funnel</h2>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="stage" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #334155',
                      borderRadius: '0.75rem',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="count" fill="#6366F1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="glass-card rounded-2xl p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display flex items-center gap-2 text-base font-bold text-white">
                <Bell className="h-4 w-4 text-blue-400" /> Recent Alerts
              </h2>
              <Link to="/notifications" className="text-xs font-semibold text-blue-300">
                Open Centre →
              </Link>
            </div>
            {recentNotifications.length === 0 ? (
              <p className="text-xs text-slate-400">No notifications yet.</p>
            ) : (
              <div className="space-y-2.5">
                {recentNotifications.slice(0, 4).map((n) => (
                  <Link
                    key={n.notificationId}
                    to={n.actionUrl || '/notifications'}
                    className={`block rounded-xl border p-3 text-xs transition ${
                      n.isRead
                        ? 'border-slate-800 bg-slate-950/35 text-slate-400'
                        : 'border-blue-500/35 bg-blue-950/25 text-slate-200'
                    }`}
                  >
                    <p className="font-semibold text-white">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2">{n.message}</p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* My Reports & Recovery Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="glass-card rounded-2xl p-6">
          <h2 className="font-display mb-4 text-lg font-bold text-white">My Lost &amp; Found Reports</h2>
          <div className="space-y-3">
            {[
              ...myLostReports.map((r) => ({ ...r, kind: 'Lost' })),
              ...myFoundReports.map((r) => ({ ...r, kind: 'Found' })),
            ]
              .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
              .slice(0, 6)
              .map((r) => (
                <div
                  key={r.reportId}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code text-xs text-blue-300">{r.reportId}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                        {r.kind}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-white">{r.itemName}</p>
                    <p className="text-xs text-slate-400">{r.location}</p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              ))}
            {myLostReports.length + myFoundReports.length === 0 && (
              <p className="text-sm text-slate-400">You have not submitted any item reports yet.</p>
            )}
          </div>
        </section>

        <section className="glass-card rounded-2xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
              <PackageCheck className="h-5 w-5 text-emerald-400" /> Recovery Progress
            </h2>
            <Link to="/recovery" className="text-xs font-semibold text-blue-300">
              Full Tracker →
            </Link>
          </div>
          {recoveryProgress.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
              <ShieldQuestion className="mx-auto mb-2 h-6 w-6 text-slate-500" />
              No active recovery records yet. Complete ownership verification on a match to begin recovery.
            </div>
          ) : (
            <div className="space-y-3">
              {recoveryProgress.map((rec) => (
                <div
                  key={rec.recoveryId}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
                >
                  <div>
                    <span className="font-mono-code text-xs text-emerald-300">{rec.recoveryId}</span>
                    <p className="text-sm font-semibold text-white">{rec.lostItem?.itemName || 'Recovered Item'}</p>
                    <p className="text-xs text-slate-400">
                      Pickup: {rec.pickupLocation} · Code: <span className="font-mono-code text-white">{rec.handoffCode}</span>
                    </p>
                  </div>
                  <StatusBadge status={rec.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
