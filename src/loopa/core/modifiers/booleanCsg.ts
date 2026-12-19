/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { EditableMesh, MeshFace, Vec2, Vec3 } from '../mesh/EditableMesh';

const DEFAULT_EPSILON = 1e-5;
const MIN_AREA_SQ = 1e-18;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

export interface CsgVertex {
  pos: THREE.Vector3;
  uv?: Vec2;
}

export interface CsgPlane {
  normal: THREE.Vector3;
  w: number;
}

export interface CsgPolygon {
  vertices: CsgVertex[];
  plane: CsgPlane;
  materialId?: string;
  fromCutter: boolean;
  originFaceId: string;
}

function cloneVertex(v: CsgVertex): CsgVertex {
  return {
    pos: v.pos.clone(),
    uv: v.uv ? [v.uv[0], v.uv[1]] : undefined,
  };
}

function clonePolygon(poly: CsgPolygon): CsgPolygon {
  return {
    vertices: poly.vertices.map(cloneVertex),
    plane: {
      normal: poly.plane.normal.clone(),
      w: poly.plane.w,
    },
    materialId: poly.materialId,
    fromCutter: poly.fromCutter,
    originFaceId: poly.originFaceId,
  };
}

function flipPolygon(poly: CsgPolygon): CsgPolygon {
  return {
    vertices: [...poly.vertices].reverse().map(cloneVertex),
    plane: {
      normal: poly.plane.normal.clone().negate(),
      w: -poly.plane.w,
    },
    materialId: poly.materialId,
    fromCutter: poly.fromCutter,
    originFaceId: poly.originFaceId,
  };
}

function computePolygonPlane(vertices: CsgVertex[]): CsgPlane | null {
  if (vertices.length < 3) return null;

  // Newell's method handles collinear consecutive edges robustly
  let nx = 0;
  let ny = 0;
  let nz = 0;
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i].pos;
    const b = vertices[(i + 1) % n].pos;
    nx += (a.y - b.y) * (a.z + b.z);
    ny += (a.z - b.z) * (a.x + b.x);
    nz += (a.x - b.x) * (a.y + b.y);
  }

  const lenSq = nx * nx + ny * ny + nz * nz;
  if (lenSq <= MIN_AREA_SQ) return null;

  const invLen = 1 / Math.sqrt(lenSq);
  const normal = new THREE.Vector3(nx * invLen, ny * invLen, nz * invLen);
  const w = normal.dot(vertices[0].pos);
  return { normal, w };
}

function isPlanarConvex(vertices: CsgVertex[], plane: CsgPlane, eps: number): boolean {
  const n = vertices.length;
  if (n === 3) return true;

  for (let i = 0; i < n; i++) {
    const dist = Math.abs(plane.normal.dot(vertices[i].pos) - plane.w);
    if (dist > eps * 10) return false;
  }

  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const prev = vertices[(i + n - 1) % n].pos;
    const curr = vertices[i].pos;
    const next = vertices[(i + 1) % n].pos;
    e1.subVectors(curr, prev);
    e2.subVectors(next, curr);
    cross.crossVectors(e1, e2);
    if (cross.dot(plane.normal) < -eps * 1e-1) {
      return false;
    }
  }
  return true;
}

function triangulateFaceVertices(vertices: CsgVertex[], plane: CsgPlane): CsgVertex[][] {
  if (vertices.length < 3) return [];
  if (vertices.length === 3) return [vertices];

  const normal = plane.normal;
  const ref = Math.abs(normal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(ref, normal).normalize();
  const vAxis = new THREE.Vector3().crossVectors(normal, uAxis).normalize();
  const origin = vertices[0].pos;

  const contour = vertices.map((v) => {
    const d = v.pos.clone().sub(origin);
    return new THREE.Vector2(d.dot(uAxis), d.dot(vAxis));
  });

  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  if (tris.length === 0) {
    const fallback: CsgVertex[][] = [];
    for (let i = 1; i < vertices.length - 1; i++) {
      fallback.push([vertices[0], vertices[i], vertices[i + 1]]);
    }
    return fallback;
  }

  const out: CsgVertex[][] = [];
  for (const [i0, i1, i2] of tris) {
    if (i0 === i1 || i1 === i2 || i2 === i0) continue;
    const tri = [vertices[i0], vertices[i1], vertices[i2]];
    const triPlane = computePolygonPlane(tri);
    if (!triPlane) continue;
    if (triPlane.normal.dot(normal) < 0) {
      out.push([tri[0], tri[2], tri[1]]);
    } else {
      out.push(tri);
    }
  }
  return out;
}

function computeSignedVolume(polygons: CsgPolygon[]): number {
  let vol6 = 0;
  const cross = new THREE.Vector3();
  for (const poly of polygons) {
    const verts = poly.vertices;
    if (verts.length < 3) continue;
    const v0 = verts[0].pos;
    for (let i = 1; i < verts.length - 1; i++) {
      const v1 = verts[i].pos;
      const v2 = verts[i + 1].pos;
      cross.crossVectors(v1, v2);
      vol6 += v0.dot(cross);
    }
  }
  return vol6 / 6;
}

function isClosedMesh(mesh: EditableMesh): boolean {
  if (mesh.faces.length === 0 || mesh.edges.length === 0) return false;
  for (const edge of mesh.edges) {
    if (mesh.getFacesForEdge(edge.id).length !== 2) {
      return false;
    }
  }
  return true;
}

function extractFaceVertices(mesh: EditableMesh, face: MeshFace, reverseOrder: boolean): CsgVertex[] {
  const ids = reverseOrder ? [...face.vertexIds].reverse() : face.vertexIds;
  const rawUvs = face.uvs && face.uvs.length === face.vertexIds.length
    ? (reverseOrder ? [...face.uvs].reverse() : face.uvs)
    : null;

  const verts: CsgVertex[] = [];
  for (let i = 0; i < ids.length; i++) {
    const v = mesh.getVertex(ids[i]);
    if (!v) continue;
    const uvSrc = rawUvs ? rawUvs[i] : v.uv;
    verts.push({
      pos: new THREE.Vector3(v.position[0], v.position[1], v.position[2]),
      uv: uvSrc ? [uvSrc[0], uvSrc[1]] : undefined,
    });
  }
  return verts;
}

export function editableMeshToCsgPolygons(
  mesh: EditableMesh,
  options: {
    fromCutter: boolean;
    reverseWinding?: boolean;
    epsilon?: number;
  },
): CsgPolygon[] {
  const eps = options.epsilon ?? DEFAULT_EPSILON;
  const polygons: CsgPolygon[] = [];

  for (const face of mesh.faces) {
    const verts = extractFaceVertices(mesh, face, Boolean(options.reverseWinding));
    if (verts.length < 3) continue;

    // Remove consecutive duplicate vertices
    const clean: CsgVertex[] = [];
    for (let i = 0; i < verts.length; i++) {
      const curr = verts[i];
      const prev = clean[clean.length - 1];
      if (!prev || curr.pos.distanceToSquared(prev.pos) > eps * eps * 0.01) {
        clean.push(curr);
      }
    }
    if (
      clean.length >= 2 &&
      clean[0].pos.distanceToSquared(clean[clean.length - 1].pos) <= eps * eps * 0.01
    ) {
      clean.pop();
    }
    if (clean.length < 3) continue;

    const plane = computePolygonPlane(clean);
    if (!plane) continue;

    const originFaceId = `${options.fromCutter ? 'B' : 'A'}:${face.id}`;
    if (isPlanarConvex(clean, plane, eps)) {
      polygons.push({
        vertices: clean,
        plane,
        materialId: face.materialId,
        fromCutter: options.fromCutter,
        originFaceId,
      });
    } else {
      const tris = triangulateFaceVertices(clean, plane);
      for (const tri of tris) {
        const triPlane = computePolygonPlane(tri);
        if (!triPlane) continue;
        polygons.push({
          vertices: tri,
          plane: triPlane,
          materialId: face.materialId,
          fromCutter: options.fromCutter,
          originFaceId,
        });
      }
    }
  }

  // Ensure closed solids have outward-pointing normals before CSG classification
  if (isClosedMesh(mesh) && polygons.length > 0 && computeSignedVolume(polygons) < -1e-7) {
    return polygons.map(flipPolygon);
  }

  return polygons;
}

function interpolateVertex(a: CsgVertex, b: CsgVertex, t: number): CsgVertex {
  const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, t);
  let uv: Vec2 | undefined;
  if (a.uv && b.uv) {
    uv = [
      a.uv[0] + (b.uv[0] - a.uv[0]) * t,
      a.uv[1] + (b.uv[1] - a.uv[1]) * t,
    ];
  } else if (a.uv) {
    uv = [a.uv[0], a.uv[1]];
  } else if (b.uv) {
    uv = [b.uv[0], b.uv[1]];
  }
  return { pos, uv };
}

