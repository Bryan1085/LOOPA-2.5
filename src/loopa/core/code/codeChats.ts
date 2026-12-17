import type { SerializedEditableMesh, Vec3 } from '../mesh/EditableMesh';
import { PRIMITIVE_LABELS } from '../mesh/primitives';
import type {
  LocalGeometryDesign,
  LocalGeometryPart,
} from './localGeometryGenerator';

export interface CodeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  isError?: boolean;
  provider?: 'online' | 'local';
  modelLabel?: string;
}

export interface CodeChat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: CodeChatMessage[];
  design: LocalGeometryDesign | null;
  linkedObjectId: string | null;
}

const STORAGE_PREFIX = 'loopa_code_chats_v1:';
const MAX_CHATS = 12;
const MAX_MESSAGES_PER_CHAT = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isVec3(value: unknown): value is Vec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate))
  );
}

function isMesh(value: unknown): value is SerializedEditableMesh {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.vertices) &&
    Array.isArray(value.edges) &&
    Array.isArray(value.faces) &&
    value.vertices.every(
      (vertex) => isRecord(vertex) && typeof vertex.id === 'string' && isVec3(vertex.position),
    ) &&
    value.faces.every(
      (face) =>
        isRecord(face) &&
        typeof face.id === 'string' &&
        Array.isArray(face.vertexIds) &&
        face.vertexIds.every((id) => typeof id === 'string'),
    )
  );
}

function isPart(value: unknown): value is LocalGeometryPart {
  if (!isRecord(value)) return false;
  return (
    typeof value.shape === 'string' &&
    Object.prototype.hasOwnProperty.call(PRIMITIVE_LABELS, value.shape) &&
    isVec3(value.position) &&
    isVec3(value.scale) &&
    (value.rotation === undefined || isVec3(value.rotation)) &&
    (value.component === undefined || typeof value.component === 'string')
  );
}

function isDesign(value: unknown): value is LocalGeometryDesign {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.summary === 'string' &&
    typeof value.code === 'string' &&
    isMesh(value.mesh) &&
    Array.isArray(value.parts) &&
    value.parts.every(isPart) &&
    (value.language === undefined ||
      value.language === 'primitives' ||
      value.language === 'json' ||
      value.language === 'javascript') &&
    (value.proceduralCode === undefined || typeof value.proceduralCode === 'string') &&
    (value.previewParts === undefined || Array.isArray(value.previewParts))
  );
}

function isMessage(value: unknown): value is CodeChatMessage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    (value.role === 'user' || value.role === 'assistant') &&
    typeof value.text === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    (value.isError === undefined || typeof value.isError === 'boolean') &&
    (value.provider === undefined ||
      value.provider === 'online' ||
      value.provider === 'local') &&
    (value.modelLabel === undefined || typeof value.modelLabel === 'string')
  );
}

function isCodeChat(value: unknown): value is CodeChat {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    typeof value.updatedAt === 'number' &&
    Number.isFinite(value.updatedAt) &&
    Array.isArray(value.messages) &&
    value.messages.every(isMessage) &&
    (value.design === null || isDesign(value.design)) &&
    (value.linkedObjectId === null || typeof value.linkedObjectId === 'string')
  );
}

function storageKey(projectId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(projectId)}`;
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadCodeChats(projectId: string): CodeChat[] {
  const raw = window.localStorage.getItem(storageKey(projectId));
  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isCodeChat)) {
    throw new Error('La lista local de chats de LOOPA CODE tiene un formato inválido.');
  }
  return [...parsed]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CHATS);
}

export function saveCodeChat(projectId: string, chat: CodeChat): CodeChat[] {
  const existing = loadCodeChats(projectId);
  const next = [
    { ...chat, messages: chat.messages.slice(-MAX_MESSAGES_PER_CHAT) },
    ...existing.filter((item) => item.id !== chat.id),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CHATS);
  window.localStorage.setItem(storageKey(projectId), JSON.stringify(next));
  return next;
}

export function createCodeChat(projectId: string): CodeChat {
  const now = Date.now();
  const chat: CodeChat = {
    id: makeId(),
    title: 'Nueva conversación',
    createdAt: now,
    updatedAt: now,
    messages: [],
    design: null,
    linkedObjectId: null,
  };
  saveCodeChat(projectId, chat);
  return chat;
}

export function resetCodeChat(projectId: string, chat: CodeChat): CodeChat[] {
  const now = Date.now();
  return saveCodeChat(projectId, {
    ...chat,
    title: 'Nueva conversación',
    updatedAt: now,
    messages: [],
    design: null,
    linkedObjectId: null,
  });
}

export function deleteCodeChat(projectId: string, chatId: string): CodeChat[] {
  const next = loadCodeChats(projectId).filter((chat) => chat.id !== chatId);
  window.localStorage.setItem(storageKey(projectId), JSON.stringify(next));
  return next;
}
