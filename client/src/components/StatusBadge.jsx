export function StatusBadge({ status }) {
  const styles = {
    'Excellent Match': 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    'Strong Match': 'bg-blue-500/15 text-blue-300 border-blue-400/35',
    'Possible Match': 'bg-amber-500/15 text-amber-300 border-amber-400/35',
    'Low Confidence': 'bg-slate-500/20 text-slate-300 border-slate-400/30',
    Active: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
    Available: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
    'Match Found': 'bg-violet-500/20 text-violet-300 border-violet-400/35',
    'Verification Pending': 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    'Verification In Progress': 'bg-blue-500/15 text-blue-300 border-blue-400/35',
    'Verification Passed': 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    'Manual Review Required': 'bg-orange-500/15 text-orange-300 border-orange-400/35',
    'Verification Rejected': 'bg-rose-500/15 text-rose-300 border-rose-400/35',
    'Awaiting Admin Approval': 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    'Approved for Handoff': 'bg-blue-500/15 text-blue-300 border-blue-400/35',
    'Handoff Scheduled': 'bg-violet-500/20 text-violet-300 border-violet-400/35',
    Recovered: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    Verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    Rejected: 'bg-rose-500/15 text-rose-300 border-rose-400/35',
    Flagged: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    'Pending Review': 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
  };

  const cls = styles[status] || 'bg-slate-500/15 text-slate-300 border-slate-400/25';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${cls}`}
    >
      {status}
    </span>
  );
}