function cleanPolygonVertices(verts: CsgVertex[], epsSq: number): CsgVertex[] {
  const out: CsgVertex[] = [];
  for (let i = 0; i < verts.length; i++) {
    const curr = verts[i];
    const prev = out[out.length - 1];
    if (!prev || curr.pos.distanceToSquared(prev.pos) > epsSq) {
      out.push(curr);
    }
  }
  if (out.length >= 2 && out[0].pos.distanceToSquared(out[out.length - 1].pos) <= epsSq) {
    out.pop();
  }
  return out;
}

function splitPolygonByPlane(
  plane: CsgPlane,
  polygon: CsgPolygon,
  coplanarFront: CsgPolygon[],
  coplanarBack: CsgPolygon[],
  front: CsgPolygon[],
  back: CsgPolygon[],
  eps: number,
): void {
  const verts = polygon.vertices;
  const n = verts.length;
  const types = new Int32Array(n);
  let polygonType = 0;

  for (let i = 0; i < n; i++) {
    const t = plane.normal.dot(verts[i].pos) - plane.w;
    const type = t < -eps ? BACK : t > eps ? FRONT : COPLANAR;
    polygonType |= type;
    types[i] = type;
  }

  switch (polygonType) {
    case COPLANAR:
      if (plane.normal.dot(polygon.plane.normal) > 0) {
        coplanarFront.push(polygon);
      } else {
        coplanarBack.push(polygon);
      }
      break;
    case FRONT:
      front.push(polygon);
      break;
    case BACK:
      back.push(polygon);
      break;
    case SPANNING: {
      const f: CsgVertex[] = [];
      const b: CsgVertex[] = [];
      const dir = new THREE.Vector3();

      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ti = types[i];
        const tj = types[j];
        const vi = verts[i];
        const vj = verts[j];

        if (ti !== BACK) f.push(vi);
        if (ti !== FRONT) b.push(vi);

        if ((ti | tj) === SPANNING) {
          dir.subVectors(vj.pos, vi.pos);
          const denom = plane.normal.dot(dir);
          if (Math.abs(denom) > 1e-12) {
            const t = Math.max(0, Math.min(1, (plane.w - plane.normal.dot(vi.pos)) / denom));
            const v = interpolateVertex(vi, vj, t);
            f.push(v);
            b.push(cloneVertex(v));
          }
        }
      }

      const epsSq = Math.max(1e-14, eps * eps * 0.01);
      const cleanF = cleanPolygonVertices(f, epsSq);
      const cleanB = cleanPolygonVertices(b, epsSq);

      const cleanFPlane = cleanF.length >= 3 ? computePolygonPlane(cleanF) : null;
      if (cleanFPlane && cleanFPlane.normal.dot(polygon.plane.normal) > 0.9) {
        front.push({
          vertices: cleanF,
          plane: { normal: polygon.plane.normal.clone(), w: polygon.plane.w },
          materialId: polygon.materialId,
          fromCutter: polygon.fromCutter,
          originFaceId: polygon.originFaceId,
        });
      }
      const cleanBPlane = cleanB.length >= 3 ? computePolygonPlane(cleanB) : null;
      if (cleanBPlane && cleanBPlane.normal.dot(polygon.plane.normal) > 0.9) {
        back.push({
          vertices: cleanB,
          plane: { normal: polygon.plane.normal.clone(), w: polygon.plane.w },
          materialId: polygon.materialId,
          fromCutter: polygon.fromCutter,
          originFaceId: polygon.originFaceId,
        });
      }
      break;
    }
  }
}

function chooseSplitPlane(polygons: CsgPolygon[], eps: number): CsgPlane {
  const count = polygons.length;
  if (count <= 6) {
    return polygons[0].plane;
  }

  const sampleCount = Math.min(16, count);
  let bestPlane = polygons[0].plane;
  let bestScore = Infinity;

  for (let s = 0; s < sampleCount; s++) {
    const idx = Math.floor((s * count) / sampleCount);
    const candidate = polygons[idx].plane;
    let frontCount = 0;
    let backCount = 0;
    let spanningCount = 0;

    // Sample up to 64 polygons for fast balanced scoring on dense meshes
    const testStep = Math.max(1, Math.floor(count / 64));
    for (let i = 0; i < count; i += testStep) {
      const verts = polygons[i].vertices;
      let mask = 0;
      for (let v = 0; v < verts.length; v++) {
        const d = candidate.normal.dot(verts[v].pos) - candidate.w;
        mask |= d < -eps ? BACK : d > eps ? FRONT : COPLANAR;
        if (mask === SPANNING) break;
      }
      if (mask === FRONT) frontCount++;
      else if (mask === BACK) backCount++;
      else if (mask === SPANNING) spanningCount++;
    }

    const score = Math.abs(frontCount - backCount) + spanningCount * 2;
    if (score < bestScore) {
      bestScore = score;
      bestPlane = candidate;
      if (score === 0) break;
    }
  }

  return bestPlane;
}

class CsgBspNode {
  plane: CsgPlane | null = null;
  front: CsgBspNode | null = null;
  back: CsgBspNode | null = null;
  polygons: CsgPolygon[] = [];
  private readonly eps: number;

  constructor(polygons: CsgPolygon[], eps: number) {
    this.eps = eps;
    if (polygons.length > 0) {
      this.buildIterative(polygons);
    }
  }

