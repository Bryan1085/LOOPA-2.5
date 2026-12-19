/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { EditableMesh, SerializedEditableMesh, Vec3 } from '../mesh/EditableMesh';
import {
  csgDifferencePolygons,
  csgPolygonsToEditableMesh,
  csgUnionPolygons,
  editableMeshToCsgPolygons,
  transformMeshToLocalSpace,
  weldCloseVerticesSafe,
} from './booleanCsg';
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
  let cutterNegativeScale = false;
  if (options.ownerTransform && options.cutterTransform) {
    const xformRes = transformMeshToLocalSpace(
      meshB,
      options.ownerTransform,
      options.cutterTransform,
    );
    cutterNegativeScale = xformRes.negativeScale;
  }

  // Exact CSG path for DIFFERENCE (Function #1)
  if (p.operation === 'difference') {
    const eps = p.overlapThreshold > 0 ? Math.max(1e-6, Math.min(1e-4, p.overlapThreshold * 0.1)) : 1e-5;
    const polysA = editableMeshToCsgPolygons(meshA, {
      fromCutter: false,
      epsilon: eps,
    });
    const polysB = editableMeshToCsgPolygons(meshB, {
      fromCutter: true,
      reverseWinding: cutterNegativeScale,
      epsilon: eps,
    });

    const diffPolys = csgDifferencePolygons(polysA, polysB, eps);
    if (diffPolys.length === 0) {
      const emptyMesh = new EditableMesh();
      return {
        mesh: emptyMesh.toJSON(),
        diagnostic: {
          ...defaultDiag,
          status: 'warning',
          vertexCount: 0,
          edgeCount: 0,
          faceCount: 0,
          message: 'La operación de diferencia eliminó toda la geometría del objeto.',
        },
      };
    }

    const diffMesh = csgPolygonsToEditableMesh(diffPolys, {
      materialHandling: p.materialHandling,
      weldEpsilon: eps,
    });

    if (diffMesh.faces.length === 0) {
      return {
        mesh: diffMesh.toJSON(),
        diagnostic: {
          ...defaultDiag,
          status: 'warning',
          vertexCount: 0,
          edgeCount: 0,
          faceCount: 0,
          message: 'La operación de diferencia resultó en una geometría vacía.',
        },
      };
    }

    const nonManifoldEdges = diffMesh.edges.filter(
      (e) => diffMesh.getFacesForEdge(e.id).length !== 2,
    ).length;
    const ngonCount = diffMesh.faces.filter((f) => f.vertexIds.length > 4).length;
    const triangleCount = diffMesh.faces.filter((f) => f.vertexIds.length === 3).length;

    return {
      mesh: diffMesh.toJSON(),
      diagnostic: {
        ...defaultDiag,
        vertexCount: diffMesh.vertices.length,
        edgeCount: diffMesh.edges.length,
        faceCount: diffMesh.faces.length,
        ngonCount,
        triangleCount,
        nonManifoldEdges,
      },
    };
  }

  // Exact CSG path for UNION (Function #2)
  if (p.operation === 'union') {
    const eps = p.overlapThreshold > 0 ? Math.max(1e-6, Math.min(1e-4, p.overlapThreshold * 0.1)) : 1e-5;
    const polysA = editableMeshToCsgPolygons(meshA, {
      fromCutter: false,
      epsilon: eps,
    });
    const polysB = editableMeshToCsgPolygons(meshB, {
      fromCutter: true,
      reverseWinding: cutterNegativeScale,
      epsilon: eps,
    });

    const unionPolys = csgUnionPolygons(polysA, polysB, eps);
    if (unionPolys.length === 0) {
      return {
        mesh: baseMesh,
        diagnostic: {
          ...defaultDiag,
          status: 'warning',
          message: 'La operación de unión resultó en una geometría vacía.',
        },
      };
    }

    let unionMesh = csgPolygonsToEditableMesh(unionPolys, {
      materialHandling: p.materialHandling,
      weldEpsilon: eps,
    });

    // When applying the modifier, safely merge very close vertices without deforming the mesh
    let mergedMsg: string | undefined;
    if (options.isApplying) {
      const mergeDist = Math.max(0.002, Math.min(0.02, Math.max(p.overlapThreshold * 2, 0.0025)));
      const welded = weldCloseVerticesSafe(unionMesh, mergeDist);
      if (welded.mergedCount > 0 && welded.mesh.faces.length > 0) {
        unionMesh = welded.mesh;
        mergedMsg = `Unión aplicada: ${welded.mergedCount} vértices cercanos unidos.`;
      }
    }

    if (unionMesh.faces.length === 0) {
      return {
        mesh: baseMesh,
        diagnostic: {
          ...defaultDiag,
          status: 'warning',
          message: 'La operación de unión resultó en una geometría vacía.',
        },
      };
    }

    const nonManifoldEdges = unionMesh.edges.filter(
      (e) => unionMesh.getFacesForEdge(e.id).length !== 2,
    ).length;
    const ngonCount = unionMesh.faces.filter((f) => f.vertexIds.length > 4).length;
    const triangleCount = unionMesh.faces.filter((f) => f.vertexIds.length === 3).length;

    return {
      mesh: unionMesh.toJSON(),
      diagnostic: {
        ...defaultDiag,
        status: defaultDiag.status,
        message: mergedMsg ?? defaultDiag.message,
        vertexCount: unionMesh.vertices.length,
        edgeCount: unionMesh.edges.length,
        faceCount: unionMesh.faces.length,
        ngonCount,
        triangleCount,
        nonManifoldEdges,
      },
    };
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
    return {
      mesh: resultMesh.toJSON(),
      diagnostic: {
        ...defaultDiag,
        status: 'warning',
        message: 'Los objetos no se intersectan (Intersección vacía).',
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
