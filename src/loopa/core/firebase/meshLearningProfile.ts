import type { SerializedEditableMesh, Vec3 } from '../mesh/EditableMesh.ts';

export interface LearnedGeometrySlice {
  z: number;
  rx: number;
  ry: number;
  rAvg: number;
}

export interface LearnedGeometrySubBox {
  center: Vec3;
  size: Vec3;
  vertexRatio: number;
}

export interface LearnedGeometryProfile {
  boundsSize: Vec3;
  verticalAxis: 'z';
  isLatheLike: boolean;
  recommendedOp: 'lathe' | 'loft' | 'procedural';
  slices: LearnedGeometrySlice[];
  suggestedLatheProfile?: Array<[number, number]>;
  subBoxes?: LearnedGeometrySubBox[];
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function extractGeometryProfileFromPositions(
  positions: number[],
): LearnedGeometryProfile | undefined {
  if (!Array.isArray(positions) || positions.length < 9) return undefined;

  const vertexCount = Math.floor(positions.length / 3);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < vertexCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minZ)) return undefined;

  const sizeX = Math.max(0.001, maxX - minX);
  const sizeY = Math.max(0.001, maxY - minY);
  const sizeZ = Math.max(0.001, maxZ - minZ);
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  const SLICE_COUNT = 12;
  const bandStep = sizeZ / (SLICE_COUNT - 1);
  const bandTolerance = Math.max(sizeZ * 0.085, 0.01);

  const slices: LearnedGeometrySlice[] = [];
  let symmetricSliceCount = 0;
  let evaluatedSliceCount = 0;

  for (let s = 0; s < SLICE_COUNT; s++) {
    const targetZ = minZ + s * bandStep;
    let bMinX = Infinity;
    let bMaxX = -Infinity;
    let bMinY = Infinity;
    let bMaxY = -Infinity;
    let rSum = 0;
    let count = 0;

    for (let i = 0; i < vertexCount; i++) {
      const z = positions[i * 3 + 2];
      if (Math.abs(z - targetZ) > bandTolerance) continue;
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      if (x < bMinX) bMinX = x;
      if (x > bMaxX) bMaxX = x;
      if (y < bMinY) bMinY = y;
      if (y > bMaxY) bMaxY = y;
      rSum += Math.hypot(x - centerX, y - centerY);
      count++;
    }

    if (count === 0) continue;
    const rx = Math.max(0.001, (bMaxX - bMinX) * 0.5);
    const ry = Math.max(0.001, (bMaxY - bMinY) * 0.5);
    const rAvg = Math.max(0.001, rSum / count);
    const ratio = Math.min(rx, ry) / Math.max(rx, ry);
    const bCenterX = (bMinX + bMaxX) * 0.5;
    const bCenterY = (bMinY + bMaxY) * 0.5;
    const centerOffset = Math.hypot(bCenterX - centerX, bCenterY - centerY);
    evaluatedSliceCount++;
    if (ratio >= 0.65 && centerOffset <= Math.max(sizeX, sizeY) * 0.25) {
      symmetricSliceCount++;
    }

    slices.push({
      z: round3(targetZ - minZ),
      rx: round3(rx),
      ry: round3(ry),
      rAvg: round3(rAvg),
    });
  }

  const isLatheLike =
    evaluatedSliceCount >= 4 &&
    symmetricSliceCount / evaluatedSliceCount >= 0.65 &&
    Math.min(sizeX, sizeY) / Math.max(sizeX, sizeY) >= 0.62;

  const suggestedLatheProfile: Array<[number, number]> | undefined = isLatheLike
    ? slices.map((slice) => [round3(slice.rAvg), slice.z])
    : undefined;

  // Coarse 3x2x3 spatial occupancy clustering to expose major sub-part proportions
  const cellCounts = new Map<
    string,
    { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number; count: number }
  >();
  for (let i = 0; i < vertexCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ix = Math.min(2, Math.max(0, Math.floor(((x - minX) / sizeX) * 3)));
    const iy = Math.min(1, Math.max(0, Math.floor(((y - minY) / sizeY) * 2)));
    const iz = Math.min(2, Math.max(0, Math.floor(((z - minZ) / sizeZ) * 3)));
    const key = `${ix}_${iy}_${iz}`;
    const cell = cellCounts.get(key);
    if (!cell) {
      cellCounts.set(key, { minX: x, maxX: x, minY: y, maxY: y, minZ: z, maxZ: z, count: 1 });
    } else {
      if (x < cell.minX) cell.minX = x;
      if (x > cell.maxX) cell.maxX = x;
      if (y < cell.minY) cell.minY = y;
      if (y > cell.maxY) cell.maxY = y;
      if (z < cell.minZ) cell.minZ = z;
      if (z > cell.maxZ) cell.maxZ = z;
      cell.count++;
    }
  }

  const subBoxes: LearnedGeometrySubBox[] = Array.from(cellCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((c) => ({
      center: [
        round3((c.minX + c.maxX) * 0.5 - centerX),
        round3((c.minY + c.maxY) * 0.5 - centerY),
        round3((c.minZ + c.maxZ) * 0.5 - minZ),
      ],
      size: [
        round3(Math.max(0.01, c.maxX - c.minX)),
        round3(Math.max(0.01, c.maxY - c.minY)),
        round3(Math.max(0.01, c.maxZ - c.minZ)),
      ],
      vertexRatio: round3(c.count / vertexCount),
    }));

  return {
    boundsSize: [round3(sizeX), round3(sizeY), round3(sizeZ)],
    verticalAxis: 'z',
    isLatheLike,
    recommendedOp: isLatheLike ? 'lathe' : slices.length >= 4 ? 'loft' : 'procedural',
    slices,
    ...(suggestedLatheProfile ? { suggestedLatheProfile } : {}),
    ...(subBoxes.length > 0 ? { subBoxes } : {}),
  };
}