  private buildIterative(initialPolygons: CsgPolygon[]): void {
    const stack: Array<{ node: CsgBspNode; polys: CsgPolygon[] }> = [
      { node: this, polys: initialPolygons },
    ];

    while (stack.length > 0) {
      const { node, polys } = stack.pop()!;
      if (polys.length === 0) continue;

      if (!node.plane) {
        const picked = chooseSplitPlane(polys, this.eps);
        node.plane = { normal: picked.normal.clone(), w: picked.w };
      }

      const front: CsgPolygon[] = [];
      const back: CsgPolygon[] = [];
      for (let i = 0; i < polys.length; i++) {
        splitPolygonByPlane(
          node.plane,
          polys[i],
          node.polygons,
          node.polygons,
          front,
          back,
          this.eps,
        );
      }

      if (front.length > 0) {
        if (!node.front) node.front = new CsgBspNode([], this.eps);
        stack.push({ node: node.front, polys: front });
      }
      if (back.length > 0) {
        if (!node.back) node.back = new CsgBspNode([], this.eps);
        stack.push({ node: node.back, polys: back });
      }
    }
  }

  public clipPolygons(polygons: CsgPolygon[]): CsgPolygon[] {
    if (!this.plane || polygons.length === 0) return polygons.slice();

    const kept: CsgPolygon[] = [];
    const stack: Array<{ node: CsgBspNode; polys: CsgPolygon[] }> = [
      { node: this, polys: polygons },
    ];

    while (stack.length > 0) {
      const { node, polys } = stack.pop()!;
      if (!node.plane) {
        for (let i = 0; i < polys.length; i++) kept.push(polys[i]);
        continue;
      }

      const front: CsgPolygon[] = [];
      const back: CsgPolygon[] = [];
      for (let i = 0; i < polys.length; i++) {
        splitPolygonByPlane(
          node.plane,
          polys[i],
          front,
          back,
          front,
          back,
          this.eps,
        );
      }

      if (front.length > 0) {
        if (node.front) {
          stack.push({ node: node.front, polys: front });
        } else {
          for (let i = 0; i < front.length; i++) kept.push(front[i]);
        }
      }
      if (back.length > 0) {
        if (node.back) {
          stack.push({ node: node.back, polys: back });
        }
        // If node.back is null, polygons in back are strictly inside the solid and discarded
      }
    }

    return kept;
  }
}

function computePolygonBounds(poly: CsgPolygon, out: THREE.Box3): THREE.Box3 {
  out.makeEmpty();
  for (let i = 0; i < poly.vertices.length; i++) {
    out.expandByPoint(poly.vertices[i].pos);
  }
  return out;
}

function computePolygonsBounds(polys: CsgPolygon[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (let i = 0; i < polys.length; i++) {
    const verts = polys[i].vertices;
    for (let j = 0; j < verts.length; j++) {
      box.expandByPoint(verts[j].pos);
    }
  }
  return box;
}

function buildOrthonormalBasis(normal: THREE.Vector3): {
  uAxis: THREE.Vector3;
  vAxis: THREE.Vector3;
} {
  const ref = Math.abs(normal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(ref, normal).normalize();
  const vAxis = new THREE.Vector3().crossVectors(normal, uAxis).normalize();
  return { uAxis, vAxis };
}

function signedArea2D(pts: THREE.Vector2[]): number {
  let area2 = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    area2 += a.x * b.y - b.x * a.y;
  }
  return area2 * 0.5;
}

function pointInLoop2D(pt: THREE.Vector2, loop: THREE.Vector2[]): boolean {
  let inside = false;
  const n = loop.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = loop[i].x;
    const yi = loop[i].y;
    const xj = loop[j].x;
    const yj = loop[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-30) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function edgeKey(a: number, b: number): string {
  return `${a}>${b}`;
}

function isCollinearTurn(
  prev: THREE.Vector3,
  curr: THREE.Vector3,
  next: THREE.Vector3,
  distTol: number,
): boolean {
  const d1x = curr.x - prev.x;
  const d1y = curr.y - prev.y;
  const d1z = curr.z - prev.z;
  const d2x = next.x - curr.x;
  const d2y = next.y - curr.y;
  const d2z = next.z - curr.z;
  const l1 = Math.hypot(d1x, d1y, d1z);
  const l2 = Math.hypot(d2x, d2y, d2z);
  if (l1 < 1e-10 || l2 < 1e-10) return true;

  // Must proceed forward along the same direction (no 180-degree spike reversal)
  const dot = (d1x * d2x + d1y * d2y + d1z * d2z) / (l1 * l2);
  if (dot < 0.999) return false;

  // Perpendicular distance from curr to segment (prev -> next)
  const sx = next.x - prev.x;
  const sy = next.y - prev.y;
  const sz = next.z - prev.z;
  const sLenSq = sx * sx + sy * sy + sz * sz;
  if (sLenSq < 1e-16) return true;
  const t = ((curr.x - prev.x) * sx + (curr.y - prev.y) * sy + (curr.z - prev.z) * sz) / sLenSq;
  if (t < -0.001 || t > 1.001) return false;
  const px = prev.x + sx * t - curr.x;
  const py = prev.y + sy * t - curr.y;
  const pz = prev.z + sz * t - curr.z;
  return px * px + py * py + pz * pz <= distTol * distTol;
}

/**
 * Splits edges inside a fragment group at any group vertex lying strictly on the edge interior,
 * eliminating T-junctions between coplanar BSP fragments before half-edge cancellation.
 */
function splitInternalEdgeTJunctions(
  faces: number[][],
  positions: THREE.Vector3[],
  distTol: number,
): number[][] {
  const uniqueVertsSet = new Set<number>();
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    for (let j = 0; j < f.length; j++) uniqueVertsSet.add(f[j]);
  }
  const uniqueVerts = Array.from(uniqueVertsSet);
  const tolSq = distTol * distTol;
  const out: number[][] = [];

  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const n = f.length;
    const expanded: number[] = [];

    for (let j = 0; j < n; j++) {
      const a = f[j];
      const b = f[(j + 1) % n];
      expanded.push(a);

      const pa = positions[a];
      const pb = positions[b];
      const abx = pb.x - pa.x;
      const aby = pb.y - pa.y;
      const abz = pb.z - pa.z;
      const abLenSq = abx * abx + aby * aby + abz * abz;
      if (abLenSq <= tolSq * 4) continue;

      const minX = Math.min(pa.x, pb.x) - distTol;
      const maxX = Math.max(pa.x, pb.x) + distTol;
      const minY = Math.min(pa.y, pb.y) - distTol;
      const maxY = Math.max(pa.y, pb.y) + distTol;
      const minZ = Math.min(pa.z, pb.z) - distTol;
      const maxZ = Math.max(pa.z, pb.z) + distTol;

      const splits: Array<{ vid: number; t: number }> = [];
      for (let k = 0; k < uniqueVerts.length; k++) {
        const v = uniqueVerts[k];
        if (v === a || v === b) continue;
        const pv = positions[v];
        if (
          pv.x < minX || pv.x > maxX ||
          pv.y < minY || pv.y > maxY ||
          pv.z < minZ || pv.z > maxZ
        ) {
          continue;
        }
        const t = ((pv.x - pa.x) * abx + (pv.y - pa.y) * aby + (pv.z - pa.z) * abz) / abLenSq;
        if (t <= 1e-4 || t >= 1 - 1e-4) continue;
        const dx = pa.x + abx * t - pv.x;
        const dy = pa.y + aby * t - pv.y;
        const dz = pa.z + abz * t - pv.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq > tolSq) continue;
        if (pa.distanceToSquared(pv) <= tolSq || pb.distanceToSquared(pv) <= tolSq) continue;
        splits.push({ vid: v, t });
      }

      if (splits.length > 0) {
        splits.sort((s1, s2) => s1.t - s2.t);
        for (let s = 0; s < splits.length; s++) {
          if (expanded[expanded.length - 1] !== splits[s].vid) {
            expanded.push(splits[s].vid);
          }
        }
      }
    }

    out.push(expanded);
  }

  return out;
}

