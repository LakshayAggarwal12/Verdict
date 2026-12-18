import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function Alert({ variant = 'error', title, message, details = [], onDismiss, className = '' }) {
  if (!message && !title) return null;

  const styles = {
    error: {
      wrapper: 'border-rose-200 bg-rose-50/90 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200',
      icon: <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
    },
    success: {
      wrapper: 'border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200',
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
    },
    info: {
      wrapper: 'border-indigo-200 bg-indigo-50/90 text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200',
      icon: <Info className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
    }
  };

  const s = styles[variant] || styles.info;

  return (
    <div className={`flex items-start gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${s.wrapper} ${className}`}>
      {s.icon}
      <div className="flex-1 min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {message && <p className={title ? 'mt-0.5 text-xs opacity-90' : 'text-sm'}>{message}</p>}
        {Array.isArray(details) && details.length > 0 && (
          <ul className="mt-1.5 list-disc pl-4 text-xs space-y-0.5 opacity-90">
            {details.map((d, i) => (
              <li key={i}>
                {d.field ? <span className="font-mono font-medium">{d.field}: </span> : null}
                {d.issue || d.message || JSON.stringify(d)}
              </li>
            ))}
          </ul>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 opacity-60 hover:opacity-100 transition-opacity"
          aria-label="Dismiss alert"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
