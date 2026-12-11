/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SerializedEditableMesh, Vec3 } from '../mesh/EditableMesh';

export type ProximityTargetElement = 'vertices' | 'edges' | 'faces';

export interface ProximityQueryResult {
  distance: number;
  position: Vec3;
  isValid: boolean;
}

interface BvhNode {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  left: number; // -1 if leaf
  right: number; // -1 if leaf
  start: number; // index into primOrder for leaves
  count: number; // > 0 if leaf
}

export interface ProximityBvh {
  element: ProximityTargetElement;
  primCount: number;
  nodes: BvhNode[];
  primOrder: Int32Array;
  // Flat primitive coordinate buffers for cache-friendly inner loops:
  // vertices: 3 floats per prim (ax, ay, az)
  // edges: 6 floats per prim (ax, ay, az, bx, by, bz)
  // faces: 9 floats per prim (ax, ay, az, bx, by, bz, cx, cy, cz)
  coords: Float32Array;
}

export function normalizeProximityTargetElement(
  val: unknown,
): ProximityTargetElement {
  if (val === 'vertices' || val === 'vertex') return 'vertices';
  if (val === 'edges' || val === 'edge') return 'edges';
  return 'faces';
}

function triangulatePolygonFanOrEar(positions: Vec3[], vertexIds: string[], posMap: Map<string, Vec3>): Array<[Vec3, Vec3, Vec3]> {
  const n = vertexIds.length;
  if (n < 3) return [];
  const p0 = posMap.get(vertexIds[0]);
  if (!p0) return [];
  if (n === 3) {
    const p1 = posMap.get(vertexIds[1]);
    const p2 = posMap.get(vertexIds[2]);
    return p1 && p2 ? [[p0, p1, p2]] : [];
  }
  const tris: Array<[Vec3, Vec3, Vec3]> = [];
  for (let i = 1; i < n - 1; i++) {
    const p1 = posMap.get(vertexIds[i]);
    const p2 = posMap.get(vertexIds[i + 1]);
    if (p1 && p2) {
      tris.push([p0, p1, p2]);
    }
  }
  void positions;
  return tris;
}

function closestPointOnSegmentCoords(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  out: Vec3,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (lenSq > 1e-16) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  out[0] = cx;
  out[1] = cy;
  out[2] = cz;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Exact closest point on triangle ABC to query point P (Christer Ericson Voronoi-region method).
 */
function closestPointOnTriangleCoords(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  out: Vec3,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    out[0] = ax;
    out[1] = ay;
    out[2] = az;
    return apx * apx + apy * apy + apz * apz;
  }

  const bpx = px - bx;
  const bpy = py - by;
  const bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    out[0] = bx;
    out[1] = by;
    out[2] = bz;
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const denom = d1 - d3;
    const v = Math.abs(denom) > 1e-16 ? d1 / denom : 0;
    const qx = ax + v * abx;
    const qy = ay + v * aby;
    const qz = az + v * abz;
    out[0] = qx;
    out[1] = qy;
    out[2] = qz;
    const dx = px - qx;
    const dy = py - qy;
    const dz = pz - qz;
    return dx * dx + dy * dy + dz * dz;
  }

  const cpx = px - cx;
  const cpy = py - cy;
  const cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    out[0] = cx;
    out[1] = cy;
    out[2] = cz;
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const denom = d2 - d6;
    const w = Math.abs(denom) > 1e-16 ? d2 / denom : 0;
    const qx = ax + w * acx;
    const qy = ay + w * acy;
    const qz = az + w * acz;
    out[0] = qx;
    out[1] = qy;
    out[2] = qz;
    const dx = px - qx;
    const dy = py - qy;
    const dz = pz - qz;
    return dx * dx + dy * dy + dz * dz;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const denom = d4 - d3 + (d5 - d6);
    const w = Math.abs(denom) > 1e-16 ? (d4 - d3) / denom : 0;
    const qx = bx + w * (cx - bx);
    const qy = by + w * (cy - by);
    const qz = bz + w * (cz - bz);
    out[0] = qx;
    out[1] = qy;
    out[2] = qz;
    const dx = px - qx;
    const dy = py - qy;
    const dz = pz - qz;
    return dx * dx + dy * dy + dz * dz;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  const qx = ax + abx * v + acx * w;
  const qy = ay + aby * v + acy * w;
  const qz = az + abz * v + acz * w;
  out[0] = qx;
  out[1] = qy;
  out[2] = qz;
  const dx = px - qx;
  const dy = py - qy;
  const dz = pz - qz;
  return dx * dx + dy * dy + dz * dz;
}