/**
 * Cancels opposite directed half-edges among coplanar fragments of the same original face
 * and traces clean closed boundary loops (outer boundaries + interior holes).
 */
function extractBoundaryLoops(
  faces: number[][],
  plane: CsgPlane,
  positions: THREE.Vector3[],
): number[][] | null {
  const edgeCounts = new Map<string, number>();
  const edgePairs = new Map<string, [number, number]>();

  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const n = f.length;
    for (let j = 0; j < n; j++) {
      const a = f[j];
      const b = f[(j + 1) % n];
      if (a === b) continue;
      const fwd = edgeKey(a, b);
      const rev = edgeKey(b, a);
      const revCount = edgeCounts.get(rev) ?? 0;
      if (revCount > 0) {
        if (revCount === 1) {
          edgeCounts.delete(rev);
          edgePairs.delete(rev);
        } else {
          edgeCounts.set(rev, revCount - 1);
        }
      } else {
        edgeCounts.set(fwd, (edgeCounts.get(fwd) ?? 0) + 1);
        edgePairs.set(fwd, [a, b]);
      }
    }
  }

  if (edgeCounts.size === 0) return [];

  // Build adjacency list of surviving directed boundary half-edges
  const outgoing = new Map<number, number[]>();
  edgeCounts.forEach((count, key) => {
    const pair = edgePairs.get(key);
    if (!pair) return;
    const [a, b] = pair;
    let list = outgoing.get(a);
    if (!list) {
      list = [];
      outgoing.set(a, list);
    }
    for (let c = 0; c < count; c++) {
      list.push(b);
    }
  });

  // Verify every vertex has balanced in-degree == out-degree (clean manifold boundary)
  const balance = new Map<number, number>();
  outgoing.forEach((targets, src) => {
    balance.set(src, (balance.get(src) ?? 0) + targets.length);
    for (let i = 0; i < targets.length; i++) {
      const dst = targets[i];
      balance.set(dst, (balance.get(dst) ?? 0) - 1);
    }
  });
  for (const val of balance.values()) {
    if (val !== 0) return null;
  }

  const { uAxis, vAxis } = buildOrthonormalBasis(plane.normal);
  const project = (vid: number): [number, number] => {
    const p = positions[vid];
    return [p.dot(uAxis), p.dot(vAxis)];
  };

  const loops: number[][] = [];
  const used = new Map<string, number>();

  const remainingEdgeCount = (a: number, b: number): number => {
    const k = edgeKey(a, b);
    return (edgeCounts.get(k) ?? 0) - (used.get(k) ?? 0);
  };

  const markUsed = (a: number, b: number): void => {
    const k = edgeKey(a, b);
    used.set(k, (used.get(k) ?? 0) + 1);
  };

  // Trace minimal-turn closed cycles
  for (const [key, pair] of edgePairs.entries()) {
    const total = edgeCounts.get(key) ?? 0;
    while ((used.get(key) ?? 0) < total) {
      const [startA, startB] = pair;
      markUsed(startA, startB);
      const loop: number[] = [startA];
      let prev = startA;
      let curr = startB;
      let guard = 0;
      const maxSteps = edgeCounts.size * 2 + 16;

      while (curr !== startA && guard < maxSteps) {
        guard++;
        loop.push(curr);
        const targets = outgoing.get(curr);
        if (!targets || targets.length === 0) return null;

        let chosen = -1;
        if (targets.length === 1) {
          const cand = targets[0];
          if (remainingEdgeCount(curr, cand) > 0) chosen = cand;
        } else {
          // Pick sharpest left turn relative to incoming direction (prev -> curr)
          const [px, py] = project(prev);
          const [cx, cy] = project(curr);
          const inAngle = Math.atan2(py - cy, px - cx);
          let bestTurn = Infinity;
          for (let i = 0; i < targets.length; i++) {
            const cand = targets[i];
            if (remainingEdgeCount(curr, cand) <= 0) continue;
            const [nx, ny] = project(cand);
            const outAngle = Math.atan2(ny - cy, nx - cx);
            let delta = inAngle - outAngle;
            while (delta <= 0) delta += Math.PI * 2;
            if (delta < bestTurn) {
              bestTurn = delta;
              chosen = cand;
            }
          }
        }

        if (chosen === -1) return null;
        markUsed(curr, chosen);
        prev = curr;
        curr = chosen;
      }

      if (curr !== startA) return null;
      if (loop.length >= 3) loops.push(loop);
    }
  }

  return loops;
}

/**
 * Splits a polygon-with-holes into clean triangles and greedily merges adjacent coplanar
 * triangles into strictly convex quads (e.g. a square with a square hole -> 4 clean quads).
 */
