import { EyeOff, Filter, MapPin, Search, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AccessibleModal } from '../components/AccessibleModal.jsx';
import { ItemCard } from '../components/ItemCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { api } from '../services/api.js';

const CATEGORIES = [
  'all',
  'Electronics',
  'Identification Cards',
  'Wallets',
  'Books',
  'Bags',
  'Accessories',
  'Clothing',
  'Other',
];

export function BrowseItemsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ type: 'all', category: 'all', q: '', location: '' });
  const [selectedItem, setSelectedItem] = useState(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.browseItems(filters);
      setItems(res.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(fetchItems, 200);
    return () => clearTimeout(timer);
  }, [fetchItems]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Browse Lost &amp; Found Items</h1>
          <p className="mt-1 text-sm text-slate-400">
            Search active campus reports. Private verification details on found items remain hidden to protect true owners.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-400">{items.length} active report(s)</span>
      </div>

      {/* Filters */}
      <section className="glass-card rounded-2xl p-4" aria-label="Search and Filters">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search item, ID, keyword..."
              aria-label="Search item reports"
              value={filters.q}
              onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
              className="input-surface pl-9 text-sm"
            />
          </div>

          <div className="relative">
            <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              placeholder="Filter by campus location..."
              aria-label="Filter by campus location"
              value={filters.location}
              onChange={(e) => setFilters((p) => ({ ...p, location: e.target.value }))}
              className="input-surface pl-9 text-sm"
            />
          </div>

          <select
            aria-label="Filter by report type"
            value={filters.type}
            onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
            className="input-surface text-sm"
          >
            <option value="all" className="bg-slate-900">All Reports (Lost &amp; Found)</option>
            <option value="lost" className="bg-slate-900">Lost Items Only</option>
            <option value="found" className="bg-slate-900">Found Items Only</option>
          </select>

          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
            <select
              aria-label="Filter by category"
              value={filters.category}
              onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
              className="input-surface pl-9 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-slate-900">
                  {c === 'all' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          Loading campus reports...
        </div>
      ) : items.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          No matching reports found. Try clearing your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ItemCard key={item.reportId} item={item} onSelect={setSelectedItem} />
          ))}
        </div>
      )}

      <AccessibleModal
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem ? `${selectedItem.itemName} (${selectedItem.reportId})` : ''}
      >
        {selectedItem && (
          <div className="space-y-4 text-sm">
            {selectedItem.images?.[0]?.url && (
              <img
                src={selectedItem.images[0].url}
                alt={selectedItem.itemName}
                className="max-h-64 w-full rounded-xl object-cover"
              />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedItem.status} />
              <span className="rounded-full bg-slate-800 px-3 py-0.5 text-xs text-blue-300">
                {selectedItem.category}
              </span>
              <span className="text-xs text-slate-400">
                Reported by {selectedItem.reporter?.name || 'Campus Member'}
              </span>
            </div>
            <p className="text-slate-200">{selectedItem.description}</p>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-xs">
              <p><strong className="text-slate-300">Location:</strong> {selectedItem.location}</p>
              <p>
                <strong className="text-slate-300">
                  {selectedItem.reportType === 'found' ? 'Found At:' : 'Last Seen:'}
                </strong>{' '}
                {new Date(selectedItem.foundAt || selectedItem.lastSeenAt).toLocaleString()}
              </p>
              <p>
                <strong className="text-slate-300">Public Characteristics:</strong>{' '}
                {selectedItem.distinctiveCharacteristics}
              </p>
              {selectedItem.currentItemStatus && (
                <p>
                  <strong className="text-slate-300">Custody:</strong> {selectedItem.currentItemStatus}
                </p>
              )}
            </div>

            {selectedItem.aiAnalysis?.analyzedAt && (
              <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" /> Gemini Image Detective Summary
                </p>
                <p className="mt-1 text-slate-300">{selectedItem.aiAnalysis.description}</p>
              </div>
            )}

            {selectedItem.reportType === 'found' && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-xs text-emerald-200">
                <EyeOff className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Sensitive identifying details are hidden in the Private Verification Vault and used only to verify true ownership.
                </span>
              </div>
            )}
          </div>
        )}
      </AccessibleModal>
    </div>
  );
}
