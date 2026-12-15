/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SerializedEditableMesh } from '../mesh/EditableMesh.ts';
import type { ObjectShadingMode, ObjectTransform } from '../project/types.ts';
import {
  CODE_DEFAULT_TIMEOUT_MS,
  CODE_MAX_FACES,
  CODE_MAX_PARTS,
  CODE_MAX_VERTICES,
  checkCodeEditorSecurity,
  computeCodeStats,
  type CodeEditorLanguage,
  type CodeEvaluationResult,
  type CodeGeneratedPart,
} from './codeGeometryTypes.ts';
import { parseCodeJsonSpec } from './codeJsonParser.ts';

const DEG_TO_RAD = Math.PI / 180;

const CODE_SANDBOX_PREAMBLE = `
'use strict';
const __MAX_VERTS = ${CODE_MAX_VERTICES};
const __MAX_FACES = ${CODE_MAX_FACES};
const __MAX_PARTS = ${CODE_MAX_PARTS};
const __DEG2RAD = Math.PI / 180;

function __toNum(v, fb) {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fb;
}
function __toInt(v, fb) {
  return Math.round(__toNum(v, fb));
}
function __toBool(v, fb) {
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === 1) return true;
  if (v === 'false' || v === 0) return false;
  return Boolean(fb);
}
function __toVec3(v, fb) {
  const d = Array.isArray(fb) ? fb : [0, 0, 0];
  if (Array.isArray(v)) {
    return [__toNum(v[0], d[0]), __toNum(v[1], d[1]), __toNum(v[2], d[2])];
  }
  if (typeof v === 'number' && Number.isFinite(v)) return [v, v, v];
  return [d[0], d[1], d[2]];
}
function __seededRandom(seed) {
  let a = (Math.round(__toNum(seed, 1)) | 0) >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function __hash3(x, y, z) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}
function __lerp(a, b, t) {
  return a + (b - a) * t;
}
function __valueNoise3D(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const n000 = __hash3(ix, iy, iz), n100 = __hash3(ix + 1, iy, iz);
  const n010 = __hash3(ix, iy + 1, iz), n110 = __hash3(ix + 1, iy + 1, iz);
  const n001 = __hash3(ix, iy, iz + 1), n101 = __hash3(ix + 1, iy, iz + 1);
  const n011 = __hash3(ix, iy + 1, iz + 1), n111 = __hash3(ix + 1, iy + 1, iz + 1);
  const nx00 = __lerp(n000, n100, ux);
  const nx10 = __lerp(n010, n110, ux);
  const nx01 = __lerp(n001, n101, ux);
  const nx11 = __lerp(n011, n111, ux);
  const nxy0 = __lerp(nx00, nx10, uy);
  const nxy1 = __lerp(nx01, nx11, uy);
  return __lerp(nxy0, nxy1, uz) * 2 - 1;
}

function __wrapVertex(id, x, y, z, uv) {
  const pos = [__toNum(x, 0), __toNum(y, 0), __toNum(z, 0)];
  const v = { id: String(id), position: pos };
  if (Array.isArray(uv) && uv.length >= 2) {
    v.uv = [__toNum(uv[0], 0), __toNum(uv[1], 0)];
  }
  Object.defineProperties(v, {
    x: { get: () => pos[0], set: (val) => { pos[0] = __toNum(val, pos[0]); }, enumerable: true },
    y: { get: () => pos[1], set: (val) => { pos[1] = __toNum(val, pos[1]); }, enumerable: true },
    z: { get: () => pos[2], set: (val) => { pos[2] = __toNum(val, pos[2]); }, enumerable: true },
  });
  return v;
}

let __vidSeq = 1;
let __fidSeq = 1;
function __nextVId() { return 'cv_' + (__vidSeq++); }
function __nextFId() { return 'cf_' + (__fidSeq++); }

function __createEmptyMesh() {
  return { vertices: [], edges: [], faces: [] };
}

function __addVertex(mesh, x, y, z, uv) {
  if (mesh.vertices.length >= __MAX_VERTS) {
    throw new Error('Límite de seguridad excedido: máximo ' + __MAX_VERTS + ' vértices.');
  }
  const v = __wrapVertex(__nextVId(), x, y, z, uv);
  mesh.vertices.push(v);
  return v;
}

function __addFace(mesh, vertexIds, materialId) {
  if (mesh.faces.length >= __MAX_FACES) {
    throw new Error('Límite de seguridad excedido: máximo ' + __MAX_FACES + ' caras.');
  }
  if (!Array.isArray(vertexIds) || vertexIds.length < 3) return null;
  const f = { id: __nextFId(), vertexIds: vertexIds.map(String) };
  if (typeof materialId === 'string' && materialId) f.materialId = materialId;
  mesh.faces.push(f);
  return f;
}

function __cloneMesh(src) {
  if (!src || !Array.isArray(src.vertices) || !Array.isArray(src.faces)) {
    return __createEmptyMesh();
  }
  const out = __createEmptyMesh();
  const idMap = new Map();
  for (let i = 0; i < src.vertices.length; i++) {
    const sv = src.vertices[i];
    if (!sv) continue;
    const p = Array.isArray(sv.position) ? sv.position : [sv.x ?? 0, sv.y ?? 0, sv.z ?? 0];
    const nv = __addVertex(out, p[0], p[1], p[2], sv.uv);
    idMap.set(String(sv.id || i), nv.id);
  }
  for (let i = 0; i < src.faces.length; i++) {
    const sf = src.faces[i];
    if (!sf || !Array.isArray(sf.vertexIds)) continue;
    const mapped = [];
    for (let j = 0; j < sf.vertexIds.length; j++) {
      const m = idMap.get(String(sf.vertexIds[j]));
      if (m) mapped.push(m);
    }
    if (mapped.length >= 3) {
      __addFace(out, mapped, sf.materialId);
    }
  }
  return out;
}

function __createPlane(size = 2) {
  const s = Math.max(0.01, Math.abs(__toNum(size, 2)));
  const h = s / 2;
  const mesh = __createEmptyMesh();
  const v0 = __addVertex(mesh, -h, -h, 0, [0, 0]).id;
  const v1 = __addVertex(mesh, h, -h, 0, [1, 0]).id;
  const v2 = __addVertex(mesh, h, h, 0, [1, 1]).id;
  const v3 = __addVertex(mesh, -h, h, 0, [0, 1]).id;
  __addFace(mesh, [v0, v1, v2, v3]);
  return mesh;
}

function __createCircle(radius = 1, segments = 24, filled = true) {
  const r = Math.max(0.01, Math.abs(__toNum(radius, 1)));
  const seg = Math.max(3, Math.min(64, __toInt(segments, 24)));
  const mesh = __createEmptyMesh();
  const ring = [];
  for (let i = 0; i < seg; i++) {
    const t = (i / seg) * Math.PI * 2;
    ring.push(__addVertex(mesh, Math.cos(t) * r, Math.sin(t) * r, 0).id);
  }
  if (filled) {
    __addFace(mesh, ring);
  }
  return mesh;
}

function __createBox(width = 2, depth = 2, height = 2, segX = 1, segY = 1, segZ = 1) {
  const sx = Math.max(0.01, Math.abs(__toNum(width, 2)));
  const sy = Math.max(0.01, Math.abs(__toNum(depth, 2)));
  const sz = Math.max(0.01, Math.abs(__toNum(height, 2)));
  const nx = Math.max(2, Math.min(24, Math.round(__toNum(segX, 1)) + 1));
  const ny = Math.max(2, Math.min(24, Math.round(__toNum(segY, 1)) + 1));
  const nz = Math.max(2, Math.min(24, Math.round(__toNum(segZ, 1)) + 1));
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const mesh = __createEmptyMesh();
  const vmap = new Map();
  function getV(ix, iy, iz) {
    const k = ix + ':' + iy + ':' + iz;
    if (vmap.has(k)) return vmap.get(k);
    const id = __addVertex(
      mesh,
      -hx + (ix / (nx - 1)) * sx,
      -hy + (iy / (ny - 1)) * sy,
      -hz + (iz / (nz - 1)) * sz
    ).id;
    vmap.set(k, id);
    return id;
  }
  for (let ix = 0; ix < nx - 1; ix++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      __addFace(mesh, [getV(ix, iy, nz - 1), getV(ix + 1, iy, nz - 1), getV(ix + 1, iy + 1, nz - 1), getV(ix, iy + 1, nz - 1)]);
      __addFace(mesh, [getV(ix + 1, iy, 0), getV(ix, iy, 0), getV(ix, iy + 1, 0), getV(ix + 1, iy + 1, 0)]);
    }
  }
  for (let ix = 0; ix < nx - 1; ix++) {
    for (let iz = 0; iz < nz - 1; iz++) {
      __addFace(mesh, [getV(ix, 0, iz), getV(ix + 1, 0, iz), getV(ix + 1, 0, iz + 1), getV(ix, 0, iz + 1)]);
      __addFace(mesh, [getV(ix + 1, ny - 1, iz), getV(ix, ny - 1, iz), getV(ix, ny - 1, iz + 1), getV(ix + 1, ny - 1, iz + 1)]);
    }
  }
  for (let iy = 0; iy < ny - 1; iy++) {
    for (let iz = 0; iz < nz - 1; iz++) {
      __addFace(mesh, [getV(nx - 1, iy, iz), getV(nx - 1, iy + 1, iz), getV(nx - 1, iy + 1, iz + 1), getV(nx - 1, iy, iz + 1)]);
      __addFace(mesh, [getV(0, iy + 1, iz), getV(0, iy, iz), getV(0, iy, iz + 1), getV(0, iy + 1, iz + 1)]);
    }
  }
  return mesh;
}

function __createGrid(sizeX = 4, sizeY = 4, vertsX = 8, vertsY = 8) {
  const sx = Math.max(0.05, Math.abs(__toNum(sizeX, 4)));
  const sy = Math.max(0.05, Math.abs(__toNum(sizeY, 4)));
  const nx = Math.max(2, Math.min(64, __toInt(vertsX, 8)));
  const ny = Math.max(2, Math.min(64, __toInt(vertsY, 8)));
  const hx = sx / 2, hy = sy / 2;
  const mesh = __createEmptyMesh();
  const grid = [];
  for (let iy = 0; iy < ny; iy++) {
    const row = [];
    const y = -hy + (iy / (ny - 1)) * sy;
    for (let ix = 0; ix < nx; ix++) {
      const x = -hx + (ix / (nx - 1)) * sx;
      row.push(__addVertex(mesh, x, y, 0, [ix / (nx - 1), iy / (ny - 1)]).id);
    }
    grid.push(row);
  }
  for (let iy = 0; iy < ny - 1; iy++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      __addFace(mesh, [grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]]);
    }
  }
  return mesh;
}

function __createCylinder(radius = 1, height = 2, segments = 16, fillCaps = true) {
  const r = Math.max(0.01, Math.abs(__toNum(radius, 1)));
  const h = Math.max(0.01, Math.abs(__toNum(height, 2)));
  const seg = Math.max(3, Math.min(64, __toInt(segments, 16)));
  const half = h / 2;
  const mesh = __createEmptyMesh();
  const top = [], bot = [];
  for (let s = 0; s < seg; s++) {
    const t = (s / seg) * Math.PI * 2;
    const x = Math.cos(t) * r, y = Math.sin(t) * r;
    top.push(__addVertex(mesh, x, y, half).id);
    bot.push(__addVertex(mesh, x, y, -half).id);
  }
  for (let s = 0; s < seg; s++) {
    const ns = (s + 1) % seg;
    __addFace(mesh, [top[s], bot[s], bot[ns], top[ns]]);
  }
  if (fillCaps) {
    __addFace(mesh, top);
    __addFace(mesh, [...bot].reverse());
  }
  return mesh;
}

function __createCone(radius = 1, height = 2, segments = 16) {
  const r = Math.max(0.01, Math.abs(__toNum(radius, 1)));
  const h = Math.max(0.01, Math.abs(__toNum(height, 2)));
  const seg = Math.max(3, Math.min(64, __toInt(segments, 16)));
  const half = h / 2;
  const mesh = __createEmptyMesh();
  const apex = __addVertex(mesh, 0, 0, half).id;
  const bot = [];
  for (let s = 0; s < seg; s++) {
    const t = (s / seg) * Math.PI * 2;
    bot.push(__addVertex(mesh, Math.cos(t) * r, Math.sin(t) * r, -half).id);
  }
  for (let s = 0; s < seg; s++) {
    const ns = (s + 1) % seg;
    __addFace(mesh, [apex, bot[s], bot[ns]]);
  }
  __addFace(mesh, [...bot].reverse());
  return mesh;
}

function __createPyramid(baseSize = 2, height = 2) {
  const b = Math.max(0.01, Math.abs(__toNum(baseSize, 2))) / 2;
  const half = Math.max(0.01, Math.abs(__toNum(height, 2))) / 2;
  const mesh = __createEmptyMesh();
  const apex = __addVertex(mesh, 0, 0, half).id;
  const v0 = __addVertex(mesh, -b, -b, -half).id;
  const v1 = __addVertex(mesh, b, -b, -half).id;
  const v2 = __addVertex(mesh, b, b, -half).id;
  const v3 = __addVertex(mesh, -b, b, -half).id;
  __addFace(mesh, [apex, v0, v1]);
  __addFace(mesh, [apex, v1, v2]);
  __addFace(mesh, [apex, v2, v3]);
  __addFace(mesh, [apex, v3, v0]);
  __addFace(mesh, [v3, v2, v1, v0]);
  return mesh;
}

function __createTorus(majorRadius = 1, minorRadius = 0.35, majorSegments = 24, minorSegments = 12) {
  const R = Math.max(0.05, Math.abs(__toNum(majorRadius, 1)));
  const r = Math.max(0.01, Math.abs(__toNum(minorRadius, 0.35)));
  const maj = Math.max(6, Math.min(64, __toInt(majorSegments, 24)));
  const min = Math.max(4, Math.min(32, __toInt(minorSegments, 12)));
  const mesh = __createEmptyMesh();
  const rings = [];
  for (let i = 0; i < maj; i++) {
    const u = (i / maj) * Math.PI * 2;
    const cu = Math.cos(u), su = Math.sin(u);
    const ring = [];
    for (let j = 0; j < min; j++) {
      const v = (j / min) * Math.PI * 2;
      const cv = Math.cos(v), sv = Math.sin(v);
      const x = (R + r * cv) * cu;
      const y = (R + r * cv) * su;
      const z = r * sv;
      ring.push(__addVertex(mesh, x, y, z).id);
    }
    rings.push(ring);
  }
  for (let i = 0; i < maj; i++) {
    const ni = (i + 1) % maj;
    for (let j = 0; j < min; j++) {
      const nj = (j + 1) % min;
      __addFace(mesh, [rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]]);
    }
  }
  return mesh;
}

function __createUVSphere(radius = 1, segments = 16, rings = 12) {
  const r = Math.max(0.01, Math.abs(__toNum(radius, 1)));
  const seg = Math.max(3, Math.min(64, __toInt(segments, 16)));
  const rng = Math.max(3, Math.min(48, __toInt(rings, 12)));
  const mesh = __createEmptyMesh();
  const topV = __addVertex(mesh, 0, 0, r).id;
  const ringGrid = [];
  for (let ir = 1; ir < rng; ir++) {
    const phi = (ir / rng) * Math.PI;
    const sinP = Math.sin(phi), cosP = Math.cos(phi);
    const row = [];
    for (let s = 0; s < seg; s++) {
      const th = (s / seg) * Math.PI * 2;
      row.push(__addVertex(mesh, r * sinP * Math.cos(th), r * sinP * Math.sin(th), r * cosP).id);
    }
    ringGrid.push(row);
  }
  const botV = __addVertex(mesh, 0, 0, -r).id;
  for (let s = 0; s < seg; s++) {
    const ns = (s + 1) % seg;
    __addFace(mesh, [topV, ringGrid[0][s], ringGrid[0][ns]]);
  }
  for (let ir = 0; ir < ringGrid.length - 1; ir++) {
    for (let s = 0; s < seg; s++) {
      const ns = (s + 1) % seg;
      __addFace(mesh, [ringGrid[ir][s], ringGrid[ir + 1][s], ringGrid[ir + 1][ns], ringGrid[ir][ns]]);
    }
  }
  const lastRing = ringGrid[ringGrid.length - 1];
  for (let s = 0; s < seg; s++) {
    const ns = (s + 1) % seg;
    __addFace(mesh, [lastRing[s], botV, lastRing[ns]]);
  }
  return mesh;
}

function __translate(mesh, dx = 0, dy = 0, dz = 0) {
  const ox = __toNum(dx, 0), oy = __toNum(dy, 0), oz = __toNum(dz, 0);
  if (mesh && Array.isArray(mesh.vertices)) {
    for (const v of mesh.vertices) {
      v.position[0] += ox;
      v.position[1] += oy;
      v.position[2] += oz;
    }
  }
  return mesh;
}

function __scale(mesh, sx = 1, sy = sx, sz = sx) {
  const xk = __toNum(sx, 1), yk = __toNum(sy, xk), zk = __toNum(sz, xk);
  if (mesh && Array.isArray(mesh.vertices)) {
    for (const v of mesh.vertices) {
      v.position[0] *= xk;
      v.position[1] *= yk;
      v.position[2] *= zk;
    }
  }
  return mesh;
}

function __rotate(mesh, rxDeg = 0, ryDeg = 0, rzDeg = 0) {
  const rx = __toNum(rxDeg, 0) * __DEG2RAD;
  const ry = __toNum(ryDeg, 0) * __DEG2RAD;
  const rz = __toNum(rzDeg, 0) * __DEG2RAD;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  if (mesh && Array.isArray(mesh.vertices)) {
    for (const v of mesh.vertices) {
      let x = v.position[0], y = v.position[1], z = v.position[2];
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      y = y1; z = z1;
      const x2 = x * cy + z * sy, z2 = -x * sy + z * cy;
      x = x2; z = z2;
      const x3 = x * cz - y * sz, y3 = x * sz + y * cz;
      v.position[0] = x3;
      v.position[1] = y3;
      v.position[2] = z;
    }
  }
  return mesh;
}

function __mergeMeshes(list) {
  const combined = __createEmptyMesh();
  if (!Array.isArray(list)) return combined;
  for (const m of list) {
    if (!m || !Array.isArray(m.vertices) || !Array.isArray(m.faces)) continue;
    const idMap = new Map();
    for (const sv of m.vertices) {
      const p = Array.isArray(sv.position) ? sv.position : [sv.x ?? 0, sv.y ?? 0, sv.z ?? 0];
      const nv = __addVertex(combined, p[0], p[1], p[2], sv.uv);
      idMap.set(sv.id, nv.id);
    }
    for (const sf of m.faces) {
      const mapped = [];
      for (const vid of sf.vertexIds) {
        const mv = idMap.get(vid);
        if (mv) mapped.push(mv);
      }
      if (mapped.length >= 3) __addFace(combined, mapped, sf.materialId);
    }
  }
  return combined;
}

function __getBounds(mesh) {
  if (!mesh || !Array.isArray(mesh.vertices) || mesh.vertices.length === 0) {
    return { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0], center: [0, 0, 0] };
  }
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of mesh.vertices) {
    const p = v.position;
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [maxX - minX, maxY - minY, maxZ - minZ],
    center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
  };
}

const __loopa = Object.freeze({
  mesh: Object.freeze({
    createEmpty: __createEmptyMesh,
    clone: __cloneMesh,
    createPlane: __createPlane,
    createCircle: __createCircle,
    createBox: __createBox,
    createCube: (size = 2) => __createBox(size, size, size),
    createGrid: __createGrid,
    createCylinder: __createCylinder,
    createCone: __createCone,
    createPyramid: __createPyramid,
    createTorus: __createTorus,
    createUVSphere: __createUVSphere,
    addVertex: __addVertex,
    addFace: __addFace,
    translate: __translate,
    rotate: __rotate,
    scale: __scale,
    merge: __mergeMeshes,
    getBounds: __getBounds,
  }),
  vec3: Object.freeze({
    create: (x = 0, y = 0, z = 0) => [__toNum(x, 0), __toNum(y, 0), __toNum(z, 0)],
    add: (a, b) => [__toNum(a?.[0], 0) + __toNum(b?.[0], 0), __toNum(a?.[1], 0) + __toNum(b?.[1], 0), __toNum(a?.[2], 0) + __toNum(b?.[2], 0)],
    sub: (a, b) => [__toNum(a?.[0], 0) - __toNum(b?.[0], 0), __toNum(a?.[1], 0) - __toNum(b?.[1], 0), __toNum(a?.[2], 0) - __toNum(b?.[2], 0)],
    scale: (a, s) => { const k = __toNum(s, 1); return [__toNum(a?.[0], 0) * k, __toNum(a?.[1], 0) * k, __toNum(a?.[2], 0) * k]; },
    dot: (a, b) => __toNum(a?.[0], 0) * __toNum(b?.[0], 0) + __toNum(a?.[1], 0) * __toNum(b?.[1], 0) + __toNum(a?.[2], 0) * __toNum(b?.[2], 0),
    cross: (a, b) => {
      const ax = __toNum(a?.[0], 0), ay = __toNum(a?.[1], 0), az = __toNum(a?.[2], 0);
      const bx = __toNum(b?.[0], 0), by = __toNum(b?.[1], 0), bz = __toNum(b?.[2], 0);
      return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    },
    length: (a) => Math.hypot(__toNum(a?.[0], 0), __toNum(a?.[1], 0), __toNum(a?.[2], 0)),
    normalize: (a) => {
      const ax = __toNum(a?.[0], 0), ay = __toNum(a?.[1], 0), az = __toNum(a?.[2], 0);
      const len = Math.hypot(ax, ay, az);
      return len > 1e-8 ? [ax / len, ay / len, az / len] : [0, 0, 1];
    },
    lerp: (a, b, t) => {
      const kt = __toNum(t, 0);
      return [
        __lerp(__toNum(a?.[0], 0), __toNum(b?.[0], 0), kt),
        __lerp(__toNum(a?.[1], 0), __toNum(b?.[1], 0), kt),
        __lerp(__toNum(a?.[2], 0), __toNum(b?.[2], 0), kt),
      ];
    },
    distance: (a, b) => Math.hypot(
      __toNum(a?.[0], 0) - __toNum(b?.[0], 0),
      __toNum(a?.[1], 0) - __toNum(b?.[1], 0),
      __toNum(a?.[2], 0) - __toNum(b?.[2], 0)
    ),
  }),
  math: Object.freeze({
    clamp: (v, min, max) => Math.min(__toNum(max, 1), Math.max(__toNum(min, 0), __toNum(v, 0))),
    lerp: (a, b, t) => __lerp(__toNum(a, 0), __toNum(b, 0), __toNum(t, 0)),
    degToRad: (d) => __toNum(d, 0) * __DEG2RAD,
    radToDeg: (r) => __toNum(r, 0) / __DEG2RAD,
    toNumber: __toNum,
    toInt: __toInt,
    toBoolean: __toBool,
    toVec3: __toVec3,
    fract: (x) => { const n = __toNum(x, 0); return n - Math.floor(n); },
    smoothstep: (e0, e1, x) => {
      const a = __toNum(e0, 0), b = __toNum(e1, 1);
      const t = Math.max(0, Math.min(1, (__toNum(x, 0) - a) / (b - a || 1)));
      return t * t * (3 - 2 * t);
    },
    seededRandom: __seededRandom,
  }),
  noise: Object.freeze({
    value3D: (x, y, z) => __valueNoise3D(__toNum(x, 0), __toNum(y, 0), __toNum(z, 0)),
  }),
});

function __isMeshLike(val) {
  return Boolean(val && typeof val === 'object' && Array.isArray(val.vertices) && Array.isArray(val.faces));
}

function __serializeCleanMesh(rawMesh) {
  if (!__isMeshLike(rawMesh)) return null;
  if (rawMesh.vertices.length > __MAX_VERTS || rawMesh.faces.length > __MAX_FACES) {
    throw new Error('La malla excede el límite permitido de vértices o caras.');
  }
  const verts = [];
  const validIds = new Set();
  for (let i = 0; i < rawMesh.vertices.length; i++) {
    const sv = rawMesh.vertices[i];
    if (!sv || typeof sv !== 'object') continue;
    const id = String(sv.id || ('v_' + i));
    const px = Array.isArray(sv.position) ? sv.position[0] : sv.x;
    const py = Array.isArray(sv.position) ? sv.position[1] : sv.y;
    const pz = Array.isArray(sv.position) ? sv.position[2] : sv.z;
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
      throw new Error('La geometría contiene coordenadas no finitas.');
    }
    validIds.add(id);
    const vObj = { id, position: [Number(px), Number(py), Number(pz)] };
    if (Array.isArray(sv.uv) && sv.uv.length >= 2 && Number.isFinite(sv.uv[0]) && Number.isFinite(sv.uv[1])) {
      vObj.uv = [Number(sv.uv[0]), Number(sv.uv[1])];
    }
    verts.push(vObj);
  }
  const faces = [];
  const edgeKeys = new Set();
  const edges = [];
  let eSeq = 1;
  for (let i = 0; i < rawMesh.faces.length; i++) {
    const sf = rawMesh.faces[i];
    if (!sf || !Array.isArray(sf.vertexIds)) continue;
    const vids = sf.vertexIds.map(String).filter((vid) => validIds.has(vid));
    if (vids.length < 3) continue;
    const fObj = { id: String(sf.id || ('f_' + i)), vertexIds: vids };
    if (typeof sf.materialId === 'string' && sf.materialId) fObj.materialId = sf.materialId;
    faces.push(fObj);
    for (let j = 0; j < vids.length; j++) {
      const a = vids[j], b = vids[(j + 1) % vids.length];
      if (a === b) continue;
      const key = a < b ? a + '|' + b : b + '|' + a;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        edges.push({ id: 'e_' + (eSeq++), v0: a, v1: b });
      }
    }
  }
  return { vertices: verts, edges, faces };
}

function __normalizeResultToPayload(rawResult) {
  let title = 'Geometría JS';
  let items = [];

  if (__isMeshLike(rawResult)) {
    items = [{ mesh: rawResult }];
  } else if (Array.isArray(rawResult)) {
    items = rawResult;
  } else if (rawResult && typeof rawResult === 'object') {
    if (typeof rawResult.title === 'string' && rawResult.title.trim()) title = rawResult.title.trim();
    else if (typeof rawResult.name === 'string' && rawResult.name.trim()) title = rawResult.name.trim();

    if (Array.isArray(rawResult.objects)) {
      items = rawResult.objects;
    } else if (Array.isArray(rawResult.parts)) {
      items = rawResult.parts;
    } else if (__isMeshLike(rawResult.mesh)) {
      items = [rawResult];
    } else if (__isMeshLike(rawResult.geometry)) {
      items = [{ name: title, mesh: rawResult.geometry, color: rawResult.color, shading: rawResult.shading }];
    }
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Tu código debe devolver una malla (loopa.mesh.*), un objeto { mesh } o un arreglo de partes.');
  }
  if (items.length > __MAX_PARTS) {
    throw new Error('Máximo permitido: ' + __MAX_PARTS + ' objetos por script.');
  }

  const normalized = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (__isMeshLike(it)) {
      const clean = __serializeCleanMesh(it);
      if (clean) normalized.push({ name: items.length === 1 ? title : (title + ' ' + (i + 1)), mesh: clean });
      continue;
    }
    if (it && typeof it === 'object' && __isMeshLike(it.mesh || it.geometry)) {
      const clean = __serializeCleanMesh(it.mesh || it.geometry);
      if (clean) {
        normalized.push({
          name: typeof it.name === 'string' && it.name.trim() ? it.name.trim() : (items.length === 1 ? title : ('Parte ' + (i + 1))),
          mesh: clean,
          position: Array.isArray(it.position) ? it.position : undefined,
          rotation: Array.isArray(it.rotation) ? it.rotation : undefined,
          scale: Array.isArray(it.scale) ? it.scale : undefined,
          color: typeof it.color === 'string' ? it.color : undefined,
          roughness: typeof it.roughness === 'number' ? it.roughness : undefined,
          metalness: typeof it.metalness === 'number' ? it.metalness : undefined,
          shading: it.shading === 'smooth' ? 'smooth' : 'flat',
        });
      }
    }
  }

  if (normalized.length === 0) {
    throw new Error('No se encontraron mallas válidas en el valor devuelto por el script.');
  }
  return { title, parts: normalized };
}
`;