function triangulateAndMergeHoledIsland(
  outerLoop: number[],
  holeLoops: number[][],
  plane: CsgPlane,
  positions: THREE.Vector3[],
  uvByVid: Map<number, Vec2>,
  materialId: string | undefined,
  fromCutter: boolean,
  originFaceId: string,
): CsgPolygon[] {
  const { uAxis, vAxis } = buildOrthonormalBasis(plane.normal);
  const origin = positions[outerLoop[0]];
  const to2D = (loop: number[]): THREE.Vector2[] =>
    loop.map((vid) => {
      const dx = positions[vid].x - origin.x;
      const dy = positions[vid].y - origin.y;
      const dz = positions[vid].z - origin.z;
      return new THREE.Vector2(
        dx * uAxis.x + dy * uAxis.y + dz * uAxis.z,
        dx * vAxis.x + dy * vAxis.y + dz * vAxis.z,
      );
    });

  let outerIds = outerLoop.slice();
  let outer2D = to2D(outerIds);
  if (signedArea2D(outer2D) < 0) {
    outerIds.reverse();
    outer2D = outer2D.reverse();
  }

  const holeIdsList: number[][] = [];
  const hole2Ds: THREE.Vector2[][] = [];
  for (const h of holeLoops) {
    if (h.length < 3) continue;
    let hIds = h.slice();
    let h2D = to2D(hIds);
    if (signedArea2D(h2D) > 0) {
      hIds.reverse();
      h2D = h2D.reverse();
    }
    holeIdsList.push(hIds);
    hole2Ds.push(h2D);
  }

  const allIds: number[] = [...outerIds];
  for (const h of holeIdsList) {
    for (let i = 0; i < h.length; i++) allIds.push(h[i]);
  }

  const tris = THREE.ShapeUtils.triangulateShape(outer2D, hole2Ds);
  if (tris.length === 0) return [];

  // Build valid CCW triangle faces
  const polys: number[][] = [];
  for (const [i0, i1, i2] of tris) {
    const v0 = allIds[i0];
    const v1 = allIds[i1];
    const v2 = allIds[i2];
    if (v0 === v1 || v1 === v2 || v2 === v0) continue;
    const pVerts = [
      { pos: positions[v0] },
      { pos: positions[v1] },
      { pos: positions[v2] },
    ];
    const tPlane = computePolygonPlane(pVerts);
    if (!tPlane) continue;
    if (tPlane.normal.dot(plane.normal) < 0) {
      polys.push([v0, v2, v1]);
    } else {
      polys.push([v0, v1, v2]);
    }
  }

  // Greedily merge adjacent triangle pairs into strictly convex quads to minimize face/triangle count
  const isStrictlyConvexQuad = (q: number[]): boolean => {
    if (q.length !== 4 || new Set(q).size !== 4) return false;
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cr = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const prev = positions[q[(i + 3) % 4]];
      const curr = positions[q[i]];
      const next = positions[q[(i + 1) % 4]];
      e1.subVectors(curr, prev);
      e2.subVectors(next, curr);
      cr.crossVectors(e1, e2);
      if (cr.dot(plane.normal) <= 1e-8) return false;
    }
    return true;
  };

  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    for (let i = 0; i < polys.length && !mergedAny; i++) {
      const pA = polys[i];
      if (pA.length !== 3) continue;
      for (let j = i + 1; j < polys.length && !mergedAny; j++) {
        const pB = polys[j];
        if (pB.length !== 3) continue;
        // Find shared opposite edge (a -> b in pA, b -> a in pB)
        for (let ea = 0; ea < 3 && !mergedAny; ea++) {
          const a = pA[ea];
          const b = pA[(ea + 1) % 3];
          for (let eb = 0; eb < 3; eb++) {
            if (pB[eb] === b && pB[(eb + 1) % 3] === a) {
              const otherA = pA[(ea + 2) % 3];
              const otherB = pB[(eb + 2) % 3];
              const quad = [a, otherB, b, otherA];
              if (isStrictlyConvexQuad(quad)) {
                polys[i] = quad;
                polys.splice(j, 1);
                mergedAny = true;
                break;
              }
            }
          }
        }
      }
    }
  }

  return polys.map((ids) => ({
    vertices: ids.map((vid) => {
      const uv = uvByVid.get(vid);
      return {
        pos: positions[vid].clone(),
        uv: uv ? [uv[0], uv[1]] : undefined,
      };
    }),
    plane: { normal: plane.normal.clone(), w: plane.w },
    materialId,
    fromCutter,
    originFaceId,
  }));
}

interface FragmentGroup {
  key: string;
  originFaceId: string;
  materialId?: string;
  fromCutter: boolean;
  plane: CsgPlane;
  sourcePolys: CsgPolygon[];
  uvByVid: Map<number, Vec2>;
  loops: number[][] | null;
  isSingleUntouched?: boolean;
}

/**
 * Re-merges coplanar BSP fragments sharing the same original input face (originFaceId)
 * and removes dummy collinear split vertices caused by non-intersecting infinite BSP planes.
 * Preserves untouched faces as exact originals and keeps seam vertices strictly shared.
 */
