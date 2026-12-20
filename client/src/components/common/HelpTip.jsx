import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

/**
 * Lightweight, theme-matched contextual help tooltip/popover button.
 * Supports hover, click toggle, keyboard focus, and Escape dismissal.
 */
export function HelpTip({ label, text, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const alignClass = align === 'right' ? 'right-0' : 'left-0';

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={label || 'More information'}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-zinc-500 dark:hover:text-indigo-400 transition-colors"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`absolute top-full z-40 mt-1.5 w-64 rounded-lg border border-slate-200 bg-white p-2.5 text-left text-[11px] font-normal leading-relaxed text-slate-600 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 ${alignClass}`}
        >
          {label && (
            <p className="mb-1 font-semibold text-slate-900 dark:text-zinc-100">{label}</p>
          )}
          <p>{text}</p>
        </div>
      )}
    </span>
  );
}
