import { Search } from 'lucide-react';
import { ItemReportForm } from '../components/ItemReportForm.jsx';

export function ReportLostPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-2xl bg-blue-500/15 p-3 text-blue-300">
          <Search className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Report Lost Item</h1>
          <p className="text-sm text-slate-400">
            Upload photos for Gemini Vision inspection and let our multi-agent engine search campus found items.
          </p>
        </div>
      </div>
      <ItemReportForm mode="lost" />
    </div>
  );
}
