import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Scale } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Alert } from '../../components/common/Alert.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/app/dashboard';

  const [form, setForm] = useState({
    email: '',
    password: '',
    organizationSlug: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({
        email: form.email.trim(),
        password: form.password,
        organizationSlug: form.organizationSlug.trim() || undefined
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 dark:bg-zinc-950 px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-indigo-500">
              <Scale className="h-4 w-4" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              VERDICT
            </span>
          </Link>
          <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-zinc-100">
            Sign in to your workspace
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Access your organization&apos;s refund cases, policies, and audit trail.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs">
          <Alert
            variant="error"
            message={error?.message}
            details={error?.details}
            onDismiss={() => setError(null)}
            className="mb-4"
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Work Email
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="name@company.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Password
              </label>
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Organization Slug{' '}
                <span className="text-slate-400">(optional unless email is in multiple orgs)</span>
              </label>
              <input
                type="text"
                value={form.organizationSlug}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, organizationSlug: e.target.value.toLowerCase() }))
                }
                placeholder="northstar-commerce"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
            >
              {submitting ? (
                <LoadingSpinner size="sm" label="Signing in..." />
              ) : (
                <>
                  Sign in
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-slate-600 dark:text-zinc-400">
          Need a new organization workspace?{' '}
          <Link to="/register" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Create Organization
          </Link>
        </p>
      </div>
    </div>
  );
}
