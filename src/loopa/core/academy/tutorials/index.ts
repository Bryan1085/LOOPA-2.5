import type { TutorialDefinition, TutorialDifficulty } from '../types';
import { DONUT_TUTORIAL } from './donutTutorial';
import { BEGINNER_TUTORIALS } from './beginnerTutorials';
import { BASIC_TUTORIALS } from './basicTutorials';
import { ECOSYSTEM_TUTORIALS } from './ecosystemTutorials';

/**
 * Extensible registry of Academia LOOPA interactive tutorials.
 * To add new tutorials in the future, append a TutorialDefinition here
 * without touching the tutorial runner, spotlight overlay, or HUD.
 */
export const ACADEMY_TUTORIALS: TutorialDefinition[] = [
  DONUT_TUTORIAL,
  ...BEGINNER_TUTORIALS,
  ...BASIC_TUTORIALS,
  ...ECOSYSTEM_TUTORIALS,
].sort((a, b) => a.order - b.order);

export function getTutorialById(
  id: string | null | undefined,
): TutorialDefinition | null {
  if (!id) return null;
  return ACADEMY_TUTORIALS.find((t) => t.id === id) ?? null;
}

export function getTutorialsByDifficulty(
  difficulty: TutorialDifficulty | 'all',
): TutorialDefinition[] {
  if (difficulty === 'all') return ACADEMY_TUTORIALS;
  return ACADEMY_TUTORIALS.filter((t) => t.difficulty === difficulty);
}
