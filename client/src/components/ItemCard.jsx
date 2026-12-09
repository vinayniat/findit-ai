import { Calendar, Eye, EyeOff, MapPin, ShieldCheck, Sparkles, Tag } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

export function ItemCard({ item, onSelect }) {
  const isFound = item.reportType === 'found' || Boolean(item.foundAt);
  const dateVal = isFound ? item.foundAt : item.lastSeenAt;
  const imgUrl = item.images?.[0]?.url;

  return (
    <article className="glass-card glass-card-hover flex flex-col overflow-hidden rounded-2xl">
      <div className="relative h-44 w-full overflow-hidden bg-slate-900/80">
        {imgUrl ? (
          <img
            src={imgUrl}
            alt={item.itemName}
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-[#101736] to-[#1A103D] text-slate-400">
            <Tag className="mb-2 h-8 w-8 text-blue-400/60" aria-hidden="true" />
            <span className="text-xs font-medium">No Image Uploaded</span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
              isFound
                ? 'bg-violet-600/90 text-white'
                : 'bg-blue-600/90 text-white'
            }`}
          >
            {isFound ? 'Found' : 'Lost'}
          </span>
          <span className="rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-mono-code text-slate-200 backdrop-blur">
            {item.reportId}
          </span>
        </div>
        <div className="absolute right-3 top-3">
          <StatusBadge status={item.status} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1 flex items-center justify-between text-xs text-blue-300">
          <span className="font-semibold">{item.category}</span>
          {item.aiAnalysis?.brand && item.aiAnalysis.brand !== 'Unidentifiable' && (
            <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300">
              {item.aiAnalysis.brand}
            </span>
          )}
        </div>

        <h3 className="font-display text-base font-bold text-white line-clamp-1">{item.itemName}</h3>
        <p className="mt-1.5 text-sm text-slate-300 line-clamp-2">{item.description}</p>

        <div className="mt-4 space-y-1.5 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden="true" />
            <span className="truncate">{item.location}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-violet-400" aria-hidden="true" />
            <span>{dateVal ? new Date(dateVal).toLocaleString() : 'Unknown date'}</span>
          </div>
          {isFound && (
            <div className="flex items-center gap-1.5 text-emerald-300/90">
              <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Private verification vault protected</span>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            {item.aiAnalysis?.analyzedAt ? (
              <>
                <Sparkles className="h-3 w-3 text-violet-400" aria-hidden="true" />
                AI Analyzed
              </>
            ) : (
              <>
                <ShieldCheck className="h-3 w-3 text-slate-500" aria-hidden="true" />
                Submitted
              </>
            )}
          </span>
          {onSelect && (
            <button
              type="button"
              onClick={() => onSelect(item)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-300 hover:text-blue-200"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Inspect Details
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
