/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EditableMesh, type SerializedEditableMesh } from '../mesh/EditableMesh.ts';
import {
  createBoxMesh,
  createPrimitiveMesh,
  type PrimitiveOptions,
  type PrimitiveType,
} from '../mesh/primitives.ts';
import type { ObjectShadingMode, ObjectTransform } from '../project/types.ts';
import {
  CODE_MAX_FACES,
  CODE_MAX_PARTS,
  CODE_MAX_VERTICES,
  computeCodeStats,
  type CodeEvaluationResult,
  type CodeGeneratedPart,
} from './codeGeometryTypes.ts';

const DEG_TO_RAD = Math.PI / 180;

const UNIT_FACTORS: Record<string, number> = {
  m: 1,
  meter: 1,
  meters: 1,
  cm: 0.01,
  mm: 0.001,
  in: 0.0254,
  ft: 0.3048,
};

function toFiniteNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clampPositive(value: unknown, fallback: number, min = 0.01, max = 500): number {
  const n = Math.abs(toFiniteNumber(value, fallback));
  return Math.max(min, Math.min(max, n || fallback));
}

function parseVec3(raw: unknown, fallback: [number, number, number]): [number, number, number] {
  if (Array.isArray(raw) && raw.length >= 3) {
    return [
      toFiniteNumber(raw[0], fallback[0]),
      toFiniteNumber(raw[1], fallback[1]),
      toFiniteNumber(raw[2], fallback[2]),
    ];
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    return [
      toFiniteNumber(obj.x, fallback[0]),
      toFiniteNumber(obj.y, fallback[1]),
      toFiniteNumber(obj.z, fallback[2]),
    ];
  }
  return [...fallback];
}

function normalizeColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return undefined;
}

function normalizeShading(raw: unknown): ObjectShadingMode {
  return raw === 'smooth' ? 'smooth' : 'flat';
}

function mapPrimitiveAlias(rawType: unknown): PrimitiveType | 'box' | 'custom' {
  if (typeof rawType !== 'string') return 'box';
  const normalized = rawType.trim().toLowerCase();
  switch (normalized) {
    case 'box':
    case 'rect':
    case 'block':
      return 'box';
    case 'cube':
      return 'cube';
    case 'plane':
    case 'quad':
      return 'plane';
    case 'circle':
    case 'ring':
      return 'circle';
    case 'sphere':
    case 'uv_sphere':
    case 'uvsphere':
      return 'uv_sphere';
    case 'cylinder':
    case 'tube':
      return 'cylinder';
    case 'cone':
      return 'cone';
    case 'torus':
    case 'donut':
      return 'torus';
    case 'pyramid':
      return 'pyramid';
    case 'suzanne':
      return 'suzanne';
    case 'custom':
    case 'mesh':
      return 'custom';
    default:
      return 'box';
  }
}

function buildCustomMeshFromRaw(
  rawVertices: unknown[],
  rawFaces: unknown[],
): SerializedEditableMesh {
  if (rawVertices.length > CODE_MAX_VERTICES || rawFaces.length > CODE_MAX_FACES) {
    throw new Error(
      `La malla personalizada excede el límite permitido (${CODE_MAX_VERTICES} vértices / ${CODE_MAX_FACES} caras).`,
    );
  }

  const mesh = new EditableMesh();
  const idToMeshId = new Map<string, string>();
  const indexToMeshId: string[] = [];

  for (let i = 0; i < rawVertices.length; i++) {
    const v = rawVertices[i];
    let x = 0;
    let y = 0;
    let z = 0;
    let sourceId = String(i);

    if (Array.isArray(v) && v.length >= 3) {
      x = toFiniteNumber(v[0], 0);
      y = toFiniteNumber(v[1], 0);
      z = toFiniteNumber(v[2], 0);
    } else if (v && typeof v === 'object') {
      const vo = v as Record<string, unknown>;
      if (typeof vo.id === 'string' && vo.id.trim()) {
        sourceId = vo.id;
      }
      if (Array.isArray(vo.position) && vo.position.length >= 3) {
        x = toFiniteNumber(vo.position[0], 0);
        y = toFiniteNumber(vo.position[1], 0);
        z = toFiniteNumber(vo.position[2], 0);
      } else {
        x = toFiniteNumber(vo.x, 0);
        y = toFiniteNumber(vo.y, 0);
        z = toFiniteNumber(vo.z, 0);
      }
    } else {
      throw new Error(`Vértice inválido en índice ${i}.`);
    }

    const created = mesh.addVertex(x, y, z);
    indexToMeshId.push(created.id);
    idToMeshId.set(sourceId, created.id);
  }

  for (let i = 0; i < rawFaces.length; i++) {
    const f = rawFaces[i];
    const refs = Array.isArray(f)
      ? f
      : f && typeof f === 'object' && Array.isArray((f as Record<string, unknown>).vertexIds)
        ? ((f as Record<string, unknown>).vertexIds as unknown[])
        : null;

    if (!refs || refs.length < 3) continue;

    const vertIds: string[] = [];
    for (const ref of refs) {
      if (typeof ref === 'number' && Number.isInteger(ref) && ref >= 0 && ref < indexToMeshId.length) {
        vertIds.push(indexToMeshId[ref]);
      } else if (typeof ref === 'string') {
        const mapped = idToMeshId.get(ref);
        if (mapped) vertIds.push(mapped);
      }
    }
    if (vertIds.length >= 3) {
      mesh.addFace(vertIds);
    }
  }

  mesh.rebuildIndices();
  return mesh.toJSON();
}

