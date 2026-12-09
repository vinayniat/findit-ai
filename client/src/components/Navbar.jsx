import {
  BarChart3,
  Bell,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  PlusCircle,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function Navbar() {
  const { user, unreadCount, logout, integrationStatus } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
    }`;

  const isGeminiLive = integrationStatus?.gemini === 'live-gemini-api';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070B19]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2.5 focus:outline-none">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-blue-500/25">
              <Radar className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                FindIt <span className="text-blue-400">AI</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium uppercase tracking-widest text-violet-300/80">
                Lost &amp; Found Detective
              </span>
            </div>
          </Link>

          {integrationStatus && (
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                isGeminiLive
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
              title="Current AI Integration Mode"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {isGeminiLive ? 'Gemini 4 Live' : 'Dev Fallback Mode'}
            </span>
          )}
        </div>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary Navigation">
          <NavLink to="/browse" className={navLinkClass}>
            <Search className="h-4 w-4" aria-hidden="true" />
            Browse
          </NavLink>
          {user && (
            <>
              <NavLink to="/dashboard" className={navLinkClass}>
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                Dashboard
              </NavLink>
              <NavLink to="/report-lost" className={navLinkClass}>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Report Lost
              </NavLink>
              <NavLink to="/report-found" className={navLinkClass}>
                <Compass className="h-4 w-4" aria-hidden="true" />
                Report Found
              </NavLink>
              <NavLink to="/matches" className={navLinkClass}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Matches
              </NavLink>
              <NavLink to="/verification" className={navLinkClass}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Verify
              </NavLink>
              <NavLink to="/recovery" className={navLinkClass}>
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                Recovery
              </NavLink>
              <NavLink to="/analytics" className={navLinkClass}>
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                Analytics
              </NavLink>
              {user.role === 'admin' && (
                <NavLink to="/admin" className={navLinkClass}>
                  <ShieldAlert className="h-4 w-4 text-violet-400" aria-hidden="true" />
                  Admin
                </NavLink>
              )}
            </>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                to="/notifications"
                aria-label={`Notifications, ${unreadCount} unread`}
                className="relative rounded-lg border border-slate-700/60 bg-slate-900/70 p-2 text-slate-300 hover:border-violet-400/50 hover:text-white"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-violet-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>

              <div className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-700/60 bg-slate-900/60 px-3 py-1.5">
                {user.photoUrl && (
                  <img
                    src={user.photoUrl}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 rounded-full object-cover border border-slate-600"
                  />
                )}
                <div className="text-right">
                  <p className="text-xs font-semibold text-white leading-tight">{user.name}</p>
                  <p className="text-[10px] uppercase tracking-wider text-blue-300">{user.role}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <Link to="/auth" className="btn-primary text-sm">
              Sign In
            </Link>
          )}

          <button
            type="button"
            className="lg:hidden rounded-lg border border-slate-700/60 p-2 text-slate-300 hover:bg-slate-800"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#080D20] px-4 py-3 lg:hidden">
          <nav className="grid grid-cols-2 gap-2" aria-label="Mobile Navigation">
            <NavLink to="/browse" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              <Search className="h-4 w-4" /> Browse Items
            </NavLink>
            {user && (
              <>
                <NavLink to="/dashboard" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <LayoutDashboard className="h-4 w-4" /> Dashboard
                </NavLink>
                <NavLink to="/report-lost" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <PlusCircle className="h-4 w-4" /> Report Lost
                </NavLink>
                <NavLink to="/report-found" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <Compass className="h-4 w-4" /> Report Found
                </NavLink>
                <NavLink to="/matches" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <Sparkles className="h-4 w-4" /> AI Matches
                </NavLink>
                <NavLink to="/verification" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <ShieldCheck className="h-4 w-4" /> Verification
                </NavLink>
                <NavLink to="/recovery" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <PackageCheck className="h-4 w-4" /> Recovery
                </NavLink>
                <NavLink to="/notifications" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <Bell className="h-4 w-4" /> Notifications ({unreadCount})
                </NavLink>
                <NavLink to="/analytics" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <BarChart3 className="h-4 w-4" /> Analytics
                </NavLink>
                {user.role === 'admin' && (
                  <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                    <ShieldAlert className="h-4 w-4 text-violet-400" /> Admin Panel
                  </NavLink>
                )}
              </>
            )}
          </nav>
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 py-2 text-sm font-medium text-rose-300"
            >
              <LogOut className="h-4 w-4" /> Sign Out ({user.name})
            </button>
          )}
        </div>
      )}
    </header>
  );
}
