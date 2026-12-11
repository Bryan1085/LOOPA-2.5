import type { AcademyActionEvent } from './types';

type AcademyListener = (event: AcademyActionEvent) => void;

const listeners = new Set<AcademyListener>();

export function emitAcademyAction(event: AcademyActionEvent): void {
  if (listeners.size === 0) return;
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (err) {
      console.warn('[Academia LOOPA] Error en listener de acción:', err);
    }
  }
}

export function subscribeAcademyActions(listener: AcademyListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