function mergeCoplanarOriginFragments(polygons: CsgPolygon[], eps: number): CsgPolygon[] {
  if (polygons.length <= 1) return polygons;

  const bounds = computePolygonsBounds(polygons);
  const diag = bounds.getSize(new THREE.Vector3()).length();
  const clusterEps = Math.max(eps, Math.min(3e-4, Math.max(eps, diag * 1e-4)));
  const clusterEpsSq = clusterEps * clusterEps;
  const invCell = 1 / clusterEps;
  const grid = new Map<string, number[]>();
  const positions: THREE.Vector3[] = [];
  const cellKey = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`;

  const getVid = (pos: THREE.Vector3): number => {
    const cx = Math.floor(pos.x * invCell);
    const cy = Math.floor(pos.y * invCell);
    const cz = Math.floor(pos.z * invCell);
    let bestId = -1;
    let bestDistSq = clusterEpsSq;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(cellKey(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const vid = bucket[i];
            const dSq = positions[vid].distanceToSquared(pos);
            if (dSq <= bestDistSq) {
              bestDistSq = dSq;
              bestId = vid;
            }
          }
        }
      }
    }
    if (bestId !== -1) return bestId;

    const id = positions.length;
    positions.push(pos.clone());
    const key = cellKey(cx, cy, cz);
    const list = grid.get(key);
    if (list) list.push(id);
    else grid.set(key, [id]);
    return id;
  };

  // Group polygons by original input face, material, and source side
  const groups = new Map<string, FragmentGroup>();
  const groupOrder: FragmentGroup[] = [];

  for (let i = 0; i < polygons.length; i++) {
    const poly = polygons[i];
    const baseKey = `${poly.originFaceId}|${poly.materialId ?? ''}|${poly.fromCutter ? '1' : '0'}`;
    let group = groups.get(baseKey);
    if (!group || group.plane.normal.dot(poly.plane.normal) < 0.999) {
      let key = baseKey;
      if (group) {
        let suffix = 1;
        while (groups.has(`${baseKey}#${suffix}`)) suffix++;
        key = `${baseKey}#${suffix}`;
      }
      group = {
        key,
        originFaceId: poly.originFaceId,
        materialId: poly.materialId,
        fromCutter: poly.fromCutter,
        plane: { normal: poly.plane.normal.clone(), w: poly.plane.w },
        sourcePolys: [],
        uvByVid: new Map<number, Vec2>(),
        loops: null,
      };
      groups.set(key, group);
      groupOrder.push(group);
    }
    group.sourcePolys.push(poly);
  }

  const distTol = Math.max(eps * 2, 1e-4);

  // Extract boundary loops per group
  for (let g = 0; g < groupOrder.length; g++) {
    const group = groupOrder[g];
    const faceIdLists: number[][] = [];

    for (let p = 0; p < group.sourcePolys.length; p++) {
      const poly = group.sourcePolys[p];
      const ids: number[] = [];
      for (let v = 0; v < poly.vertices.length; v++) {
        const vert = poly.vertices[v];
        const vid = getVid(vert.pos);
        if (vert.uv && !group.uvByVid.has(vid)) {
          group.uvByVid.set(vid, [vert.uv[0], vert.uv[1]]);
        }
        if (ids.length === 0 || ids[ids.length - 1] !== vid) {
          ids.push(vid);
        }
      }
      if (ids.length >= 2 && ids[0] === ids[ids.length - 1]) ids.pop();
      if (ids.length >= 3 && new Set(ids).size === ids.length) {
        faceIdLists.push(ids);
      }
    }

    if (faceIdLists.length === 0) {
      group.loops = [];
      continue;
    }

    if (faceIdLists.length === 1) {
      group.loops = [faceIdLists[0]];
      group.isSingleUntouched = true;
      continue;
    }

    const splitFaces = splitInternalEdgeTJunctions(faceIdLists, positions, distTol);
    const loops = extractBoundaryLoops(splitFaces, group.plane, positions);
    group.loops = loops; // null triggers safe fallback to sourcePolys
  }

  // Global dummy collinear vertex removal:
  // A vertex is removed from ALL loops referencing it ONLY if it lies strictly collinearly
  // along the exact same line direction in every single incident loop (zero T-junctions!).
  let removedAny = true;
  let pass = 0;
  while (removedAny && pass < 4) {
    removedAny = false;
    pass++;

    const occurrences = new Map<
      number,
      Array<{ loop: number[]; idx: number; dir: THREE.Vector3 }>
    >();

    for (let g = 0; g < groupOrder.length; g++) {
      const loops = groupOrder[g].loops;
      if (!loops) continue;
      for (let li = 0; li < loops.length; li++) {
        const loop = loops[li];
        const n = loop.length;
        if (n < 3) continue;
        for (let i = 0; i < n; i++) {
          const vid = loop[i];
          const prev = positions[loop[(i + n - 1) % n]];
          const curr = positions[vid];
          const next = positions[loop[(i + 1) % n]];
          const dir = new THREE.Vector3().subVectors(next, prev);
          const len = dir.length();
          if (len > 1e-10) dir.divideScalar(len);
          let list = occurrences.get(vid);
          if (!list) {
            list = [];
            occurrences.set(vid, list);
          }
          list.push({ loop, idx: i, dir });
          // Store flag via zero-length sentinel check below
          if (!isCollinearTurn(prev, curr, next, distTol)) {
            dir.set(0, 0, 0);
          }
        }
      }
    }

    const toRemove = new Set<number>();
    occurrences.forEach((refs, vid) => {
      if (refs.length === 0) return;
      // Avoid removing a vertex that appears twice in the same loop (pinch vertex)
      const seenLoops = new Set<number[]>();
      const refDir = refs[0].dir;
      if (refDir.lengthSq() < 0.5) return;

      for (let i = 0; i < refs.length; i++) {
        const r = refs[i];
        if (r.loop.length <= 3) return;
        if (seenLoops.has(r.loop)) return;
        seenLoops.add(r.loop);
        if (r.dir.lengthSq() < 0.5) return;
        if (Math.abs(r.dir.dot(refDir)) < 0.999) return;
      }
      toRemove.add(vid);
    });

    if (toRemove.size > 0) {
      removedAny = true;
      for (let g = 0; g < groupOrder.length; g++) {
        const loops = groupOrder[g].loops;
        if (!loops) continue;
        for (let li = 0; li < loops.length; li++) {
          const loop = loops[li];
          if (loop.length <= 3) continue;
          const filtered = loop.filter((vid) => !toRemove.has(vid));
          if (filtered.length >= 3) {
            loops[li] = filtered;
          }
        }
      }
    }
  }

  // Emit reconstructed clean polygons
  const result: CsgPolygon[] = [];
  for (let g = 0; g < groupOrder.length; g++) {
    const group = groupOrder[g];
    if (!group.loops) {
      for (let i = 0; i < group.sourcePolys.length; i++) {
        result.push(group.sourcePolys[i]);
      }
      continue;
    }
    if (group.loops.length === 0) continue;

    // Fast single-loop path
    if (group.loops.length === 1) {
      const loop = group.loops[0];
      if (loop.length < 3 || new Set(loop).size !== loop.length) continue;
      const verts: CsgVertex[] = loop.map((vid) => {
        const uv = group.uvByVid.get(vid);
        return {
          pos: positions[vid].clone(),
          uv: uv ? [uv[0], uv[1]] : undefined,
        };
      });
      const polyPlane = computePolygonPlane(verts);
      if (!polyPlane) continue;
      if (polyPlane.normal.dot(group.plane.normal) < 0) verts.reverse();
      result.push({
        vertices: verts,
        plane: { normal: group.plane.normal.clone(), w: group.plane.w },
        materialId: group.materialId,
        fromCutter: group.fromCutter,
        originFaceId: group.originFaceId,
      });
      continue;
    }

    // Multiple loops: classify outer CCW islands and inner CW holes
    const { uAxis, vAxis } = buildOrthonormalBasis(group.plane.normal);
    const origin = positions[group.loops[0][0]];
    const loopInfos = group.loops.map((ids) => {
      const pts2D = ids.map((vid) => {
        const dx = positions[vid].x - origin.x;
        const dy = positions[vid].y - origin.y;
        const dz = positions[vid].z - origin.z;
        return new THREE.Vector2(
          dx * uAxis.x + dy * uAxis.y + dz * uAxis.z,
          dx * vAxis.x + dy * vAxis.y + dz * vAxis.z,
        );
      });
      const area = signedArea2D(pts2D);
      return { ids, pts2D, area, absArea: Math.abs(area) };
    });

    const outers = loopInfos.filter((l) => l.area > 0).sort((a, b) => a.absArea - b.absArea);
    const holes = loopInfos.filter((l) => l.area < 0);

    // Assign each hole to the smallest enclosing outer island
    const holesByOuter = new Map<number, number[][]>();
    for (let oi = 0; oi < outers.length; oi++) holesByOuter.set(oi, []);

    for (let hi = 0; hi < holes.length; hi++) {
      const samplePt = holes[hi].pts2D[0];
      let parentIdx = -1;
      for (let oi = 0; oi < outers.length; oi++) {
        if (outers[oi].absArea > holes[hi].absArea && pointInLoop2D(samplePt, outers[oi].pts2D)) {
          parentIdx = oi;
          break;
        }
      }
      if (parentIdx !== -1) {
        holesByOuter.get(parentIdx)!.push(holes[hi].ids);
      }
    }

    for (let oi = 0; oi < outers.length; oi++) {
      const outerIds = outers[oi].ids;
      const islandHoles = holesByOuter.get(oi) ?? [];
      if (islandHoles.length === 0) {
        const verts: CsgVertex[] = outerIds.map((vid) => {
          const uv = group.uvByVid.get(vid);
          return {
            pos: positions[vid].clone(),
            uv: uv ? [uv[0], uv[1]] : undefined,
          };
        });
        const polyPlane = computePolygonPlane(verts);
        if (!polyPlane) continue;
        result.push({
          vertices: verts,
          plane: { normal: group.plane.normal.clone(), w: group.plane.w },
          materialId: group.materialId,
          fromCutter: group.fromCutter,
          originFaceId: group.originFaceId,
        });
      } else {
        const cleanIslandPolys = triangulateAndMergeHoledIsland(
          outerIds,
          islandHoles,
          group.plane,
          positions,
          group.uvByVid,
          group.materialId,
          group.fromCutter,
          group.originFaceId,
        );
        for (let k = 0; k < cleanIslandPolys.length; k++) {
          result.push(cleanIslandPolys[k]);
        }
      }
    }
  }

  return result;
}

/**
 * Computes exact solid CSG DIFFERENCE (A - B) using iterative BSP half-space clipping.
 * Preserves outward normals on A, emits inverted interior cut faces from B, avoids
 * double coplanar faces on flush cuts, and merges coplanar fragments per original face.
 */