function buildMeshForJsonNode(
  node: Record<string, unknown>,
  unitFactor: number,
): { mesh: SerializedEditableMesh; shading: ObjectShadingMode } {
  if (Array.isArray(node.vertices) && Array.isArray(node.faces)) {
    return {
      mesh: buildCustomMeshFromRaw(node.vertices, node.faces),
      shading: normalizeShading(node.shading),
    };
  }

  const dims =
    node.dimensions && typeof node.dimensions === 'object'
      ? (node.dimensions as Record<string, unknown>)
      : {};

  const widthRaw = node.width ?? dims.width ?? node.size;
  const depthRaw = node.depth ?? dims.depth ?? node.size;
  const heightRaw = node.height ?? dims.height ?? node.size;

  const hasBoxDims =
    widthRaw !== undefined || depthRaw !== undefined || heightRaw !== undefined;
  const type = mapPrimitiveAlias(node.type);

  if (type === 'custom') {
    throw new Error('Un objeto de tipo "custom" requiere los arreglos "vertices" y "faces".');
  }

  if (type === 'box' || (type === 'cube' && hasBoxDims && (node.width !== undefined || node.depth !== undefined || node.height !== undefined || node.dimensions !== undefined))) {
    const width = clampPositive(widthRaw, 2) * unitFactor;
    const depth = clampPositive(depthRaw, 2) * unitFactor;
    const height = clampPositive(heightRaw, 2) * unitFactor;
    return {
      mesh: createBoxMesh(width, depth, height).toJSON(),
      shading: normalizeShading(node.shading),
    };
  }

  const options: PrimitiveOptions = {};
  if (node.size !== undefined) options.size = clampPositive(node.size, 2) * unitFactor;
  if (widthRaw !== undefined) options.width = clampPositive(widthRaw, 2) * unitFactor;
  if (depthRaw !== undefined) options.depth = clampPositive(depthRaw, 2) * unitFactor;
  if (heightRaw !== undefined) options.height = clampPositive(heightRaw, 2) * unitFactor;
  if (node.radius !== undefined) options.radius = clampPositive(node.radius, 1) * unitFactor;
  if (node.segments !== undefined) {
    options.segments = Math.max(3, Math.min(64, Math.round(toFiniteNumber(node.segments, 24))));
  }
  if (node.rings !== undefined) {
    options.rings = Math.max(3, Math.min(48, Math.round(toFiniteNumber(node.rings, 16))));
  }

  const mesh = createPrimitiveMesh(type, options);
  const defaultSmooth = type === 'uv_sphere' || type === 'torus' || type === 'cylinder' || type === 'cone';
  const shading: ObjectShadingMode =
    node.shading === 'flat' || node.shading === 'smooth'
      ? node.shading
      : defaultSmooth
        ? 'smooth'
        : 'flat';
  return { mesh: mesh.toJSON(), shading };
}

