import { AlertTriangle, CheckCircle2, Info, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ConfidenceMeter } from '../components/ConfidenceMeter.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { api } from '../services/api.js';

export function MatchesPage() {
  const { matchId } = useParams();
  const navigate = useNavigate();

  const [matches, setMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [startingVerification, setStartingVerification] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    if (matchId) {
      api
        .getMatch(matchId)
        .then((res) => setSelectedMatch(res.match))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    } else {
      api
        .getMatches({ classification: classificationFilter })
        .then((res) => {
          setMatches(res.matches || []);
          setSelectedMatch(res.matches?.[0] || null);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [matchId, classificationFilter]);

  const handleStartVerification = async (targetMatchId) => {
    setError('');
    setStartingVerification(true);
    try {
      await api.startVerification(targetMatchId);
      navigate(`/verification/${targetMatchId}`);
    } catch (err) {
      setError(err.message || 'Unable to start ownership verification.');
    } finally {
      setStartingVerification(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-300">
          Loading AI match intelligence...
        </div>
      </div>
    );
  }

  const active = selectedMatch;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display flex items-center gap-2 text-3xl font-bold text-white">
            <Sparkles className="h-7 w-7 text-violet-400" /> AI Match Results
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Explainable multi-signal scoring across visual similarity, semantics, location, and timestamps.
          </p>
        </div>

        {!matchId && (
          <select
            aria-label="Filter matches by classification"
            value={classificationFilter}
            onChange={(e) => setClassificationFilter(e.target.value)}
            className="input-surface w-full sm:w-56 text-sm"
          >
            <option value="all" className="bg-slate-900">All Classifications</option>
            <option value="Excellent Match" className="bg-slate-900">Excellent Match (90–100)</option>
            <option value="Strong Match" className="bg-slate-900">Strong Match (75–89)</option>
            <option value="Possible Match" className="bg-slate-900">Possible Match (50–74)</option>
            <option value="Low Confidence" className="bg-slate-900">Low Confidence (&lt;50)</option>
          </select>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {!active ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          No matches found for your reports yet. Submit a Lost or Found report to trigger Matching Detective.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left sidebar list when browsing all matches */}
          {!matchId && matches.length > 0 && (
            <div className="space-y-3 lg:col-span-4">
              {matches.map((m) => (
                <button
                  key={m.matchId}
                  type="button"
                  onClick={() => setSelectedMatch(m)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active.matchId === m.matchId
                      ? 'glass-card border-blue-400/60'
                      : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-code text-xs text-blue-300">{m.matchId}</span>
                    <StatusBadge status={m.classification} />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-white line-clamp-1">
                    {m.lostItem?.itemName}
                  </p>
                  <p className="text-xs text-slate-400 line-clamp-1">vs {m.foundItem?.itemName}</p>
                  <div className="mt-3">
                    <ConfidenceMeter score={m.confidenceScore} label="Match Score" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Detailed Match Inspector */}
          <div className={`${!matchId && matches.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-5`}>
            <div className="glass-card rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-sm font-bold text-blue-300">{active.matchId}</span>
                    <StatusBadge status={active.classification} />
                    <StatusBadge status={active.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {active.isFallback ? 'Scored via Weighted Deterministic Engine' : 'Scored via Gemini 4 + Weighted Engine'}
                  </p>
                </div>

                <div className="text-right">
                  <p className="font-display text-3xl font-bold text-white">{active.confidenceScore}%</p>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Confidence</p>
                </div>
              </div>

              {/* Non-confirmation Disclaimer */}
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  {active.disclaimer ||
                    'A high score does NOT confirm legal ownership. Ownership verification and administrator review are required.'}
                </span>
              </div>

              {/* Side-by-side Lost vs Found */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-blue-500/30 bg-slate-950/60 p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                    Lost Item · {active.lostItem?.reportId}
                  </span>
                  {active.lostItem?.images?.[0]?.url && (
                    <img
                      src={active.lostItem.images[0].url}
                      alt={active.lostItem.itemName}
                      className="mt-2 h-36 w-full rounded-lg object-cover"
                    />
                  )}
                  <h2 className="mt-2 text-base font-bold text-white">{active.lostItem?.itemName}</h2>
                  <p className="mt-1 text-xs text-slate-300">{active.lostItem?.description}</p>
                  <p className="mt-2 text-xs text-slate-400">Location: {active.lostItem?.location}</p>
                </div>

                <div className="rounded-xl border border-violet-500/30 bg-slate-950/60 p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
                    Potential Found Item · {active.foundItem?.reportId}
                  </span>
                  {active.foundItem?.images?.[0]?.url && (
                    <img
                      src={active.foundItem.images[0].url}
                      alt={active.foundItem.itemName}
                      className="mt-2 h-36 w-full rounded-lg object-cover"
                    />
                  )}
                  <h2 className="mt-2 text-base font-bold text-white">{active.foundItem?.itemName}</h2>
                  <p className="mt-1 text-xs text-slate-300">{active.foundItem?.description}</p>
                  <p className="mt-2 text-xs text-slate-400">
                    Location: {active.foundItem?.location} · Custody: {active.foundItem?.currentItemStatus}
                  </p>
                </div>
              </div>

              {/* AI Explanation */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-300">
                  Matching Detective Reasoning
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{active.explanation}</p>
              </div>

              {/* 6-parameter Weighted Breakdown */}
              <div>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
                  Weighted Scoring Breakdown
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ConfidenceMeter
                    score={active.breakdown?.imageSimilarity}
                    label={`Image Similarity (${Math.round((active.weightsUsed?.imageSimilarity || 0.3) * 100)}%)`}
                  />
                  <ConfidenceMeter
                    score={active.breakdown?.descriptionSimilarity}
                    label={`Description Similarity (${Math.round((active.weightsUsed?.descriptionSimilarity || 0.25) * 100)}%)`}
                  />
                  <ConfidenceMeter
                    score={active.breakdown?.categorySimilarity}
                    label={`Category Match (${Math.round((active.weightsUsed?.categorySimilarity || 0.15) * 100)}%)`}
                  />
                  <ConfidenceMeter
                    score={active.breakdown?.locationProximity}
                    label={`Location Proximity (${Math.round((active.weightsUsed?.locationProximity || 0.15) * 100)}%)`}
                  />
                  <ConfidenceMeter
                    score={active.breakdown?.timestampCompatibility}
                    label={`Timestamp Compatibility (${Math.round((active.weightsUsed?.timestampCompatibility || 0.1) * 100)}%)`}
                  />
                  <ConfidenceMeter
                    score={active.breakdown?.distinctiveCharacteristics}
                    label={`Distinctive Details (${Math.round((active.weightsUsed?.distinctiveCharacteristics || 0.05) * 100)}%)`}
                  />
                </div>
              </div>

              {/* Similarities vs Differences */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> Matching Characteristics
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                    {(active.matchingCharacteristics || []).map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-rose-500/25 bg-rose-950/15 p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                    <AlertTriangle className="h-4 w-4" /> Differences / Unverified Signals
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                    {(active.differences || []).map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={startingVerification || active.status === 'Recovered'}
                  onClick={() => handleStartVerification(active.matchId)}
                  className="btn-primary text-sm"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {startingVerification
                    ? 'Preparing Verification Questions...'
                    : active.status === 'Verification In Progress'
                    ? 'Continue Ownership Verification'
                    : 'Initiate Ownership Verification'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