function buildBvhFromBounds(
  element: ProximityTargetElement,
  primCount: number,
  coords: Float32Array,
  primBounds: Float32Array, // 6 floats per prim: minX,minY,minZ,maxX,maxY,maxZ
  primCentroids: Float32Array, // 3 floats per prim
): ProximityBvh {
  const primOrder = new Int32Array(primCount);
  for (let i = 0; i < primCount; i++) primOrder[i] = i;

  const nodes: BvhNode[] = [];
  const LEAF_SIZE = 4;

  const buildRecursive = (start: number, end: number): number => {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    let cMinX = Infinity;
    let cMinY = Infinity;
    let cMinZ = Infinity;
    let cMaxX = -Infinity;
    let cMaxY = -Infinity;
    let cMaxZ = -Infinity;

    for (let i = start; i < end; i++) {
      const p = primOrder[i];
      const bOff = p * 6;
      if (primBounds[bOff] < minX) minX = primBounds[bOff];
      if (primBounds[bOff + 1] < minY) minY = primBounds[bOff + 1];
      if (primBounds[bOff + 2] < minZ) minZ = primBounds[bOff + 2];
      if (primBounds[bOff + 3] > maxX) maxX = primBounds[bOff + 3];
      if (primBounds[bOff + 4] > maxY) maxY = primBounds[bOff + 4];
      if (primBounds[bOff + 5] > maxZ) maxZ = primBounds[bOff + 5];

      const cOff = p * 3;
      const cx = primCentroids[cOff];
      const cy = primCentroids[cOff + 1];
      const cz = primCentroids[cOff + 2];
      if (cx < cMinX) cMinX = cx;
      if (cy < cMinY) cMinY = cy;
      if (cz < cMinZ) cMinZ = cz;
      if (cx > cMaxX) cMaxX = cx;
      if (cy > cMaxY) cMaxY = cy;
      if (cz > cMaxZ) cMaxZ = cz;
    }

    const nodeIdx = nodes.length;
    const count = end - start;
    const spanX = cMaxX - cMinX;
    const spanY = cMaxY - cMinY;
    const spanZ = cMaxZ - cMinZ;

    if (count <= LEAF_SIZE || (spanX < 1e-9 && spanY < 1e-9 && spanZ < 1e-9)) {
      nodes.push({
        minX,
        minY,
        minZ,
        maxX,
        maxY,
        maxZ,
        left: -1,
        right: -1,
        start,
        count,
      });
      return nodeIdx;
    }

    let axis = 0;
    let splitVal = (cMinX + cMaxX) * 0.5;
    if (spanY >= spanX && spanY >= spanZ) {
      axis = 1;
      splitVal = (cMinY + cMaxY) * 0.5;
    } else if (spanZ >= spanX && spanZ >= spanY) {
      axis = 2;
      splitVal = (cMinZ + cMaxZ) * 0.5;
    }

    let mid = start;
    for (let i = start; i < end; i++) {
      const p = primOrder[i];
      if (primCentroids[p * 3 + axis] < splitVal) {
        const tmp = primOrder[i];
        primOrder[i] = primOrder[mid];
        primOrder[mid] = tmp;
        mid++;
      }
    }
    if (mid === start || mid === end) {
      mid = (start + end) >> 1;
    }

    nodes.push({
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ,
      left: -1,
      right: -1,
      start: 0,
      count: 0,
    });
    const leftIdx = buildRecursive(start, mid);
    const rightIdx = buildRecursive(mid, end);
    nodes[nodeIdx].left = leftIdx;
    nodes[nodeIdx].right = rightIdx;
    return nodeIdx;
  };

  if (primCount > 0) {
    buildRecursive(0, primCount);
  }

  return {
    element,
    primCount,
    nodes,
    primOrder,
    coords,
  };
}