export function csgDifferencePolygons(
  polysA: CsgPolygon[],
  polysB: CsgPolygon[],
  epsilon = DEFAULT_EPSILON,
): CsgPolygon[] {
  if (polysA.length === 0) return [];
  if (polysB.length === 0) return polysA.map(clonePolygon);

  const eps = Math.max(1e-6, Math.min(1e-3, epsilon));
  const boxA = computePolygonsBounds(polysA).expandByScalar(eps * 2);
  const boxB = computePolygonsBounds(polysB).expandByScalar(eps * 2);

  if (!boxA.intersectsBox(boxB)) {
    return polysA.map(clonePolygon);
  }

  const polysAInv = polysA.map(flipPolygon);
  const aInvBsp = new CsgBspNode(polysAInv, eps);
  const bBsp = new CsgBspNode(polysB, eps);

  // Partition A into faces guaranteed outside B (kept untouched) and candidate faces overlapping boxB
  const keptAOutside: CsgPolygon[] = [];
  const candidateAInv: CsgPolygon[] = [];
  const tmpBox = new THREE.Box3();

  for (let i = 0; i < polysA.length; i++) {
    if (computePolygonBounds(polysA[i], tmpBox).intersectsBox(boxB)) {
      candidateAInv.push(polysAInv[i]);
    } else {
      keptAOutside.push(clonePolygon(polysA[i]));
    }
  }

  // Only faces of B overlapping boxA can lie inside A
  const candidateB: CsgPolygon[] = [];
  for (let i = 0; i < polysB.length; i++) {
    if (computePolygonBounds(polysB[i], tmpBox).intersectsBox(boxA)) {
      candidateB.push(polysB[i]);
    }
  }

  const clippedAInv = candidateAInv.length > 0 ? bBsp.clipPolygons(candidateAInv) : [];
  const keptA = [...keptAOutside, ...clippedAInv.map(flipPolygon)];

  let keptB: CsgPolygon[] = [];
  if (candidateB.length > 0) {
    const bInsideA = aInvBsp.clipPolygons(candidateB);
    if (bInsideA.length > 0) {
      // Remove coplanar faces of B facing opposite to A's original exterior
      const bNoCoplanarDup = aInvBsp.clipPolygons(bInsideA.map(flipPolygon)).map(flipPolygon);
      keptB = bNoCoplanarDup.map(flipPolygon);
    }
  }

  return mergeCoplanarOriginFragments([...keptA, ...keptB], eps);
}

/**
 * Computes exact solid CSG UNION (A ∪ B) using iterative BSP half-space clipping.
 * Removes all internal faces between A and B, resolves overlapping coplanar faces
 * without duplicates, preserves original non-intersecting faces intact, and keeps
 * n-gons strictly minimal along the actual seam.
 */
export function csgUnionPolygons(
  polysA: CsgPolygon[],
  polysB: CsgPolygon[],
  epsilon = DEFAULT_EPSILON,
): CsgPolygon[] {
  if (polysA.length === 0) return polysB.map(clonePolygon);
  if (polysB.length === 0) return polysA.map(clonePolygon);

  const eps = Math.max(1e-6, Math.min(1e-3, epsilon));
  const boxA = computePolygonsBounds(polysA).expandByScalar(eps * 2);
  const boxB = computePolygonsBounds(polysB).expandByScalar(eps * 2);

  if (!boxA.intersectsBox(boxB)) {
    return [...polysA.map(clonePolygon), ...polysB.map(clonePolygon)];
  }

  const aBsp = new CsgBspNode(polysA, eps);
  const bBsp = new CsgBspNode(polysB, eps);

  const keptAOutside: CsgPolygon[] = [];
  const candidateA: CsgPolygon[] = [];
  const tmpBox = new THREE.Box3();

  for (let i = 0; i < polysA.length; i++) {
    if (computePolygonBounds(polysA[i], tmpBox).intersectsBox(boxB)) {
      candidateA.push(polysA[i]);
    } else {
      keptAOutside.push(clonePolygon(polysA[i]));
    }
  }

  const keptBOutside: CsgPolygon[] = [];
  const candidateB: CsgPolygon[] = [];
  for (let i = 0; i < polysB.length; i++) {
    if (computePolygonBounds(polysB[i], tmpBox).intersectsBox(boxA)) {
      candidateB.push(polysB[i]);
    } else {
      keptBOutside.push(clonePolygon(polysB[i]));
    }
  }

  const clippedA = candidateA.length > 0 ? bBsp.clipPolygons(candidateA) : [];
  let clippedB: CsgPolygon[] = [];
  if (candidateB.length > 0) {
    const bOutsideA = aBsp.clipPolygons(candidateB);
    if (bOutsideA.length > 0) {
      // Remove coplanar faces of B that share the same outward orientation as A
      clippedB = aBsp.clipPolygons(bOutsideA.map(flipPolygon)).map(flipPolygon);
    }
  }

  return mergeCoplanarOriginFragments(
    [...keptAOutside, ...clippedA, ...keptBOutside, ...clippedB],
    eps,
  );
}

/**
 * Safely welds vertices that are very close to each other without deforming the mesh.
 * Uses a 27-neighbor spatial grid with a strict drift guard so chains of vertices
 * cannot drift beyond the effective tolerance.
 */
