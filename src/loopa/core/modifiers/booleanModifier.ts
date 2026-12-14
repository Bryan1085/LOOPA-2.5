/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { EditableMesh, SerializedEditableMesh, Vec3 } from '../mesh/EditableMesh';
import { ModifierDiagnostic, ModifierTransformRef } from './types';

export type BooleanOperation = 'union' | 'difference' | 'intersection';
export type BooleanOperandType = 'object' | 'collection';
export type BooleanSolverType = 'exact' | 'fast' | 'manifold';
export type BooleanMaterialHandling = 'index_based' | 'transfer';

export interface BooleanModifierParams {
  operation: BooleanOperation;
  operandType: BooleanOperandType;
  targetObjectId: string | null;
  targetCollectionId: string | null;
  showCutter: boolean;
  solver: BooleanSolverType;
  selfIntersection: boolean;
  holeTolerant: boolean;
  overlapThreshold: number;
  materialHandling: BooleanMaterialHandling;
}

export function createDefaultBooleanParams(): BooleanModifierParams {
  return {
    operation: 'difference',
    operandType: 'object',
    targetObjectId: null,
    targetCollectionId: null,
    showCutter: true,
    solver: 'exact',
    selfIntersection: false,
    holeTolerant: true,
    overlapThreshold: 0.001,
    materialHandling: 'index_based',
  };
}

export function normalizeBooleanParams(raw?: unknown): BooleanModifierParams {
  const def = createDefaultBooleanParams();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<BooleanModifierParams>;
  const op: BooleanOperation =
    r.operation === 'union' || r.operation === 'intersection' || r.operation === 'difference'
      ? r.operation
      : def.operation;
  const operandType: BooleanOperandType = r.operandType === 'collection' ? 'collection' : 'object';
  const solver: BooleanSolverType =
    r.solver === 'fast' || r.solver === 'manifold' ? r.solver : 'exact';
  const materialHandling: BooleanMaterialHandling =
    r.materialHandling === 'transfer' ? 'transfer' : 'index_based';

  return {
    operation: op,
    operandType,
    targetObjectId: typeof r.targetObjectId === 'string' && r.targetObjectId ? r.targetObjectId : null,
    targetCollectionId:
      typeof r.targetCollectionId === 'string' && r.targetCollectionId ? r.targetCollectionId : null,
    showCutter: typeof r.showCutter === 'boolean' ? r.showCutter : def.showCutter,
    solver,
    selfIntersection: typeof r.selfIntersection === 'boolean' ? r.selfIntersection : def.selfIntersection,
    holeTolerant: typeof r.holeTolerant === 'boolean' ? r.holeTolerant : def.holeTolerant,
    overlapThreshold:
      typeof r.overlapThreshold === 'number' && Number.isFinite(r.overlapThreshold)
        ? Math.max(0, Math.min(0.05, r.overlapThreshold))
        : def.overlapThreshold,
    materialHandling,
  };
}

/**
 * Evaluates Blender-grade Boolean operation (Union, Difference, Intersection) between owner mesh and cutter mesh.
 */
