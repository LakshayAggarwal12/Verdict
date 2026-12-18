import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  GitBranch,
  Lock,
  Moon,
  Scale,
  ShieldCheck,
  Sparkles,
  Sun
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-indigo-500">
              <Scale className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">VERDICT</span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-900 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {isAuthenticated ? (
              <Link
                to="/app/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-900 transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
                >
                  Create Organization
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs font-medium text-slate-600 dark:text-zinc-300">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Deterministic Policy Engine + Provenance-Tracked Evidence
            </div>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-5xl">
              Evidence-grounded refund decisions that resist persuasion and honor valid exceptions.
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-lg">
              VERDICT separates untrusted customer claims from authoritative transaction and exception
              registers. AI extracts structured claims; deterministic versioned policy rules decide
              whether to <span className="font-mono text-sm text-emerald-600 dark:text-emerald-400">approve</span>,{' '}
              <span className="font-mono text-sm text-rose-600 dark:text-rose-400">reject</span>,{' '}
              <span className="font-mono text-sm text-amber-600 dark:text-amber-400">request_info</span>, or{' '}
              <span className="font-mono text-sm text-indigo-600 dark:text-indigo-400">escalate</span>-with
              full auditability and zero live payment side effects.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
              >
                Register Your Organization
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Sign in to Workspace
              </Link>
            </div>
          </div>

          {/* Decision Precedence Strip */}
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                outcome: 'approve',
                title: 'Verified Eligibility',
                desc: 'Within policy window or covered by an approved, in-scope exception register entry.'
              },
              {
                outcome: 'reject',
                title: 'Confirmed Violation',
                desc: 'Outside window and a complete authoritative register check confirms no valid exception.'
              },
              {
                outcome: 'request_info',
                title: 'Missing or Unavailable',
                desc: 'Purchase timestamp missing or exception register unavailable/partial-never guessed.'
              },
              {
                outcome: 'escalate',
                title: 'Conflict or Ambiguity',
                desc: 'Authoritative records conflict, policy versions overlap, or hash integrity fails.'
              }
            ].map((item) => (
              <div
                key={item.outcome}
                className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-5"
              >
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {item.outcome}
                </span>
                <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            Built for financial operations precision
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            Every decision is backed by immutable snapshots, allow-listed policy rules, and tenant-scoped audit logs.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Sparkles,
              title: 'AI Claim Extraction, Zero Authority',
              body: 'Groq-powered structured claim extraction isolates requester assertions with exact quoted text and strict Zod validation. Prompt injections cannot override policy.'
            },
            {
              icon: GitBranch,
              title: 'Immutable Policy Versioning',
              body: 'Author structured rule DSLs with allow-listed facts and operators, effective timestamps, and immutable published snapshots.'
            },
            {
              icon: Database,
              title: 'Source Coverage Tracking',
              body: 'Distinguishes an empty successful exception-register query from an unavailable or partial query so missing data never causes false rejections.'
            },
            {
              icon: CheckCircle2,
              title: 'Human Escalation Queue',
              body: 'Conflicting records route to human reviewers with assignment, notes, and resolution tracking while preserving the original automated decision.'
            },
            {
              icon: FileText,
              title: 'Append-Only Audit Trail',
              body: 'PostgreSQL triggers enforce immutability on audit events, customer messages, and historical decisions across re-evaluations.'
            },
            {
              icon: Lock,
              title: 'Multi-Tenant RBAC Isolation',
              body: 'Organization-scoped JWT sessions and role permissions (admin, policy_manager, reviewer, analyst, viewer) enforced on every API call.'
            }
          ].map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-indigo-400">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                {title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                {body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 dark:border-zinc-800 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 dark:text-zinc-500 sm:flex-row sm:px-6">
          <span>VERDICT - Evidence-Grounded Policy Decision Engine</span>
          <span>All actions simulated • Zero external payment side effects</span>
        </div>
      </footer>
    </div>
  );
}
