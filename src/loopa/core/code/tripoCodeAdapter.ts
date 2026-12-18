/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EditableMesh, type SerializedEditableMesh, type Vec3 } from '../mesh/EditableMesh.ts';
import { appendTransformedMeshGeometry } from '../mesh/operations.ts';
import { getModelOption } from './aiProvidersCatalog.ts';
import type { CodeGeneratedPart } from './codeGeometryTypes.ts';
import type { CodeGenerationAdapter } from './codeGenerationRouter.ts';
import { serializeLoopaCodeModel } from './codeTransfer.ts';
import { createProceduralGeometryDesign } from './localGeometryGenerator.ts';

const TRIPO_API_BASE = 'https://openapi.tripo3d.ai/v3';
const TRIPO_TIMEOUT_MS = 180_000;
const TRIPO_HTTP_TIMEOUT_MS = 30_000;
const TRIPO_POLL_INTERVAL_MS = 2_000;
const MAX_GLB_BYTES = 25 * 1024 * 1024;
const MAX_TRIPO_TRIANGLES = 60_000;
const TRIPO_FACE_LIMIT = 5_000;
const MAX_PREVIEW_PARTS = 64;

const ALLOWED_DOWNLOAD_HOST_SUFFIXES = [
  '.tripo3d.ai',
  '.tripo3d.com',
  '.amazonaws.com',
  '.cloudfront.net',
  '.aliyuncs.com',
  '.r2.cloudflarestorage.com',
  '.storage.googleapis.com',
];

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_CHUNK_JSON = 0x4e4f534a; // "JSON"
const GLB_CHUNK_BIN = 0x004e4942; // "BIN\0"

export type FetchLike = typeof fetch;

interface GltfDocument {
  scene?: number;
  scenes?: Array<{ nodes?: number[] }>;
  nodes?: Array<{
    name?: string;
    mesh?: number;
    children?: number[];
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
  }>;
  meshes?: Array<{
    name?: string;
    primitives?: Array<{
      attributes?: Record<string, number>;
      indices?: number;
      material?: number;
      mode?: number;
    }>;
  }>;
  materials?: Array<{
    name?: string;
    pbrMetallicRoughness?: {
      baseColorFactor?: number[];
      roughnessFactor?: number;
      metallicFactor?: number;
    };
  }>;
  accessors?: Array<{
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }>;
  bufferViews?: Array<{
    buffer: number;
    byteOffset?: number;
    byteLength: number;
    byteStride?: number;
  }>;
}

type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