function parseJsonNodeToPart(
  rawNode: unknown,
  index: number,
  unitFactor: number,
  rotationInRadians: boolean,
  fallbackTitle: string,
): CodeGeneratedPart {
  if (!rawNode || typeof rawNode !== 'object') {
    throw new Error(`El objeto #${index + 1} en el JSON no es un objeto válido.`);
  }
  const node = rawNode as Record<string, unknown>;
  const name =
    typeof node.name === 'string' && node.name.trim()
      ? node.name.trim()
      : index === 0
        ? fallbackTitle
        : `${fallbackTitle} ${index + 1}`;

  const { mesh, shading } = buildMeshForJsonNode(node, unitFactor);

  const pos = parseVec3(node.position, [0, 0, 0]);
  const rotRaw = parseVec3(node.rotation, [0, 0, 0]);
  const rotFactor = rotationInRadians ? 1 : DEG_TO_RAD;
  const scaleRaw = parseVec3(node.scale, [1, 1, 1]);

  const transform: ObjectTransform = {
    position: [pos[0] * unitFactor, pos[1] * unitFactor, pos[2] * unitFactor],
    rotation: [rotRaw[0] * rotFactor, rotRaw[1] * rotFactor, rotRaw[2] * rotFactor],
    scale: [
      Math.max(0.01, Math.abs(scaleRaw[0]) || 1),
      Math.max(0.01, Math.abs(scaleRaw[1]) || 1),
      Math.max(0.01, Math.abs(scaleRaw[2]) || 1),
    ],
  };

  const roughness =
    typeof node.roughness === 'number' && Number.isFinite(node.roughness)
      ? Math.max(0, Math.min(1, node.roughness))
      : undefined;
  const metalness =
    typeof node.metalness === 'number' && Number.isFinite(node.metalness)
      ? Math.max(0, Math.min(1, node.metalness))
      : undefined;

  return {
    id: `code_preview_${index + 1}`,
    name,
    mesh,
    transform,
    color: normalizeColor(node.color),
    roughness,
    metalness,
    shading,
  };
}

export function parseCodeJsonSpec(jsonText: string): CodeEvaluationResult {
  const start = Date.now();
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return {
      ok: false,
      language: 'json',
      title: 'Escena JSON',
      parts: [],
      errors: ['El editor JSON está vacío. Escribe una especificación o importa un archivo .json.'],
      warnings: [],
      durationMs: 0,
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      language: 'json',
      title: 'Escena JSON',
      parts: [],
      errors: [
        `Error de sintaxis JSON: ${err instanceof Error ? err.message : 'formato inválido'}`,
      ],
      warnings: [],
      durationMs: Date.now() - start,
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }

  try {
    let title = 'Objeto JSON';
    let unitFactor = 1;
    let rotationInRadians = false;
    let rawItems: unknown[] = [];

    if (Array.isArray(parsed)) {
      rawItems = parsed;
      title = 'Escena JSON';
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      if (typeof root.name === 'string' && root.name.trim()) {
        title = root.name.trim();
      } else if (typeof root.title === 'string' && root.title.trim()) {
        title = root.title.trim();
      }
      if (typeof root.units === 'string') {
        const key = root.units.trim().toLowerCase();
        if (UNIT_FACTORS[key]) {
          unitFactor = UNIT_FACTORS[key];
        }
      }
      rotationInRadians = root.rotationUnits === 'rad' || root.rotationUnits === 'radians';

      const listCandidate = root.objects ?? root.parts ?? root.meshes;
      if (Array.isArray(listCandidate)) {
        rawItems = listCandidate;
      } else {
        rawItems = [root];
      }
    } else {
      throw new Error('La raíz del JSON debe ser un objeto o un arreglo de objetos.');
    }

    if (rawItems.length === 0) {
      throw new Error('El JSON no contiene objetos 3D para construir.');
    }
    if (rawItems.length > CODE_MAX_PARTS) {
      throw new Error(`El JSON supera el límite máximo de ${CODE_MAX_PARTS} objetos.`);
    }

    const parts = rawItems.map((item, idx) =>
      parseJsonNodeToPart(item, idx, unitFactor, rotationInRadians, title),
    );
    const stats = computeCodeStats(parts);
    if (stats.vertexCount > CODE_MAX_VERTICES || stats.faceCount > CODE_MAX_FACES) {
      throw new Error(
        `La geometría combinada supera el límite de seguridad (${CODE_MAX_VERTICES} vértices / ${CODE_MAX_FACES} caras).`,
      );
    }

    return {
      ok: true,
      language: 'json',
      title,
      parts,
      errors: [],
      warnings: [],
      durationMs: Math.max(0, Date.now() - start),
      stats,
    };
  } catch (err) {
    return {
      ok: false,
      language: 'json',
      title: 'Escena JSON',
      parts: [],
      errors: [err instanceof Error ? err.message : 'No se pudo interpretar el JSON 3D.'],
      warnings: [],
      durationMs: Math.max(0, Date.now() - start),
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }
}
