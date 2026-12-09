export function ConfidenceMeter({ score = 0, label }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));

  let barColor = 'from-slate-500 to-slate-400';
  if (clamped >= 90) barColor = 'from-emerald-400 to-cyan-400';
  else if (clamped >= 75) barColor = 'from-blue-500 to-violet-500';
  else if (clamped >= 50) barColor = 'from-amber-400 to-orange-500';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">{label || 'Confidence'}</span>
        <span className="font-mono-code font-semibold text-white">{clamped}%</span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Match confidence score'}
      >
        <div
          className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
