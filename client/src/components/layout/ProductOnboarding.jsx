import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Compass, Scale, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useOnboarding } from '../../context/OnboardingContext.jsx';
import { buildRoleAwareTourSteps } from '../../data/onboardingConfig.js';

function findFirstVisibleElement(selectors = []) {
  for (const selector of selectors) {
    const candidates = document.querySelectorAll(selector);
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== 'hidden' &&
        style.display !== 'none'
      ) {
        return el;
      }
    }
  }
  return null;
}

export function ProductOnboarding() {
  const { session, can } = useAuth();
  const {
    welcomeOpen,
    tourActive,
    tourIndex,
    sampleCaseId,
    setTourIndex,
    startTour,
    dismissWelcome,
    skipTour,
    finishTour
  } = useOnboarding();

  const navigate = useNavigate();
  const location = useLocation();
  const cardRef = useRef(null);

  const steps = useMemo(
    () => buildRoleAwareTourSteps({ can, session, sampleCaseId }),
    [can, session, sampleCaseId]
  );

  const step = tourActive ? steps[tourIndex] || null : null;

  const [targetRect, setTargetRect] = useState(null);
  const [cardStyle, setCardStyle] = useState({});

  // Keyboard shortcuts for Welcome & Tour
  useEffect(() => {
    if (!welcomeOpen && !tourActive) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (tourActive) {
          skipTour();
        } else if (welcomeOpen) {
          dismissWelcome();
        }
      } else if (tourActive && e.key === 'ArrowRight') {
        if (tourIndex < steps.length - 1) setTourIndex((i) => i + 1);
      } else if (tourActive && e.key === 'ArrowLeft') {
        if (tourIndex > 0) setTourIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [welcomeOpen, tourActive, tourIndex, steps.length, setTourIndex, skipTour, dismissWelcome]);

  const measureTarget = useCallback(() => {
    if (!step) {
      setTargetRect(null);
      return null;
    }
    const el = findFirstVisibleElement(step.targets);
    if (!el) {
      setTargetRect(null);
      return null;
    }
    const rect = el.getBoundingClientRect();
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height
    });
    return el;
  }, [step]);

  useEffect(() => {
    if (!tourActive || !step) {
      setTargetRect(null);
      window.dispatchEvent(new Event('verdict:tour-close-nav'));
      return undefined;
    }

    if (window.innerWidth < 1024) {
      window.dispatchEvent(
        new Event(step.mobileNav ? 'verdict:tour-open-nav' : 'verdict:tour-close-nav')
      );
    }

    if (location.pathname !== step.route) {
      navigate(step.route);
    }

    let cancelled = false;
    let attempts = 0;
    let retryId = null;

    const locateAndScroll = () => {
      if (cancelled) return;
      const el = findFirstVisibleElement(step.targets);
      if (!el && attempts < 18) {
        attempts += 1;
        retryId = window.setTimeout(locateAndScroll, 90);
        return;
      }
      if (el) {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        window.setTimeout(() => {
          if (!cancelled) measureTarget();
        }, 160);
      } else {
        setTargetRect(null);
      }
    };

    const initialTimer = window.setTimeout(locateAndScroll, 70);

    let rafId = null;
    const scheduleMeasure = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!cancelled) measureTarget();
      });
    };

    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      if (retryId) window.clearTimeout(retryId);
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [tourActive, step, location.pathname, navigate, measureTarget]);

  useLayoutEffect(() => {
    if (!tourActive || !step) return;

    const computePlacement = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 12;

      if (vw < 640 || !targetRect) {
        setCardStyle({
          left: '50%',
          bottom: vw < 640 ? `${margin}px` : 'auto',
          top: vw < 640 ? 'auto' : '50%',
          transform: vw < 640 ? 'translateX(-50%)' : 'translate(-50%, -50%)',
          width: `min(380px, calc(100vw - ${margin * 2}px))`
        });
        return;
      }

      const cardWidth = Math.min(390, vw - margin * 2);
      const measuredHeight = cardRef.current?.offsetHeight || 260;
      const pad = 12;

      const spaceBelow = vh - (targetRect.top + targetRect.height + pad);
      const spaceAbove = targetRect.top - pad;
      const spaceRight = vw - (targetRect.left + targetRect.width + pad);

      let top;
      let left;

      if (spaceBelow >= measuredHeight + margin) {
        top = targetRect.top + targetRect.height + pad;
        left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
      } else if (spaceAbove >= measuredHeight + margin) {
        top = targetRect.top - measuredHeight - pad;
        left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
      } else if (spaceRight >= cardWidth + margin) {
        left = targetRect.left + targetRect.width + pad;
        top = targetRect.top + targetRect.height / 2 - measuredHeight / 2;
      } else {
        top = Math.max(margin, vh - measuredHeight - margin);
        left = vw - cardWidth - margin;
      }

      const clampedLeft = Math.min(Math.max(margin, left), vw - cardWidth - margin);
      const clampedTop = Math.min(Math.max(margin, top), vh - measuredHeight - margin);

      setCardStyle({
        top: `${Math.round(clampedTop)}px`,
        left: `${Math.round(clampedLeft)}px`,
        width: `${cardWidth}px`
      });
    };

    computePlacement();
    window.addEventListener('resize', computePlacement);
    return () => window.removeEventListener('resize', computePlacement);
  }, [tourActive, step, targetRect, tourIndex]);

  const handleCloseTour = () => {
    window.dispatchEvent(new Event('verdict:tour-close-nav'));
    skipTour();
  };

  const handleFinishTour = () => {
    window.dispatchEvent(new Event('verdict:tour-close-nav'));
    finishTour();
  };

  if (!welcomeOpen && !step) return null;

  return (
    <>
      {/* First-Login Welcome Dialog */}
      {welcomeOpen && !tourActive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
            onClick={dismissWelcome}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="verdict-welcome-title"
            className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="Close welcome dialog"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-indigo-500">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Interactive Onboarding
                </p>
                <h2
                  id="verdict-welcome-title"
                  className="text-lg font-semibold tracking-tight text-slate-900 dark:text-zinc-100"
                >
                  Welcome to VERDICT
                </h2>
              </div>
            </div>

            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-zinc-200">
              Your workspace for evidence-grounded refund decisions.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              Take a short guided tour tailored to your{' '}
              <span className="font-mono font-medium text-slate-900 dark:text-zinc-200">
                {session?.role || 'workspace'}
              </span>{' '}
              role to walk through policy versioning, transaction & exception registers, AI claim
              extraction, deterministic four-outcome evaluation, human reviews, and audit trails.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-[11px] text-slate-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <div>
                <p className="font-semibold text-slate-900 dark:text-zinc-100">1. Claims</p>
                <p className="mt-0.5">Extracted safely</p>
              </div>
              <div className="border-x border-slate-200 dark:border-zinc-800 px-1">
                <p className="font-semibold text-slate-900 dark:text-zinc-100">2. Evidence</p>
                <p className="mt-0.5">Verified records</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-zinc-100">3. Outcome</p>
                <p className="mt-0.5">Deterministic DSL</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={dismissWelcome}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
              >
                Explore on My Own
              </button>
              <button
                type="button"
                onClick={() => startTour(0)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
              >
                <Compass className="h-3.5 w-3.5" />
                Start Guided Tour
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              You can replay this tour anytime using “Take a Product Tour” in the Help menu.
            </p>
          </div>
        </div>
      )}

      {/* Spotlight Guided Tour */}
      {step && (
        <div className="fixed inset-0 z-50 pointer-events-none" aria-live="polite">
          {targetRect ? (
            <div
              className="fixed rounded-xl ring-2 ring-indigo-500 transition-all duration-200 ease-out pointer-events-none"
              style={{
                top: Math.max(0, targetRect.top - 6),
                left: Math.max(0, targetRect.left - 6),
                width: targetRect.width + 12,
                height: targetRect.height + 12,
                boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.56)'
              }}
            />
          ) : (
            <div className="fixed inset-0 bg-slate-950/55 transition-opacity" />
          )}

          <div className="fixed inset-0 pointer-events-auto bg-transparent" aria-hidden="true" />

          <section
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="verdict-tour-step-title"
            style={cardStyle}
            className="fixed z-20 pointer-events-auto rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900 transition-all duration-150"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-500/30">
                  Step {tourIndex + 1} of {steps.length}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {step.stepLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCloseTour}
                aria-label="Close tour"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2.5 flex gap-1" aria-hidden="true">
              {steps.map((item, idx) => (
                <span
                  key={item.id}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    idx <= tourIndex
                      ? 'bg-indigo-500 dark:bg-indigo-400'
                      : 'bg-slate-200 dark:bg-zinc-800'
                  }`}
                />
              ))}
            </div>

            <h3
              id="verdict-tour-step-title"
              className="mt-3 text-sm font-semibold text-slate-900 dark:text-zinc-100"
            >
              {step.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              {step.description}
            </p>

            {step.roleNote && (
              <p className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-600 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-400">
                {step.roleNote}
              </p>
            )}

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-zinc-800">
              <button
                type="button"
                onClick={handleCloseTour}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors"
              >
                Skip Tour
              </button>

              <div className="flex items-center gap-2">
                {tourIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setTourIndex((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                )}

                {tourIndex === steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={handleFinishTour}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 transition-colors"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Finish
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTourIndex((i) => Math.min(steps.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
                  >
                    Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
