/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Vec3 } from '../mesh/EditableMesh';
import type { GeometrySelectionDomain } from './selectionUtils';

export interface SimulationPointRecord {
  id?: string;
  position: Vec3;
  normal: Vec3;
  rotation: Vec3;
  scale: Vec3;
  radius?: number;
  sourceIndex?: number;
  sourceDomain?: GeometrySelectionDomain;
  sourceId?: string;
  velocity?: Vec3;
  acceleration?: Vec3;
  lifetime?: number;
  active?: boolean;
  hasExploded?: boolean;
  simZoneId?: string;
}

/**
 * Compact Structure-of-Arrays (SoA) simulation buffer for persistent particles
 * across frames. Avoids per-frame mesh reconstruction or GC churn on mobile/iPad.
 */
export interface ParticleBufferState {
  count: number;
  ids: string[];
  sourceDomains: Array<GeometrySelectionDomain | undefined>;
  sourceIds: Array<string | undefined>;
  sourceIndices: Int32Array;
  positions: Float32Array;
  velocities: Float32Array;
  accelerations: Float32Array;
  normals: Float32Array;
  rotations: Float32Array;
  scales: Float32Array;
  radii: Float32Array;
  lifetimes: Float32Array;
  active: Uint8Array;
  hasExploded: Uint8Array;
  elapsedTime: number;
  frame: number;
  hasTriggered: boolean;
  wasInsideTriggerZone: boolean;
  lastTriggerDistance: number;
  sourceSignature: string;
}

export function computePointSourceSignature(
  points: SimulationPointRecord[],
): string {
  const n = points.length;
  if (n === 0) return 'empty';
  const firstId = points[0].id ?? points[0].sourceId ?? '0';
  const lastId = points[n - 1].id ?? points[n - 1].sourceId ?? String(n - 1);
  const p0 = points[0].position;
  const pn = points[n - 1].position;
  return `${n}:${firstId}:${lastId}:${p0[0].toFixed(3)},${p0[1].toFixed(3)},${p0[2].toFixed(3)}:${pn[0].toFixed(3)},${pn[1].toFixed(3)},${pn[2].toFixed(3)}`;
}

export function createParticleBufferFromPoints(
  points: SimulationPointRecord[],
  sourceSignature?: string,
): ParticleBufferState {
  const count = points.length;
  const ids = new Array<string>(count);
  const sourceDomains = new Array<GeometrySelectionDomain | undefined>(count);
  const sourceIds = new Array<string | undefined>(count);
  const sourceIndices = new Int32Array(count);
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const accelerations = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const lifetimes = new Float32Array(count);
  const active = new Uint8Array(count);
  const hasExploded = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    const pt = points[i];
    const i3 = i * 3;
    ids[i] = pt.id ?? pt.sourceId ?? `pt_${i}`;
    sourceDomains[i] = pt.sourceDomain;
    sourceIds[i] = pt.sourceId;
    sourceIndices[i] = pt.sourceIndex ?? i;

    positions[i3] = pt.position[0];
    positions[i3 + 1] = pt.position[1];
    positions[i3 + 2] = pt.position[2];

    const vel = pt.velocity ?? [0, 0, 0];
    velocities[i3] = vel[0];
    velocities[i3 + 1] = vel[1];
    velocities[i3 + 2] = vel[2];

    const acc = pt.acceleration ?? [0, 0, 0];
    accelerations[i3] = acc[0];
    accelerations[i3 + 1] = acc[1];
    accelerations[i3 + 2] = acc[2];

    normals[i3] = pt.normal[0];
    normals[i3 + 1] = pt.normal[1];
    normals[i3 + 2] = pt.normal[2];

    rotations[i3] = pt.rotation[0];
    rotations[i3 + 1] = pt.rotation[1];
    rotations[i3 + 2] = pt.rotation[2];

    scales[i3] = pt.scale[0];
    scales[i3 + 1] = pt.scale[1];
    scales[i3 + 2] = pt.scale[2];

    radii[i] = typeof pt.radius === 'number' && Number.isFinite(pt.radius) ? pt.radius : 0.05;
    lifetimes[i] = typeof pt.lifetime === 'number' ? pt.lifetime : 0;
    active[i] = pt.active === false ? 0 : 1;
    hasExploded[i] = pt.hasExploded ? 1 : 0;
  }

  return {
    count,
    ids,
    sourceDomains,
    sourceIds,
    sourceIndices,
    positions,
    velocities,
    accelerations,
    normals,
    rotations,
    scales,
    radii,
    lifetimes,
    active,
    hasExploded,
    elapsedTime: 0,
    frame: 0,
    hasTriggered: false,
    wasInsideTriggerZone: false,
    lastTriggerDistance: Infinity,
    sourceSignature: sourceSignature ?? computePointSourceSignature(points),
  };
}

