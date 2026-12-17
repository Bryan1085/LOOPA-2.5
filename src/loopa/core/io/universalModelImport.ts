import * as THREE from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import type { CodeGeneratedPart } from '../code/codeGeometryTypes';
import { EditableMesh, type SerializedEditableMesh, type Vec3 } from '../mesh/EditableMesh';
import { appendTransformedMeshGeometry } from '../mesh/operations';
import { parseGlbBuffer } from './glbImport';
import {
  buildEditableMeshFromBufferGeometry,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_TRIANGLES,
  ProgressCallback,
  stripFileExtension,
  yieldToMainThread,
} from './meshUtils';
import { type ImportedMeshPart, parseObjContent } from './objImport';
import { parseStlBuffer } from './stlImport';

export const UNIVERSAL_MODEL_EXTENSIONS = [
  'obj',
  'stl',
  'fbx',
  'dae',
  'glb',
  'gltf',
  'ply',
] as const;

export type UniversalModelExtension = (typeof UNIVERSAL_MODEL_EXTENSIONS)[number];

export const UNIVERSAL_MODEL_ACCEPT = UNIVERSAL_MODEL_EXTENSIONS.map(
  (ext) => `.${ext}`,
).join(',');

export interface UniversalImportedModel {
  name: string;
  extension: UniversalModelExtension;
  mesh: SerializedEditableMesh;
  previewParts: CodeGeneratedPart[];
  partCount: number;
  vertexCount: number;
  faceCount: number;
  boundsSize: Vec3;
  warnings: string[];
}

function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function isSupportedExtension(ext: string): ext is UniversalModelExtension {
  return (UNIVERSAL_MODEL_EXTENSIONS as readonly string[]).includes(ext);
}

function extractColorFromThreeMaterial(
  mat: THREE.Material | THREE.Material[] | undefined,
): { color: string; roughness: number; metalness: number } {
  const first = Array.isArray(mat) ? mat[0] : mat;
  let color = '#9aa0a6';
  let roughness = 0.52;
  let metalness = 0.08;

  if (first && 'color' in first && first.color instanceof THREE.Color) {
    color = `#${first.color.getHexString()}`;
  }
  if (first && 'roughness' in first && typeof first.roughness === 'number') {
    roughness = Math.max(0.04, Math.min(1, first.roughness));
  }
  if (first && 'metalness' in first && typeof first.metalness === 'number') {
    metalness = Math.max(0, Math.min(1, first.metalness));
  }
  return { color, roughness, metalness };
}

async function collectPartsFromThreeObjectRoot(
  root: THREE.Object3D,
  baseName: string,
  formatLabel: string,
  onProgress?: ProgressCallback,
): Promise<ImportedMeshPart[]> {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      meshes.push(obj);
    }
  });

  if (meshes.length === 0) {
    throw new Error(
      `El archivo ${formatLabel.toUpperCase()} no contiene geometría de malla 3D.`,
    );
  }

  const parts: ImportedMeshPart[] = [];
  let totalTriangles = 0;

  for (let i = 0; i < meshes.length; i++) {
    const source = meshes[i];
    source.updateWorldMatrix(true, false);
    const geometry = source.geometry.clone();
    geometry.applyMatrix4(source.matrixWorld);

    const posAttr = geometry.getAttribute('position');
    const idxAttr = geometry.getIndex();
    const triCount = idxAttr
      ? Math.floor(idxAttr.count / 3)
      : posAttr
        ? Math.floor(posAttr.count / 3)
        : 0;
    if (triCount <= 0) {
      geometry.dispose();
      continue;
    }

    totalTriangles += triCount;
    if (totalTriangles > MAX_IMPORT_TRIANGLES) {
      geometry.dispose();
      throw new Error(
        `El modelo ${formatLabel.toUpperCase()} supera el límite seguro de ${MAX_IMPORT_TRIANGLES.toLocaleString()} triángulos.`,
      );
    }

    if (!geometry.getAttribute('normal')) {
      geometry.computeVertexNormals();
    }

    const built = await buildEditableMeshFromBufferGeometry(geometry, {
      scale: 1,
      weldTolerance: 1e-5,
      onProgress: (p, label) => {
        onProgress?.(0.2 + ((i + p) / meshes.length) * 0.72, label);
      },
    });
    geometry.dispose();

    const matInfo = extractColorFromThreeMaterial(source.material);
    parts.push({
      name: source.name?.trim() || (meshes.length === 1 ? baseName : `${baseName}_${i + 1}`),
      mesh: built.mesh,
      material: {
        color: matInfo.color,
        roughness: matInfo.roughness,
        metalness: matInfo.metalness,
      },
    });

    if (i > 0 && i % 4 === 0) {
      await yieldToMainThread();
    }
  }

  if (parts.length === 0) {
    throw new Error(
      `No se encontraron caras 3D válidas dentro del archivo ${formatLabel.toUpperCase()}.`,
    );
  }
  return parts;
}

