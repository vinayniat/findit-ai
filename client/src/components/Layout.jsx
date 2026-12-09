import { Radar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Navbar } from './Navbar.jsx';

export function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <footer className="mt-16 border-t border-slate-800/80 bg-[#060916]/80 py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-600">
              <Radar className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-white">FindIt AI – The Lost &amp; Found Detective</p>
              <p className="text-xs text-slate-400">
                Multi-Agent Gemini Vision, Semantic Matching &amp; Verified Campus Recovery
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-5 text-xs text-slate-400">
            <Link to="/browse" className="hover:text-blue-300">Browse Reports</Link>
            <Link to="/report-lost" className="hover:text-blue-300">Report Lost</Link>
            <Link to="/report-found" className="hover:text-blue-300">Report Found</Link>
            <Link to="/analytics" className="hover:text-blue-300">Analytics</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
