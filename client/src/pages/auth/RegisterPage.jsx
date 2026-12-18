import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Scale } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Alert } from '../../components/common/Alert.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { slugifyOrgName } from '../../utils/formatters.js';

export function RegisterPage() {
  const { registerOrganization } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    organizationName: '',
    organizationSlug: '',
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleOrgNameChange = (value) => {
    setForm((prev) => ({
      ...prev,
      organizationName: value,
      organizationSlug: slugTouched ? prev.organizationSlug : slugifyOrgName(value)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (form.organizationName.trim().length < 2) {
      setError({ message: 'Organization name must be at least 2 characters.' });
      return;
    }
    if (form.name.trim().length < 2) {
      setError({ message: 'Full name must be at least 2 characters.' });
      return;
    }
    if (form.password.length < 8) {
      setError({ message: 'Password must be at least 8 characters.' });
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError({ message: 'Passwords do not match.' });
      return;
    }
    if (form.organizationSlug && !/^[a-z0-9-]+$/.test(form.organizationSlug)) {
      setError({ message: 'Organization slug may only contain lowercase letters, numbers, and hyphens.' });
      return;
    }

    setSubmitting(true);
    try {
      await registerOrganization({
        organizationName: form.organizationName.trim(),
        organizationSlug: form.organizationSlug.trim() || undefined,
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password
      });
      navigate('/app/dashboard', { replace: true });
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
            Create your organization
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Provision an isolated tenant and initial administrator account.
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
                Organization Name
              </label>
              <input
                type="text"
                required
                value={form.organizationName}
                onChange={(e) => handleOrgNameChange(e.target.value)}
                placeholder="Acme Financial Ops"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Organization Slug <span className="text-slate-400">(auto-generated or custom)</span>
              </label>
              <input
                type="text"
                value={form.organizationSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((prev) => ({ ...prev, organizationSlug: e.target.value.toLowerCase() }));
                }}
                placeholder="acme-financial-ops"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Administrator Full Name
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Jordan Patel"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Work Email
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="jordan@acmefinops.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                  placeholder="Min 8 characters"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.confirmPassword}
                  onChange={(e) => setForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  placeholder="Re-enter password"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
            >
              {submitting ? (
                <LoadingSpinner size="sm" label="Provisioning organization..." />
              ) : (
                <>
                  Create Organization & Admin
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-slate-600 dark:text-zinc-400">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
