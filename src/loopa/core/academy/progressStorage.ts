import type { AcademyProgressState, AcademyUserLevel } from './types';

const STORAGE_KEY = 'loopa.academy.progress.v1';

const DEFAULT_PROGRESS: AcademyProgressState = {
  completedTutorialIds: [],
  tutorialStepBookmarks: {},
  activeSession: null,
};

function sanitizeProgress(raw: unknown): AcademyProgressState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROGRESS };
  const record = raw as Record<string, unknown>;

  const completedTutorialIds = Array.isArray(record.completedTutorialIds)
    ? Array.from(
        new Set(
          record.completedTutorialIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      )
    : [];

  const tutorialStepBookmarks: Record<string, number> = {};
  if (record.tutorialStepBookmarks && typeof record.tutorialStepBookmarks === 'object') {
    for (const [k, v] of Object.entries(
      record.tutorialStepBookmarks as Record<string, unknown>,
    )) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        tutorialStepBookmarks[k] = Math.floor(v);
      }
    }
  }

  let activeSession: AcademyProgressState['activeSession'] = null;
  if (record.activeSession && typeof record.activeSession === 'object') {
    const sess = record.activeSession as Record<string, unknown>;
    if (
      typeof sess.tutorialId === 'string' &&
      sess.tutorialId.trim().length > 0 &&
      typeof sess.stepIndex === 'number' &&
      Number.isFinite(sess.stepIndex) &&
      sess.stepIndex >= 0
    ) {
      activeSession = {
        tutorialId: sess.tutorialId,
        stepIndex: Math.floor(sess.stepIndex),
        paused: Boolean(sess.paused),
        startedAt:
          typeof sess.startedAt === 'number' && Number.isFinite(sess.startedAt)
            ? sess.startedAt
            : Date.now(),
      };
    }
  }

  return {
    completedTutorialIds,
    tutorialStepBookmarks,
    activeSession,
  };
}

export function loadAcademyProgress(): AcademyProgressState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PROGRESS };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveAcademyProgress(state: AcademyProgressState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private mode restrictions silently
  }
}

export function markTutorialCompleted(
  current: AcademyProgressState,
  tutorialId: string,
): AcademyProgressState {
  const completedSet = new Set(current.completedTutorialIds);
  completedSet.add(tutorialId);
  const nextBookmarks = { ...current.tutorialStepBookmarks };
  delete nextBookmarks[tutorialId];

  const next: AcademyProgressState = {
    completedTutorialIds: Array.from(completedSet),
    tutorialStepBookmarks: nextBookmarks,
    activeSession:
      current.activeSession?.tutorialId === tutorialId
        ? null
        : current.activeSession,
  };
  saveAcademyProgress(next);
  return next;
}

export function saveTutorialBookmark(
  current: AcademyProgressState,
  tutorialId: string,
  stepIndex: number,
  paused = false,
): AcademyProgressState {
  const next: AcademyProgressState = {
    ...current,
    tutorialStepBookmarks: {
      ...current.tutorialStepBookmarks,
      [tutorialId]: Math.max(0, Math.floor(stepIndex)),
    },
    activeSession: {
      tutorialId,
      stepIndex: Math.max(0, Math.floor(stepIndex)),
      paused,
      startedAt:
        current.activeSession?.tutorialId === tutorialId
          ? current.activeSession.startedAt
          : Date.now(),
    },
  };
  saveAcademyProgress(next);
  return next;
}

export function clearActiveTutorialSession(
  current: AcademyProgressState,
  clearBookmarkForId?: string,
): AcademyProgressState {
  const nextBookmarks = { ...current.tutorialStepBookmarks };
  if (clearBookmarkForId) {
    delete nextBookmarks[clearBookmarkForId];
  }
  const next: AcademyProgressState = {
    ...current,
    tutorialStepBookmarks: nextBookmarks,
    activeSession: null,
  };
  saveAcademyProgress(next);
  return next;
}

export function computeAcademyUserLevel(
  completedCount: number,
  totalCount: number,
): AcademyUserLevel {
  const safeTotal = Math.max(1, totalCount);
  const safeCompleted = Math.max(0, Math.min(safeTotal, completedCount));
  const progressPercent = Math.round((safeCompleted / safeTotal) * 100);

  if (safeCompleted >= 9) {
    return {
      id: 'modelador',
      label: 'Modelador LOOPA',
      description: 'Dominas formas base, edición topológica, modificadores y materiales.',
      completedCount: safeCompleted,
      totalCount: safeTotal,
      progressPercent,
    };
  }
  if (safeCompleted >= 5) {
    return {
      id: 'constructor',
      label: 'Constructor 3D',
      description: 'Ya combinas múltiples piezas, cortes de bucle y acabados PBR.',
      completedCount: safeCompleted,
      totalCount: safeTotal,
      progressPercent,
    };
  }
  if (safeCompleted >= 2) {
    return {
      id: 'principiante',
      label: 'Aprendiz Activo',
      description: 'Vas tomando soltura con primitivas, sombreado y modificadores.',
      completedCount: safeCompleted,
      totalCount: safeTotal,
      progressPercent,
    };
  }
  return {
    id: 'explorador',
    label: 'Explorador Inicial',
    description: 'Da tus primeros pasos guiados tocando herramientas reales en 3D.',
    completedCount: safeCompleted,
    totalCount: safeTotal,
    progressPercent,
  };
}