export function buildProximityBvhFromMesh(
  mesh: SerializedEditableMesh,
  element: ProximityTargetElement,
): ProximityBvh {
  if (element === 'vertices') {
    const n = mesh.vertices.length;
    const coords = new Float32Array(n * 3);
    const bounds = new Float32Array(n * 6);
    const centroids = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = mesh.vertices[i].position;
      const o3 = i * 3;
      const o6 = i * 6;
      coords[o3] = x;
      coords[o3 + 1] = y;
      coords[o3 + 2] = z;
      centroids[o3] = x;
      centroids[o3 + 1] = y;
      centroids[o3 + 2] = z;
      bounds[o6] = x;
      bounds[o6 + 1] = y;
      bounds[o6 + 2] = z;
      bounds[o6 + 3] = x;
      bounds[o6 + 4] = y;
      bounds[o6 + 5] = z;
    }
    return buildBvhFromBounds('vertices', n, coords, bounds, centroids);
  }

  const posMap = new Map<string, Vec3>();
  for (const v of mesh.vertices) {
    posMap.set(v.id, v.position);
  }

  if (element === 'edges') {
    const rawEdges: Array<[Vec3, Vec3]> = [];
    const seenEdgeKeys = new Set<string>();
    for (const e of mesh.edges ?? []) {
      const p0 = posMap.get(e.v0);
      const p1 = posMap.get(e.v1);
      if (p0 && p1) {
        const key = e.v0 < e.v1 ? `${e.v0}|${e.v1}` : `${e.v1}|${e.v0}`;
        seenEdgeKeys.add(key);
        rawEdges.push([p0, p1]);
      }
    }
    // Also synthesize face edges if mesh.edges is empty or partial
    for (const f of mesh.faces ?? []) {
      const vids = f.vertexIds;
      for (let i = 0; i < vids.length; i++) {
        const aId = vids[i];
        const bId = vids[(i + 1) % vids.length];
        const key = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
        if (seenEdgeKeys.has(key)) continue;
        const p0 = posMap.get(aId);
        const p1 = posMap.get(bId);
        if (p0 && p1) {
          seenEdgeKeys.add(key);
          rawEdges.push([p0, p1]);
        }
      }
    }

    const n = rawEdges.length;
    const coords = new Float32Array(n * 6);
    const bounds = new Float32Array(n * 6);
    const centroids = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [a, b] = rawEdges[i];
      const o6 = i * 6;
      const o3 = i * 3;
      coords[o6] = a[0];
      coords[o6 + 1] = a[1];
      coords[o6 + 2] = a[2];
      coords[o6 + 3] = b[0];
      coords[o6 + 4] = b[1];
      coords[o6 + 5] = b[2];
      bounds[o6] = Math.min(a[0], b[0]);
      bounds[o6 + 1] = Math.min(a[1], b[1]);
      bounds[o6 + 2] = Math.min(a[2], b[2]);
      bounds[o6 + 3] = Math.max(a[0], b[0]);
      bounds[o6 + 4] = Math.max(a[1], b[1]);
      bounds[o6 + 5] = Math.max(a[2], b[2]);
      centroids[o3] = (a[0] + b[0]) * 0.5;
      centroids[o3 + 1] = (a[1] + b[1]) * 0.5;
      centroids[o3 + 2] = (a[2] + b[2]) * 0.5;
    }
    return buildBvhFromBounds('edges', n, coords, bounds, centroids);
  }

  // Faces (triangulated)
  const tris: Array<[Vec3, Vec3, Vec3]> = [];
  for (const f of mesh.faces ?? []) {
    const faceTris = triangulatePolygonFanOrEar([], f.vertexIds, posMap);
    for (const tri of faceTris) tris.push(tri);
  }
  const n = tris.length;
  const coords = new Float32Array(n * 9);
  const bounds = new Float32Array(n * 6);
  const centroids = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [a, b, c] = tris[i];
    const o9 = i * 9;
    const o6 = i * 6;
    const o3 = i * 3;
    coords[o9] = a[0];
    coords[o9 + 1] = a[1];
    coords[o9 + 2] = a[2];
    coords[o9 + 3] = b[0];
    coords[o9 + 4] = b[1];
    coords[o9 + 5] = b[2];
    coords[o9 + 6] = c[0];
    coords[o9 + 7] = c[1];
    coords[o9 + 8] = c[2];
    bounds[o6] = Math.min(a[0], b[0], c[0]);
    bounds[o6 + 1] = Math.min(a[1], b[1], c[1]);
    bounds[o6 + 2] = Math.min(a[2], b[2], c[2]);
    bounds[o6 + 3] = Math.max(a[0], b[0], c[0]);
    bounds[o6 + 4] = Math.max(a[1], b[1], c[1]);
    bounds[o6 + 5] = Math.max(a[2], b[2], c[2]);
    centroids[o3] = (a[0] + b[0] + c[0]) / 3;
    centroids[o3 + 1] = (a[1] + b[1] + c[1]) / 3;
    centroids[o3 + 2] = (a[2] + b[2] + c[2]) / 3;
  }
  return buildBvhFromBounds('faces', n, coords, bounds, centroids);
}

