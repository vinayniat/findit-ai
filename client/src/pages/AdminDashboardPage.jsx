import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  Flag,
  Lock,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { api } from '../services/api.js';

export function AdminDashboardPage() {
  const [overview, setOverview] = useState(null);
  const [tab, setTab] = useState('verifications');
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [error, setError] = useState('');
  const [weightsForm, setWeightsForm] = useState(null);
  const [minScore, setMinScore] = useState(35);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
      if (data.config?.weights) {
        const w = data.config.weights;
        setWeightsForm({
          imageSimilarity: Math.round(w.imageSimilarity * 100),
          descriptionSimilarity: Math.round(w.descriptionSimilarity * 100),
          categorySimilarity: Math.round(w.categorySimilarity * 100),
          locationProximity: Math.round(w.locationProximity * 100),
          timestampCompatibility: Math.round(w.timestampCompatibility * 100),
          distinctiveCharacteristics: Math.round(w.distinctiveCharacteristics * 100),
        });
        setMinScore(data.config.minimumMatchScore ?? 35);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDecision = async (verificationId, decision) => {
    setActionMsg('');
    setError('');
    try {
      await api.decideVerification(verificationId, {
        decision,
        notes:
          decision === 'Approved'
            ? 'Verified against private vault evidence by Campus Administrator.'
            : 'Claim details did not sufficiently match private records.',
      });
      setActionMsg(`Verification ${verificationId} marked ${decision}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRecoveryUpdate = async (recoveryId, status) => {
    setActionMsg('');
    setError('');
    try {
      await api.updateRecoveryStatus(recoveryId, { status });
      setActionMsg(`Recovery ${recoveryId} updated to ${status}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFlagItem = async (type, reportId, currentFlag) => {
    setActionMsg('');
    try {
      await api.flagItem(type, reportId, {
        isSuspicious: !currentFlag,
        suspiciousReason: !currentFlag ? 'Flagged for suspicious metadata by admin' : '',
      });
      setActionMsg(`Report ${reportId} ${!currentFlag ? 'flagged' : 'unflagged'}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveWeights = async (e) => {
    e.preventDefault();
    setActionMsg('');
    setError('');
    try {
      await api.updateWeights({ weights: weightsForm, minimumMatchScore: Number(minScore) });
      setActionMsg('Matching engine weights updated and normalized.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-300">
          Loading Administrator Control Center...
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display flex items-center gap-2 text-3xl font-bold text-white">
            <ShieldAlert className="h-7 w-7 text-violet-400" /> Admin Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Review private verification vaults, approve legal recoveries, audit multi-agent logs, and tune matching weights.
          </p>
        </div>
      </div>

      {actionMsg && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
          {actionMsg}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3" role="tablist">
        {[
          { id: 'verifications', label: `Verifications & Recoveries (${overview?.verifications?.length || 0})`, icon: Lock },
          { id: 'reports', label: `All Reports (${(overview?.lostItems?.length || 0) + (overview?.foundItems?.length || 0)})`, icon: Flag },
          { id: 'agents', label: `Agent Logs (${overview?.agentLogs?.length || 0})`, icon: Bot },
          { id: 'weights', label: 'Matching Weights', icon: Sliders },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'bg-slate-900/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Verifications & Recovery Queue */}
      {tab === 'verifications' && (
        <div className="space-y-6">
          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Ownership Verification Queue</h2>
            {overview.verifications.length === 0 ? (
              <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
                No ownership verification requests submitted yet.
              </div>
            ) : (
              overview.verifications.map((v) => (
                <div key={v.verificationId} className="glass-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-xs font-bold text-blue-300">{v.verificationId}</span>
                        <StatusBadge status={v.status} />
                        {v.aiEvaluation?.overallScore != null && (
                          <span className="rounded bg-violet-500/20 px-2 py-0.5 text-xs font-semibold text-violet-200">
                            AI Screening: {v.aiEvaluation.overallScore}%
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-bold text-white">
                        Claimant: {v.claimant?.name} ({v.claimant?.email}) · Item: {v.match?.lostItem?.itemName}
                      </p>
                    </div>

                    {v.adminDecision?.decision === 'Pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleDecision(v.verificationId, 'Approved')}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve Recovery
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(v.verificationId, 'Rejected')}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-600/90 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          <X className="h-3.5 w-3.5" /> Reject Claim
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Private Vault Comparison */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 text-xs">
                      <p className="font-bold uppercase tracking-wider text-emerald-300">
                        Found Item Private Vault (Admin Only)
                      </p>
                      <p className="mt-1.5 text-slate-200">
                        {v.match?.foundItem?.privateDetails || 'No private details recorded'}
                      </p>
                      {v.match?.foundItem?.privateAttributes && (
                        <div className="mt-2 space-y-0.5 text-slate-300">
                          <p>Serial/ID: {v.match.foundItem.privateAttributes.serialOrId || '—'}</p>
                          <p>Hidden Marks: {v.match.foundItem.privateAttributes.hiddenMarkings || '—'}</p>
                          <p>Contents: {v.match.foundItem.privateAttributes.contents || '—'}</p>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs space-y-2">
                      <p className="font-bold uppercase tracking-wider text-blue-300">Claimant Responses</p>
                      {v.questions.map((q) => (
                        <div key={q.questionId} className="border-b border-slate-800/70 pb-1.5 last:border-0">
                          <p className="text-slate-400">{q.prompt}</p>
                          <p className="font-medium text-white">→ {q.answer || '(Not answered yet)'}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Active Recovery Handoffs</h2>
            {overview.recoveries.map((rec) => (
              <div
                key={rec.recoveryId}
                className="glass-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs text-emerald-300">{rec.recoveryId}</span>
                    <StatusBadge status={rec.status} />
                    <span className="font-mono-code text-xs text-slate-300">{rec.handoffCode}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {rec.lostItem?.itemName} · {rec.claimant?.name}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {rec.status === 'Approved for Handoff' && (
                    <button
                      type="button"
                      onClick={() => handleRecoveryUpdate(rec.recoveryId, 'Handoff Scheduled')}
                      className="btn-secondary text-xs"
                    >
                      Schedule Handoff
                    </button>
                  )}
                  {['Approved for Handoff', 'Handoff Scheduled'].includes(rec.status) && (
                    <button
                      type="button"
                      onClick={() => handleRecoveryUpdate(rec.recoveryId, 'Recovered')}
                      className="btn-primary text-xs"
                    >
                      Confirm Item Recovered
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* TAB 2: Reports Moderation */}
      {tab === 'reports' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-white">Lost Item Reports</h2>
            {overview.lostItems.map((item) => (
              <div key={item.reportId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-blue-300">{item.reportId}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 font-semibold text-white">{item.itemName}</p>
                  <p className="text-slate-400">{item.reporter?.name} · {item.location}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleFlagItem('lost', item.reportId, item.isSuspicious)}
                  className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                    item.isSuspicious
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-slate-700 text-slate-300 hover:border-amber-400'
                  }`}
                >
                  <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
                  {item.isSuspicious ? 'Flagged' : 'Flag'}
                </button>
              </div>
            ))}
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-white">Found Item Reports</h2>
            {overview.foundItems.map((item) => (
              <div key={item.reportId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-violet-300">{item.reportId}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 font-semibold text-white">{item.itemName}</p>
                  <p className="text-slate-400">{item.reporter?.name} · {item.currentItemStatus}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleFlagItem('found', item.reportId, item.isSuspicious)}
                  className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                    item.isSuspicious
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-slate-700 text-slate-300 hover:border-amber-400'
                  }`}
                >
                  <AlertTriangle className="inline h-3.5 w-3.5 mr-1" />
                  {item.isSuspicious ? 'Flagged' : 'Flag'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Multi-Agent Execution Logs */}
      {tab === 'agents' && (
        <div className="glass-card overflow-x-auto rounded-2xl p-5">
          <h2 className="font-display mb-4 flex items-center gap-2 text-lg font-bold text-white">
            <Activity className="h-5 w-5 text-cyan-400" /> Deterministic Multi-Agent Audit Trail
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Log ID</th>
                <th className="py-2.5 pr-4">Agent</th>
                <th className="py-2.5 pr-4">Action</th>
                <th className="py-2.5 pr-4">Model / Mode</th>
                <th className="py-2.5 pr-4">Duration</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {overview.agentLogs.map((log) => (
                <tr key={log.logId} className="text-slate-200">
                  <td className="py-2.5 pr-4 font-mono-code text-blue-300">{log.logId}</td>
                  <td className="py-2.5 pr-4 font-semibold text-white">{log.agentName}</td>
                  <td className="py-2.5 pr-4 font-mono-code text-[11px]">{log.action}</td>
                  <td className="py-2.5 pr-4">
                    <span className={log.usedFallback ? 'text-amber-300' : 'text-emerald-300'}>
                      {log.modelUsed} {log.usedFallback ? '(Fallback)' : ''}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4">{log.durationMs} ms</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        log.status === 'SUCCESS'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : log.status === 'ESCALATED'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="py-2.5 font-mono-code text-[11px] text-slate-400">
                    {JSON.stringify(log.outputSummary)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: Configurable Weights */}
      {tab === 'weights' && weightsForm && (
        <form onSubmit={handleSaveWeights} className="glass-card max-w-2xl rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-white">
            Configure Weighted Matching Engine Parameters
          </h2>
          <p className="text-xs text-slate-400">
            Adjust relative importance for each signal. The backend automatically normalizes weights to 100%.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              ['imageSimilarity', 'Image Similarity (%)'],
              ['descriptionSimilarity', 'Description Similarity (%)'],
              ['categorySimilarity', 'Category Similarity (%)'],
              ['locationProximity', 'Location Proximity (%)'],
              ['timestampCompatibility', 'Timestamp Compatibility (%)'],
              ['distinctiveCharacteristics', 'Distinctive Characteristics (%)'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-300">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weightsForm[key]}
                  onChange={(e) =>
                    setWeightsForm((p) => ({ ...p, [key]: Number(e.target.value) }))
                  }
                  className="input-surface mt-1 text-sm"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Minimum Candidate Match Threshold (0–95)
            </label>
            <input
              type="number"
              min={0}
              max={95}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="input-surface mt-1 w-40 text-sm"
            />
          </div>

          <button type="submit" className="btn-primary text-xs">
            Save Matching Configuration
          </button>
        </form>
      )}
    </div>
  );
}