function sanitizeSandboxMesh(raw: unknown): SerializedEditableMesh {
  const candidate = raw as {
    vertices?: Array<{ id?: unknown; position?: unknown; uv?: unknown }>;
    faces?: Array<{ id?: unknown; vertexIds?: unknown; materialId?: unknown }>;
  };
  if (!candidate || !Array.isArray(candidate.vertices) || !Array.isArray(candidate.faces)) {
    throw new Error('Malla inválida generada por el script.');
  }
  if (candidate.vertices.length > CODE_MAX_VERTICES || candidate.faces.length > CODE_MAX_FACES) {
    throw new Error(
      `Límite de geometría excedido (máx ${CODE_MAX_VERTICES} vértices / ${CODE_MAX_FACES} caras).`,
    );
  }

  const validIds = new Set<string>();
  const vertices: SerializedEditableMesh['vertices'] = [];
  for (let i = 0; i < candidate.vertices.length; i++) {
    const v = candidate.vertices[i];
    if (!v || !Array.isArray(v.position) || v.position.length < 3) continue;
    const x = Number(v.position[0]);
    const y = Number(v.position[1]);
    const z = Number(v.position[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error('Coordenadas no finitas detectadas en la malla.');
    }
    const id = String(v.id ?? `v_${i}`);
    validIds.add(id);
    vertices.push({
      id,
      position: [x, y, z],
      ...(Array.isArray(v.uv) && v.uv.length >= 2
        ? { uv: [Number(v.uv[0]) || 0, Number(v.uv[1]) || 0] as [number, number] }
        : {}),
    });
  }

  const faces: SerializedEditableMesh['faces'] = [];
  const edgeKeys = new Set<string>();
  const edges: SerializedEditableMesh['edges'] = [];
  let edgeIdx = 1;
  for (let i = 0; i < candidate.faces.length; i++) {
    const f = candidate.faces[i];
    if (!f || !Array.isArray(f.vertexIds)) continue;
    const vids = f.vertexIds.map(String).filter((vid) => validIds.has(vid));
    if (vids.length < 3) continue;
    faces.push({
      id: String(f.id ?? `f_${i}`),
      vertexIds: vids,
      ...(typeof f.materialId === 'string' && f.materialId ? { materialId: f.materialId } : {}),
    });
    for (let j = 0; j < vids.length; j++) {
      const a = vids[j];
      const b = vids[(j + 1) % vids.length];
      if (a === b) continue;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        edges.push({ id: `e_${edgeIdx++}`, v0: a, v1: b });
      }
    }
  }

  return {
    vertices,
    edges,
    faces,
    nextVertexNum: vertices.length + 1,
    nextEdgeNum: edges.length + 1,
    nextFaceNum: faces.length + 1,
  };
}

