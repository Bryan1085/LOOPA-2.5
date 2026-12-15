import type { CustomNodePackage } from '../nodes/customNodeTypes';

export interface CodeMemoryEntry {
  id: string;
  prompt: string;
  summary: string;
  nodeName: string;
  code: string;
  acceptedAt: number;
}

export interface CodeMemoryExample {
  name: string;
  summary: string;
  code: string;
}

export interface CodeMemoryDesign {
  id: string;
  name: string;
  code: string;
}

const STORAGE_PREFIX = 'loopa_code_memory_v1:';
const MAX_MEMORY_ENTRIES = 12;

function isCodeMemoryEntry(value: unknown): value is CodeMemoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.prompt === 'string' &&
    typeof entry.summary === 'string' &&
    typeof entry.nodeName === 'string' &&
    typeof entry.code === 'string' &&
    typeof entry.acceptedAt === 'number' &&
    Number.isFinite(entry.acceptedAt)
  );
}

function storageKey(projectId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(projectId)}`;
}

export function loadCodeMemory(projectId: string): CodeMemoryEntry[] {
  const raw = window.localStorage.getItem(storageKey(projectId));
  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isCodeMemoryEntry)) {
    throw new Error('La memoria local de LOOPA CODE tiene un formato inválido.');
  }
  return parsed.slice(0, MAX_MEMORY_ENTRIES);
}

export function rememberAcceptedNode(
  projectId: string,
  pkg: CustomNodePackage,
  prompt: string,
  summary: string,
): CodeMemoryEntry[] {
  return rememberAcceptedDesign(projectId, pkg, prompt, summary);
}

export function rememberAcceptedDesign(
  projectId: string,
  design: CodeMemoryDesign,
  prompt: string,
  summary: string,
): CodeMemoryEntry[] {
  const acceptedAt = Date.now();
  const entry: CodeMemoryEntry = {
    id: `${acceptedAt}-${design.id}`,
    prompt: prompt.slice(0, 4000),
    summary: summary.slice(0, 1000),
    nodeName: design.name.slice(0, 120),
    code: design.code.slice(0, 12000),
    acceptedAt,
  };
  const next = [
    entry,
    ...loadCodeMemory(projectId).filter((item) => item.id !== entry.id),
  ].slice(0, MAX_MEMORY_ENTRIES);
  window.localStorage.setItem(storageKey(projectId), JSON.stringify(next));
  return next;
}

export function clearCodeMemory(projectId: string): void {
  window.localStorage.removeItem(storageKey(projectId));
}

export function toCodeMemoryExamples(
  entries: CodeMemoryEntry[],
): CodeMemoryExample[] {
  return entries.slice(0, 4).map(({ nodeName, summary, code }) => ({
    name: nodeName,
    summary,
    code,
  }));
}
