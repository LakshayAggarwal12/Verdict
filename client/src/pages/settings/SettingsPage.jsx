import { useEffect, useState } from 'react';
import { Activity, Moon, RefreshCw, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { API_BASE_URL } from '../../services/api.js';
import { analyticsService } from '../../services/analytics.service.js';
import { Alert } from '../../components/common/Alert.jsx';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [status, setStatus] = useState({ health: null, ready: null, loading: true, error: null });

  const checkConnectivity = async () => {
    setStatus({ health: null, ready: null, loading: true, error: null });
    try {
      const [health, ready] = await Promise.all([
        analyticsService.getHealth(),
        analyticsService.getReady()
      ]);
      setStatus({ health, ready, loading: false, error: null });
    } catch (err) {
      setStatus({ health: null, ready: null, loading: false, error: err });
    }
  };

  useEffect(() => {
    checkConnectivity();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
          Workspace Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
          Appearance preferences and live backend API health diagnostics.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Interface Theme
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${theme === 'light'
                  ? 'border-indigo-500 bg-indigo-50/70 text-indigo-700'
                  : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300'
                }`}
            >
              <Sun className="h-4 w-4" />
              Light Theme
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${theme === 'dark'
                  ? 'border-indigo-500 bg-indigo-950/50 text-indigo-300'
                  : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300'
                }`}
            >
              <Moon className="h-4 w-4" />
              Dark Theme
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                API & Database Diagnostics
              </h2>
            </div>
            <button
              type="button"
              onClick={checkConnectivity}
              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-zinc-700 px-2.5 py-1 text-xs"
            >
              <RefreshCw className="h-3 w-3" />
              Re-check
            </button>
          </div>

          <Alert variant="error" message={status.error?.message} />

          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">API Base URL</dt>
              <dd className="font-mono text-[11px]">{API_BASE_URL}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Liveness (/health)</dt>
              <dd className="font-mono">{status.health?.status || (status.loading ? 'Checking...' : 'Unavailable')}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Engine Version</dt>
              <dd className="font-mono">{status.health?.engineVersion || '-'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">PostgreSQL Readiness (/ready)</dt>
              <dd className="font-mono">{status.ready?.database || (status.loading ? 'Checking...' : 'Unavailable')}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