function normalizeImportedPartsOrientationAndScale(
  parts: ImportedMeshPart[],
  extension: UniversalModelExtension,
): {
  combinedMesh: SerializedEditableMesh;
  previewParts: CodeGeneratedPart[];
  boundsSize: Vec3;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const part of parts) {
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

  const rawSizeX = Math.max(0.001, maxX - minX);
  const rawSizeY = Math.max(0.001, maxY - minY);
  const rawSizeZ = Math.max(0.001, maxZ - minZ);

  // Convert Y-up web formats (GLB/GLTF/FBX/DAE) or clearly vertical-Y OBJs/PLYs to LOOPA Z-up
  const forceYUpToZUp =
    extension === 'glb' ||
    extension === 'gltf' ||
    extension === 'fbx' ||
    extension === 'dae' ||
    ((extension === 'obj' || extension === 'ply') &&
      rawSizeY > Math.max(rawSizeX, rawSizeZ) * 1.25);

  if (forceYUpToZUp) {
    for (const part of parts) {
      for (const v of part.mesh.vertices) {
        const [x, y, z] = v.position;
        v.position = [x, -z, y];
      }
      part.mesh.clearCustomNormals();
    }
    minX = Infinity;
    maxX = -Infinity;
    minY = Infinity;
    maxY = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
    for (const part of parts) {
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
  }

  const sizeX = Math.max(0.001, maxX - minX);
  const sizeY = Math.max(0.001, maxY - minY);
  const sizeZ = Math.max(0.001, maxZ - minZ);
  const maxDim = Math.max(sizeX, sizeY, sizeZ);

  // Normalize extreme millimeter/centimeter web exports into a viewport-friendly ~2.4m scale
  const scaleFactor =
    maxDim > 10 || maxDim < 0.25 ? 2.4 / maxDim : 1;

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

  for (const part of parts) {
    const normalized = part.mesh.clone();
    for (const v of normalized.vertices) {
      v.position = [
        (v.position[0] - centerX) * scaleFactor,
        (v.position[1] - centerY) * scaleFactor,
        (v.position[2] - baseZ) * scaleFactor,
      ];
    }
    normalized.clearCustomNormals();
    normalized.rebuildIndices();

    appendTransformedMeshGeometry(
      combined,
      normalized,
      identityTransform,
      identityTransform,
    );

    previewParts.push({
      id: part.name,
      name: part.name,
      mesh: normalized.toJSON(),
      transform: {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      color: part.material.color ?? '#9aa0a6',
      roughness: part.material.roughness ?? 0.52,
      metalness: part.material.metalness ?? 0.08,
      shading: 'smooth',
    });
  }

  combined.rebuildIndices();
  const combinedSerialized = combined.toJSON();
  const round4 = (n: number) => Math.round(n * 10000) / 10000;
  const boundsSize: Vec3 = [
    round4(sizeX * scaleFactor),
    round4(sizeY * scaleFactor),
    round4(sizeZ * scaleFactor),
  ];

  return {
    combinedMesh: combinedSerialized,
    previewParts,
    boundsSize,
  };
}

export async function importUniversal3dModelFile(
  file: File,
  options: { onProgress?: ProgressCallback } = {},
): Promise<UniversalImportedModel> {
  const ext = getFileExtension(file.name);
  if (!isSupportedExtension(ext)) {
    throw new Error(
      `Formato ".${ext || '?'}" no soportado. Usa OBJ, STL, FBX, DAE, GLB, GLTF o PLY.`,
    );
  }
  if (file.size <= 0) {
    throw new Error('El archivo seleccionado está vacío.');
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('El archivo supera el límite máximo permitido de 64 MB.');
  }

  const baseName = stripFileExtension(file.name);
  const warnings: string[] = [];
  let parts: ImportedMeshPart[] = [];

  if (ext === 'obj') {
    const objText = await file.text();
    const parsed = await parseObjContent(objText, file.name, {
      onProgress: options.onProgress,
    });
    parts = parsed.parts;
    warnings.push(...parsed.warnings);
  } else if (ext === 'stl') {
    const buffer = await file.arrayBuffer();
    const parsed = await parseStlBuffer(buffer, file.name, {
      onProgress: options.onProgress,
    });
    parts = [
      {
        name: parsed.name,
        mesh: parsed.mesh,
        material: parsed.material,
      },
    ];
    warnings.push(...parsed.warnings);
  } else if (ext === 'glb') {
    const buffer = await file.arrayBuffer();
    const parsed = await parseGlbBuffer(buffer, file.name, {
      onProgress: options.onProgress,
    });
    parts = parsed.parts;
    warnings.push(...parsed.warnings);
  } else if (ext === 'gltf') {
    options.onProgress?.(0.1, 'Analizando archivo GLTF...');
    const gltfText = await file.text();
    const gltf = await new Promise<{ scene: THREE.Object3D }>((resolve, reject) => {
      new GLTFLoader().parse(
        gltfText,
        '',
        (res) => resolve(res as unknown as { scene: THREE.Object3D }),
        (err) => reject(err instanceof Error ? err : new Error(String(err))),
      );
    });
    parts = await collectPartsFromThreeObjectRoot(
      gltf.scene,
      baseName,
      'GLTF',
      options.onProgress,
    );
  } else if (ext === 'fbx') {
    options.onProgress?.(0.1, 'Decodificando archivo FBX...');
    const buffer = await file.arrayBuffer();
    let root: THREE.Group;
    try {
      root = new FBXLoader().parse(buffer, '');
    } catch (err) {
      throw new Error(
        err instanceof Error && err.message
          ? `No se pudo leer el archivo FBX: ${err.message}`
          : 'No se pudo leer la geometría del archivo FBX.',
      );
    }
    parts = await collectPartsFromThreeObjectRoot(
      root,
      baseName,
      'FBX',
      options.onProgress,
    );
  } else if (ext === 'dae') {
    options.onProgress?.(0.1, 'Analizando escena Collada (DAE)...');
    const daeText = await file.text();
    let collada: { scene: THREE.Object3D };
    try {
      collada = new ColladaLoader().parse(daeText, '') as unknown as {
        scene: THREE.Object3D;
      };
    } catch (err) {
      throw new Error(
        err instanceof Error && err.message
          ? `No se pudo leer el archivo DAE: ${err.message}`
          : 'No se pudo interpretar el archivo Collada (.dae).',
      );
    }
    parts = await collectPartsFromThreeObjectRoot(
      collada.scene,
      baseName,
      'DAE',
      options.onProgress,
    );
  } else if (ext === 'ply') {
    options.onProgress?.(0.1, 'Decodificando malla PLY...');
    const buffer = await file.arrayBuffer();
    let geometry: THREE.BufferGeometry;
    try {
      geometry = new PLYLoader().parse(buffer);
    } catch {
      throw new Error('No se pudo leer la geometría del archivo PLY.');
    }
    if (!geometry.getAttribute('normal')) {
      geometry.computeVertexNormals();
    }
    const built = await buildEditableMeshFromBufferGeometry(geometry, {
      scale: 1,
      weldTolerance: 1e-5,
      onProgress: options.onProgress,
    });
    geometry.dispose();
    parts = [
      {
        name: baseName,
        mesh: built.mesh,
        material: { color: '#9aa0a6', roughness: 0.52, metalness: 0.08 },
      },
    ];
  }

  const normalized = normalizeImportedPartsOrientationAndScale(parts, ext);
  options.onProgress?.(1, `${ext.toUpperCase()} listo`);

  return {
    name: baseName,
    extension: ext,
    mesh: normalized.combinedMesh,
    previewParts: normalized.previewParts,
    partCount: normalized.previewParts.length,
    vertexCount: normalized.combinedMesh.vertices.length,
    faceCount: normalized.combinedMesh.faces.length,
    boundsSize: normalized.boundsSize,
    warnings,
  };
}