export function weldCloseVerticesSafe(
  mesh: EditableMesh,
  maxDistance: number,
): { mergedCount: number; mesh: EditableMesh } {
  const verts = mesh.vertices;
  if (verts.length < 2 || maxDistance <= 0) {
    return { mergedCount: 0, mesh };
  }

  const box = new THREE.Box3();
  for (const v of verts) {
    box.expandByPoint(new THREE.Vector3(v.position[0], v.position[1], v.position[2]));
  }
  const diag = box.getSize(new THREE.Vector3()).length();
  const effectiveDist = Math.min(maxDistance, Math.max(1e-5, diag * 0.003));
  const distSq = effectiveDist * effectiveDist;
  const invCell = 1 / effectiveDist;

  const count = verts.length;
  const parent = new Int32Array(count);
  const sumX = new Float64Array(count);
  const sumY = new Float64Array(count);
  const sumZ = new Float64Array(count);
  const clusterSize = new Int32Array(count);

  for (let i = 0; i < count; i++) {
    parent[i] = i;
    sumX[i] = verts[i].position[0];
    sumY[i] = verts[i].position[1];
    sumZ[i] = verts[i].position[2];
    clusterSize[i] = 1;
  }

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let cur = x;
    while (parent[cur] !== r) {
      const nxt = parent[cur];
      parent[cur] = r;
      cur = nxt;
    }
    return r;
  };

  const grid = new Map<string, number[]>();
  const cellKey = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`;

  for (let i = 0; i < count; i++) {
    const px = verts[i].position[0];
    const py = verts[i].position[1];
    const pz = verts[i].position[2];
    const cx = Math.floor(px * invCell);
    const cy = Math.floor(py * invCell);
    const cz = Math.floor(pz * invCell);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(cellKey(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const j = bucket[b];
            const rI = find(i);
            const rJ = find(j);
            if (rI === rJ) continue;

            const ddx = px - verts[j].position[0];
            const ddy = py - verts[j].position[1];
            const ddz = pz - verts[j].position[2];
            if (ddx * ddx + ddy * ddy + ddz * ddz > distSq) continue;

            // Drift guard: keep merged centroid within effectiveDist of both cluster centroids
            const nSize = clusterSize[rI] + clusterSize[rJ];
            const mx = (sumX[rI] + sumX[rJ]) / nSize;
            const my = (sumY[rI] + sumY[rJ]) / nSize;
            const mz = (sumZ[rI] + sumZ[rJ]) / nSize;

            const cIx = sumX[rI] / clusterSize[rI];
            const cIy = sumY[rI] / clusterSize[rI];
            const cIz = sumZ[rI] / clusterSize[rI];
            const cJx = sumX[rJ] / clusterSize[rJ];
            const cJy = sumY[rJ] / clusterSize[rJ];
            const cJz = sumZ[rJ] / clusterSize[rJ];

            const shiftISq = (mx - cIx) ** 2 + (my - cIy) ** 2 + (mz - cIz) ** 2;
            const shiftJSq = (mx - cJx) ** 2 + (my - cJy) ** 2 + (mz - cJz) ** 2;
            if (shiftISq > distSq || shiftJSq > distSq) continue;

            parent[rJ] = rI;
            sumX[rI] += sumX[rJ];
            sumY[rI] += sumY[rJ];
            sumZ[rI] += sumZ[rJ];
            clusterSize[rI] = nSize;
          }
        }
      }
    }

    const key = cellKey(cx, cy, cz);
    const list = grid.get(key);
    if (list) list.push(i);
    else grid.set(key, [i]);
  }

  let mergedCount = 0;
  for (let i = 0; i < count; i++) {
    if (find(i) !== i) mergedCount++;
  }
  if (mergedCount === 0) {
    return { mergedCount: 0, mesh };
  }

  const outMesh = new EditableMesh();
  const rootToNewId = new Map<number, string>();
  const oldIdToNewId = new Map<string, string>();

  for (let i = 0; i < count; i++) {
    const r = find(i);
    let newId = rootToNewId.get(r);
    if (!newId) {
      const n = clusterSize[r];
      const added = outMesh.addVertex(sumX[r] / n, sumY[r] / n, sumZ[r] / n);
      const srcUv = verts[r].uv;
      if (srcUv) added.uv = [srcUv[0], srcUv[1]];
      newId = added.id;
      rootToNewId.set(r, newId);
    }
    oldIdToNewId.set(verts[i].id, newId);
  }

  for (const face of mesh.faces) {
    const rawIds = face.vertexIds;
    const rawUvs = face.uvs && face.uvs.length === rawIds.length ? face.uvs : null;
    const newIds: string[] = [];
    const newUvs: Vec2[] = [];
    let hasAllUvs = Boolean(rawUvs);

    for (let i = 0; i < rawIds.length; i++) {
      const mapped = oldIdToNewId.get(rawIds[i]);
      if (!mapped) continue;
      if (newIds.length > 0 && newIds[newIds.length - 1] === mapped) continue;
      newIds.push(mapped);
      if (rawUvs) newUvs.push([rawUvs[i][0], rawUvs[i][1]]);
      else hasAllUvs = false;
    }

    if (newIds.length >= 2 && newIds[0] === newIds[newIds.length - 1]) {
      newIds.pop();
      if (hasAllUvs) newUvs.pop();
    }

    if (newIds.length < 3) continue;
    if (new Set(newIds).size !== newIds.length) continue;

    const addedFace = outMesh.addFace(newIds, face.materialId);
    if (addedFace && hasAllUvs && newUvs.length === newIds.length) {
      addedFace.uvs = newUvs;
    }
  }

  outMesh.clearCustomNormals();
  outMesh.rebuildIndices();
  return { mergedCount, mesh: outMesh };
}

export function csgPolygonsToEditableMesh(
  polygons: CsgPolygon[],
  options: {
    materialHandling: 'index_based' | 'transfer';
    weldEpsilon?: number;
  },
): EditableMesh {
  const weldEps = options.weldEpsilon ?? 1e-5;
  const invWeld = 1 / weldEps;
  const resultMesh = new EditableMesh();
  const vertexHash = new Map<string, string>();

  const getOrAddVertex = (v: CsgVertex): string => {
    const qx = Math.round(v.pos.x * invWeld);
    const qy = Math.round(v.pos.y * invWeld);
    const qz = Math.round(v.pos.z * invWeld);
    const key = `${qx},${qy},${qz}`;
    const existingId = vertexHash.get(key);
    if (existingId) {
      return existingId;
    }
    const created = resultMesh.addVertex(v.pos.x, v.pos.y, v.pos.z);
    if (v.uv) {
      created.uv = [v.uv[0], v.uv[1]];
    }
    vertexHash.set(key, created.id);
    return created.id;
  };

  for (const poly of polygons) {
    if (poly.vertices.length < 3) continue;
    const plane = computePolygonPlane(poly.vertices);
    if (!plane) continue;

    const faceVertIds: string[] = [];
    const faceUvs: Vec2[] = [];
    let hasAllUvs = true;

    for (const v of poly.vertices) {
      const vid = getOrAddVertex(v);
      if (faceVertIds.length > 0 && faceVertIds[faceVertIds.length - 1] === vid) {
        continue;
      }
      faceVertIds.push(vid);
      if (v.uv) {
        faceUvs.push([v.uv[0], v.uv[1]]);
      } else {
        hasAllUvs = false;
      }
    }

    if (
      faceVertIds.length >= 2 &&
      faceVertIds[0] === faceVertIds[faceVertIds.length - 1]
    ) {
      faceVertIds.pop();
      if (hasAllUvs) faceUvs.pop();
    }

    // Skip polygons whose welded indices collapsed to duplicates
    const uniqueSet = new Set(faceVertIds);
    if (faceVertIds.length < 3 || uniqueSet.size !== faceVertIds.length) {
      continue;
    }

    const matId =
      poly.fromCutter && options.materialHandling === 'transfer'
        ? (poly.materialId || 'cutter_mat')
        : poly.materialId;

    const addedFace = resultMesh.addFace(faceVertIds, matId);
    if (addedFace && hasAllUvs && faceUvs.length === faceVertIds.length) {
      addedFace.uvs = faceUvs;
    }
  }

  resultMesh.clearCustomNormals();
  resultMesh.rebuildIndices();
  return resultMesh;
}

export function transformMeshToLocalSpace(
  meshB: EditableMesh,
  ownerTransform: { position: Vec3; rotation: Vec3; scale: Vec3 },
  cutterTransform: { position: Vec3; rotation: Vec3; scale: Vec3 },
): { negativeScale: boolean } {
  const posA = new THREE.Vector3(...ownerTransform.position);
  const rotA = new THREE.Euler(...ownerTransform.rotation, 'XYZ');
  const sclA = new THREE.Vector3(...ownerTransform.scale);
  const matA = new THREE.Matrix4().compose(
    posA,
    new THREE.Quaternion().setFromEuler(rotA),
    sclA,
  );
  const invMatA = matA.clone().invert();

  const posB = new THREE.Vector3(...cutterTransform.position);
  const rotB = new THREE.Euler(...cutterTransform.rotation, 'XYZ');
  const sclB = new THREE.Vector3(...cutterTransform.scale);
  const matB = new THREE.Matrix4().compose(
    posB,
    new THREE.Quaternion().setFromEuler(rotB),
    sclB,
  );

  const combinedMat = invMatA.multiply(matB);
  const negativeScale = combinedMat.determinant() < 0;

  const vec = new THREE.Vector3();
  for (const v of meshB.vertices) {
    vec.set(v.position[0], v.position[1], v.position[2]).applyMatrix4(combinedMat);
    v.position = [vec.x, vec.y, vec.z];
  }
  meshB.clearCustomNormals();
  meshB.rebuildIndices();
  return { negativeScale };
}
