import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  FlaskConical,
  Lock,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useOnboarding } from '../../context/OnboardingContext.jsx';
import { GUIDE_CATEGORIES, GUIDE_SECTIONS } from '../../data/onboardingConfig.js';
import { Badge } from '../../components/common/Badge.jsx';

const STATUS_BADGE = {
  unseen: {
    label: 'Not Started',
    className:
      'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700'
  },
  viewed: {
    label: 'Viewed',
    className:
      'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30'
  },
  tested: {
    label: 'Tested',
    className:
      'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30'
  },
  completed: {
    label: 'Completed',
    className:
      'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30'
  }
};

export function ProductGuidePage() {
  const navigate = useNavigate();
  const { session, can } = useAuth();
  const {
    guideProgress,
    lastSectionId,
    guideStats,
    startTour,
    setGuideSectionStatus,
    resetGuideProgress
  } = useOnboarding();

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const filteredSections = useMemo(() => {
    return GUIDE_SECTIONS.filter((sec) => {
      const currentStatus = guideProgress[sec.id] || 'unseen';
      if (selectedCategory !== 'All' && sec.category !== selectedCategory) return false;
      if (statusFilter === 'incomplete' && currentStatus === 'completed') return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'incomplete' &&
        currentStatus !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [guideProgress, selectedCategory, statusFilter]);

  const scrollToSection = (sectionId) => {
    setGuideSectionStatus(sectionId, 'viewed', { promoteOnly: true });
    const node = document.getElementById(`guide-section-${sectionId}`);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenFeature = (section) => {
    // Opening a feature page from the guide records "Viewed" only-never "Tested".
    setGuideSectionStatus(section.id, 'viewed', { promoteOnly: true });
    navigate(section.route);
  };

  const handleResume = () => {
    const target =
      (lastSectionId &&
        GUIDE_SECTIONS.find(
          (s) => s.id === lastSectionId && (guideProgress[s.id] || 'unseen') !== 'completed'
        )) ||
      guideStats.nextIncomplete ||
      GUIDE_SECTIONS[0];
    if (!target) return;
    setSelectedCategory('All');
    setStatusFilter('all');
    window.setTimeout(() => scrollToSection(target.id), 40);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-indigo-500" />
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              Product Guide
            </h1>
          </div>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Examiner-friendly explorer and hands-on testing walkthrough for every VERDICT workflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startTour(0)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            <Compass className="h-3.5 w-3.5 text-indigo-500" />
            Take a Product Tour
          </button>
          {guideStats.nextIncomplete && (
            <button
              type="button"
              onClick={handleResume}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
            >
              Resume Section {guideStats.nextIncomplete.number}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Testing Progress Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Guided Testing Progress • Role: <span className="font-mono">{session?.role}</span>
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-zinc-100">
              {guideStats.completed} of {guideStats.total} sections completed (
              {guideStats.percentCompleted}%)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge className={STATUS_BADGE.viewed.className}>
              <Eye className="h-3 w-3" />
              {guideStats.viewed} Viewed
            </Badge>
            <Badge className={STATUS_BADGE.tested.className}>
              <FlaskConical className="h-3 w-3" />
              {guideStats.tested} Tested
            </Badge>
            <Badge className={STATUS_BADGE.completed.className}>
              <CheckCircle2 className="h-3 w-3" />
              {guideStats.completed} Completed
            </Badge>

            {confirmReset ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 dark:border-rose-900/60 dark:bg-rose-950/40">
                <span className="text-[11px] text-rose-700 dark:text-rose-300">Reset all?</span>
                <button
                  type="button"
                  onClick={() => {
                    resetGuideProgress();
                    setConfirmReset(false);
                  }}
                  className="font-semibold text-rose-700 underline dark:text-rose-300"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-slate-500 hover:text-slate-800 dark:text-zinc-400"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Progress
              </button>
            )}
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all duration-200"
            style={{ width: `${guideStats.percentCompleted}%` }}
          />
        </div>

        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
          Progress is saved for <span className="font-medium">{session?.email}</span> in{' '}
          <span className="font-mono">{session?.organizationSlug}</span>. Opening a workspace page
          marks a section as <strong>Viewed</strong>; mark <strong>Tested</strong> or{' '}
          <strong>Completed</strong> once you verify its expected behavior.
        </p>
      </section>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Category:
          </span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter guide by category"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="All">All Categories ({GUIDE_SECTIONS.length})</option>
            {GUIDE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: 'all', label: 'All' },
            { id: 'incomplete', label: 'Incomplete' },
            { id: 'viewed', label: 'Viewed' },
            { id: 'tested', label: 'Tested' },
            { id: 'completed', label: 'Completed' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${statusFilter === opt.id
                  ? 'bg-slate-900 text-white dark:bg-indigo-500'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Layout: Category Index + Guide Cards */}
      <div className="grid gap-6 lg:grid-cols-4">
        {/* Sticky Section Index */}
        <aside className="lg:col-span-1">
          <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Guide Sections
            </p>
            <nav className="mt-3 space-y-1" aria-label="Product guide sections">
              {GUIDE_SECTIONS.map((sec) => {
                const st = guideProgress[sec.id] || 'unseen';
                const isLast = lastSectionId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setStatusFilter('all');
                      window.setTimeout(() => scrollToSection(sec.id), 30);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${isLast
                        ? 'bg-slate-100 font-medium text-slate-900 dark:bg-zinc-800 dark:text-zinc-100'
                        : 'text-slate-600 hover:bg-slate-50 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
                      }`}
                  >
                    <span className="truncate">
                      <span className="mr-1.5 font-mono text-[11px] text-slate-400">
                        {sec.number}
                      </span>
                      {sec.category}
                    </span>
                    {st === 'completed' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    ) : st === 'tested' ? (
                      <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    ) : st === 'viewed' ? (
                      <Eye className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Detailed Section Cards */}
        <div className="lg:col-span-3 space-y-5">
          {filteredSections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-xs text-slate-500 dark:border-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-400">
              No guide sections match the selected filters.
            </div>
          ) : (
            filteredSections.map((sec) => {
              const status = guideProgress[sec.id] || 'unseen';
              const badgeMeta = STATUS_BADGE[status];
              const hasFullActionAccess = !sec.requiredCapability || can(sec.requiredCapability);

              return (
                <article
                  key={sec.id}
                  id={`guide-section-${sec.id}`}
                  onMouseEnter={() => {
                    if (status === 'unseen') {
                      setGuideSectionStatus(sec.id, 'viewed', { promoteOnly: true });
                    }
                  }}
                  className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/60 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          {sec.number} • {sec.category}
                        </span>
                        <Badge className={badgeMeta.className}>{badgeMeta.label}</Badge>
                        {!hasFullActionAccess && (
                          <Badge className="bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-zinc-800 dark:text-zinc-300">
                            <Lock className="h-3 w-3" />
                            Inspect-Only for {session?.role}
                          </Badge>
                        )}
                      </div>
                      <h2 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-zinc-100">
                        {sec.featureName}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                        {sec.description}
                      </p>
                    </div>
                  </div>

                  {!hasFullActionAccess && sec.readOnlyNote && (
                    <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                      {sec.readOnlyNote}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                        Purpose & Significance
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                        {sec.purpose}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/50">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                        How It Works
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                        {sec.howItWorks}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200/80 p-4 dark:border-zinc-800 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      How to Test It
                    </h3>
                    <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                      {sec.howToTest.map((stepText) => (
                        <li key={stepText}>{stepText}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <span className="font-semibold">Expected Result: </span>
                    {sec.expectedResult}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => handleOpenFeature(sec)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
                    >
                      {sec.ctaLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setGuideSectionStatus(
                            sec.id,
                            status === 'tested' ? 'viewed' : 'tested'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition-colors ${status === 'tested'
                            ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                          }`}
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        {status === 'tested' ? 'Marked Tested' : 'Mark as Tested'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setGuideSectionStatus(
                            sec.id,
                            status === 'completed' ? 'tested' : 'completed'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition-colors ${status === 'completed'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                          }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {status === 'completed' ? 'Completed' : 'Mark Completed'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}

          <div className="flex justify-end text-xs">
            <Link
              to="/app/dashboard"
              className="text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              Return to Operations Overview →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