function identityMat4(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function multiplyMat4(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0) as Mat4;
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function trsToMat4(
  t?: number[],
  r?: number[],
  s?: number[],
): Mat4 {
  const tx = t?.[0] ?? 0;
  const ty = t?.[1] ?? 0;
  const tz = t?.[2] ?? 0;
  const qx = r?.[0] ?? 0;
  const qy = r?.[1] ?? 0;
  const qz = r?.[2] ?? 0;
  const qw = r?.[3] ?? 1;
  const sx = s?.[0] ?? 1;
  const sy = s?.[1] ?? 1;
  const sz = s?.[2] ?? 1;

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  return [
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    0,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    0,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

function transformPoint(m: Mat4, x: number, y: number, z: number): Vec3 {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`;
}

function isSafeTripoDownloadUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) ||
    host.includes(':')
  ) {
    return false;
  }
  return ALLOWED_DOWNLOAD_HOST_SUFFIXES.some(
    (suffix) => host === suffix.slice(1) || host.endsWith(suffix),
  );
}

export function parseGlbBufferToLoopaMesh(
  buffer: ArrayBuffer,
  modelName: string,
): {
  combinedMesh: SerializedEditableMesh;
  previewParts: CodeGeneratedPart[];
  summaryLabel: string;
} {
  if (buffer.byteLength < 20) {
    throw new Error('El archivo GLB generado por Tripo AI está vacío o incompleto.');
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLength = view.getUint32(8, true);

  if (magic !== GLB_MAGIC || version !== 2) {
    throw new Error('Tripo AI devolvió un archivo binario que no es GLB v2 válido.');
  }
  if (totalLength > buffer.byteLength) {
    throw new Error('El archivo GLB recibido está truncado.');
  }

  let offset = 12;
  let gltf: GltfDocument | null = null;
  let binOffset = 0;
  let binLength = 0;

  while (offset + 8 <= totalLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (dataStart + chunkLength > buffer.byteLength) {
      throw new Error('Bloque GLB inválido o truncado.');
    }
    if (chunkType === GLB_CHUNK_JSON && !gltf) {
      const jsonText = new TextDecoder('utf-8').decode(
        new Uint8Array(buffer, dataStart, chunkLength),
      );
      gltf = JSON.parse(jsonText) as GltfDocument;
    } else if (chunkType === GLB_CHUNK_BIN && binLength === 0) {
      binOffset = dataStart;
      binLength = chunkLength;
    }
    offset = dataStart + chunkLength;
  }

  if (!gltf || !Array.isArray(gltf.meshes) || gltf.meshes.length === 0) {
    throw new Error('El modelo GLB de Tripo AI no contiene mallas 3D.');
  }

  const meshNodes: Array<{ meshIndex: number; world: Mat4; name?: string }> = [];
  const visitNode = (nodeIndex: number, parentWorld: Mat4, depth: number) => {
    if (depth > 32) return;
    const node = gltf?.nodes?.[nodeIndex];
    if (!node) return;
    const local: Mat4 =
      Array.isArray(node.matrix) && node.matrix.length === 16
        ? (node.matrix as Mat4)
        : trsToMat4(node.translation, node.rotation, node.scale);
    const world = multiplyMat4(parentWorld, local);
    if (typeof node.mesh === 'number') {
      meshNodes.push({ meshIndex: node.mesh, world, name: node.name });
    }
    for (const childIndex of node.children ?? []) {
      visitNode(childIndex, world, depth + 1);
    }
  };

  if (Array.isArray(gltf.nodes) && gltf.nodes.length > 0) {
    const sceneIdx = typeof gltf.scene === 'number' ? gltf.scene : 0;
    const roots = gltf.scenes?.[sceneIdx]?.nodes ?? [0];
    for (const rootIdx of roots) {
      visitNode(rootIdx, identityMat4(), 0);
    }
  }
  if (meshNodes.length === 0) {
    for (let i = 0; i < gltf.meshes.length; i++) {
      meshNodes.push({ meshIndex: i, world: identityMat4(), name: gltf.meshes[i].name });
    }
  }

  const accessors = gltf.accessors ?? [];
  const bufferViews = gltf.bufferViews ?? [];

  const readVec3Positions = (accessorIdx: number): Vec3[] => {
    const acc = accessors[accessorIdx];
    if (!acc || acc.type !== 'VEC3' || acc.componentType !== 5126 || typeof acc.bufferView !== 'number') {
      throw new Error('Atributo POSITION del GLB no compatible.');
    }
    const bv = bufferViews[acc.bufferView];
    if (!bv || bv.buffer !== 0) {
      throw new Error('BufferView del GLB no soportado.');
    }
    const stride = bv.byteStride && bv.byteStride >= 12 ? bv.byteStride : 12;
    const start = binOffset + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const positions: Vec3[] = [];
    for (let i = 0; i < acc.count; i++) {
      const p = start + i * stride;
      if (p + 12 > binOffset + binLength) {
        throw new Error('Lectura de vértices GLB fuera de rango.');
      }
      positions.push([
        view.getFloat32(p, true),
        view.getFloat32(p + 4, true),
        view.getFloat32(p + 8, true),
      ]);
    }
    return positions;
  };

  const readIndices = (accessorIdx: number): number[] => {
    const acc = accessors[accessorIdx];
    if (!acc || acc.type !== 'SCALAR' || typeof acc.bufferView !== 'number') {
      throw new Error('Índices del GLB no compatibles.');
    }
    const bv = bufferViews[acc.bufferView];
    if (!bv || bv.buffer !== 0) {
      throw new Error('BufferView de índices GLB no soportado.');
    }
    const elemSize =
      acc.componentType === 5121 ? 1 : acc.componentType === 5123 ? 2 : acc.componentType === 5125 ? 4 : 0;
    if (elemSize === 0) {
      throw new Error('Tipo de índice GLB no soportado.');
    }
    const stride = bv.byteStride && bv.byteStride >= elemSize ? bv.byteStride : elemSize;
    const start = binOffset + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const indices: number[] = [];
    for (let i = 0; i < acc.count; i++) {
      const p = start + i * stride;
      if (p + elemSize > binOffset + binLength) {
        throw new Error('Lectura de índices GLB fuera de rango.');
      }
      if (acc.componentType === 5121) indices.push(view.getUint8(p));
      else if (acc.componentType === 5123) indices.push(view.getUint16(p, true));
      else indices.push(view.getUint32(p, true));
    }
    return indices;
  };

  interface RawPart {
    name: string;
    mesh: EditableMesh;
    color: string;
    roughness: number;
    metalness: number;
  }

  const rawParts: RawPart[] = [];
  let totalTriangles = 0;

  for (const nodeRef of meshNodes) {
    const gltfMesh = gltf.meshes[nodeRef.meshIndex];
    if (!gltfMesh?.primitives?.length) continue;

    for (let primIdx = 0; primIdx < gltfMesh.primitives.length; primIdx++) {
      const prim = gltfMesh.primitives[primIdx];
      if (prim.mode !== undefined && prim.mode !== 4) continue;
      const posAccessor = prim.attributes?.POSITION;
      if (typeof posAccessor !== 'number') continue;

      const rawPositions = readVec3Positions(posAccessor);
      const rawIndices =
        typeof prim.indices === 'number'
          ? readIndices(prim.indices)
          : rawPositions.map((_, idx) => idx);

      const triCount = Math.floor(rawIndices.length / 3);
      if (triCount <= 0) continue;
      totalTriangles += triCount;
      if (totalTriangles > MAX_TRIPO_TRIANGLES) {
        throw new Error(
          `El modelo de Tripo AI supera el límite seguro de ${MAX_TRIPO_TRIANGLES.toLocaleString()} triángulos.`,
        );
      }

      const partMesh = new EditableMesh();
      const vertexMap = new Map<string, string>();
      const getOrCreateVertex = (srcIdx: number): string | null => {
        const pt = rawPositions[srcIdx];
        if (!pt) return null;
        // Transform by node world matrix and convert GLTF Y-up to LOOPA Z-up [x, -z, y]
        const [wx, wy, wz] = transformPoint(nodeRef.world, pt[0], pt[1], pt[2]);
        const lx = wx;
        const ly = -wz;
        const lz = wy;
        const key = `${Math.round(lx * 1e4)},${Math.round(ly * 1e4)},${Math.round(lz * 1e4)}`;
        const existing = vertexMap.get(key);
        if (existing) return existing;
        const created = partMesh.addVertex(lx, ly, lz);
        vertexMap.set(key, created.id);
        return created.id;
      };

      for (let t = 0; t + 2 < rawIndices.length; t += 3) {
        const v0 = getOrCreateVertex(rawIndices[t]);
        const v1 = getOrCreateVertex(rawIndices[t + 1]);
        const v2 = getOrCreateVertex(rawIndices[t + 2]);
        if (v0 && v1 && v2 && v0 !== v1 && v1 !== v2 && v0 !== v2) {
          partMesh.addFace([v0, v1, v2]);
        }
      }

      if (partMesh.faces.length === 0) continue;

      const mat =
        typeof prim.material === 'number' ? gltf.materials?.[prim.material] : undefined;
      const baseFactor = mat?.pbrMetallicRoughness?.baseColorFactor;
      const color =
        Array.isArray(baseFactor) && baseFactor.length >= 3
          ? rgbToHex(baseFactor[0], baseFactor[1], baseFactor[2])
          : '#cbd5e1';
      const roughness =
        typeof mat?.pbrMetallicRoughness?.roughnessFactor === 'number'
          ? Math.max(0.05, Math.min(1, mat.pbrMetallicRoughness.roughnessFactor))
          : 0.48;
      const metalness =
        typeof mat?.pbrMetallicRoughness?.metallicFactor === 'number'
          ? Math.max(0, Math.min(1, mat.pbrMetallicRoughness.metallicFactor))
          : 0.08;

      rawParts.push({
        name:
          nodeRef.name?.trim() ||
          gltfMesh.name?.trim() ||
          `${modelName}_${rawParts.length + 1}`,
        mesh: partMesh,
        color,
        roughness,
        metalness,
      });
    }
  }

  if (rawParts.length === 0) {
    throw new Error('Tripo AI devolvió un archivo GLB sin triángulos utilizables.');
  }

  if (rawParts.length > MAX_PREVIEW_PARTS) {
    const coalesced = rawParts.slice(0, MAX_PREVIEW_PARTS - 1);
    const tailMesh = new EditableMesh();
    const idTransform = {
      position: [0, 0, 0] as Vec3,
      rotation: [0, 0, 0] as Vec3,
      scale: [1, 1, 1] as Vec3,
    };
    for (let i = MAX_PREVIEW_PARTS - 1; i < rawParts.length; i++) {
      appendTransformedMeshGeometry(
        tailMesh,
        rawParts[i].mesh,
        idTransform,
        idTransform,
      );
    }
    const lastTemplate = rawParts[MAX_PREVIEW_PARTS - 1];
    coalesced.push({
      name: `${modelName}_extra`,
      mesh: tailMesh,
      color: lastTemplate.color,
      roughness: lastTemplate.roughness,
      metalness: lastTemplate.metalness,
    });
    rawParts.length = 0;
    rawParts.push(...coalesced);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const part of rawParts) {
    for (const v of part.mesh.vertices) {
      const [x, y, z] = v.position;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  const sizeX = Math.max(0.001, maxX - minX);
  const sizeY = Math.max(0.001, maxY - minY);
  const sizeZ = Math.max(0.001, maxZ - minZ);
  const maxDim = Math.max(sizeX, sizeY, sizeZ);
  const scaleFactor = maxDim > 8 || maxDim < 0.3 ? 2.2 / maxDim : 1;
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const baseZ = minZ;

  const combined = new EditableMesh();
  const identityTransform = {
    position: [0, 0, 0] as Vec3,
    rotation: [0, 0, 0] as Vec3,
    scale: [1, 1, 1] as Vec3,
  };
  const previewParts: CodeGeneratedPart[] = [];

  for (const part of rawParts) {
    for (const v of part.mesh.vertices) {
      v.position = [
        Math.round((v.position[0] - centerX) * scaleFactor * 1e4) / 1e4,
        Math.round((v.position[1] - centerY) * scaleFactor * 1e4) / 1e4,
        Math.round((v.position[2] - baseZ) * scaleFactor * 1e4) / 1e4,
      ];
    }
    part.mesh.rebuildIndices();
    appendTransformedMeshGeometry(
      combined,
      part.mesh,
      identityTransform,
      identityTransform,
    );
    previewParts.push({
      id: part.name,
      name: part.name,
      mesh: part.mesh.toJSON(),
      transform: {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      color: part.color,
      roughness: part.roughness,
      metalness: part.metalness,
      shading: 'smooth',
    });
  }

  combined.rebuildIndices();
  const combinedJson = combined.toJSON();
  return {
    combinedMesh: combinedJson,
    previewParts,
    summaryLabel: `${combinedJson.vertices.length} vértices y ${combinedJson.faces.length} caras generadas directamente en 3D por Tripo AI`,
  };
}

function parseTripoHttpError(status: number, detail: string): Error {
  if (status === 401 || status === 403) {
    return new Error(
      'La clave TRIPO_API_KEY es inválida, expiró o no tiene créditos suficientes. Verifícala en Settings > Secrets.',
    );
  }
  if (status === 429) {
    return new Error(
      'Se alcanzó el límite de solicitudes o créditos de Tripo AI (HTTP 429). Espera unos momentos e intenta de nuevo.',
    );
  }
  return new Error(
    detail
      ? `Tripo AI devolvió un error (HTTP ${status}): ${detail.slice(0, 240)}`
      : `Tripo AI devolvió un error HTTP ${status}.`,
  );
}

async function uploadImageToTripo(params: {
  apiKey: string;
  mimeType: string;
  base64Data: string;
  name: string;
  fetchImpl: FetchLike;
}): Promise<string> {
  const bytes = Buffer.from(params.base64Data, 'base64');
  const formData = new FormData();
  const blob = new Blob([bytes], { type: params.mimeType || 'image/png' });
  formData.append('file', blob, params.name || 'reference.png');

  const response = await params.fetchImpl(`${TRIPO_API_BASE}/files`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: formData,
    signal: AbortSignal.timeout(TRIPO_HTTP_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw parseTripoHttpError(response.status, detail);
  }

  const parsed = (await response.json()) as {
    data?: { file_token?: string; image_token?: string };
  };
  const token = parsed.data?.file_token ?? parsed.data?.image_token;
  if (!token) {
    throw new Error('Tripo AI no devolvió el identificador de archivo tras subir la imagen.');
  }
  return token;
}

interface TripoLearnedHintItem {
  name?: string;
  summary?: string;
  boundsSize?: Vec3;
  geometryProfile?: {
    isLatheLike?: boolean;
  };
}

function formatTripoLearnedHint(
  examples?: TripoLearnedHintItem[],
): string | undefined {
  if (!examples || examples.length === 0) return undefined;
  const snippets: string[] = [];
  for (const ex of examples.slice(0, 2)) {
    const label = ex.name?.trim() || 'Ref';
    const bounds =
      ex.boundsSize && ex.boundsSize.length === 3
        ? ` [${ex.boundsSize.map((v) => Math.round(v * 100) / 100).join('x')}]`
        : '';
    const lathe = ex.geometryProfile?.isLatheLike ? ' perfil revolución' : '';
    const desc = ex.summary?.trim() ? `: ${ex.summary.trim().slice(0, 90)}` : '';
    snippets.push(`${label}${bounds}${lathe}${desc}`);
  }
  return snippets.join(' | ').slice(0, 240);
}

function buildTripoPrompt(prompt: string, learnedHint?: string): string {
  const trimmed = prompt.trim();
  if (!learnedHint) {
    return trimmed.slice(0, 1024);
  }
  const combined = `${trimmed} (Referencia BD: ${learnedHint})`;
  return combined.length <= 1024 ? combined : combined.slice(0, 1024);
}

function deriveShortTitle(prompt: string): string {
  const words = prompt
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:crea|genera|haz|modela)\s+(?:(?:un|una|el|la|unos|unas)\s+)?/i, '')
    .split(' ')
    .slice(0, 5)
    .join(' ');
  const cleaned = words || 'Modelo Tripo AI';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 60);
}

export function createTripoCodeGenerationAdapter(params: {
  apiKey: string;
  defaultModel?: string;
  fetchImpl?: FetchLike;
  pollIntervalMs?: number;
}): CodeGenerationAdapter {
  const fetchImpl = params.fetchImpl ?? fetch;
  const pollIntervalMs = params.pollIntervalMs ?? TRIPO_POLL_INTERVAL_MS;
  const fallbackModel = params.defaultModel ?? getModelOption('tripo').id;

  return {
    name: 'tripo',
    supportsImages: true,
    async generate(request) {
      const modelOption = getModelOption('tripo', request.model ?? fallbackModel);
      const startedAt = Date.now();
      const learnedHint = formatTripoLearnedHint(
        request.learnedExamples as TripoLearnedHintItem[] | undefined,
      );

      let taskEndpoint = `${TRIPO_API_BASE}/generation/text-to-model`;
      let taskPayload: Record<string, unknown> = {
        prompt: buildTripoPrompt(request.prompt, learnedHint),
        model: modelOption.id,
        face_limit: TRIPO_FACE_LIMIT,
      };

      if (request.referenceImages.length > 0) {
        const primaryImage = request.referenceImages[0];
        const fileToken = await uploadImageToTripo({
          apiKey: params.apiKey,
          mimeType: primaryImage.mimeType,
          base64Data: primaryImage.data,
          name: primaryImage.name,
          fetchImpl,
        });
        taskEndpoint = `${TRIPO_API_BASE}/generation/image-to-model`;
        taskPayload = {
          input: fileToken,
          model: modelOption.id,
          face_limit: TRIPO_FACE_LIMIT,
        };
      }

      const createResponse = await fetchImpl(taskEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(taskPayload),
        signal: AbortSignal.timeout(TRIPO_HTTP_TIMEOUT_MS),
      });

      if (!createResponse.ok) {
        const detail = await createResponse.text().catch(() => '');
        throw parseTripoHttpError(createResponse.status, detail);
      }

      const createData = (await createResponse.json()) as {
        code?: number;
        message?: string;
        data?: { task_id?: string };
      };
      const taskId = createData.data?.task_id;
      if (!taskId || !/^[a-zA-Z0-9_-]{4,128}$/.test(taskId)) {
        throw new Error(
          createData.message
            ? `Tripo AI rechazó la tarea: ${createData.message}`
            : 'Tripo AI no devolvió un ID de tarea válido.',
        );
      }

      let modelUrl: string | undefined;
      while (Date.now() - startedAt < TRIPO_TIMEOUT_MS) {
        let pollResponse = await fetchImpl(
          `${TRIPO_API_BASE}/tasks/${encodeURIComponent(taskId)}`,
          {
            headers: {
              Authorization: `Bearer ${params.apiKey}`,
            },
            signal: AbortSignal.timeout(TRIPO_HTTP_TIMEOUT_MS),
          },
        );
        if (pollResponse.status === 404) {
          pollResponse = await fetchImpl(
            `${TRIPO_API_BASE}/task/${encodeURIComponent(taskId)}`,
            {
              headers: {
                Authorization: `Bearer ${params.apiKey}`,
              },
              signal: AbortSignal.timeout(TRIPO_HTTP_TIMEOUT_MS),
            },
          );
        }

        if (!pollResponse.ok) {
          const detail = await pollResponse.text().catch(() => '');
          throw parseTripoHttpError(pollResponse.status, detail);
        }

        const pollJson = (await pollResponse.json()) as {
          data?: {
            status?: string;
            output?: {
              model_url?: string;
              pbr_model?: string;
              model?: string;
              base_model?: string;
            };
          };
        };

        const status = pollJson.data?.status?.toLowerCase();
        if (status === 'success') {
          modelUrl =
            pollJson.data?.output?.model_url ??
            pollJson.data?.output?.pbr_model ??
            pollJson.data?.output?.model ??
            pollJson.data?.output?.base_model;
          break;
        }
        if (status === 'failed' || status === 'cancelled' || status === 'banned' || status === 'expired') {
          throw new Error(`La generación 3D en Tripo AI finalizó con estado "${status}".`);
        }

        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }

      if (!modelUrl) {
        throw new Error(
          'Tripo AI tardó demasiado o no entregó la URL del archivo GLB.',
        );
      }
      if (!isSafeTripoDownloadUrl(modelUrl)) {
        throw new Error('La URL de descarga devuelta por Tripo AI no superó la validación de seguridad.');
      }

      const glbResponse = await fetchImpl(modelUrl, {
        signal: AbortSignal.timeout(TRIPO_HTTP_TIMEOUT_MS),
      });
      if (!glbResponse.ok) {
        throw new Error(`No se pudo descargar el modelo GLB desde Tripo AI (HTTP ${glbResponse.status}).`);
      }

      const contentLengthHeader = Number(glbResponse.headers?.get?.('content-length') ?? 0);
      if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_GLB_BYTES) {
        throw new Error('El modelo GLB generado por Tripo AI supera el límite permitido de 25 MB.');
      }

      const glbBuffer = await glbResponse.arrayBuffer();
      if (glbBuffer.byteLength > MAX_GLB_BYTES) {
        throw new Error('El modelo GLB generado por Tripo AI supera el límite permitido de 25 MB.');
      }

      const shortTitle = deriveShortTitle(request.prompt);
      const parsed = parseGlbBufferToLoopaMesh(glbBuffer, shortTitle);

      // Combine directly into a LOOPA design matching the sandbox contract
      const design = createProceduralGeometryDesign({
        id: `tripo_${Date.now().toString(36)}`,
        name: shortTitle,
        summary: `${shortTitle}: ${parsed.summaryLabel} (${modelOption.label}).`,
        language: 'json',
        proceduralCode: JSON.stringify(
          {
            name: shortTitle,
            generator: 'Tripo AI',
            model: modelOption.id,
            partCount: parsed.previewParts.length,
            vertexCount: parsed.combinedMesh.vertices.length,
            faceCount: parsed.combinedMesh.faces.length,
          },
          null,
          2,
        ),
        previewParts: parsed.previewParts,
      });

      return serializeLoopaCodeModel({
        ...design,
        mesh: parsed.combinedMesh,
      });
    },
  };
}