export function extractGeometryProfileFromMesh(
  mesh: SerializedEditableMesh,
): LearnedGeometryProfile | undefined {
  const positions: number[] = [];
  for (const v of mesh.vertices) {
    positions.push(v.position[0], v.position[1], v.position[2]);
  }
  return extractGeometryProfileFromPositions(positions);
}

/**
 * Generates a clean fallback procedural JS script directly from an uploaded mesh profile
 * (useful both when offline or when a learned model has no proceduralCode yet).
 */
export function buildProceduralScriptFromProfile(
  modelName: string,
  profile: LearnedGeometryProfile,
  colorHex = '#cbd5e1',
): string | null {
  const isGlass = /vidrio|cristal|glass|jarron|jarrón|copa|botella|vaso/i.test(modelName);
  const color = isGlass ? '#bae6fd' : colorHex;
  const roughness = isGlass ? 0.08 : 0.45;
  const metalness = isGlass ? 0.08 : 0.1;

  if (profile.suggestedLatheProfile && profile.suggestedLatheProfile.length >= 3) {
    const safePoints = profile.suggestedLatheProfile
      .map(([r, z]) => `[${Math.max(0.01, round3(r))}, ${round3(z)}]`)
      .join(', ');

    return `function build(loopa) {
  const profile = [${safePoints}];
  const body = loopa.mesh.lathe(profile, 28, 360, true);
  return {
    title: ${JSON.stringify(modelName)},
    objects: [
      {
        name: ${JSON.stringify(modelName)},
        mesh: body,
        color: ${JSON.stringify(color)},
        roughness: ${roughness},
        metalness: ${metalness},
        shading: 'smooth'
      }
    ]
  };
}`;
  }

  if (profile.slices.length >= 4) {
    const slicePairs = profile.slices
      .map(
        (s) =>
          `[${round3(s.z)}, ${Math.max(0.02, round3(s.rx))}, ${Math.max(0.02, round3(s.ry))}]`,
      )
      .join(', ');

    return `function build(loopa) {
  const bands = [${slicePairs}];
  const rings = bands.map(([z, rx, ry]) => {
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push([Math.cos(a) * rx, Math.sin(a) * ry, z]);
    }
    return pts;
  });
  const body = loopa.mesh.loft(rings, true);
  return {
    title: ${JSON.stringify(modelName)},
    objects: [
      {
        name: ${JSON.stringify(modelName)},
        mesh: body,
        color: ${JSON.stringify(color)},
        roughness: ${roughness},
        metalness: ${metalness},
        shading: 'smooth'
      }
    ]
  };
}`;
  }

  return null;
}
