import { AlertCircle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { api } from '../services/api.js';

export function VerificationPage() {
  const { matchId } = useParams();

  const [verifications, setVerifications] = useState([]);
  const [active, setActive] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    if (matchId) {
      api
        .getVerificationByMatch(matchId)
        .then((res) => {
          setActive(res.verification);
          const prefill = {};
          (res.verification?.questions || []).forEach((q) => {
            if (q.answer) prefill[q.questionId] = q.answer;
          });
          setAnswers(prefill);
        })
        .catch(async (err) => {
          if (err.status === 404) {
            try {
              const started = await api.startVerification(matchId);
              setActive(started.verification);
            } catch (startErr) {
              setError(startErr.message);
            }
          } else {
            setError(err.message);
          }
        })
        .finally(() => setLoading(false));
    } else {
      api
        .getMyVerifications()
        .then((res) => setVerifications(res.verifications || []))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [matchId]);

  const handleSubmitAnswers = async (e) => {
    e.preventDefault();
    if (!active) return;
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await api.submitVerification(active.verificationId, answers);
      setActive(res.verification);
      setSuccessMsg(
        'Your verification responses were evaluated and routed to an administrator for final approval.'
      );
    } catch (err) {
      setError(err.message || 'Failed to submit verification answers.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-300">
          Loading ownership verification workflow...
        </div>
      </div>
    );
  }

  if (!matchId) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Ownership Verification</h1>
          <p className="mt-1 text-sm text-slate-400">
            Verify ownership using private item details. Administrators always perform final sign-off before release.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            {error}
          </div>
        )}

        {verifications.length === 0 ? (
          <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-400">
            No verification requests yet. Open an AI Match in{' '}
            <Link to="/matches" className="text-blue-300 underline">
              AI Match Results
            </Link>{' '}
            to start ownership verification.
          </div>
        ) : (
          <div className="space-y-4">
            {verifications.map((v) => (
              <div
                key={v.verificationId}
                className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-xs text-blue-300">{v.verificationId}</span>
                    <StatusBadge status={v.status} />
                  </div>
                  <p className="mt-1 text-base font-bold text-white">
                    {v.match?.lostItem?.itemName || 'Matched Item'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Match {v.match?.matchId} · {v.questions?.length || 0} verification questions
                  </p>
                </div>
                <Link to={`/verification/${v.match?.matchId}`} className="btn-primary text-xs">
                  Open Verification
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const alreadyEvaluated = active?.submittedAt && active?.aiEvaluation?.evaluatedAt;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-2xl bg-cyan-500/15 p-3 text-cyan-300">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Ownership Verification Challenge
          </h1>
          <p className="text-xs text-slate-400">
            Match <span className="font-mono-code text-blue-300">{matchId}</span> · Verification{' '}
            <span className="font-mono-code text-violet-300">{active?.verificationId}</span>
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {active && (
        <div className="glass-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Lock className="h-4 w-4 text-emerald-400" />
              <span>Private answers are never revealed prior to verification</span>
            </div>
            <StatusBadge status={active.status} />
          </div>

          {alreadyEvaluated && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-950/25 p-4 space-y-2 text-xs">
              <p className="font-bold text-blue-300">
                Agent 3 Screening Score: {active.aiEvaluation.overallScore}/100 ({active.aiEvaluation.recommendation})
              </p>
              <p className="text-slate-200">{active.aiEvaluation.summary}</p>
              {active.adminDecision?.decision === 'Pending' ? (
                <p className="text-amber-300 font-medium">
                  Status: Awaiting mandatory Administrator review before final recovery approval.
                </p>
              ) : (
                <p className="text-emerald-300 font-semibold">
                  Administrator Decision: {active.adminDecision?.decision}
                  {active.adminDecision?.notes ? ` — ${active.adminDecision.notes}` : ''}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmitAnswers} className="space-y-4">
            {active.questions.map((q, idx) => (
              <div key={q.questionId} className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <div className="flex items-center justify-between text-xs text-violet-300">
                  <span className="font-semibold">
                    Question {idx + 1} · {q.category}
                  </span>
                  <span className="font-mono-code text-slate-400">{q.questionId}</span>
                </div>
                <label htmlFor={`q-${q.questionId}`} className="mt-1.5 block text-sm font-medium text-white">
                  {q.prompt}
                </label>
                <textarea
                  id={`q-${q.questionId}`}
                  rows={2}
                  required
                  disabled={Boolean(alreadyEvaluated)}
                  value={answers[q.questionId] || ''}
                  onChange={(e) => setAnswers((p) => ({ ...p, [q.questionId]: e.target.value }))}
                  placeholder="Provide specific details known only to the owner..."
                  className="input-surface mt-2 text-sm"
                />
              </div>
            ))}

            {!alreadyEvaluated && (
              <div className="flex justify-end gap-3">
                <button type="submit" disabled={submitting} className="btn-primary text-sm">
                  {submitting ? 'Evaluating with Agent 3...' : 'Submit Verification Answers'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
