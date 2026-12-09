import { AlertCircle, KeyRound, Mail, Shield, Sparkles, User } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getMissingFirebaseEnvVars } from '../services/firebase.js';

export function AuthPage() {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    isFirebaseClientConfigured,
    integrationStatus,
  } = useAuth();

  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    campusId: '',
    department: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const isFirebaseAdminLive = integrationStatus?.firebaseAuth === 'firebase-admin-live';
  const missingFirebaseEnv = getMissingFirebaseEnvVars();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail({ email: form.email, password: form.password });
      } else {
        await registerWithEmail(form);
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    if (!isFirebaseClientConfigured) {
      setError(
        `Google Sign-In requires Firebase Web configuration in client/.env (missing: ${
          missingFirebaseEnv.join(', ') || 'VITE_FIREBASE_*'
        }).`
      );
      return;
    }
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err?.code === 'POPUP_CANCELLED') {
        setError('Google sign-in was cancelled. You can try again whenever ready.');
      } else {
        setError(err.message || 'Google sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const fillDemo = (role) => {
    setMode('login');
    if (role === 'admin') {
      setForm((p) => ({ ...p, email: 'admin@findit-ai.campus.edu', password: 'Admin@2026' }));
    } else {
      setForm((p) => ({ ...p, email: 'alex.student@campus.edu', password: 'Student@2026' }));
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="glass-card rounded-3xl p-7">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600">
            <Shield className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {mode === 'login' ? 'Welcome Back to FindIt AI' : 'Create Account'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {isFirebaseAdminLive
              ? 'Secured by Firebase Authentication & Google Sign-In'
              : 'Development Auth Mode (Local JWT — configure Firebase Admin keys for live Firebase verification)'}
          </p>
        </div>

        {/* Always render Google Sign-In prominently above email/password on both login & register views */}
        <div className="mt-6">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={submitting || googleLoading}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-600/70 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
          </button>

          {!isFirebaseClientConfigured && (
            <p className="mt-2 text-center text-[11px] text-amber-300/90">
              Missing Vite Firebase config: {missingFirebaseEnv.join(', ')}
            </p>
          )}

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-800" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              or use email &amp; password
            </span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-slate-900/80 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-300">
                  Full Name
                </label>
                <div className="relative mt-1">
                  <User className="absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Alex Rivera"
                    className="input-surface pl-9"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-campusId" className="block text-xs font-semibold text-slate-300">
                    Campus ID <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <input
                    id="auth-campusId"
                    type="text"
                    value={form.campusId}
                    onChange={(e) => setForm({ ...form, campusId: e.target.value })}
                    placeholder="Optional"
                    className="input-surface mt-1 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="auth-dept" className="block text-xs font-semibold text-slate-300">
                    Department <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <input
                    id="auth-dept"
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Optional"
                    className="input-surface mt-1 text-xs"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-300">
              Email Address
            </label>
            <div className="relative mt-1">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="input-surface pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-300">
              Password
            </label>
            <div className="relative mt-1">
              <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden="true" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className="input-surface pl-9"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="btn-primary w-full py-2.5 text-sm"
          >
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>
        </form>

        {!isFirebaseAdminLive && (
          <div className="mt-6 rounded-2xl border border-slate-700/60 bg-slate-950/60 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Quick Demo Credentials (Dev Mode)
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('user')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-left text-xs hover:border-blue-400"
              >
                <span className="block font-semibold text-white">Demo Student</span>
                <span className="block truncate text-[10px] text-slate-400">alex.student@campus.edu</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-left text-xs hover:border-violet-400"
              >
                <span className="block font-semibold text-violet-300">Campus Admin</span>
                <span className="block truncate text-[10px] text-slate-400">admin@findit-ai.campus.edu</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
