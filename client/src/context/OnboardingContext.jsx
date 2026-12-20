import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { GUIDE_SECTIONS } from '../data/onboardingConfig.js';
import { caseService } from '../services/case.service.js';

const OnboardingContext = createContext(null);

const DEFAULT_PERSISTED = {
  tourStatus: 'unseen', // 'unseen' | 'completed' | 'skipped'
  guideProgress: {}, // { [sectionId]: 'viewed' | 'tested' | 'completed' }
  lastSectionId: null
};

const STATUS_RANK = {
  unseen: 0,
  viewed: 1,
  tested: 2,
  completed: 3
};

function readStorageState(key) {
  if (!key) return DEFAULT_PERSISTED;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_PERSISTED;
    const parsed = JSON.parse(raw);
    return {
      tourStatus: parsed?.tourStatus || 'unseen',
      guideProgress:
        parsed?.guideProgress && typeof parsed.guideProgress === 'object'
          ? parsed.guideProgress
          : {},
      lastSectionId: parsed?.lastSectionId || null
    };
  } catch {
    return DEFAULT_PERSISTED;
  }
}

export function OnboardingProvider({ children }) {
  const { session, isAuthenticated, can } = useAuth();

  const storageKey = useMemo(() => {
    if (!isAuthenticated || !session?.userId) return null;
    const orgPart = session.organizationId || 'org';
    return `verdict_onboarding_v1_${orgPart}_${session.userId}`;
  }, [isAuthenticated, session?.organizationId, session?.userId]);

  const [state, setState] = useState(DEFAULT_PERSISTED);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourIndex, setTourIndex] = useState(0);
  const [sampleCaseId, setSampleCaseId] = useState(null);

  // Sync user-scoped onboarding state on login / user switch / logout
  useEffect(() => {
    if (!storageKey) {
      setState(DEFAULT_PERSISTED);
      setWelcomeOpen(false);
      setTourActive(false);
      setTourIndex(0);
      setSampleCaseId(null);
      return;
    }

    const loaded = readStorageState(storageKey);
    setState(loaded);
    setTourActive(false);
    setTourIndex(0);
    setWelcomeOpen(loaded.tourStatus === 'unseen');
  }, [storageKey]);

  const persistState = useCallback(
    (updater) => {
      setState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (storageKey) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(next));
          } catch {
            // Ignore storage quota errors
          }
        }
        return next;
      });
    },
    [storageKey]
  );

  // Fetch one sample case ID lazily when tour starts/runs so case-detail steps can navigate cleanly if cases exist
  const refreshSampleCaseId = useCallback(async () => {
    if (!isAuthenticated) return null;
    try {
      const res = await caseService.list({ page: 1, pageSize: 1 });
      const firstId = res?.data?.[0]?.id || null;
      setSampleCaseId(firstId);
      return firstId;
    } catch {
      return null;
    }
  }, [isAuthenticated]);

  const startTour = useCallback(
    async (startAtIndex = 0) => {
      setWelcomeOpen(false);
      setTourIndex(startAtIndex);
      setTourActive(true);
      await refreshSampleCaseId();
    },
    [refreshSampleCaseId]
  );

  const dismissWelcome = useCallback(() => {
    setWelcomeOpen(false);
    persistState((prev) => ({
      ...prev,
      tourStatus: prev.tourStatus === 'completed' ? 'completed' : 'skipped'
    }));
  }, [persistState]);

  const skipTour = useCallback(() => {
    setTourActive(false);
    setWelcomeOpen(false);
    persistState((prev) => ({
      ...prev,
      tourStatus: prev.tourStatus === 'completed' ? 'completed' : 'skipped'
    }));
  }, [persistState]);

  const finishTour = useCallback(() => {
    setTourActive(false);
    setWelcomeOpen(false);
    persistState((prev) => ({
      ...prev,
      tourStatus: 'completed'
    }));
  }, [persistState]);

  const setGuideSectionStatus = useCallback(
    (sectionId, nextStatus, { promoteOnly = false } = {}) => {
      persistState((prev) => {
        const current = prev.guideProgress[sectionId] || 'unseen';
        if (promoteOnly && (STATUS_RANK[nextStatus] ?? 0) <= (STATUS_RANK[current] ?? 0)) {
          return prev.lastSectionId === sectionId ? prev : { ...prev, lastSectionId: sectionId };
        }
        const nextProgress = { ...prev.guideProgress };
        if (nextStatus === 'unseen') {
          delete nextProgress[sectionId];
        } else {
          nextProgress[sectionId] = nextStatus;
        }
        return {
          ...prev,
          guideProgress: nextProgress,
          lastSectionId: sectionId
        };
      });
    },
    [persistState]
  );

  const resetGuideProgress = useCallback(() => {
    persistState((prev) => ({
      ...prev,
      guideProgress: {},
      lastSectionId: null
    }));
  }, [persistState]);

  const guideStats = useMemo(() => {
    const total = GUIDE_SECTIONS.length;
    let viewed = 0;
    let tested = 0;
    let completed = 0;
    for (const section of GUIDE_SECTIONS) {
      const s = state.guideProgress[section.id] || 'unseen';
      if (s === 'viewed') viewed += 1;
      else if (s === 'tested') tested += 1;
      else if (s === 'completed') completed += 1;
    }
    const percentCompleted = total > 0 ? Math.round((completed / total) * 100) : 0;
    const nextIncomplete =
      GUIDE_SECTIONS.find((sec) => (state.guideProgress[sec.id] || 'unseen') !== 'completed') ||
      null;

    return {
      total,
      viewed,
      tested,
      completed,
      percentCompleted,
      nextIncomplete,
      role: session?.role,
      can
    };
  }, [state.guideProgress, session?.role, can]);

  return (
    <OnboardingContext.Provider
      value={{
        tourStatus: state.tourStatus,
        guideProgress: state.guideProgress,
        lastSectionId: state.lastSectionId,
        guideStats,
        welcomeOpen,
        tourActive,
        tourIndex,
        sampleCaseId,
        setTourIndex,
        startTour,
        dismissWelcome,
        skipTour,
        finishTour,
        setGuideSectionStatus,
        resetGuideProgress
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used inside OnboardingProvider');
  return ctx;
}
