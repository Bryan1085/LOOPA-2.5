import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  EditableMesh,
  type SerializedEditableMesh,
  type Vec3,
} from '../mesh/EditableMesh';
import { PRIMITIVE_LABELS, type PrimitiveType } from '../mesh/primitives';
import {
  createLocalGeometryDesignFromParts,
  createProceduralGeometryDesign,
  type LocalGeometryDesign,
  type LocalGeometryPart,
} from '../code/localGeometryGenerator';
import { evaluateLoopaCode } from '../code/codeSandbox';
import { serializeLoopaCodeModel } from '../code/codeTransfer';
import {
  getFirebaseAuth,
  getFirestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebaseApp';
import {
  buildProceduralScriptFromProfile,
  extractGeometryProfileFromMesh,
  extractGeometryProfileFromPositions,
  type LearnedGeometryProfile,
} from './meshLearningProfile';

export const LEARNED_MODELS_COLLECTION = 'learnedModels';
export const MAX_MODEL_NAME_LENGTH = 120;
export const MAX_MODEL_PROMPT_LENGTH = 4000;
export const MAX_MODEL_SUMMARY_LENGTH = 1000;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 32;
export const MAX_PARTS = 25;
export const MAX_COMPONENT_LENGTH = 64;
export const MAX_MESH_POSITIONS = 24000;
export const MAX_MESH_FACE_SIZES = 8000;
export const MAX_MESH_FACE_INDICES = 32000;
export const MAX_PROCEDURAL_CODE_LENGTH = 16000;

export type LearnedProceduralLanguage = 'primitives' | 'json' | 'javascript';

export type LearnedModelCategory =
  | 'architecture'
  | 'character'
  | 'furniture'
  | 'vehicle'
  | 'prop'
  | 'nature'
  | 'mechanical'
  | 'abstract'
  | 'other';

export type LearnedModelSourceType = 'loopa_code' | 'scene_object' | 'imported';
export type LearnedModelVisibility = 'private' | 'public';

export const MODEL_CATEGORY_LABELS: Record<LearnedModelCategory, string> = {
  architecture: 'Arquitectura',
  character: 'Personaje',
  furniture: 'Mueble',
  vehicle: 'Vehículo',
  prop: 'Objeto / Prop',
  nature: 'Naturaleza',
  mechanical: 'Mecánico',
  abstract: 'Abstracto',
  other: 'Otro',
};

export interface LearnedModelPart {
  shape: PrimitiveType;
  component: string;
  position: Vec3;
  scale: Vec3;
  rotation: Vec3;
}

export interface CompactFirestoreMesh {
  positions: number[];
  faceSizes: number[];
  faceIndices: number[];
}

export interface LearnedModelStats {
  vertexCount: number;
  edgeCount: number;
  faceCount: number;
  boundsSize: Vec3;
}

export interface LearnedModelRecord {
  id: string;
  ownerUid: string;
  authorName: string;
  name: string;
  prompt: string;
  summary: string;
  category: LearnedModelCategory;
  tags: string[];
  sourceType: LearnedModelSourceType;
  visibility: LearnedModelVisibility;
  parts: LearnedModelPart[];
  proceduralLanguage?: LearnedProceduralLanguage;
  proceduralCode?: string;
  meshData?: CompactFirestoreMesh;
  stats: LearnedModelStats;
  learnedUsageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LearnedModelPromptExample {
  id?: string;
  name: string;
  category: LearnedModelCategory;
  prompt: string;
  summary: string;
  tags: string[];
  boundsSize: Vec3;
  proceduralLanguage?: LearnedProceduralLanguage;
  proceduralCode?: string;
  geometryProfile?: LearnedGeometryProfile;
  parts: LearnedModelPart[];
}

export interface UploadLearnedModelInput {
  name: string;
  prompt: string;
  summary: string;
  category: LearnedModelCategory;
  tags: string[];
  sourceType: LearnedModelSourceType;
  visibility: LearnedModelVisibility;
  parts?: LocalGeometryPart[];
  proceduralLanguage?: LearnedProceduralLanguage;
  proceduralCode?: string;
  mesh: SerializedEditableMesh;
}

function round4(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
}

function roundVec3(vec: Vec3): Vec3 {
  return [round4(vec[0]), round4(vec[1]), round4(vec[2])];
}

export function serializeMeshForFirestore(mesh: SerializedEditableMesh): {
  meshData?: CompactFirestoreMesh;
  stats: LearnedModelStats;
  omittedDenseMesh: boolean;
} {
  const vertexIndexMap = new Map<string, number>();
  const positions: number[] = [];

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  mesh.vertices.forEach((vertex, index) => {
    vertexIndexMap.set(vertex.id, index);
    const x = round4(vertex.position[0]);
    const y = round4(vertex.position[1]);
    const z = round4(vertex.position[2]);
    positions.push(x, y, z);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  });

  const boundsSize: Vec3 =
    mesh.vertices.length > 0
      ? [
          round4(Math.max(0.01, maxX - minX)),
          round4(Math.max(0.01, maxY - minY)),
          round4(Math.max(0.01, maxZ - minZ)),
        ]
      : [0, 0, 0];

  const faceSizes: number[] = [];
  const faceIndices: number[] = [];
  for (const face of mesh.faces) {
    const indices: number[] = [];
    for (const vid of face.vertexIds) {
      const idx = vertexIndexMap.get(vid);
      if (idx !== undefined) indices.push(idx);
    }
    if (indices.length >= 3) {
      faceSizes.push(indices.length);
      faceIndices.push(...indices);
    }
  }

  const stats: LearnedModelStats = {
    vertexCount: mesh.vertices.length,
    edgeCount: mesh.edges.length,
    faceCount: mesh.faces.length,
    boundsSize,
  };

  const fitsFirestoreLimits =
    positions.length >= 9 &&
    positions.length <= MAX_MESH_POSITIONS &&
    faceSizes.length >= 1 &&
    faceSizes.length <= MAX_MESH_FACE_SIZES &&
    faceIndices.length >= 3 &&
    faceIndices.length <= MAX_MESH_FACE_INDICES;

  return {
    ...(fitsFirestoreLimits
      ? { meshData: { positions, faceSizes, faceIndices } }
      : {}),
    stats,
    omittedDenseMesh: !fitsFirestoreLimits && mesh.vertices.length > 0,
  };
}

export function deserializeMeshFromFirestore(
  meshData: CompactFirestoreMesh,
): SerializedEditableMesh | null {
  if (
    meshData.positions.length < 9 ||
    meshData.faceSizes.length === 0 ||
    meshData.faceIndices.length < 3
  ) {
    return null;
  }

  const editable = new EditableMesh();
  const vertexIds: string[] = [];
  for (let i = 0; i + 2 < meshData.positions.length; i += 3) {
    const v = editable.addVertex(
      meshData.positions[i],
      meshData.positions[i + 1],
      meshData.positions[i + 2],
    );
    vertexIds.push(v.id);
  }

  let cursor = 0;
  for (const size of meshData.faceSizes) {
    if (size < 3 || cursor + size > meshData.faceIndices.length) {
      cursor += Math.max(0, size);
      continue;
    }
    const faceVertexIds: string[] = [];
    let valid = true;
    for (let j = 0; j < size; j += 1) {
      const idx = meshData.faceIndices[cursor + j];
      const vid = vertexIds[idx];
      if (!vid) {
        valid = false;
        break;
      }
      faceVertexIds.push(vid);
    }
    cursor += size;
    if (valid) {
      editable.addFace(faceVertexIds);
    }
  }

  return editable.faces.length > 0 ? editable.toJSON() : null;
}

export function reconstructDesignFromLearnedModel(
  model: LearnedModelRecord,
): LocalGeometryDesign | null {
  const reconstructedMesh = model.meshData
    ? deserializeMeshFromFirestore(model.meshData)
    : null;

  if (reconstructedMesh) {
    const designParts: LocalGeometryPart[] = model.parts.map((p) => ({
      shape: p.shape,
      component: p.component,
      position: p.position,
      scale: p.scale,
      rotation: p.rotation,
    }));
    const draftDesign: LocalGeometryDesign = {
      id: model.id,
      name: model.name,
      summary: model.summary || `${model.name} cargado de la base de datos.`,
      code: model.proceduralCode ?? '',
      mesh: reconstructedMesh,
      parts: designParts,
      ...(model.proceduralLanguage ? { language: model.proceduralLanguage } : {}),
      ...(model.proceduralCode ? { proceduralCode: model.proceduralCode } : {}),
    };
    return {
      ...draftDesign,
      code: model.proceduralCode ?? serializeLoopaCodeModel(draftDesign),
    };
  }

  if (model.parts.length > 0) {
    return createLocalGeometryDesignFromParts(
      model.id,
      model.name,
      model.prompt,
      model.parts,
      model.summary,
      model.authorName,
    );
  }

  return null;
}

export async function reconstructDesignFromLearnedModelAsync(
  model: LearnedModelRecord,
): Promise<LocalGeometryDesign | null> {
  if (
    model.proceduralCode &&
    (model.proceduralLanguage === 'javascript' || model.proceduralLanguage === 'json')
  ) {
    try {
      const evalRes = await evaluateLoopaCode(
        model.proceduralLanguage,
        model.proceduralCode,
      );
      if (evalRes.ok && evalRes.parts.length > 0) {
        return createProceduralGeometryDesign({
          id: model.id,
          name: model.name,
          summary: model.summary || `${model.name} cargado de la base de datos.`,
          language: model.proceduralLanguage,
          proceduralCode: model.proceduralCode,
          previewParts: evalRes.parts,
        });
      }
    } catch {
      // Fall back to stored meshData / parts below
    }
  }
  return reconstructDesignFromLearnedModel(model);
}

function sanitizeTags(rawTags: string[]): string[] {
  const unique = new Set<string>();
  for (const raw of rawTags) {
    const clean = raw.trim().slice(0, MAX_TAG_LENGTH);
    if (clean.length > 0) {
      unique.add(clean);
      if (unique.size >= MAX_TAGS) break;
    }
  }
  return Array.from(unique);
}

function sanitizeParts(parts?: LocalGeometryPart[]): LearnedModelPart[] {
  if (!parts || parts.length === 0) return [];
  return parts
    .filter(
      (part) =>
        typeof part.shape === 'string' &&
        Object.prototype.hasOwnProperty.call(PRIMITIVE_LABELS, part.shape),
    )
    .slice(0, MAX_PARTS)
    .map((part) => ({
      shape: part.shape,
      component: (part.component?.trim() || part.shape).slice(
        0,
        MAX_COMPONENT_LENGTH,
      ),
      position: roundVec3(part.position),
      scale: roundVec3(part.scale),
      rotation: roundVec3(part.rotation ?? [0, 0, 0]),
    }));
}

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value !== null &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function parseDocToRecord(
  id: string,
  data: Record<string, unknown>,
): LearnedModelRecord | null {
  if (
    typeof data.ownerUid !== 'string' ||
    typeof data.name !== 'string' ||
    typeof data.prompt !== 'string'
  ) {
    return null;
  }

  const rawStats =
    data.stats && typeof data.stats === 'object'
      ? (data.stats as Record<string, unknown>)
      : {};
  const boundsRaw = Array.isArray(rawStats.boundsSize)
    ? rawStats.boundsSize
    : [1, 1, 1];
  const boundsSize: Vec3 = [
    Number(boundsRaw[0] ?? 1),
    Number(boundsRaw[1] ?? 1),
    Number(boundsRaw[2] ?? 1),
  ];

  const rawMesh =
    data.meshData && typeof data.meshData === 'object'
      ? (data.meshData as Record<string, unknown>)
      : null;

  const meshData: CompactFirestoreMesh | undefined =
    rawMesh &&
    Array.isArray(rawMesh.positions) &&
    Array.isArray(rawMesh.faceSizes) &&
    Array.isArray(rawMesh.faceIndices)
      ? {
          positions: rawMesh.positions.filter(
            (n): n is number => typeof n === 'number',
          ),
          faceSizes: rawMesh.faceSizes.filter(
            (n): n is number => typeof n === 'number',
          ),
          faceIndices: rawMesh.faceIndices.filter(
            (n): n is number => typeof n === 'number',
          ),
        }
      : undefined;

  const partsRaw = Array.isArray(data.parts) ? data.parts : [];
  const parts: LearnedModelPart[] = partsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p) => ({
      shape: (typeof p.shape === 'string' &&
      Object.prototype.hasOwnProperty.call(PRIMITIVE_LABELS, p.shape)
        ? p.shape
        : 'cube') as PrimitiveType,
      component: typeof p.component === 'string' ? p.component : 'part',
      position: (Array.isArray(p.position) && p.position.length === 3
        ? p.position
        : [0, 0, 0]) as Vec3,
      scale: (Array.isArray(p.scale) && p.scale.length === 3
        ? p.scale
        : [1, 1, 1]) as Vec3,
      rotation: (Array.isArray(p.rotation) && p.rotation.length === 3
        ? p.rotation
        : [0, 0, 0]) as Vec3,
    }));

  const proceduralLanguage =
    data.proceduralLanguage === 'javascript' ||
    data.proceduralLanguage === 'json' ||
    data.proceduralLanguage === 'primitives'
      ? (data.proceduralLanguage as LearnedProceduralLanguage)
      : undefined;
  const proceduralCode =
    typeof data.proceduralCode === 'string' && data.proceduralCode.trim().length > 0
      ? data.proceduralCode.slice(0, MAX_PROCEDURAL_CODE_LENGTH)
      : undefined;

  return {
    id,
    ownerUid: data.ownerUid,
    authorName:
      typeof data.authorName === 'string' ? data.authorName : 'Creador LOOPA',
    name: data.name,
    prompt: data.prompt,
    summary: typeof data.summary === 'string' ? data.summary : '',
    category: (typeof data.category === 'string' &&
    data.category in MODEL_CATEGORY_LABELS
      ? data.category
      : 'other') as LearnedModelCategory,
    tags: Array.isArray(data.tags)
      ? data.tags.filter((t): t is string => typeof t === 'string')
      : [],
    sourceType: (data.sourceType === 'loopa_code' ||
    data.sourceType === 'scene_object' ||
    data.sourceType === 'imported'
      ? data.sourceType
      : 'loopa_code') as LearnedModelSourceType,
    visibility: data.visibility === 'public' ? 'public' : 'private',
    parts,
    ...(proceduralLanguage ? { proceduralLanguage } : {}),
    ...(proceduralCode ? { proceduralCode } : {}),
    ...(meshData ? { meshData } : {}),
    stats: {
      vertexCount: Number(rawStats.vertexCount ?? 0),
      edgeCount: Number(rawStats.edgeCount ?? 0),
      faceCount: Number(rawStats.faceCount ?? 0),
      boundsSize,
    },
    learnedUsageCount: Number(data.learnedUsageCount ?? 0),
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

export async function fetchPublicLearnedModels(
  maxCount = 50,
): Promise<LearnedModelRecord[]> {
  const db = getFirestoreDb();
  const colRef = collection(db, LEARNED_MODELS_COLLECTION);
  const byId = new Map<string, LearnedModelRecord>();

  try {
    const publicSnap = await getDocs(
      query(colRef, where('visibility', '==', 'public'), limit(maxCount)),
    );
    for (const docSnap of publicSnap.docs) {
      const record = parseDocToRecord(
        docSnap.id,
        docSnap.data() as Record<string, unknown>,
      );
      if (record) byId.set(record.id, record);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, LEARNED_MODELS_COLLECTION);
  }

  return Array.from(byId.values()).sort(
    (a, b) => b.updatedAtMs - a.updatedAtMs,
  );
}

export async function fetchLearnedModels(
  uid: string,
): Promise<LearnedModelRecord[]> {
  const db = getFirestoreDb();
  const colRef = collection(db, LEARNED_MODELS_COLLECTION);
  const byId = new Map<string, LearnedModelRecord>();

  try {
    const [ownSnap, publicSnap] = await Promise.all([
      getDocs(query(colRef, where('ownerUid', '==', uid), limit(40))),
      getDocs(query(colRef, where('visibility', '==', 'public'), limit(40))),
    ]);

    for (const docSnap of [...ownSnap.docs, ...publicSnap.docs]) {
      const record = parseDocToRecord(
        docSnap.id,
        docSnap.data() as Record<string, unknown>,
      );
      if (record) byId.set(record.id, record);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, LEARNED_MODELS_COLLECTION);
  }

  return Array.from(byId.values()).sort(
    (a, b) => b.updatedAtMs - a.updatedAtMs,
  );
}

let learnedModelsRevision = 0;

export function getLearnedModelsRevision(): number {
  return learnedModelsRevision;
}

export function markLearnedModelsDirty(): void {
  learnedModelsRevision += 1;
}

const CATEGORY_KEYWORDS: Array<{ category: LearnedModelCategory; words: string[] }> = [
  {
    category: 'furniture',
    words: ['silla', 'mesa', 'sofa', 'sillon', 'escritorio', 'cama', 'estante', 'mueble', 'banco', 'taburete', 'chair', 'table', 'desk', 'sofa', 'bed', 'shelf', 'cabinet'],
  },
  {
    category: 'architecture',
    words: ['casa', 'cabana', 'edificio', 'torre', 'puente', 'arco', 'columna', 'techo', 'pared', 'puerta', 'ventana', 'templo', 'castillo', 'house', 'cabin', 'building', 'bridge', 'arch', 'tower'],
  },
  {
    category: 'vehicle',
    words: ['coche', 'auto', 'carro', 'camion', 'moto', 'avion', 'nave', 'cohete', 'barco', 'bici', 'tren', 'rueda', 'vehiculo', 'car', 'truck', 'ship', 'rocket', 'plane', 'bike', 'vehicle'],
  },
  {
    category: 'character',
    words: ['robot', 'personaje', 'humano', 'avatar', 'monstruo', 'guerrero', 'muneco', 'animal', 'perro', 'gato', 'dragon', 'character', 'hero', 'creature', 'dog', 'cat'],
  },
  {
    category: 'nature',
    words: ['arbol', 'planta', 'flor', 'roca', 'piedra', 'montana', 'hoja', 'tronco', 'bosque', 'cristal', 'tree', 'plant', 'flower', 'rock', 'mountain', 'leaf'],
  },
  {
    category: 'mechanical',
    words: ['engranaje', 'motor', 'turbin', 'pistola', 'espada', 'casco', 'escudo', 'drone', 'brazo', 'mecan', 'gear', 'engine', 'turbine', 'helmet', 'mechanical', 'drone'],
  },
  {
    category: 'abstract',
    words: ['abstract', 'escultura', 'toroide', 'espiral', 'fractal', 'onda', 'geometric', 'sculpture', 'spiral', 'wave'],
  },
];

export function inferLearnedModelMetadata(
  name: string,
  prompt = '',
  summary = '',
): { category: LearnedModelCategory; tags: string[] } {
  const tokens = tokenizeForLearning(`${name} ${prompt} ${summary}`);
  let category: LearnedModelCategory = 'prop';
  let bestHits = 0;

  for (const rule of CATEGORY_KEYWORDS) {
    let hits = 0;
    for (const token of tokens) {
      if (rule.words.some((w) => token === w || token.startsWith(w))) {
        hits += 1;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      category = rule.category;
    }
  }

  const tags: string[] = [];
  const seen = new Set<string>();
  for (const token of tokenizeForLearning(`${name} ${prompt}`)) {
    if (token.length < 3 || seen.has(token)) continue;
    seen.add(token);
    tags.push(token.slice(0, MAX_TAG_LENGTH));
    if (tags.length >= 6) break;
  }

  return { category, tags };
}

export async function uploadLearnedModel(
  input: UploadLearnedModelInput,
): Promise<{ record: LearnedModelRecord; omittedDenseMesh: boolean }> {
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error('Inicia sesión con Google para subir modelos a la base de datos.');
  }

  const name = input.name.trim().slice(0, MAX_MODEL_NAME_LENGTH);
  const prompt = input.prompt.trim().slice(0, MAX_MODEL_PROMPT_LENGTH);
  if (!name) {
    throw new Error('Escribe un nombre para el modelo.');
  }
  if (!prompt) {
    throw new Error('Describe el modelo para que la IA pueda aprender de él.');
  }

  const summary = input.summary.trim().slice(0, MAX_MODEL_SUMMARY_LENGTH);
  const authorName = (user.displayName?.trim() || 'Creador LOOPA').slice(0, 100);
  const tags = sanitizeTags(input.tags);
  const parts = sanitizeParts(input.parts);
  let proceduralLanguage =
    input.proceduralLanguage === 'javascript' ||
    input.proceduralLanguage === 'json' ||
    input.proceduralLanguage === 'primitives'
      ? input.proceduralLanguage
      : undefined;
  let proceduralCode =
    typeof input.proceduralCode === 'string' && input.proceduralCode.trim().length > 0
      ? input.proceduralCode.trim().slice(0, MAX_PROCEDURAL_CODE_LENGTH)
      : undefined;
  if (!proceduralCode) {
    const profile = extractGeometryProfileFromMesh(input.mesh);
    const synthesized = profile
      ? buildProceduralScriptFromProfile(name, profile)
      : null;
    if (synthesized) {
      proceduralLanguage = 'javascript';
      proceduralCode = synthesized.slice(0, MAX_PROCEDURAL_CODE_LENGTH);
    }
  }
  const { meshData, stats, omittedDenseMesh } = serializeMeshForFirestore(
    input.mesh,
  );

  const modelId = `lm_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const payload: Record<string, unknown> = {
    ownerUid: user.uid,
    authorName,
    name,
    prompt,
    summary,
    category: input.category,
    tags,
    sourceType: input.sourceType,
    visibility: input.visibility,
    parts,
    stats,
    learnedUsageCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(proceduralLanguage ? { proceduralLanguage } : {}),
    ...(proceduralCode ? { proceduralCode } : {}),
    ...(meshData ? { meshData } : {}),
  };

  const docPath = `${LEARNED_MODELS_COLLECTION}/${modelId}`;
  try {
    await setDoc(doc(getFirestoreDb(), LEARNED_MODELS_COLLECTION, modelId), payload);
    markLearnedModelsDirty();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  const now = Date.now();
  return {
    record: {
      id: modelId,
      ownerUid: user.uid,
      authorName,
      name,
      prompt,
      summary,
      category: input.category,
      tags,
      sourceType: input.sourceType,
      visibility: input.visibility,
      parts,
      ...(proceduralLanguage ? { proceduralLanguage } : {}),
      ...(proceduralCode ? { proceduralCode } : {}),
      ...(meshData ? { meshData } : {}),
      stats,
      learnedUsageCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
    },
    omittedDenseMesh,
  };
}

export async function incrementLearnedModelUsage(
  modelIds: string[],
): Promise<void> {
  const user = getFirebaseAuth().currentUser;
  if (!user || modelIds.length === 0) return;
  const db = getFirestoreDb();
  const uniqueIds = Array.from(new Set(modelIds)).slice(0, 6);

  await Promise.all(
    uniqueIds.map(async (modelId) => {
      const docPath = `${LEARNED_MODELS_COLLECTION}/${modelId}`;
      try {
        await updateDoc(doc(db, LEARNED_MODELS_COLLECTION, modelId), {
          learnedUsageCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    }),
  );
}

export async function deleteLearnedModel(modelId: string): Promise<void> {
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para eliminar modelos.');
  }
  const docPath = `${LEARNED_MODELS_COLLECTION}/${modelId}`;
  try {
    await deleteDoc(doc(getFirestoreDb(), LEARNED_MODELS_COLLECTION, modelId));
    markLearnedModelsDirty();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

const STOP_WORDS = new Set([
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'de',
  'del',
  'con',
  'sin',
  'para',
  'por',
  'que',
  'crea',
  'crear',
  'haz',
  'hacer',
  'dibuja',
  'modela',
  'genera',
  'modelo',
  '3d',
  'en',
  'sobre',
  'a',
  'al',
  'y',
  'o',
  'the',
  'with',
  'create',
  'make',
]);

function tokenizeForLearning(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

export function selectRelevantLearnedExamples(
  models: LearnedModelRecord[],
  prompt: string,
  maxCount = 6,
): LearnedModelPromptExample[] {
  if (models.length === 0) return [];
  const queryTokens = new Set(tokenizeForLearning(prompt));

  const scored = models.map((model) => {
    const haystackTokens = new Set([
      ...tokenizeForLearning(model.name),
      ...tokenizeForLearning(model.prompt),
      ...tokenizeForLearning(model.summary),
      ...model.tags.flatMap((tag) => tokenizeForLearning(tag)),
      model.category,
    ]);
    let matchCount = 0;
    for (const token of queryTokens) {
      if (haystackTokens.has(token)) matchCount += 1;
    }
    const recipeBonus = model.proceduralCode
      ? 2.0
      : model.meshData
        ? 1.75
        : model.parts.length > 0
          ? 1.5
          : 0.2;
    const usageBonus = Math.min(2, model.learnedUsageCount * 0.15);
    return {
      model,
      matchCount,
      score: matchCount * 5 + recipeBonus + usageBonus,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.model.updatedAtMs - a.model.updatedAtMs;
  });

  return scored.slice(0, maxCount).map(({ model }) => {
    const geometryProfile = model.meshData
      ? extractGeometryProfileFromPositions(model.meshData.positions)
      : undefined;
    return {
      id: model.id,
      name: model.name,
      category: model.category,
      prompt: model.prompt.slice(0, 320),
      summary: model.summary.slice(0, 320),
      tags: model.tags.slice(0, 8),
      boundsSize: model.stats.boundsSize,
      ...(model.proceduralLanguage
        ? { proceduralLanguage: model.proceduralLanguage }
        : {}),
      ...(model.proceduralCode
        ? { proceduralCode: model.proceduralCode.slice(0, 6000) }
        : {}),
      ...(geometryProfile ? { geometryProfile } : {}),
      parts: model.parts.slice(0, 20),
    };
  });
}

export function findStrongLearnedMatch(
  models: LearnedModelRecord[],
  prompt: string,
): LearnedModelRecord | null {
  if (models.length === 0) return null;
  const queryTokens = tokenizeForLearning(prompt);
  if (queryTokens.length === 0) return null;

  let best: { model: LearnedModelRecord; ratio: number; matches: number } | null = null;
  for (const model of models) {
    if (!model.meshData && !model.proceduralCode && model.parts.length === 0) continue;
    const haystack = new Set([
      ...tokenizeForLearning(model.name),
      ...tokenizeForLearning(model.prompt),
      ...model.tags.flatMap((t) => tokenizeForLearning(t)),
    ]);
    let matches = 0;
    for (const token of queryTokens) {
      if (haystack.has(token)) matches++;
    }
    if (matches === 0) continue;
    const ratio = matches / queryTokens.length;
    if (!best || matches > best.matches || (matches === best.matches && ratio > best.ratio)) {
      best = { model, ratio, matches };
    }
  }
  return best && (best.matches >= 2 || best.ratio >= 0.5) ? best.model : null;
}