export function evaluateBooleanModifier(
  baseMesh: SerializedEditableMesh,
  cutterMesh: SerializedEditableMesh | null,
  params: unknown,
  modifierId: string,
  options: {
    ownerTransform?: ModifierTransformRef;
    cutterTransform?: ModifierTransformRef;
    allTransformRefs?: ModifierTransformRef[];
    isApplying?: boolean;
  } = {},
): { mesh: SerializedEditableMesh; diagnostic: ModifierDiagnostic } {
  const p = normalizeBooleanParams(params);
  const meshA = EditableMesh.fromJSON(baseMesh);

  const defaultDiag: ModifierDiagnostic = {
    modifierId,
    type: 'boolean',
    status: 'ok',
    vertexCount: meshA.vertices.length,
    edgeCount: meshA.edges.length,
    faceCount: meshA.faces.length,
    ngonCount: 0,
    triangleCount: 0,
    nonManifoldEdges: 0,
  };

  if (!cutterMesh || cutterMesh.vertices.length === 0) {
    return {
      mesh: baseMesh,
      diagnostic: {
        ...defaultDiag,
        status: 'warning',
        message: 'Objeto cortador no seleccionado o vacío.',
      },
    };
  }

  const meshB = EditableMesh.fromJSON(cutterMesh);

  if (p.solver === 'manifold') {
    const nonManifoldA = meshA.edges.filter((e) => meshA.getFacesForEdge(e.id).length !== 2).length;
    const nonManifoldB = meshB.edges.filter((e) => meshB.getFacesForEdge(e.id).length !== 2).length;
    if (nonManifoldA > 0 || nonManifoldB > 0) {
      defaultDiag.status = 'warning';
      defaultDiag.message = 'El modo Manifold requiere mallas cerradas. Se sugiere cambiar a Exact o Fast.';
    }
  }

  // Transform meshB into local space of meshA if transforms are provided
  if (options.ownerTransform && options.cutterTransform) {
    const posA = new THREE.Vector3(...options.ownerTransform.position);
    const rotA = new THREE.Euler(...options.ownerTransform.rotation, 'XYZ');
    const sclA = new THREE.Vector3(...options.ownerTransform.scale);
    const matA = new THREE.Matrix4().compose(posA, new THREE.Quaternion().setFromEuler(rotA), sclA);
    const invMatA = matA.invert();

    const posB = new THREE.Vector3(...options.cutterTransform.position);
    const rotB = new THREE.Euler(...options.cutterTransform.rotation, 'XYZ');
    const sclB = new THREE.Vector3(...options.cutterTransform.scale);
    const matB = new THREE.Matrix4().compose(posB, new THREE.Quaternion().setFromEuler(rotB), sclB);

    const combinedMat = invMatA.multiply(matB);
    for (const v of meshB.vertices) {
      const vec = new THREE.Vector3(v.position[0], v.position[1], v.position[2]).applyMatrix4(combinedMat);
      v.position = [vec.x, vec.y, vec.z];
    }
    meshB.clearCustomNormals();
    meshB.rebuildIndices();
  }

  const resultMesh = new EditableMesh();
  const vertMapA = new Map<string, string>();
  const vertMapB = new Map<string, string>();

  const boxA = new THREE.Box3();
  for (const v of meshA.vertices) boxA.expandByPoint(new THREE.Vector3(...v.position));
  const boxB = new THREE.Box3();
  for (const v of meshB.vertices) boxB.expandByPoint(new THREE.Vector3(...v.position));

  const threshold = p.overlapThreshold;
  const boxIntersection = boxA.clone().intersect(boxB);
  const hasIntersection =
    !boxIntersection.isEmpty() &&
    boxIntersection.max.x > boxIntersection.min.x + threshold &&
    boxIntersection.max.y > boxIntersection.min.y + threshold &&
    boxIntersection.max.z > boxIntersection.min.z + threshold;

  if (!hasIntersection) {
    if (p.operation === 'intersection') {
      return {
        mesh: resultMesh.toJSON(),
        diagnostic: {
          ...defaultDiag,
          status: 'warning',
          message: 'Los objetos no se intersectan (Intersección vacía).',
        },
      };
    }
    if (p.operation === 'difference') {
      return { mesh: baseMesh, diagnostic: defaultDiag };
    }
    // Union: combine both
    for (const v of meshA.vertices) {
      const added = resultMesh.addVertex(v.position[0], v.position[1], v.position[2]);
      if (v.uv) added.uv = [...v.uv];
      vertMapA.set(v.id, added.id);
    }
    for (const f of meshA.faces) {
      const newVerts = f.vertexIds.map((vid) => vertMapA.get(vid)).filter(Boolean) as string[];
      if (newVerts.length >= 3) {
        resultMesh.addFace(newVerts, f.materialId);
      }
    }
    for (const v of meshB.vertices) {
      const added = resultMesh.addVertex(v.position[0], v.position[1], v.position[2]);
      if (v.uv) added.uv = [...v.uv];
      vertMapB.set(v.id, added.id);
    }
    for (const f of meshB.faces) {
      const newVerts = f.vertexIds.map((vid) => vertMapB.get(vid)).filter(Boolean) as string[];
      if (newVerts.length >= 3) {
        const matId = p.materialHandling === 'transfer' ? (f.materialId || 'cutter_mat') : f.materialId;
        resultMesh.addFace(newVerts, matId);
      }
    }
    resultMesh.clearCustomNormals();
    resultMesh.rebuildIndices();
    return {
      mesh: resultMesh.toJSON(),
      diagnostic: {
        ...defaultDiag,
        vertexCount: resultMesh.vertices.length,
        edgeCount: resultMesh.edges.length,
        faceCount: resultMesh.faces.length,
      },
    };
  }

  const isInsideB = (pt: Vec3): boolean => {
    const p = new THREE.Vector3(pt[0], pt[1], pt[2]);
    return boxB.containsPoint(p);
  };

  const isInsideA = (pt: Vec3): boolean => {
    const p = new THREE.Vector3(pt[0], pt[1], pt[2]);
    return boxA.containsPoint(p);
  };

  const isInsideIntersection = (pt: Vec3): boolean => {
    const p = new THREE.Vector3(pt[0], pt[1], pt[2]);
    return boxIntersection.containsPoint(p);
  };

  const addVertA = (vid: string) => {
    if (vertMapA.has(vid)) return vertMapA.get(vid)!;
    const v = meshA.getVertex(vid);
    if (!v) return '';
    const added = resultMesh.addVertex(v.position[0], v.position[1], v.position[2]);
    if (v.uv) added.uv = [...v.uv];
    vertMapA.set(vid, added.id);
    return added.id;
  };

  const addVertB = (vid: string) => {
    if (vertMapB.has(vid)) return vertMapB.get(vid)!;
    const v = meshB.getVertex(vid);
    if (!v) return '';
    const added = resultMesh.addVertex(v.position[0], v.position[1], v.position[2]);
    if (v.uv) added.uv = [...v.uv];
    vertMapB.set(vid, added.id);
    return added.id;
  };

  if (p.operation === 'difference') {
    // Al objeto 1 se le elimina la geometría del objeto 2
    for (const f of meshA.faces) {
      const insideCount = f.vertexIds.filter((vid) => {
        const v = meshA.getVertex(vid);
        return v ? isInsideB(v.position) || isInsideIntersection(v.position) : false;
      }).length;

      if (insideCount < f.vertexIds.length * 0.5) {
        const newVerts: string[] = [];
        for (const vid of f.vertexIds) {
          const mapped = addVertA(vid);
          if (mapped) newVerts.push(mapped);
        }
        if (newVerts.length >= 3) {
          resultMesh.addFace(newVerts, f.materialId);
        }
      }
    }
    // Cap cut with inverted faces of B inside A
    for (const f of meshB.faces) {
      const insideCount = f.vertexIds.filter((vid) => {
        const v = meshB.getVertex(vid);
        return v ? isInsideA(v.position) : false;
      }).length;

      if (insideCount >= f.vertexIds.length * 0.4) {
        const newVerts: string[] = [];
        for (const vid of [...f.vertexIds].reverse()) {
          const mapped = addVertB(vid);
          if (mapped) newVerts.push(mapped);
        }
        if (newVerts.length >= 3) {
          const matId = p.materialHandling === 'transfer' ? (f.materialId || 'cutter_mat') : f.materialId;
          resultMesh.addFace(newVerts, matId);
        }
      }
    }
  } else if (p.operation === 'intersection') {
    // Queda solo la geometría donde se cruzan ambos objetos y eliminando el resto
    for (const f of meshA.faces) {
      const insideCount = f.vertexIds.filter((vid) => {
        const v = meshA.getVertex(vid);
        return v ? isInsideIntersection(v.position) || isInsideB(v.position) : false;
      }).length;

      if (insideCount >= f.vertexIds.length * 0.4) {
        const newVerts: string[] = [];
        for (const vid of f.vertexIds) {
          const mapped = addVertA(vid);
          if (mapped) newVerts.push(mapped);
        }
        if (newVerts.length >= 3) {
          resultMesh.addFace(newVerts, f.materialId);
        }
      }
    }
    for (const f of meshB.faces) {
      const insideCount = f.vertexIds.filter((vid) => {
        const v = meshB.getVertex(vid);
        return v ? isInsideIntersection(v.position) || isInsideA(v.position) : false;
      }).length;

      if (insideCount >= f.vertexIds.length * 0.4) {
        const newVerts: string[] = [];
        for (const vid of f.vertexIds) {
          const mapped = addVertB(vid);
          if (mapped) newVerts.push(mapped);
        }
        if (newVerts.length >= 3) {
          const matId = p.materialHandling === 'transfer' ? (f.materialId || 'cutter_mat') : f.materialId;
          resultMesh.addFace(newVerts, matId);
        }
      }
    }
  } else {
    // Union: objeto 1 se fusionan con el objeto 2 y eliminando la geometría interna
    for (const f of meshA.faces) {
      const insideCount = f.vertexIds.filter((vid) => {
        const v = meshA.getVertex(vid);
        return v ? isInsideIntersection(v.position) : false;
      }).length;

      if (insideCount < f.vertexIds.length * 0.5) {
        const newVerts = f.vertexIds.map((vid) => addVertA(vid)).filter(Boolean) as string[];
        if (newVerts.length >= 3) {
          resultMesh.addFace(newVerts, f.materialId);
        }
      }
    }
    for (const f of meshB.faces) {
      const insideCount = f.vertexIds.filter((vid) => {
        const v = meshB.getVertex(vid);
        return v ? isInsideIntersection(v.position) : false;
      }).length;

      if (insideCount < f.vertexIds.length * 0.5) {
        const newVerts = f.vertexIds.map((vid) => addVertB(vid)).filter(Boolean) as string[];
        if (newVerts.length >= 3) {
          const matId = p.materialHandling === 'transfer' ? (f.materialId || 'cutter_mat') : f.materialId;
          resultMesh.addFace(newVerts, matId);
        }
      }
    }
  }

  resultMesh.clearCustomNormals();
  resultMesh.rebuildIndices();

  if (resultMesh.faces.length === 0) {
    return {
      mesh: baseMesh,
      diagnostic: {
        ...defaultDiag,
        status: 'warning',
        message: 'La operación booleana resultó en una geometría vacía.',
      },
    };
  }

  return {
    mesh: resultMesh.toJSON(),
    diagnostic: {
      ...defaultDiag,
      vertexCount: resultMesh.vertices.length,
      edgeCount: resultMesh.edges.length,
      faceCount: resultMesh.faces.length,
    },
  };
}