export function buildProximityBvhFromPoints(points: Array<{ position: Vec3 }>): ProximityBvh {
  const n = points.length;
  const coords = new Float32Array(n * 3);
  const bounds = new Float32Array(n * 6);
  const centroids = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = points[i].position;
    const o3 = i * 3;
    const o6 = i * 6;
    coords[o3] = x;
    coords[o3 + 1] = y;
    coords[o3 + 2] = z;
    centroids[o3] = x;
    centroids[o3 + 1] = y;
    centroids[o3 + 2] = z;
    bounds[o6] = x;
    bounds[o6 + 1] = y;
    bounds[o6 + 2] = z;
    bounds[o6 + 3] = x;
    bounds[o6 + 4] = y;
    bounds[o6 + 5] = z;
  }
  return buildBvhFromBounds('vertices', n, coords, bounds, centroids);
}

function aabbDistSq(px: number, py: number, pz: number, node: BvhNode): number {
  let dx = 0;
  if (px < node.minX) dx = node.minX - px;
  else if (px > node.maxX) dx = px - node.maxX;

  let dy = 0;
  if (py < node.minY) dy = node.minY - py;
  else if (py > node.maxY) dy = py - node.maxY;

  let dz = 0;
  if (pz < node.minZ) dz = node.minZ - pz;
  else if (pz > node.maxZ) dz = pz - node.maxZ;

  return dx * dx + dy * dy + dz * dz;
}

const _tmpClosest: Vec3 = [0, 0, 0];

export function queryProximityBvh(
  bvh: ProximityBvh,
  sourcePos: Vec3,
  searchRadius = 0,
): ProximityQueryResult {
  if (bvh.primCount === 0 || bvh.nodes.length === 0) {
    return {
      distance: searchRadius > 0 ? searchRadius : 0,
      position: [sourcePos[0], sourcePos[1], sourcePos[2]],
      isValid: false,
    };
  }

  const px = sourcePos[0];
  const py = sourcePos[1];
  const pz = sourcePos[2];
  const hasRadiusLimit = searchRadius > 0 && Number.isFinite(searchRadius);
  let bestDistSq = hasRadiusLimit ? searchRadius * searchRadius + 1e-10 : Infinity;
  let bestX = px;
  let bestY = py;
  let bestZ = pz;
  let found = false;

  const stack: number[] = [0];
  const { nodes, primOrder, coords, element } = bvh;

  while (stack.length > 0) {
    const nodeIdx = stack.pop()!;
    const node = nodes[nodeIdx];
    const boxDistSq = aabbDistSq(px, py, pz, node);
    if (boxDistSq > bestDistSq) continue;

    if (node.count > 0) {
      const end = node.start + node.count;
      for (let i = node.start; i < end; i++) {
        const prim = primOrder[i];
        if (element === 'vertices') {
          const o = prim * 3;
          const ax = coords[o];
          const ay = coords[o + 1];
          const az = coords[o + 2];
          const dx = px - ax;
          const dy = py - ay;
          const dz = pz - az;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestX = ax;
            bestY = ay;
            bestZ = az;
            found = true;
          }
        } else if (element === 'edges') {
          const o = prim * 6;
          const dSq = closestPointOnSegmentCoords(
            px,
            py,
            pz,
            coords[o],
            coords[o + 1],
            coords[o + 2],
            coords[o + 3],
            coords[o + 4],
            coords[o + 5],
            _tmpClosest,
          );
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestX = _tmpClosest[0];
            bestY = _tmpClosest[1];
            bestZ = _tmpClosest[2];
            found = true;
          }
        } else {
          const o = prim * 9;
          const dSq = closestPointOnTriangleCoords(
            px,
            py,
            pz,
            coords[o],
            coords[o + 1],
            coords[o + 2],
            coords[o + 3],
            coords[o + 4],
            coords[o + 5],
            coords[o + 6],
            coords[o + 7],
            coords[o + 8],
            _tmpClosest,
          );
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestX = _tmpClosest[0];
            bestY = _tmpClosest[1];
            bestZ = _tmpClosest[2];
            found = true;
          }
        }
      }
      continue;
    }

    const leftIdx = node.left;
    const rightIdx = node.right;
    if (leftIdx >= 0 && rightIdx >= 0) {
      const leftDist = aabbDistSq(px, py, pz, nodes[leftIdx]);
      const rightDist = aabbDistSq(px, py, pz, nodes[rightIdx]);
      // Push farther child first so nearer child is popped first (faster pruning)
      if (leftDist < rightDist) {
        if (rightDist <= bestDistSq) stack.push(rightIdx);
        if (leftDist <= bestDistSq) stack.push(leftIdx);
      } else {
        if (leftDist <= bestDistSq) stack.push(leftIdx);
        if (rightDist <= bestDistSq) stack.push(rightIdx);
      }
    } else if (leftIdx >= 0) {
      stack.push(leftIdx);
    } else if (rightIdx >= 0) {
      stack.push(rightIdx);
    }
  }

  if (!found) {
    return {
      distance: hasRadiusLimit ? searchRadius : 0,
      position: [px, py, pz],
      isValid: false,
    };
  }

  const dist = Math.sqrt(bestDistSq);
  if (hasRadiusLimit && dist > searchRadius) {
    return {
      distance: searchRadius,
      position: [bestX, bestY, bestZ],
      isValid: false,
    };
  }

  return {
    distance: dist,
    position: [bestX, bestY, bestZ],
    isValid: true,
  };
}

