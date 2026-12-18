import {
  canonicalEdgeKey,
  EditableMesh,
  MeshFace,
  SerializedEditableMesh,
  Vec3,
} from '../mesh/EditableMesh';
import { isFaceDegenerate } from '../mesh/normals';
import {
  BevelModifierParams,
  ModifierDiagnostic,
  normalizeBevelParams,
  TABLET_BEVEL_FACE_BUDGET,
} from './types';

export interface BevelEvaluationResult {
  mesh: SerializedEditableMesh;
  diagnostic: ModifierDiagnostic;
}

function subVec(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function addVec(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scaleVec(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function dotVec(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function crossVec(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function lenVec(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

function normVec(a: Vec3, fallback: Vec3 = [0, 0, 1]): Vec3 {
  const l = lenVec(a);
  if (l < 1e-8) return fallback;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function computePolygonNewellNormal(
  mesh: EditableMesh,
  vertexIds: string[],
): Vec3 {
  const n = vertexIds.length;
  if (n < 3) return [0, 0, 1];
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < n; i++) {
    const a = mesh.getVertex(vertexIds[i])?.position;
    const b = mesh.getVertex(vertexIds[(i + 1) % n])?.position;
    if (!a || !b) continue;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return normVec([nx, ny, nz], [0, 0, 1]);
}

function computePolygonRawArea2(
  mesh: EditableMesh,
  vertexIds: string[],
): number {
  const n = vertexIds.length;
  if (n < 3) return 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < n; i++) {
    const a = mesh.getVertex(vertexIds[i])?.position;
    const b = mesh.getVertex(vertexIds[(i + 1) % n])?.position;
    if (!a || !b) return 0;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return Math.hypot(nx, ny, nz);
}

/**
 * Rational quadratic Bezier profile evaluator mapped cleanly to Blender's profile [0.05..1.0]:
 * - profile = 0.5  => w = 1/sqrt(2) (exact circular arc on 90° edges)
 * - profile = 0.25 => straight flat chamfer
 * - profile < 0.25 => concave arc
 * - profile = 1.0  => sharp corner hugging origPos
 */
function evalProfilePoint(
  pA: Vec3,
  pB: Vec3,
  pOrig: Vec3,
  t: number,
  profile: number,
): Vec3 {
  if (Math.abs(profile - 0.25) < 1e-4) {
    return lerpVec(pA, pB, t);
  }
  if (profile < 0.25) {
    const mid = lerpVec(pA, pB, 0.5);
    const alpha = (profile - 0.25) / 0.25; // in [-0.8, 0)
    const offset = subVec(pOrig, mid);
    const bulge = 2 * t * (1 - t) * alpha;
    return addVec(lerpVec(pA, pB, t), scaleVec(offset, bulge));
  }
  // Convex rational quadratic Bezier with c = 0.55 / (0.25 * sqrt(2)) = 1.555635
  const w = ((profile - 0.25) / Math.max(0.05, 1.05 - profile)) * 1.555635;
  const u = 1 - t;
  const w0 = u * u;
  const w1 = 2 * w * u * t;
  const w2 = t * t;
  const denom = Math.max(1e-8, w0 + w1 + w2);
  return [
    (w0 * pA[0] + w1 * pOrig[0] + w2 * pB[0]) / denom,
    (w0 * pA[1] + w1 * pOrig[1] + w2 * pB[1]) / denom,
    (w0 * pA[2] + w1 * pOrig[2] + w2 * pB[2]) / denom,
  ];
}

function sanitizePolygonVerts(
  mesh: EditableMesh,
  vertIds: string[],
): string[] | null {
  const deduped: string[] = [];
  for (const vid of vertIds) {
    if (deduped.length === 0 || deduped[deduped.length - 1] !== vid) {
      deduped.push(vid);
    }
  }
  while (deduped.length > 1 && deduped[0] === deduped[deduped.length - 1]) {
    deduped.pop();
  }
  if (deduped.length < 3 || new Set(deduped).size < 3) return null;

  // Reject zero-length edges or zero-area sliver faces
  const k = deduped.length;
  for (let i = 0; i < k; i++) {
    const a = mesh.getVertex(deduped[i])?.position;
    const b = mesh.getVertex(deduped[(i + 1) % k])?.position;
    if (!a || !b) return null;
    if (lenVec(subVec(b, a)) <= 1e-6) {
      return null;
    }
  }
  if (computePolygonRawArea2(mesh, deduped) <= 1e-10) {
    return null;
  }
  return deduped;
}

function canonicalFaceVertexSetKey(vertIds: string[]): string {
  return [...vertIds].sort().join('|');
}

function inspectTopologyStats(mesh: EditableMesh): {
  ngonCount: number;
  triangleCount: number;
  nonManifoldEdges: number;
} {
  let ngonCount = 0;
  let triangleCount = 0;
  for (const f of mesh.faces) {
    if (f.vertexIds.length === 3) triangleCount++;
    else if (f.vertexIds.length > 4) ngonCount++;
  }
  let nonManifoldEdges = 0;
  for (const e of mesh.edges) {
    if (mesh.getFacesForEdge(e.id).length > 2) nonManifoldEdges++;
  }
  return { ngonCount, triangleCount, nonManifoldEdges };
}

/**
 * Evaluates the non-destructive Bevel modifier across a mesh.
 * Supports Angle, All Edges, and Edge Bevel Weight limit methods, multi-segment
 * rounded/profiled strips, concentric quad-grid corner patches, overlap clamping,
 * Harden Normals shading, and tablet face-budget protection.
 */
export function evaluateBevelModifier(
  sourceSerialized: SerializedEditableMesh,
  rawParams: unknown,
  modifierId: string,
  options: { isApplying?: boolean } = {},
): BevelEvaluationResult {
  const params: BevelModifierParams = normalizeBevelParams(rawParams);
  const mesh = EditableMesh.fromJSON(sourceSerialized);
  const srcStats = inspectTopologyStats(mesh);

  if (mesh.faces.length === 0 || mesh.edges.length === 0) {
    return {
      mesh: mesh.toJSON(),
      diagnostic: {
        modifierId,
        type: 'bevel',
        status: 'warning',
        code: 'empty_mesh',
        message: 'La malla no contiene aristas o caras válidas para biselar.',
        vertexCount: mesh.vertices.length,
        edgeCount: mesh.edges.length,
        faceCount: mesh.faces.length,
        ...srcStats,
      },
    };
  }

  // Precompute valid face normals
  const faceNormals = new Map<string, Vec3>();
  const validFaceIds = new Set<string>();
  for (const face of mesh.faces) {
    if (!isFaceDegenerate(mesh, face)) {
      validFaceIds.add(face.id);
      faceNormals.set(face.id, mesh.computeFaceNormal(face));
    }
  }

  // Filter target edges based on limitMethod
  const bevelEdgeIds = new Set<string>();
  const edgeTargetWidth = new Map<string, number>();
  const effectiveLimitMethod =
    params.limitMethod === 'all' ? 'none' : params.limitMethod;

  for (const edge of mesh.edges) {
    const adjFaces = mesh
      .getFacesForEdge(edge.id)
      .filter((fid) => validFaceIds.has(fid));
    if (adjFaces.length !== 2) continue;

    if (params.useInfluence) {
      const inf =
        typeof edge.influence === 'number' && edge.influence > 0
          ? edge.influence
          : typeof edge.bevelWeight === 'number' && edge.bevelWeight > 0
            ? edge.bevelWeight * 100
            : 0;
      if (inf > 1e-4) {
        const w = Math.max(0, Math.min(1, inf / 100));
        bevelEdgeIds.add(edge.id);
        edgeTargetWidth.set(edge.id, params.amount * w);
      }
    } else if (effectiveLimitMethod === 'none') {
      bevelEdgeIds.add(edge.id);
      edgeTargetWidth.set(edge.id, params.amount);
    } else if (effectiveLimitMethod === 'angle') {
      const n0 = faceNormals.get(adjFaces[0])!;
      const n1 = faceNormals.get(adjFaces[1])!;
      const dot = Math.max(-1, Math.min(1, dotVec(n0, n1)));
      const angleDeg = (Math.acos(dot) * 180) / Math.PI;
      if (angleDeg >= params.angleLimit - 1e-3) {
        bevelEdgeIds.add(edge.id);
        edgeTargetWidth.set(edge.id, params.amount);
      }
    } else if (effectiveLimitMethod === 'weight') {
      const rawW =
        typeof edge.bevelWeight === 'number'
          ? edge.bevelWeight
          : typeof edge.influence === 'number'
            ? edge.influence / 100
            : 0;
      const w = Math.max(0, Math.min(1, rawW));
      if (w > 1e-6) {
        bevelEdgeIds.add(edge.id);
        edgeTargetWidth.set(edge.id, params.amount * w);
      }
    }
  }

  if (bevelEdgeIds.size === 0) {
    const isInfluence = Boolean(params.useInfluence);
    const isWeight = effectiveLimitMethod === 'weight';
    return {
      mesh: mesh.toJSON(),
      diagnostic: {
        modifierId,
        type: 'bevel',
        status: 'warning',
        code: isInfluence || isWeight ? 'no_edge_weights' : 'no_bevel_edges',
        message: isInfluence
          ? 'Ninguna arista tiene Influencia (> 0). Asigna Influencia en Modo Edición → Loop Tools → Influencia.'
          : isWeight
            ? 'Ninguna arista de la malla seleccionada tiene Bevel Weight (> 0.0). Selecciona aristas en Modo Edición para asignar peso.'
            : 'Ninguna arista cumple el umbral de biselado actual.',
        vertexCount: mesh.vertices.length,
        edgeCount: mesh.edges.length,
        faceCount: mesh.faces.length,
        ...srcStats,
      },
    };
  }

  if (params.amount < 1e-5) {
    return {
      mesh: mesh.toJSON(),
      diagnostic: {
        modifierId,
        type: 'bevel',
        status: 'ok',
        vertexCount: mesh.vertices.length,
        edgeCount: mesh.edges.length,
        faceCount: mesh.faces.length,
        ...srcStats,
      },
    };
  }

  // Estimate polygon budget prior to generating geometry
  const touchedVertices = new Set<string>();
  for (const eid of bevelEdgeIds) {
    const e = mesh.getEdge(eid)!;
    touchedVertices.add(e.v0);
    touchedVertices.add(e.v1);
  }

  const estimatedFaces =
    mesh.faces.length +
    bevelEdgeIds.size * params.segments +
    touchedVertices.size * Math.max(1, params.segments * 2);

  if (estimatedFaces > TABLET_BEVEL_FACE_BUDGET) {
    const msg = `Bevel excede el presupuesto de tablet (~${estimatedFaces.toLocaleString()} > ${TABLET_BEVEL_FACE_BUDGET.toLocaleString()} caras). Reduce segmentos o usa Limit Method: Angle.`;
    return {
      mesh: mesh.toJSON(),
      diagnostic: {
        modifierId,
        type: 'bevel',
        status: options.isApplying ? 'error' : 'warning',
        code: 'budget_exceeded',
        message: msg,
        vertexCount: mesh.vertices.length,
        edgeCount: mesh.edges.length,
        faceCount: mesh.faces.length,
        ...srcStats,
        budgetExceeded: true,
      },
    };
  }

  const origVertexNormals = new Map<string, Vec3>();
  for (const vid of touchedVertices) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const fid of mesh.getFacesForVertex(vid)) {
      const fn = faceNormals.get(fid);
      if (fn) {
        sx += fn[0];
        sy += fn[1];
        sz += fn[2];
      }
    }
    origVertexNormals.set(vid, normVec([sx, sy, sz], [0, 0, 1]));
  }

  // Compute exact corner offsets Δp (relative to origPos) for every (vid, fid)
  // and per-(vid, nonBevelEdge, faceId) slide splits along non-beveled edges.
  const cornerDeltaMap = new Map<string, Vec3>(); // `${vid}::${fid}` -> Δp
  interface NonBevelSplitRequest {
    faceId: string;
    dist: number;
    dir: Vec3;
    edgeLen: number;
  }
  const nonBevelSplitRequests = new Map<string, NonBevelSplitRequest[]>(); // `${vid}::${eid}` -> requests

  for (const face of mesh.faces) {
    if (!validFaceIds.has(face.id)) continue;
    const fn = faceNormals.get(face.id)!;
    const k = face.vertexIds.length;

    for (let i = 0; i < k; i++) {
      const vid = face.vertexIds[i];
      if (!touchedVertices.has(vid)) continue;

      const vPos = mesh.getVertex(vid)!.position;
      const prevId = face.vertexIds[(i - 1 + k) % k];
      const nextId = face.vertexIds[(i + 1) % k];
      const pPrev = mesh.getVertex(prevId)!.position;
      const pNext = mesh.getVertex(nextId)!.position;

      const vToPrev = subVec(pPrev, vPos);
      const vToNext = subVec(pNext, vPos);
      const lenPrev = lenVec(vToPrev);
      const lenNext = lenVec(vToNext);
      if (lenPrev < 1e-6 || lenNext < 1e-6) continue;

      const dPrev = scaleVec(vToPrev, 1 / lenPrev);
      const dNext = scaleVec(vToNext, 1 / lenNext);

      const eInId = mesh.findEdgeId(prevId, vid);
      const eOutId = mesh.findEdgeId(vid, nextId);
      const wIn = eInId && bevelEdgeIds.has(eInId) ? edgeTargetWidth.get(eInId)! : 0;
      const wOut = eOutId && bevelEdgeIds.has(eOutId) ? edgeTargetWidth.get(eOutId)! : 0;

      if (wIn > 0 && wOut > 0) {
        // Exact tangent-plane intersection of the two inward offset lines
        const uIn = normVec(crossVec(dPrev, fn), dNext);
        const uOut = normVec(crossVec(fn, dNext), dPrev);
        const c = Math.max(-0.9999, Math.min(0.9999, dotVec(uIn, uOut)));
        const det = 1 - c * c;

        let delta: Vec3;
        if (det > 1e-4) {
          const a = (wIn - c * wOut) / det;
          const b = (wOut - c * wIn) / det;
          delta = addVec(scaleVec(uIn, a), scaleVec(uOut, b));
        } else if (c >= 0) {
          // ~180° collinear edges along face perimeter
          delta = scaleVec(uIn, 0.5 * (wIn + wOut));
        } else {
          // ~0° sharp spike fallback
          const bis = normVec(addVec(dPrev, dNext), uIn);
          delta = scaleVec(bis, 0.5 * (wIn + wOut));
        }

        // Prevent sharp-angle spike explosion before global overlap check
        const maxLocal = Math.min(lenPrev, lenNext) * 0.85;
        const dLen = lenVec(delta);
        if (dLen > maxLocal && dLen > 1e-6) {
          delta = scaleVec(delta, maxLocal / dLen);
        }
        cornerDeltaMap.set(`${vid}::${face.id}`, delta);
      } else if (wIn > 0 && !wOut && eOutId) {
        const sinA = lenVec(crossVec(dPrev, dNext));
        const slideDist = Math.min(wIn / Math.max(0.25, sinA), lenNext * 0.85);
        const key = `${vid}::${eOutId}`;
        const list = nonBevelSplitRequests.get(key) ?? [];
        list.push({ faceId: face.id, dist: slideDist, dir: dNext, edgeLen: lenNext });
        nonBevelSplitRequests.set(key, list);
      } else if (!wIn && wOut > 0 && eInId) {
        const sinA = lenVec(crossVec(dPrev, dNext));
        const slideDist = Math.min(wOut / Math.max(0.25, sinA), lenPrev * 0.85);
        const key = `${vid}::${eInId}`;
        const list = nonBevelSplitRequests.get(key) ?? [];
        list.push({ faceId: face.id, dist: slideDist, dir: dPrev, edgeLen: lenPrev });
        nonBevelSplitRequests.set(key, list);
      }
    }
  }

  interface NonBevelSlotSpec {
    vid: string;
    eid: string;
    dist: number;
    delta: Vec3;
    faceIds: string[];
    vertexId?: string;
  }
  const nonBevelEdgeSlots = new Map<string, NonBevelSlotSpec[]>(); // `${vid}::${eid}` -> sorted ascending by dist
  const nonBevelFaceDeltaMap = new Map<string, Vec3>(); // `${vid}::${eid}::${fid}` -> Δp
  const nonBevelMaxDistByEndpoint = new Map<string, number>(); // `${vid}::${eid}` -> max dist

  for (const [key, requests] of nonBevelSplitRequests.entries()) {
    const sepIdx = key.indexOf('::');
    const vid = key.slice(0, sepIdx);
    const eid = key.slice(sepIdx + 2);
    const sorted = [...requests].sort((a, b) => a.dist - b.dist);
    const slots: NonBevelSlotSpec[] = [];

    for (const req of sorted) {
      const existing = slots.find((s) => Math.abs(s.dist - req.dist) <= 1e-5);
      if (existing) {
        const total = existing.faceIds.length + 1;
        existing.dist = (existing.dist * existing.faceIds.length + req.dist) / total;
        existing.delta = scaleVec(req.dir, existing.dist);
        existing.faceIds.push(req.faceId);
      } else {
        slots.push({
          vid,
          eid,
          dist: req.dist,
          delta: scaleVec(req.dir, req.dist),
          faceIds: [req.faceId],
        });
      }
    }

    slots.sort((a, b) => a.dist - b.dist);
    nonBevelEdgeSlots.set(key, slots);
    let maxD = 0;
    for (const slot of slots) {
      if (slot.dist > maxD) maxD = slot.dist;
      for (const fid of slot.faceIds) {
        nonBevelFaceDeltaMap.set(`${vid}::${eid}::${fid}`, slot.delta);
      }
    }
    nonBevelMaxDistByEndpoint.set(key, maxD);
  }

  // Helper to query the delta offset of vertex vid as seen at corner i of face
  const getCornerDelta = (face: MeshFace, cornerIdx: number): Vec3 => {
    const k = face.vertexIds.length;
    const vid = face.vertexIds[cornerIdx];
    if (!touchedVertices.has(vid)) return [0, 0, 0];

    const cKey = `${vid}::${face.id}`;
    const exactCorner = cornerDeltaMap.get(cKey);
    if (exactCorner) return exactCorner;

    const prevId = face.vertexIds[(cornerIdx - 1 + k) % k];
    const nextId = face.vertexIds[(cornerIdx + 1) % k];
    const eInId = mesh.findEdgeId(prevId, vid);
    const eOutId = mesh.findEdgeId(vid, nextId);
    const inBev = Boolean(eInId && bevelEdgeIds.has(eInId));
    const outBev = Boolean(eOutId && bevelEdgeIds.has(eOutId));

    if (inBev && !outBev && eOutId) {
      return nonBevelFaceDeltaMap.get(`${vid}::${eOutId}::${face.id}`) ?? [0, 0, 0];
    }
    if (!inBev && outBev && eInId) {
      return nonBevelFaceDeltaMap.get(`${vid}::${eInId}::${face.id}`) ?? [0, 0, 0];
    }
    return [0, 0, 0];
  };

  // Clamp Overlap: ensure corner offsets along any edge never cross past each other
  let globalClampScale = 1.0;
  if (params.clampOverlap) {
    for (const face of mesh.faces) {
      if (!validFaceIds.has(face.id)) continue;
      const k = face.vertexIds.length;
      for (let i = 0; i < k; i++) {
        const nextIdx = (i + 1) % k;
        const vidA = face.vertexIds[i];
        const vidB = face.vertexIds[nextIdx];
        if (!touchedVertices.has(vidA) && !touchedVertices.has(vidB)) continue;

        const pA = mesh.getVertex(vidA)!.position;
        const pB = mesh.getVertex(vidB)!.position;
        const ab = subVec(pB, pA);
        const edgeLen = lenVec(ab);
        if (edgeLen < 1e-6) continue;
        const edgeDir = scaleVec(ab, 1 / edgeLen);

        const dA = getCornerDelta(face, i);
        const dB = getCornerDelta(face, nextIdx);
        // Positive advance means A moves toward B and/or B moves toward A
        const advance = dotVec(subVec(dA, dB), edgeDir);
        const safeSpan = edgeLen * 0.92;
        if (advance > safeSpan && advance > 1e-6) {
          globalClampScale = Math.min(globalClampScale, safeSpan / advance);
        }
      }
    }

    // Also clamp non-beveled shared edges against opposing splits at both ends
    for (const edge of mesh.edges) {
      if (bevelEdgeIds.has(edge.id)) continue;
      const d0 = nonBevelMaxDistByEndpoint.get(`${edge.v0}::${edge.id}`) ?? 0;
      const d1 = nonBevelMaxDistByEndpoint.get(`${edge.v1}::${edge.id}`) ?? 0;
      if (d0 <= 0 && d1 <= 0) continue;
      const p0 = mesh.getVertex(edge.v0)!.position;
      const p1 = mesh.getVertex(edge.v1)!.position;
      const edgeLen = lenVec(subVec(p1, p0));
      if (edgeLen < 1e-6) continue;
      const totalSlide = d0 + d1;
      const safeSpan = edgeLen * 0.92;
      if (totalSlide > safeSpan && totalSlide > 1e-6) {
        globalClampScale = Math.min(globalClampScale, safeSpan / totalSlide);
      }
    }
  }

  // Instantiate actual corner & split vertices in the mesh
  const cornerVertexMap = new Map<string, string>(); // `${vid}::${fid}` -> vertex id
  const nonBevelFaceVertexMap = new Map<string, string>(); // `${vid}::${eid}::${fid}` -> vertex id
  const createdOrTouchedVertices = new Set<string>(touchedVertices);

  for (const [key, delta] of cornerDeltaMap.entries()) {
    const sepIdx = key.indexOf('::');
    const vid = key.slice(0, sepIdx);
    const orig = mesh.getVertex(vid)!;
    const pos = addVec(orig.position, scaleVec(delta, globalClampScale));
    const nv = mesh.addVertex(pos[0], pos[1], pos[2]);
    if (orig.uv) nv.uv = [orig.uv[0], orig.uv[1]];
    cornerVertexMap.set(key, nv.id);
    createdOrTouchedVertices.add(nv.id);
  }

  for (const slots of nonBevelEdgeSlots.values()) {
    for (const slot of slots) {
      const orig = mesh.getVertex(slot.vid)!;
      const pos = addVec(orig.position, scaleVec(slot.delta, globalClampScale));
      const nv = mesh.addVertex(pos[0], pos[1], pos[2]);
      if (orig.uv) nv.uv = [orig.uv[0], orig.uv[1]];
      slot.vertexId = nv.id;
      createdOrTouchedVertices.add(nv.id);
      for (const fid of slot.faceIds) {
        nonBevelFaceVertexMap.set(`${slot.vid}::${slot.eid}::${fid}`, nv.id);
      }
    }
  }

  // Replace corner indices inside every face touching touchedVertices
  const faceReplacements = new Map<
    string,
    { verts: string[]; origNormal: Vec3 }
  >();
  const facesToDelete = new Set<string>();
  const vertexFanLinks = new Map<string, [string, string][]>();

  for (const face of mesh.faces) {
    if (!validFaceIds.has(face.id)) continue;
    if (!face.vertexIds.some((vid) => touchedVertices.has(vid))) continue;

    facesToDelete.add(face.id);
    const k = face.vertexIds.length;
    const newVerts: string[] = [];

    for (let i = 0; i < k; i++) {
      const vid = face.vertexIds[i];
      if (!touchedVertices.has(vid)) {
        newVerts.push(vid);
        continue;
      }

      const prevId = face.vertexIds[(i - 1 + k) % k];
      const nextId = face.vertexIds[(i + 1) % k];
      const eInId = mesh.findEdgeId(prevId, vid);
      const eOutId = mesh.findEdgeId(vid, nextId);
      const inBev = Boolean(eInId && bevelEdgeIds.has(eInId));
      const outBev = Boolean(eOutId && bevelEdgeIds.has(eOutId));

      if (inBev && outBev) {
        const cv = cornerVertexMap.get(`${vid}::${face.id}`);
        newVerts.push(cv ?? vid);
      } else if (inBev && !outBev && eOutId) {
        const sv = nonBevelFaceVertexMap.get(`${vid}::${eOutId}::${face.id}`);
        const slots = nonBevelEdgeSlots.get(`${vid}::${eOutId}`);
        if (sv) {
          cornerVertexMap.set(`${vid}::${face.id}`, sv);
          if (slots && slots.length === 2 && sv === slots[0].vertexId && slots[1].vertexId) {
            const sFar = slots[1].vertexId;
            newVerts.push(sv, sFar);
            const links = vertexFanLinks.get(vid) ?? [];
            links.push([sv, sFar]);
            vertexFanLinks.set(vid, links);
          } else {
            newVerts.push(sv);
          }
        } else {
          cornerVertexMap.set(`${vid}::${face.id}`, vid);
          newVerts.push(vid);
        }
      } else if (!inBev && outBev && eInId) {
        const sv = nonBevelFaceVertexMap.get(`${vid}::${eInId}::${face.id}`);
        const slots = nonBevelEdgeSlots.get(`${vid}::${eInId}`);
        if (sv) {
          cornerVertexMap.set(`${vid}::${face.id}`, sv);
          if (slots && slots.length === 2 && sv === slots[0].vertexId && slots[1].vertexId) {
            const sFar = slots[1].vertexId;
            newVerts.push(sFar, sv);
            const links = vertexFanLinks.get(vid) ?? [];
            links.push([sFar, sv]);
            vertexFanLinks.set(vid, links);
          } else {
            newVerts.push(sv);
          }
        } else {
          cornerVertexMap.set(`${vid}::${face.id}`, vid);
          newVerts.push(vid);
        }
      } else {
        const slotsIn = eInId ? nonBevelEdgeSlots.get(`${vid}::${eInId}`) : undefined;
        const slotsOut = eOutId ? nonBevelEdgeSlots.get(`${vid}::${eOutId}`) : undefined;
        const sIn = slotsIn && slotsIn.length > 0 ? slotsIn[slotsIn.length - 1].vertexId : undefined;
        const sOut = slotsOut && slotsOut.length > 0 ? slotsOut[slotsOut.length - 1].vertexId : undefined;

        if (sIn && sOut && sIn !== sOut) {
          newVerts.push(sIn, sOut);
          const links = vertexFanLinks.get(vid) ?? [];
          links.push([sIn, sOut]);
          vertexFanLinks.set(vid, links);
        } else if (sIn) {
          newVerts.push(sIn, vid);
          const links = vertexFanLinks.get(vid) ?? [];
          links.push([sIn, vid]);
          vertexFanLinks.set(vid, links);
        } else if (sOut) {
          newVerts.push(vid, sOut);
          const links = vertexFanLinks.get(vid) ?? [];
          links.push([vid, sOut]);
          vertexFanLinks.set(vid, links);
        } else {
          newVerts.push(vid);
        }
      }
    }

    faceReplacements.set(face.id, {
      verts: newVerts,
      origNormal: faceNormals.get(face.id)!,
    });
  }

  // Track candidate old edges to prune dangling unreferenced edges after splitting
  const candidateOldEdgesHadFaces = new Set<string>();
  for (const vid of touchedVertices) {
    for (const eid of mesh.getEdgesForVertex(vid)) {
      if (mesh.getFacesForEdge(eid).length > 0) {
        candidateOldEdgesHadFaces.add(eid);
      }
    }
  }

  // Build bevel strips along each beveled edge, caching cross-rails by canonical endpoint pair
  // so 2-edge vertices share identical midpoint vertices cleanly.
  const segments = params.segments;
  const profile = params.profile;
  const bevelFaceSpecs: string[][] = [];
  const vertexCornerChains = new Map<string, string[][]>();
  // `${vid}::${canonicalEdgeKey(endA, endB)}` -> ordered array [endA, mid1, ..., endB]
  const sharedCrossRailCache = new Map<string, string[]>();

  const getOrBuildCrossRail = (
    vid: string,
    endStart: string,
    endFinish: string,
  ): string[] => {
    if (segments === 1 || endStart === endFinish) {
      return endStart === endFinish ? [endStart] : [endStart, endFinish];
    }
    const cacheKey = `${vid}::${canonicalEdgeKey(endStart, endFinish)}`;
    const cached = sharedCrossRailCache.get(cacheKey);
    if (cached) {
      return cached[0] === endStart ? cached : [...cached].reverse();
    }

    const pOrig = mesh.getVertex(vid)!.position;
    const pA = mesh.getVertex(endStart)!.position;
    const pB = mesh.getVertex(endFinish)!.position;
    const rail: string[] = [endStart];

    for (let s = 1; s < segments; s++) {
      const t = s / segments;
      const pos = evalProfilePoint(pA, pB, pOrig, t, profile);
      const fanHasVid = (vertexFanLinks.get(vid) ?? []).some(
        ([a, b]) => a === vid || b === vid,
      );
      if (
        fanHasVid &&
        !rail.includes(vid) &&
        lenVec(subVec(pos, pOrig)) <= 1e-5
      ) {
        createdOrTouchedVertices.add(vid);
        rail.push(vid);
      } else {
        const nv = mesh.addVertex(pos[0], pos[1], pos[2]);
        createdOrTouchedVertices.add(nv.id);
        rail.push(nv.id);
      }
    }
    rail.push(endFinish);
    sharedCrossRailCache.set(cacheKey, rail);
    return rail;
  };

  for (const eid of bevelEdgeIds) {
    const edge = mesh.getEdge(eid);
    if (!edge) continue;
    const adjFaces = mesh
      .getFacesForEdge(eid)
      .filter((fid) => validFaceIds.has(fid));
    if (adjFaces.length !== 2) continue;

    let fForward: MeshFace | null = null;
    let fBackward: MeshFace | null = null;
    for (const fid of adjFaces) {
      const f = mesh.getFace(fid);
      if (!f) continue;
      const idx = f.vertexIds.indexOf(edge.v0);
      if (idx !== -1) {
        const nextV = f.vertexIds[(idx + 1) % f.vertexIds.length];
        if (nextV === edge.v1) fForward = f;
        else fBackward = f;
      }
    }
    if (!fForward || !fBackward) continue;

    const uF = cornerVertexMap.get(`${edge.v0}::${fForward.id}`);
    const vF = cornerVertexMap.get(`${edge.v1}::${fForward.id}`);
    const uB = cornerVertexMap.get(`${edge.v0}::${fBackward.id}`);
    const vB = cornerVertexMap.get(`${edge.v1}::${fBackward.id}`);
    if (!uF || !vF || !uB || !vB) continue;

    const railsU = getOrBuildCrossRail(edge.v0, uB, uF);
    const railsV = getOrBuildCrossRail(edge.v1, vB, vF);

    if (railsU.length === segments + 1 && railsV.length === segments + 1) {
      for (let s = 0; s < segments; s++) {
        bevelFaceSpecs.push([railsU[s], railsV[s], railsV[s + 1], railsU[s + 1]]);
      }
    } else {
      const a0 = railsU[0];
      const a1 = railsU[railsU.length - 1];
      const b0 = railsV[0];
      const b1 = railsV[railsV.length - 1];
      bevelFaceSpecs.push([a0, b0, b1, a1]);
    }

    if (uF !== uB) {
      const arr = vertexCornerChains.get(edge.v0) ?? [];
      arr.push([...railsU].reverse());
      vertexCornerChains.set(edge.v0, arr);
    }
    if (vF !== vB) {
      const arr = vertexCornerChains.get(edge.v1) ?? [];
      arr.push([...railsV]);
      vertexCornerChains.set(edge.v1, arr);
    }
  }

  // Helper: splice multi-segment rail intermediates into bridging faces containing (endA, endB)
  const spliceChainIntoAdjacentFace = (chain: string[]): boolean => {
    if (chain.length <= 2) return false;
    const endA = chain[0];
    const endB = chain[chain.length - 1];
    const mids = chain.slice(1, -1);
    let spliced = false;

    for (const [fid, entry] of faceReplacements.entries()) {
      const verts = entry.verts;
      const m = verts.length;
      for (let i = 0; i < m; i++) {
        const va = verts[i];
        const vb = verts[(i + 1) % m];
        if (va === endA && vb === endB) {
          faceReplacements.set(fid, {
            ...entry,
            verts: [...verts.slice(0, i + 1), ...mids, ...verts.slice(i + 1)],
          });
          spliced = true;
          break;
        }
        if (va === endB && vb === endA) {
          faceReplacements.set(fid, {
            ...entry,
            verts: [
              ...verts.slice(0, i + 1),
              ...[...mids].reverse(),
              ...verts.slice(i + 1),
            ],
          });
          spliced = true;
          break;
        }
      }
    }
    return spliced;
  };

  // Track directed half-edges already emitted by bevel strips so corner patches always match winding topologically
  const bevelHalfEdges = new Set<string>();
  for (const verts of bevelFaceSpecs) {
    for (let i = 0; i < verts.length; i++) {
      bevelHalfEdges.add(`${verts[i]}->${verts[(i + 1) % verts.length]}`);
    }
  }

  // Also splice any single-chain faces BEFORE building remaining corner patches
  const singleChainToPatch: Array<[string, string[][]]> = [];
  const multiChainEntries: Array<[string, string[][]]> = [];
  for (const entry of vertexCornerChains.entries()) {
    const [vid, rawChains] = entry;
    const fanLinks = vertexFanLinks.get(vid) ?? [];
    if (rawChains.length === 1 && fanLinks.length <= 1) {
      const chain = rawChains[0];
      const spliced = spliceChainIntoAdjacentFace(chain);
      if (spliced || chain.length <= 2) {
        continue;
      }
    }
    if (rawChains.length === 1) {
      singleChainToPatch.push(entry);
    } else {
      multiChainEntries.push(entry);
    }
  }

  const emittedHalfEdges = new Set<string>(bevelHalfEdges);
  for (const entry of faceReplacements.values()) {
    const verts = entry.verts;
    for (let i = 0; i < verts.length; i++) {
      emittedHalfEdges.add(`${verts[i]}->${verts[(i + 1) % verts.length]}`);
    }
  }

  const orientPolygonAgainstEmitted = (
    poly: string[],
    fallbackNormal: Vec3,
  ): string[] => {
    let sameDir = 0;
    let oppDir = 0;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      if (emittedHalfEdges.has(`${a}->${b}`)) sameDir++;
      if (emittedHalfEdges.has(`${b}->${a}`)) oppDir++;
    }
    if (sameDir > oppDir) return [...poly].reverse();
    if (oppDir > sameDir) return poly;
    const pn = computePolygonNewellNormal(mesh, poly);
    return dotVec(pn, fallbackNormal) < 0 ? [...poly].reverse() : poly;
  };

  // Recursive quad-grid peeling corner builder for k-way corners (k >= 3) with equal segment chains.
  // Precondition: chains[i][0] -> ... -> chains[i][segLen] runs strictly OPPOSITE to bevel strip half-edges.
  const cornerFaceSpecs: string[][] = [];

  const emitUniformCornerPatch = (
    chains: string[][],
    pOrig: Vec3,
  ) => {
    const k = chains.length;
    const segLen = chains[0].length - 1;
    if (k < 3 || segLen < 1) return;

    // Base case S = 1: single k-gon
    if (segLen === 1) {
      cornerFaceSpecs.push(chains.map((c) => c[0]));
      return;
    }

    // Base case S = 2: 1 domed center vertex + k quads (strictly consistent winding)
    if (segLen === 2) {
      const mids = chains.map((c) => mesh.getVertex(c[1])!.position);
      const midCentroid: Vec3 = [
        mids.reduce((s, p) => s + p[0], 0) / k,
        mids.reduce((s, p) => s + p[1], 0) / k,
        mids.reduce((s, p) => s + p[2], 0) / k,
      ];
      let centerPos: Vec3;
      if (profile <= 0.25) {
        const alpha = (profile - 0.25) / 0.25;
        centerPos = addVec(
          midCentroid,
          scaleVec(subVec(pOrig, midCentroid), Math.max(-0.5, alpha * 0.35)),
        );
      } else {
        const bulgeT = Math.min(0.92, ((profile - 0.25) / 0.75) * 0.65);
        centerPos = lerpVec(midCentroid, pOrig, bulgeT);
      }
      const centerV = mesh.addVertex(centerPos[0], centerPos[1], centerPos[2]);
      createdOrTouchedVertices.add(centerV.id);

      for (let i = 0; i < k; i++) {
        const prevChain = chains[(i - 1 + k) % k];
        const currChain = chains[i];
        cornerFaceSpecs.push([prevChain[1], currChain[0], currChain[1], centerV.id]);
      }
      return;
    }

    // S >= 3: peel 1 concentric ring of quads inward, reducing S -> S - 2
    const innerStep = segLen - 2;
    const innerCorners: string[] = [];

    for (let i = 0; i < k; i++) {
      const prevChain = chains[(i - 1 + k) % k];
      const currChain = chains[i];
      const pPrev = mesh.getVertex(prevChain[segLen - 1])!.position;
      const pNext = mesh.getVertex(currChain[1])!.position;
      const pCorner = mesh.getVertex(currChain[0])!.position;
      const chordMid = lerpVec(pPrev, pNext, 0.5);
      const basePos = lerpVec(chordMid, pCorner, 0.2);
      const bulge =
        profile > 0.25
          ? Math.min(0.45, ((profile - 0.25) / 0.75) * 0.35)
          : 0;
      const qPos = lerpVec(basePos, pOrig, bulge);
      const nv = mesh.addVertex(qPos[0], qPos[1], qPos[2]);
      createdOrTouchedVertices.add(nv.id);
      innerCorners.push(nv.id);
    }

    const innerChains: string[][] = [];
    for (let i = 0; i < k; i++) {
      const qStart = innerCorners[i];
      const qEnd = innerCorners[(i + 1) % k];
      const innerSide: string[] = [qStart];
      if (innerStep > 1) {
        const pQ0 = mesh.getVertex(qStart)!.position;
        const pQ1 = mesh.getVertex(qEnd)!.position;
        for (let j = 1; j < innerStep; j++) {
          const t = j / innerStep;
          const pOuter = mesh.getVertex(chains[i][j + 1])!.position;
          const lin = lerpVec(pQ0, pQ1, t);
          const pos = lerpVec(lin, pOuter, 0.15);
          const nv = mesh.addVertex(pos[0], pos[1], pos[2]);
          createdOrTouchedVertices.add(nv.id);
          innerSide.push(nv.id);
        }
      }
      innerSide.push(qEnd);
      innerChains.push(innerSide);
    }

    // Emit k corner quads
    for (let i = 0; i < k; i++) {
      const prevChain = chains[(i - 1 + k) % k];
      const currChain = chains[i];
      cornerFaceSpecs.push([
        prevChain[segLen - 1],
        currChain[0],
        currChain[1],
        innerCorners[i],
      ]);
    }

    // Emit k * innerStep side quads (strictly paired with corner quads and inner chains)
    for (let i = 0; i < k; i++) {
      const outer = chains[i];
      const inner = innerChains[i];
      for (let j = 0; j < innerStep; j++) {
        cornerFaceSpecs.push([outer[j + 1], outer[j + 2], inner[j + 1], inner[j]]);
      }
    }

    emitUniformCornerPatch(innerChains, pOrig);
  };

  // Single-chain multi-fan caps (1 beveled edge ending at valence >= 4 vertex)
  for (const [vid, rawChains] of singleChainToPatch) {
    const chain = rawChains[0];
    if (chain.includes(vid)) {
      continue;
    }
    const fanLinks = vertexFanLinks.get(vid) ?? [];
    const endA = chain[0];
    const endB = chain[chain.length - 1];

    const fullArcs: string[][] = [chain, ...fanLinks.map(([a, b]) => [b, a])];
    const unused = new Set<number>(fullArcs.map((_, idx) => idx));
    unused.delete(0);
    const loop: string[] = [...chain];
    let curr = endB;
    while (curr !== endA && unused.size > 0) {
      let foundIdx = -1;
      let rev = false;
      for (const idx of unused) {
        const arc = fullArcs[idx];
        if (arc[0] === curr) {
          foundIdx = idx;
          rev = false;
          break;
        }
        if (arc[arc.length - 1] === curr) {
          foundIdx = idx;
          rev = true;
          break;
        }
      }
      if (foundIdx === -1) break;
      unused.delete(foundIdx);
      const seg = rev ? [...fullArcs[foundIdx]].reverse() : fullArcs[foundIdx];
      for (let i = 1; i < seg.length; i++) loop.push(seg[i]);
      curr = loop[loop.length - 1];
    }
    if (loop.length >= 2 && loop[loop.length - 1] === loop[0]) loop.pop();

    if (loop.length >= 3 && new Set(loop).size >= 3) {
      if (
        segments === 1 &&
        loop.length === 3 &&
        computePolygonRawArea2(mesh, loop) <= 1e-10
      ) {
        // Splice collinear apex vid directly into the adjacent bevel quad edge (endA, endB)
        for (let fIdx = 0; fIdx < bevelFaceSpecs.length; fIdx++) {
          const bf = bevelFaceSpecs[fIdx];
          for (let i = 0; i < bf.length; i++) {
            const a = bf[i];
            const b = bf[(i + 1) % bf.length];
            if ((a === endA && b === endB) || (a === endB && b === endA)) {
              bevelFaceSpecs[fIdx] = [...bf.slice(0, i + 1), vid, ...bf.slice(i + 1)];
              break;
            }
          }
        }
      } else {
        const origN = origVertexNormals.get(vid) ?? [0, 0, 1];
        cornerFaceSpecs.push(orientPolygonAgainstEmitted(loop, origN));
      }
    }
  }

  // Multi-chain corner patches (>= 2 beveled edges meeting at vid)
  for (const [vid, rawChains] of multiChainEntries) {
    const fanLinks = vertexFanLinks.get(vid) ?? [];

    // Deduplicate identical undirected endpoint chains when 2 beveled strips meet along 1 seam
    if (rawChains.length === 2 && fanLinks.length === 0) {
      const k0 = canonicalEdgeKey(
        rawChains[0][0],
        rawChains[0][rawChains[0].length - 1],
      );
      const k1 = canonicalEdgeKey(
        rawChains[1][0],
        rawChains[1][rawChains[1].length - 1],
      );
      if (k0 === k1) {
        continue;
      }
    }

    // Order rawChains + any fanLinks into a closed perimeter loop around vid
    const combinedArcs: string[][] = [
      ...rawChains,
      ...fanLinks.map(([a, b]) => [b, a]),
    ];
    const unused = new Set<number>(combinedArcs.map((_, idx) => idx));
    unused.delete(0);
    const orderedChains: string[][] = [combinedArcs[0]];
    const startVert = combinedArcs[0][0];
    let currEnd = combinedArcs[0][combinedArcs[0].length - 1];

    while (currEnd !== startVert && unused.size > 0) {
      let foundIdx = -1;
      let reversed = false;
      for (const idx of unused) {
        if (idx >= rawChains.length) continue;
        const ch = combinedArcs[idx];
        if (ch[0] === currEnd) {
          foundIdx = idx;
          reversed = false;
          break;
        }
        if (ch[ch.length - 1] === currEnd) {
          foundIdx = idx;
          reversed = true;
          break;
        }
      }
      if (foundIdx === -1) {
        for (const idx of unused) {
          const ch = combinedArcs[idx];
          if (ch[0] === currEnd) {
            foundIdx = idx;
            reversed = false;
            break;
          }
          if (ch[ch.length - 1] === currEnd) {
            foundIdx = idx;
            reversed = true;
            break;
          }
        }
      }
      if (foundIdx === -1) break;
      unused.delete(foundIdx);
      const seg = reversed
        ? [...combinedArcs[foundIdx]].reverse()
        : combinedArcs[foundIdx];
      orderedChains.push(seg);
      currEnd = seg[seg.length - 1];
    }

    if (currEnd !== startVert) continue;

    const origN = origVertexNormals.get(vid) ?? [0, 0, 1];
    const pOrig = mesh.getVertex(vid)!.position;

    // 1. Uniform k >= 3 chains (e.g. 3+ converging weighted edges, uniform or mixed weights)
    const isUniformMultiCorner =
      orderedChains.length >= 3 &&
      orderedChains.every((c) => c.length === segments + 1);

    if (isUniformMultiCorner) {
      // Orient chains so they oppose the emitted bevel strip half-edges
      let sameDir = 0;
      let oppDir = 0;
      for (const ch of orderedChains) {
        for (let i = 0; i < ch.length - 1; i++) {
          if (emittedHalfEdges.has(`${ch[i]}->${ch[i + 1]}`)) sameDir++;
          if (emittedHalfEdges.has(`${ch[i + 1]}->${ch[i]}`)) oppDir++;
        }
      }
      const alignedChains =
        sameDir > oppDir ||
        (sameDir === oppDir &&
          dotVec(computePolygonNewellNormal(mesh, orderedChains.map((c) => c[0])), origN) < 0)
          ? orderedChains.map((c) => [...c].reverse()).reverse()
          : orderedChains;
      emitUniformCornerPatch(alignedChains, pOrig);
      continue;
    }

    // 2. Two unequal-weight adjacent bevel chains meeting at a shared corner vertex & bridged by 1 fanLink
    if (
      rawChains.length === 2 &&
      fanLinks.length === 1 &&
      rawChains[0].length === segments + 1 &&
      rawChains[1].length === segments + 1
    ) {
      const c0Ends = new Set([rawChains[0][0], rawChains[0][segments]]);
      const sharedEnd = c0Ends.has(rawChains[1][0])
        ? rawChains[1][0]
        : c0Ends.has(rawChains[1][segments])
          ? rawChains[1][segments]
          : null;
      if (sharedEnd) {
        const chainA =
          rawChains[0][0] === sharedEnd ? [...rawChains[0]] : [...rawChains[0]].reverse();
        const chainB =
          rawChains[1][0] === sharedEnd ? [...rawChains[1]] : [...rawChains[1]].reverse();
        // Orient chainA vs chainB so apex triangle [sharedEnd, chainA[1], chainB[1]] opposes bevel half-edges
        const reverseWedge = emittedHalfEdges.has(`${sharedEnd}->${chainA[1]}`);
        if (reverseWedge) {
          cornerFaceSpecs.push([sharedEnd, chainB[1], chainA[1]]);
          for (let s = 1; s < segments; s++) {
            cornerFaceSpecs.push([chainA[s], chainB[s], chainB[s + 1], chainA[s + 1]]);
          }
        } else {
          cornerFaceSpecs.push([sharedEnd, chainA[1], chainB[1]]);
          for (let s = 1; s < segments; s++) {
            cornerFaceSpecs.push([chainA[s], chainA[s + 1], chainB[s + 1], chainB[s]]);
          }
        }
        continue;
      }
    }

    // 3. Two opposite bevel chains across a valence-4 vertex bridged by 2 fanLinks
    if (
      rawChains.length === 2 &&
      fanLinks.length === 2 &&
      orderedChains.length === 4
    ) {
      const bevelChains = orderedChains.filter((c) => c.length === segments + 1);
      if (bevelChains.length === 2) {
        const cA = bevelChains[0];
        const cB = [...bevelChains[1]].reverse();
        const reverseBridge = emittedHalfEdges.has(`${cA[0]}->${cA[1]}`);
        for (let s = 0; s < segments; s++) {
          const quad = reverseBridge
            ? [cA[s], cB[s], cB[s + 1], cA[s + 1]]
            : [cA[s], cA[s + 1], cB[s + 1], cB[s]];
          cornerFaceSpecs.push(quad);
        }
        continue;
      }
    }

    // 4. General polygon fallback
    const orderedPerimeter: string[] = [];
    for (const ch of orderedChains) {
      for (let i = 0; i < ch.length - 1; i++) {
        orderedPerimeter.push(ch[i]);
      }
    }
    if (orderedPerimeter.length >= 3 && new Set(orderedPerimeter).size >= 3) {
      const oriented = orientPolygonAgainstEmitted(orderedPerimeter, origN);
      if (segments > 1 && oriented.length >= 5) {
        const loopCenter = mesh.computeCentroid(oriented) ?? pOrig;
        const centerPos = lerpVec(
          loopCenter,
          pOrig,
          Math.max(0, Math.min(0.8, ((profile - 0.25) / 0.75) * 0.65)),
        );
        const centerV = mesh.addVertex(
          centerPos[0],
          centerPos[1],
          centerPos[2],
        );
        createdOrTouchedVertices.add(centerV.id);
        const m = oriented.length;
        for (let i = 0; i < m; i++) {
          cornerFaceSpecs.push([
            oriented[i],
            oriented[(i + 1) % m],
            centerV.id,
          ]);
        }
      } else {
        cornerFaceSpecs.push(oriented);
      }
    }
  }

  // Apply face replacements, bevel strips, and corner patches
  mesh.deleteFaces(facesToDelete);
  mesh.deleteEdges(bevelEdgeIds);

  const existingFaceKeys = new Set<string>(
    mesh.faces.map((f) => canonicalFaceVertexSetKey(f.vertexIds)),
  );
  const hardFaceNormals = new Map<string, Vec3>();

  for (const entry of faceReplacements.values()) {
    const clean = sanitizePolygonVerts(mesh, entry.verts);
    if (!clean) continue;
    const key = canonicalFaceVertexSetKey(clean);
    if (existingFaceKeys.has(key)) continue;
    existingFaceKeys.add(key);
    const nf = mesh.addFace(clean);
    if (nf) {
      hardFaceNormals.set(nf.id, entry.origNormal);
    }
  }

  for (const verts of bevelFaceSpecs) {
    const clean = sanitizePolygonVerts(mesh, verts);
    if (!clean) continue;
    const key = canonicalFaceVertexSetKey(clean);
    if (existingFaceKeys.has(key)) continue;
    existingFaceKeys.add(key);
    mesh.addFace(clean);
  }

  for (const verts of cornerFaceSpecs) {
    const clean = sanitizePolygonVerts(mesh, verts);
    if (!clean) continue;
    const key = canonicalFaceVertexSetKey(clean);
    if (existingFaceKeys.has(key)) continue;
    existingFaceKeys.add(key);
    mesh.addFace(clean);
  }

  // Clean up unreferenced old edges and orphan vertices
  const deadOldEdges = new Set<string>();
  for (const eid of candidateOldEdgesHadFaces) {
    if (mesh.getEdge(eid) && mesh.getFacesForEdge(eid).length === 0) {
      deadOldEdges.add(eid);
    }
  }
  if (deadOldEdges.size > 0) {
    mesh.deleteEdges(deadOldEdges);
  }
  mesh.pruneOrphanVertices(createdOrTouchedVertices);
  mesh.clearCustomNormals();
  mesh.rebuildIndices();

  // Optional Harden Normals: keep surviving planar faces flat and blend bevel strip boundary normals
  if (params.hardenNormals) {
    const origVertIds = new Set(sourceSerialized.vertices.map((sv) => sv.id));
    for (const face of mesh.faces) {
      const hardN = hardFaceNormals.get(face.id);
      if (hardN) {
        face.normals = face.vertexIds.map(() => [hardN[0], hardN[1], hardN[2]]);
      } else if (!faceReplacements.has(face.id)) {
        const isOrigUntouched = face.vertexIds.every((vid) => origVertIds.has(vid));
        if (isOrigUntouched) {
          const fn = mesh.computeFaceNormal(face);
          face.normals = face.vertexIds.map(() => [fn[0], fn[1], fn[2]]);
        }
      }
    }

    // Set smooth vertex normals on bevel & corner vertices, matching adjacent flat face normal at boundary rails
    for (const v of mesh.vertices) {
      const incFaces = mesh.getFacesForVertex(v.id);
      if (incFaces.length === 0) continue;

      const adjacentHardNormals: Vec3[] = [];
      for (const fid of incFaces) {
        const f = mesh.getFace(fid);
        if (f && f.normals && f.normals.length > 0) {
          adjacentHardNormals.push(f.normals[0]);
        }
      }

      if (adjacentHardNormals.length === 1) {
        // Boundary rail vertex touching 1 flat face: match its normal for razor-clean bevel transition
        v.normal = [...adjacentHardNormals[0]];
      } else {
        // Interior bevel / corner dome vertex: area-weighted average of incident face normals
        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (const fid of incFaces) {
          const f = mesh.getFace(fid);
          if (!f) continue;
          const area2 = computePolygonRawArea2(mesh, f.vertexIds);
          const fn = mesh.computeFaceNormal(f);
          sx += fn[0] * Math.max(1e-6, area2);
          sy += fn[1] * Math.max(1e-6, area2);
          sz += fn[2] * Math.max(1e-6, area2);
        }
        v.normal = normVec([sx, sy, sz], [0, 0, 1]);
      }
    }
  }

  const outStats = inspectTopologyStats(mesh);
  return {
    mesh: mesh.toJSON(),
    diagnostic: {
      modifierId,
      type: 'bevel',
      status: 'ok',
      vertexCount: mesh.vertices.length,
      edgeCount: mesh.edges.length,
      faceCount: mesh.faces.length,
      ...outStats,
    },
  };
}
