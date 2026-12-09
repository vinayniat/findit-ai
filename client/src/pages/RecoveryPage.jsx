import { CheckCircle2, Clock, KeyRound, MapPin, PackageCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { api } from '../services/api.js';

export function RecoveryPage() {
  const [recoveries, setRecoveries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getRecoveries()
      .then((res) => setRecoveries(res.recoveries || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="font-display flex items-center gap-2 text-3xl font-bold text-white">
          <PackageCheck className="h-7 w-7 text-emerald-400" /> Recovery Tracking
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Track administrator-approved handoffs, pickup locations, verification codes, and completed recoveries.
        </p>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-400">
          Loading recovery records...
        </div>
      ) : recoveries.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-400">
          No recovery records yet. Complete ownership verification on a match to initiate recovery.
        </div>
      ) : (
        <div className="space-y-5">
          {recoveries.map((rec) => (
            <article key={rec.recoveryId} className="glass-card rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-sm font-bold text-emerald-300">
                      {rec.recoveryId}
                    </span>
                    <StatusBadge status={rec.status} />
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-white">
                    {rec.lostItem?.itemName || rec.foundItem?.itemName}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Match {rec.match?.matchId} ({rec.match?.confidenceScore}% · {rec.match?.classification})
                  </p>
                </div>

                <div className="rounded-xl border border-blue-500/30 bg-blue-950/30 px-4 py-2.5 text-right">
                  <span className="flex items-center justify-end gap-1 text-[11px] uppercase tracking-wider text-blue-300">
                    <KeyRound className="h-3.5 w-3.5" /> Handoff Code
                  </span>
                  <span className="font-mono-code text-lg font-bold text-white">
                    {rec.handoffCode}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs text-slate-300 sm:grid-cols-3">
                <div className="flex items-center gap-2 rounded-xl bg-slate-950/50 p-3">
                  <MapPin className="h-4 w-4 text-violet-400" />
                  <div>
                    <span className="block text-slate-400">Pickup Location</span>
                    <span className="font-semibold text-white">{rec.pickupLocation}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-950/50 p-3">
                  <Clock className="h-4 w-4 text-blue-400" />
                  <div>
                    <span className="block text-slate-400">Last Updated</span>
                    <span className="font-semibold text-white">
                      {new Date(rec.updatedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-950/50 p-3">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <div>
                    <span className="block text-slate-400">Participants</span>
                    <span className="font-semibold text-white">
                      {rec.claimant?.name} ↔ {rec.finder?.name}
                    </span>
                  </div>
                </div>
              </div>

              {rec.timeline?.length > 0 && (
                <div className="space-y-2 border-t border-slate-800/80 pt-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Audit Timeline
                  </h3>
                  <div className="space-y-2">
                    {rec.timeline.map((evt, i) => (
                      <div key={i} className="flex items-start justify-between gap-3 text-xs">
                        <div>
                          <span className="font-semibold text-blue-300">{evt.stage}:</span>{' '}
                          <span className="text-slate-300">{evt.note}</span>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {new Date(evt.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