// WeakMap + bounded fingerprint cache so BVHs are reused whenever target geometry is unchanged
const meshBvhWeakCache = new WeakMap<
  SerializedEditableMesh,
  Map<ProximityTargetElement, ProximityBvh>
>();
const fingerprintBvhCache = new Map<string, ProximityBvh>();
const MAX_FINGERPRINT_CACHE = 24;

function computeMeshFingerprint(
  mesh: SerializedEditableMesh,
  element: ProximityTargetElement,
): string {
  const vLen = mesh.vertices.length;
  const fLen = mesh.faces.length;
  const eLen = mesh.edges.length;
  const first = vLen > 0 ? mesh.vertices[0].position : [0, 0, 0];
  const mid = vLen > 1 ? mesh.vertices[vLen >> 1].position : [0, 0, 0];
  const last = vLen > 2 ? mesh.vertices[vLen - 1].position : [0, 0, 0];
  return `${element}:${vLen}:${eLen}:${fLen}:${first[0].toFixed(4)},${first[1].toFixed(4)},${first[2].toFixed(4)}|${mid[0].toFixed(4)},${mid[1].toFixed(4)},${mid[2].toFixed(4)}|${last[0].toFixed(4)},${last[1].toFixed(4)},${last[2].toFixed(4)}`;
}

export function getCachedProximityBvh(
  mesh: SerializedEditableMesh,
  element: ProximityTargetElement,
): ProximityBvh {
  let byEl = meshBvhWeakCache.get(mesh);
  if (byEl) {
    const hit = byEl.get(element);
    if (hit) return hit;
  }

  const fp = computeMeshFingerprint(mesh, element);
  const fpHit = fingerprintBvhCache.get(fp);
  if (fpHit && fpHit.element === element) {
    // Verify vertex count & sample consistency before returning cached BVH
    if (!byEl) {
      byEl = new Map();
      meshBvhWeakCache.set(mesh, byEl);
    }
    byEl.set(element, fpHit);
    return fpHit;
  }

  const built = buildProximityBvhFromMesh(mesh, element);
  if (!byEl) {
    byEl = new Map();
    meshBvhWeakCache.set(mesh, byEl);
  }
  byEl.set(element, built);

  if (fingerprintBvhCache.size >= MAX_FINGERPRINT_CACHE) {
    const oldestKey = fingerprintBvhCache.keys().next().value;
    if (oldestKey) fingerprintBvhCache.delete(oldestKey);
  }
  fingerprintBvhCache.set(fp, built);
  return built;
}