function finalizeParts(
  payload: { title: string; parts: Array<Record<string, unknown>> },
  durationMs: number,
): CodeEvaluationResult {
  const parts: CodeGeneratedPart[] = payload.parts.map((raw, idx) => {
    const pos = Array.isArray(raw.position) ? raw.position : [0, 0, 0];
    const rot = Array.isArray(raw.rotation) ? raw.rotation : [0, 0, 0];
    const scl = Array.isArray(raw.scale) ? raw.scale : [1, 1, 1];
    const transform: ObjectTransform = {
      position: [Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0],
      rotation: [
        (Number(rot[0]) || 0) * DEG_TO_RAD,
        (Number(rot[1]) || 0) * DEG_TO_RAD,
        (Number(rot[2]) || 0) * DEG_TO_RAD,
      ],
      scale: [
        Math.max(0.01, Math.abs(Number(scl[0]) || 1)),
        Math.max(0.01, Math.abs(Number(scl[1]) || 1)),
        Math.max(0.01, Math.abs(Number(scl[2]) || 1)),
      ],
    };

    const shading: ObjectShadingMode = raw.shading === 'smooth' ? 'smooth' : 'flat';
    return {
      id: `code_preview_${idx + 1}`,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Parte ${idx + 1}`,
      mesh: sanitizeSandboxMesh(raw.mesh),
      transform,
      color: typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color) ? raw.color.toLowerCase() : undefined,
      roughness: typeof raw.roughness === 'number' && Number.isFinite(raw.roughness) ? Math.max(0, Math.min(1, raw.roughness)) : undefined,
      metalness: typeof raw.metalness === 'number' && Number.isFinite(raw.metalness) ? Math.max(0, Math.min(1, raw.metalness)) : undefined,
      shading,
    };
  });

  const stats = computeCodeStats(parts);
  if (stats.vertexCount > CODE_MAX_VERTICES || stats.faceCount > CODE_MAX_FACES) {
    return {
      ok: false,
      language: 'javascript',
      title: payload.title,
      parts: [],
      errors: [
        `La geometría combinada supera el límite permitido (${CODE_MAX_VERTICES} vértices / ${CODE_MAX_FACES} caras).`,
      ],
      warnings: [],
      durationMs,
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }

  return {
    ok: true,
    language: 'javascript',
    title: payload.title || 'Geometría JS',
    parts,
    errors: [],
    warnings: [],
    durationMs,
    stats,
  };
}

function buildUserRunnerBlock(userCode: string): string {
  return `
      'use strict';
      ${userCode}
      if (typeof build === 'function') {
        return build(loopa);
      }
      if (typeof evaluate === 'function') {
        return evaluate(ctx);
      }
  `;
}

function buildWorkerScript(userCode: string): string {
  return `
${CODE_SANDBOX_PREAMBLE}
const __workerPost = self.postMessage.bind(self);
try { delete self.fetch; } catch {}
try { delete self.XMLHttpRequest; } catch {}
try { delete self.WebSocket; } catch {}
try { delete self.importScripts; } catch {}
try { delete self.indexedDB; } catch {}
try { delete self.caches; } catch {}

self.onmessage = function () {
  const start = Date.now();
  try {
    const ctx = Object.freeze({
      inputs: Object.freeze({}),
      params: Object.freeze({}),
      loopa: __loopa,
    });
    const __runUser = (function (
      window, document, self, globalThis, fetch, XMLHttpRequest, WebSocket,
      EventSource, importScripts, navigator, location, localStorage, sessionStorage,
      indexedDB, caches, Worker, SharedWorker, BroadcastChannel, postMessage, onmessage,
      Function, loopa, ctx
    ) {
      ${buildUserRunnerBlock(userCode)}
    });

    const rawResult = __runUser(
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, __loopa, ctx
    );

    const payload = __normalizeResultToPayload(rawResult);
    __workerPost({
      ok: true,
      payload,
      durationMs: Math.max(0, Date.now() - start),
    });
  } catch (err) {
    __workerPost({
      ok: false,
      error: err && err.message ? String(err.message) : 'Error ejecutando el código.',
      durationMs: Math.max(0, Date.now() - start),
    });
  }
};
`;
}

async function runCodeInNodeVm(
  userCode: string,
  timeoutMs: number,
): Promise<CodeEvaluationResult> {
  const start = Date.now();
  const vmModuleId = 'node:' + 'vm';
  const vm = (await import(/* @vite-ignore */ vmModuleId)) as typeof import('node:vm');

  const preparedCode = `
${CODE_SANDBOX_PREAMBLE}
const __ctx = Object.freeze({
  inputs: Object.freeze({}),
  params: Object.freeze({}),
  loopa: __loopa,
});
const __run = (function(
  window, document, self, globalThis, fetch, XMLHttpRequest, WebSocket,
  importScripts, navigator, localStorage, indexedDB, process, require, Function, loopa, ctx
) {
  ${buildUserRunnerBlock(userCode)}
});
const __rawRes = __run(
  undefined, undefined, undefined, undefined, undefined, undefined, undefined,
  undefined, undefined, undefined, undefined, undefined, undefined, undefined, __loopa, __ctx
);
__normalizeResultToPayload(__rawRes);
`;

  const sandboxGlobals = vm.createContext(
    {
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Map,
      Set,
      JSON,
      Error,
      TypeError,
      RangeError,
    },
    { codeGeneration: { strings: false, wasm: false } },
  );

  try {
    const payload = vm.runInContext(preparedCode, sandboxGlobals, {
      timeout: timeoutMs,
      displayErrors: true,
    }) as { title: string; parts: Array<Record<string, unknown>> };
    return finalizeParts(payload, Date.now() - start);
  } catch (err) {
    const message =
      err && typeof err === 'object' && 'message' in err && (err as { message: unknown }).message
        ? String((err as { message: unknown }).message)
        : typeof err === 'string'
          ? err
          : 'Error ejecutando el código JavaScript.';
    return {
      ok: false,
      language: 'javascript',
      title: 'Geometría JS',
      parts: [],
      errors: [message],
      warnings: [],
      durationMs: Math.max(0, Date.now() - start),
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }
}

export async function runCodeJsInSandbox(
  code: string,
  options: { timeoutMs?: number } = {},
): Promise<CodeEvaluationResult> {
  if (!code.trim()) {
    return {
      ok: false,
      language: 'javascript',
      title: 'Geometría JS',
      parts: [],
      errors: ['El editor de código JavaScript está vacío.'],
      warnings: [],
      durationMs: 0,
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }

  const securityErrors = checkCodeEditorSecurity(code);
  if (securityErrors.length > 0) {
    return {
      ok: false,
      language: 'javascript',
      title: 'Geometría JS',
      parts: [],
      errors: securityErrors,
      warnings: [],
      durationMs: 0,
      stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
    };
  }

  const timeoutMs = Math.max(150, Math.min(3000, options.timeoutMs ?? CODE_DEFAULT_TIMEOUT_MS));

  if (
    typeof Worker !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    return await new Promise<CodeEvaluationResult>((resolve) => {
      const workerCode = buildWorkerScript(code);
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      const worker = new Worker(blobUrl);
      let settled = false;

      const cleanup = () => {
        window.clearTimeout(timer);
        try {
          worker.terminate();
        } catch {
          // Ignore
        }
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore
        }
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({
          ok: false,
          language: 'javascript',
          title: 'Geometría JS',
          parts: [],
          errors: [`Tiempo límite excedido (${timeoutMs} ms) ejecutando el script.`],
          warnings: [],
          durationMs: timeoutMs,
          stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
        });
      }, timeoutMs);

      worker.onmessage = (event: MessageEvent) => {
        if (settled) return;
        settled = true;
        cleanup();
        const data = event.data as
          | { ok: true; payload: { title: string; parts: Array<Record<string, unknown>> }; durationMs: number }
          | { ok: false; error: string; durationMs: number };
        if (!data || !data.ok) {
          resolve({
            ok: false,
            language: 'javascript',
            title: 'Geometría JS',
            parts: [],
            errors: [data && 'error' in data ? data.error : 'Error ejecutando el código.'],
            warnings: [],
            durationMs: data?.durationMs ?? 0,
            stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
          });
          return;
        }
        try {
          resolve(finalizeParts(data.payload, data.durationMs));
        } catch (err) {
          resolve({
            ok: false,
            language: 'javascript',
            title: 'Geometría JS',
            parts: [],
            errors: [err instanceof Error ? err.message : 'Error validando geometría generada.'],
            warnings: [],
            durationMs: data.durationMs,
            stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
          });
        }
      };

      worker.onerror = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({
          ok: false,
          language: 'javascript',
          title: 'Geometría JS',
          parts: [],
          errors: [err.message || 'Error de sintaxis en el código JavaScript.'],
          warnings: [],
          durationMs: 0,
          stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
        });
      };

      worker.postMessage({});
    });
  }

  if (typeof process !== 'undefined' && Boolean(process.versions?.node)) {
    return runCodeInNodeVm(code, timeoutMs);
  }

  return {
    ok: false,
    language: 'javascript',
    title: 'Geometría JS',
    parts: [],
    errors: ['El entorno actual no soporta ejecución aislada para JavaScript.'],
    warnings: [],
    durationMs: 0,
    stats: { partCount: 0, vertexCount: 0, edgeCount: 0, faceCount: 0 },
  };
}

export async function evaluateLoopaCode(
  language: CodeEditorLanguage,
  source: string,
): Promise<CodeEvaluationResult> {
  if (language === 'json') {
    return parseCodeJsonSpec(source);
  }
  return runCodeJsInSandbox(source);
}
