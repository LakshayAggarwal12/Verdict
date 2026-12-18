import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ size = 'md', label }) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-7 w-7'
  };
  return (
    <div className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-zinc-400">
      <Loader2 className={`${sizes[size] || sizes.md} animate-spin text-indigo-600 dark:text-indigo-400`} />
      {label && <span>{label}</span>}
    </div>
  );
}

export function LoadingScreen({ label = 'Loading...' }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <LoadingSpinner size="lg" label={label} />
    </div>
  );
}