export function particleBufferToPoints(
  buf: ParticleBufferState,
  simZoneId?: string,
): SimulationPointRecord[] {
  const out = new Array<SimulationPointRecord>(buf.count);
  for (let i = 0; i < buf.count; i++) {
    const i3 = i * 3;
    out[i] = {
      id: buf.ids[i],
      position: [buf.positions[i3], buf.positions[i3 + 1], buf.positions[i3 + 2]],
      normal: [buf.normals[i3], buf.normals[i3 + 1], buf.normals[i3 + 2]],
      rotation: [buf.rotations[i3], buf.rotations[i3 + 1], buf.rotations[i3 + 2]],
      scale: [buf.scales[i3], buf.scales[i3 + 1], buf.scales[i3 + 2]],
      radius: buf.radii[i],
      sourceIndex: buf.sourceIndices[i],
      sourceDomain: buf.sourceDomains[i],
      sourceId: buf.sourceIds[i],
      velocity: [buf.velocities[i3], buf.velocities[i3 + 1], buf.velocities[i3 + 2]],
      acceleration: [
        buf.accelerations[i3],
        buf.accelerations[i3 + 1],
        buf.accelerations[i3 + 2],
      ],
      lifetime: buf.lifetimes[i],
      active: buf.active[i] === 1,
      hasExploded: buf.hasExploded[i] === 1,
      ...(simZoneId ? { simZoneId } : {}),
    };
  }
  return out;
}

export function writePointsIntoParticleBuffer(
  buf: ParticleBufferState,
  points: SimulationPointRecord[],
): void {
  const count = Math.min(buf.count, points.length);
  for (let i = 0; i < count; i++) {
    const pt = points[i];
    const i3 = i * 3;
    buf.positions[i3] = pt.position[0];
    buf.positions[i3 + 1] = pt.position[1];
    buf.positions[i3 + 2] = pt.position[2];

    if (pt.velocity) {
      buf.velocities[i3] = pt.velocity[0];
      buf.velocities[i3 + 1] = pt.velocity[1];
      buf.velocities[i3 + 2] = pt.velocity[2];
    }
    if (pt.acceleration) {
      buf.accelerations[i3] = pt.acceleration[0];
      buf.accelerations[i3 + 1] = pt.acceleration[1];
      buf.accelerations[i3 + 2] = pt.acceleration[2];
    }
    buf.rotations[i3] = pt.rotation[0];
    buf.rotations[i3 + 1] = pt.rotation[1];
    buf.rotations[i3 + 2] = pt.rotation[2];

    if (typeof pt.radius === 'number' && Number.isFinite(pt.radius)) {
      buf.radii[i] = pt.radius;
    }
    if (typeof pt.lifetime === 'number' && Number.isFinite(pt.lifetime)) {
      buf.lifetimes[i] = pt.lifetime;
    }
    buf.active[i] = pt.active === false ? 0 : 1;
    buf.hasExploded[i] = pt.hasExploded ? 1 : 0;
  }
}

export class ProceduralSimulationStore {
  private readonly zones = new Map<string, ParticleBufferState>();
  private resetNonce = 0;

  public makeZoneKey(ownerObjectId: string | undefined, simNodeId: string): string {
    return `${ownerObjectId ?? '__default__'}::${simNodeId}`;
  }

  public getZoneState(zoneKey: string): ParticleBufferState | undefined {
    return this.zones.get(zoneKey);
  }

  public setZoneState(zoneKey: string, state: ParticleBufferState): void {
    this.zones.set(zoneKey, state);
  }

  public resetZone(zoneKey: string): void {
    this.zones.delete(zoneKey);
    this.resetNonce++;
  }

  public resetObject(ownerObjectId: string): void {
    const prefix = `${ownerObjectId}::`;
    for (const key of Array.from(this.zones.keys())) {
      if (key.startsWith(prefix)) {
        this.zones.delete(key);
      }
    }
    this.resetNonce++;
  }

  public resetAll(): void {
    this.zones.clear();
    this.resetNonce++;
  }

  public getResetNonce(): number {
    return this.resetNonce;
  }

  public pruneUnusedObjects(activeObjectIds: Set<string>): void {
    for (const key of Array.from(this.zones.keys())) {
      const sepIdx = key.indexOf('::');
      if (sepIdx > 0) {
        const objId = key.slice(0, sepIdx);
        if (objId !== '__default__' && !activeObjectIds.has(objId)) {
          this.zones.delete(key);
        }
      }
    }
  }
}

export function createProceduralSimulationStore(): ProceduralSimulationStore {
  return new ProceduralSimulationStore();
}

const sharedStore = new ProceduralSimulationStore();

export function getSharedProceduralSimulationStore(): ProceduralSimulationStore {
  return sharedStore;
}
