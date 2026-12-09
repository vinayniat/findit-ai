import { Compass } from 'lucide-react';
import { ItemReportForm } from '../components/ItemReportForm.jsx';

export function ReportFoundPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-2xl bg-violet-500/15 p-3 text-violet-300">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Report Found Item</h1>
          <p className="text-sm text-slate-400">
            Log a found item and lock identifying secrets in the Private Verification Vault so only the true owner can claim it.
          </p>
        </div>
      </div>
      <ItemReportForm mode="found" />
    </div>
  );
}
