import type { SerializedEditableMesh, Vec3 } from '../mesh/EditableMesh.ts';
import { PRIMITIVE_LABELS } from '../mesh/primitives.ts';
import type { CodeGeneratedPart } from './codeGeometryTypes.ts';
import type {
  LocalGeometryDesign,
  LocalGeometryPart,
} from './localGeometryGenerator.ts';

export const LOOPA_CODE_TRANSFER_FORMAT = 'loopa-code-model';
const LOOPA_CODE_TRANSFER_VERSION = 1;
const MAX_TRANSFER_CHARACTERS = 12_000_000;
const MAX_MESH_VERTICES = 100_000;
const MAX_MESH_EDGES = 250_000;
const MAX_MESH_FACES = 100_000;
const MAX_OBJECT_COORDINATE = 1_000_000;

interface LoopaCodeTransferPackage {
  format: typeof LOOPA_CODE_TRANSFER_FORMAT;
  version: number;
  id: string;
  name: string;
  summary: string;
  mesh: SerializedEditableMesh;
  parts: LocalGeometryPart[];
  language?: 'primitives' | 'json' | 'javascript';
  proceduralCode?: string;
  previewParts?: CodeGeneratedPart[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isVec3(value: unknown): value is Vec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (coordinate) =>
        typeof coordinate === 'number' &&
        Number.isFinite(coordinate) &&
        Math.abs(coordinate) <= MAX_OBJECT_COORDINATE,
    )
  );
}

function isSerializedMesh(value: unknown): value is SerializedEditableMesh {
  if (!isRecord(value)) return false;
  if (
    !Array.isArray(value.vertices) ||
    !Array.isArray(value.edges) ||
    !Array.isArray(value.faces) ||
    value.vertices.length < 3 ||
    value.vertices.length > MAX_MESH_VERTICES ||
    value.edges.length > MAX_MESH_EDGES ||
    value.faces.length === 0 ||
    value.faces.length > MAX_MESH_FACES ||
    !Number.isInteger(value.nextVertexNum) ||
    !Number.isInteger(value.nextEdgeNum) ||
    !Number.isInteger(value.nextFaceNum)
  ) {
    return false;
  }

  const vertexIds = new Set<string>();
  for (const vertex of value.vertices) {
    if (
      !isRecord(vertex) ||
      typeof vertex.id !== 'string' ||
      vertex.id.length === 0 ||
      vertexIds.has(vertex.id) ||
      !isVec3(vertex.position)
    ) {
      return false;
    }
    vertexIds.add(vertex.id);
  }

  const edgeIds = new Set<string>();
  for (const edge of value.edges) {
    if (
      !isRecord(edge) ||
      typeof edge.id !== 'string' ||
      edge.id.length === 0 ||
      edgeIds.has(edge.id) ||
      typeof edge.v0 !== 'string' ||
      typeof edge.v1 !== 'string' ||
      !vertexIds.has(edge.v0) ||
      !vertexIds.has(edge.v1) ||
      edge.v0 === edge.v1
    ) {
      return false;
    }
    edgeIds.add(edge.id);
  }

  const faceIds = new Set<string>();
  for (const face of value.faces) {
    if (
      !isRecord(face) ||
      typeof face.id !== 'string' ||
      face.id.length === 0 ||
      faceIds.has(face.id) ||
      !Array.isArray(face.vertexIds) ||
      face.vertexIds.length < 3 ||
      face.vertexIds.some(
        (id) => typeof id !== 'string' || !vertexIds.has(id),
      )
    ) {
      return false;
    }
    faceIds.add(face.id);
  }

  return true;
}

function isLocalGeometryPart(value: unknown): value is LocalGeometryPart {
  return (
    isRecord(value) &&
    typeof value.shape === 'string' &&
    Object.prototype.hasOwnProperty.call(PRIMITIVE_LABELS, value.shape) &&
    isVec3(value.position) &&
    isVec3(value.scale) &&
    (value.rotation === undefined || isVec3(value.rotation)) &&
    (value.component === undefined || typeof value.component === 'string')
  );
}

function isCodeGeneratedPart(value: unknown): value is CodeGeneratedPart {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    !isSerializedMesh(value.mesh) ||
    !isRecord(value.transform) ||
    !isVec3(value.transform.position) ||
    !isVec3(value.transform.rotation) ||
    !isVec3(value.transform.scale)
  ) {
    return false;
  }
  return true;
}

export function serializeLoopaCodeModel(
  design: LocalGeometryDesign,
): string {
  const transfer: LoopaCodeTransferPackage = {
    format: LOOPA_CODE_TRANSFER_FORMAT,
    version: LOOPA_CODE_TRANSFER_VERSION,
    id: design.id,
    name: design.name,
    summary: design.summary,
    mesh: design.mesh,
    parts: design.parts,
    ...(design.language ? { language: design.language } : {}),
    ...(typeof design.proceduralCode === 'string' && design.proceduralCode.trim()
      ? { proceduralCode: design.proceduralCode }
      : {}),
    ...(Array.isArray(design.previewParts) && design.previewParts.length > 0
      ? { previewParts: design.previewParts }
      : {}),
  };
  return JSON.stringify(transfer, null, 2);
}

export function parseLoopaCodeModel(source: string): LocalGeometryDesign {
  if (source.length === 0) {
    throw new Error('Pega el código de un modelo LOOPA CODE.');
  }
  if (source.length > MAX_TRANSFER_CHARACTERS) {
    throw new Error('El código supera el límite de tamaño para importar.');
  }

  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error('El código no es JSON válido.');
  }

  if (
    !isRecord(value) ||
    value.format !== LOOPA_CODE_TRANSFER_FORMAT ||
    value.version !== LOOPA_CODE_TRANSFER_VERSION ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.summary !== 'string' ||
    !isSerializedMesh(value.mesh) ||
    !Array.isArray(value.parts) ||
    !value.parts.every(isLocalGeometryPart)
  ) {
    throw new Error(
      'El formato no es compatible. Copia el paquete de modelo desde LOOPA CODE Web.',
    );
  }

  if (value.name.trim().length === 0 || value.name.length > 120) {
    throw new Error('El nombre del modelo no es válido.');
  }

  const language =
    value.language === 'javascript' ||
    value.language === 'json' ||
    value.language === 'primitives'
      ? value.language
      : undefined;
  const proceduralCode =
    typeof value.proceduralCode === 'string' && value.proceduralCode.trim()
      ? value.proceduralCode
      : undefined;
  const previewParts =
    Array.isArray(value.previewParts) &&
    value.previewParts.length <= 64 &&
    value.previewParts.every(isCodeGeneratedPart)
      ? value.previewParts
      : undefined;

  return {
    id: value.id.slice(0, 120),
    name: value.name,
    summary: value.summary.slice(0, 1000),
    code: proceduralCode ?? JSON.stringify(value, null, 2),
    mesh: value.mesh,
    parts: value.parts,
    ...(language ? { language } : {}),
    ...(proceduralCode ? { proceduralCode } : {}),
    ...(previewParts ? { previewParts } : {}),
  };
}
