/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { EditableMesh, SerializedEditableMesh } from '../mesh/EditableMesh';
import { createBoxMesh, createUVSphereMesh } from '../mesh/primitives';
import { SceneObjectData } from '../project/types';
import { evaluateBooleanModifier } from './booleanModifier';
import { weldCloseVerticesSafe } from './booleanCsg';
import {
  applySingleModifierToMesh,
  clearModifierEvaluationCache,
  evaluateObjectModifiers,
} from './evaluateModifiers';

function computeMeshSignedVolume(meshJson: SerializedEditableMesh): number {
  const mesh = EditableMesh.fromJSON(meshJson);
  let vol6 = 0;
  for (const face of mesh.faces) {
    if (face.vertexIds.length < 3) continue;
    const v0 = mesh.getVertex(face.vertexIds[0])?.position;
    if (!v0) continue;
    for (let i = 1; i < face.vertexIds.length - 1; i++) {
      const v1 = mesh.getVertex(face.vertexIds[i])?.position;
      const v2 = mesh.getVertex(face.vertexIds[i + 1])?.position;
      if (!v1 || !v2) continue;
      const cx = v1[1] * v2[2] - v1[2] * v2[1];
      const cy = v1[2] * v2[0] - v1[0] * v2[2];
      const cz = v1[0] * v2[1] - v1[1] * v2[0];
      vol6 += v0[0] * cx + v0[1] * cy + v0[2] * cz;
    }
  }
  return vol6 / 6;
}

describe('LOOPA Boolean Modifier — Difference (CSG exacto) & Pipeline', () => {
  it('cuts a clean through-hole (exact volume 8 - 2 = 6)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(1, 1, 4).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(6.0, 3);
  });

  it('cuts a corner notch with exact volume (8 - 0.7^3 = 7.657)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // [-1, 1]^3
    const boxB = createBoxMesh(1, 1, 1).toJSON(); // centered at [0.8,0.8,0.8] -> [0.3, 1.3]^3 -> overlap [0.3,1]^3

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0.8, 0.8, 0.8], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(8 - Math.pow(0.7, 3), 3);
  });

  it('handles flush coplanar pocket cut cleanly without double faces (volume 8 - 1 = 7)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // z in [-1, 1]
    const boxB = createBoxMesh(1, 1, 1).toJSON(); // center z=0.5 -> z in [0, 1] flush with A top!

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0, 0, 0.5], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(7.0, 3);
  });

  it('handles rotated cutters with exact volume', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(0.8, 0.8, 4).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: {
          id: 'b',
          position: [0, 0, 0],
          rotation: [0, 0, Math.PI / 4],
          scale: [1, 1, 1],
        },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(8 - 0.8 * 0.8 * 2, 3);
  });

  it('flips winding correctly for negative-scale (mirrored) cutters', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(1, 1, 4).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0, 0, 0], rotation: [0, 0, 0], scale: [-1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(6.0, 3);
  });

  it('handles scaled owner mesh with local-space cutter subtraction', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // scaled [2,1,1] => world 4x2x2
    const boxB = createBoxMesh(1, 1, 4).toJSON(); // world 1x1x4 => local 0.5x1x4 => removed local vol 1.0

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [2, 1, 1] },
        cutterTransform: { id: 'b', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(7.0, 3);
  });

  it('carves a hollow internal cavity when cutter is fully inside base', () => {
    const boxA = createBoxMesh(4, 4, 4).toJSON(); // volume 64
    const boxB = createBoxMesh(2, 2, 2).toJSON(); // volume 8

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(56.0, 3);
  });

  it('returns unmodified base when cutter does not intersect', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(1, 1, 1).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(8.0, 3);
  });

  it('returns empty mesh warning when cutter encloses or equals base', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const bigB = createBoxMesh(6, 6, 6).toJSON();

    const enclosedRes = evaluateBooleanModifier(
      boxA,
      bigB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
    );
    expect(enclosedRes.diagnostic.status).toBe('warning');
    expect(enclosedRes.mesh.faces.length).toBe(0);

    const equalRes = evaluateBooleanModifier(
      boxA,
      createBoxMesh(2, 2, 2).toJSON(),
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
    );
    expect(equalRes.diagnostic.status).toBe('warning');
    expect(equalRes.mesh.faces.length).toBe(0);
  });

  it('subtracts a UV sphere from a box without stack overflow or invalid volume', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // volume 8
    const sphereB = createUVSphereMesh(0.9, 16, 10).toJSON(); // sphere centered at top corner [1,1,1]

    const res = evaluateBooleanModifier(
      boxA,
      sphereB,
      { operation: 'difference', targetObjectId: 'cutter', solver: 'exact', materialHandling: 'transfer' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [1, 1, 1], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    const vol = computeMeshSignedVolume(res.mesh);
    // 1/8 of sphere (r=0.9) ≈ 0.3817 => expected ≈ 7.62
    expect(vol).toBeGreaterThan(7.4);
    expect(vol).toBeLessThan(7.85);
    const hasCutterMat = res.mesh.faces.some((f) => f.materialId === 'cutter_mat');
    expect(hasCutterMat).toBe(true);
  });

  it('bakes Boolean Difference cleanly via applySingleModifierToMesh and invalidates cache when cutter mesh changes', () => {
    clearModifierEvaluationCache();
    const baseObj: SceneObjectData = {
      id: 'obj_a',
      name: 'Base',
      objectType: 'mesh',
      visible: true,
      locked: false,
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      mesh: createBoxMesh(2, 2, 2).toJSON(),
      shading: 'flat',
      modifiers: [
        {
          id: 'mod_bool_1',
          type: 'boolean',
          enabled: true,
          showInViewport: true,
          params: { operation: 'difference', targetObjectId: 'obj_b', solver: 'exact' },
        },
      ],
    };
    const cutterSmall: SceneObjectData = {
      id: 'obj_b',
      name: 'Cutter',
      objectType: 'mesh',
      visible: true,
      locked: false,
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      mesh: createBoxMesh(0.5, 0.5, 4).toJSON(), // removes 0.5*0.5*2 = 0.5 => vol 7.5
      shading: 'flat',
    };

    const refs = [
      { id: 'obj_a', ...baseObj.transform },
      { id: 'obj_b', ...cutterSmall.transform },
    ];

    const evalSmall = evaluateObjectModifiers(baseObj.mesh, baseObj.modifiers, {
      ownerTransform: refs[0],
      sceneTransformRefs: refs,
      sceneObjects: [baseObj, cutterSmall],
    });
    expect(computeMeshSignedVolume(evalSmall.mesh)).toBeCloseTo(7.5, 3);

    // Replace cutter mesh with a bigger box (same transform!) -> cache MUST invalidate
    const cutterBig: SceneObjectData = {
      ...cutterSmall,
      mesh: createBoxMesh(1, 1, 4).toJSON(), // removes 2 => vol 6.0
    };
    const evalBig = evaluateObjectModifiers(baseObj.mesh, baseObj.modifiers, {
      ownerTransform: refs[0],
      sceneTransformRefs: refs,
      sceneObjects: [baseObj, cutterBig],
    });
    expect(computeMeshSignedVolume(evalBig.mesh)).toBeCloseTo(6.0, 3);

    // Apply modifier -> bakes volume 6.0 permanently and removes modifier slot
    const applyRes = applySingleModifierToMesh(
      baseObj.mesh,
      baseObj.modifiers!,
      'mod_bool_1',
      refs[0],
      refs,
      [baseObj, cutterBig],
    );
    expect(applyRes.success).toBe(true);
    expect(applyRes.remainingModifiers).toEqual([]);
    expect(computeMeshSignedVolume(applyRes.mesh!)).toBeCloseTo(6.0, 3);
  });

  it('evaluates INTERSECTION operation correctly (keeps only overlapping geometry)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(2, 2, 2).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'intersection', targetObjectId: 'cutter', solver: 'fast' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0.5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(res.mesh.faces.length).toBeGreaterThan(0);
  });

  it('evaluates UNION on overlapping boxes with exact volume (8 + 8 - 4 = 12) and no internal faces', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // x in [-1, 1]
    const boxB = createBoxMesh(2, 2, 2).toJSON(); // shifted +1 -> x in [0, 2]

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'union', targetObjectId: 'cutter', solver: 'exact', materialHandling: 'transfer' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(12.0, 3);

    // Ensure no internal dividing faces remain at x = 0 or x = 1
    const fused = EditableMesh.fromJSON(res.mesh);
    const hasInternalWall = fused.faces.some((face) => {
      const xs = face.vertexIds.map((vid) => fused.getVertex(vid)?.position[0] ?? NaN);
      const allAtZero = xs.every((x) => Math.abs(x - 0) < 1e-4);
      const allAtOne = xs.every((x) => Math.abs(x - 1) < 1e-4);
      return allAtZero || allAtOne;
    });
    expect(hasInternalWall).toBe(false);
    expect(fused.faces.some((f) => f.materialId === 'cutter_mat')).toBe(true);
  });

  it('fuses externally touching boxes seamlessly with no internal dividing wall (volume 16)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // x in [-1, 1]
    const boxB = createBoxMesh(2, 2, 2).toJSON(); // x in [1, 3]

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'union', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [2, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(16.0, 3);

    const fused = EditableMesh.fromJSON(res.mesh);
    const hasWallAtOne = fused.faces.some((face) =>
      face.vertexIds.every((vid) => Math.abs((fused.getVertex(vid)?.position[0] ?? 99) - 1) < 1e-4),
    );
    expect(hasWallAtOne).toBe(false);
  });

  it('deduplicates identical and nested solids during UNION', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxSame = createBoxMesh(2, 2, 2).toJSON();
    const boxInner = createBoxMesh(1, 1, 1).toJSON();

    const sameRes = evaluateBooleanModifier(
      boxA,
      boxSame,
      { operation: 'union', targetObjectId: 'b', solver: 'exact' },
      'mod_bool',
    );
    expect(computeMeshSignedVolume(sameRes.mesh)).toBeCloseTo(8.0, 3);

    const nestedRes = evaluateBooleanModifier(
      boxA,
      boxInner,
      { operation: 'union', targetObjectId: 'b', solver: 'exact' },
      'mod_bool',
    );
    expect(computeMeshSignedVolume(nestedRes.mesh)).toBeCloseTo(8.0, 3);
    expect(nestedRes.mesh.faces.length).toBe(6);
  });

  it('keeps UNION visible when object #2 is hidden and safely welds close vertices on apply', () => {
    clearModifierEvaluationCache();
    const objA: SceneObjectData = {
      id: 'obj_a',
      name: 'Objeto 1',
      objectType: 'mesh',
      visible: true,
      locked: false,
      transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      mesh: createBoxMesh(2, 2, 2).toJSON(),
      shading: 'flat',
      modifiers: [
        {
          id: 'mod_union_1',
          type: 'boolean',
          enabled: true,
          showInViewport: true,
          params: { operation: 'union', targetObjectId: 'obj_b', solver: 'exact' },
        },
      ],
    };
    const objBHidden: SceneObjectData = {
      id: 'obj_b',
      name: 'Objeto 2',
      objectType: 'mesh',
      visible: false,
      locked: false,
      transform: { position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      mesh: createBoxMesh(2, 2, 2).toJSON(),
      shading: 'flat',
    };
    const refs = [
      { id: 'obj_a', ...objA.transform },
      { id: 'obj_b', ...objBHidden.transform },
    ];

    // Even with objBHidden.visible === false, union still evaluates both meshes!
    const liveRes = evaluateObjectModifiers(objA.mesh, objA.modifiers, {
      ownerTransform: refs[0],
      sceneTransformRefs: refs,
      sceneObjects: [objA, objBHidden],
    });
    expect(computeMeshSignedVolume(liveRes.mesh)).toBeCloseTo(12.0, 3);

    // Apply union modifier cleanly
    const applyRes = applySingleModifierToMesh(
      objA.mesh,
      objA.modifiers!,
      'mod_union_1',
      refs[0],
      refs,
      [objA, objBHidden],
    );
    expect(applyRes.success).toBe(true);
    expect(applyRes.remainingModifiers).toEqual([]);
    expect(computeMeshSignedVolume(applyRes.mesh!)).toBeCloseTo(12.0, 3);
  });

  it('safely welds near-coincident vertices without distorting geometry', () => {
    const mesh = createBoxMesh(2, 2, 2);
    // Add a tiny near-coincident perturbation (0.001m) on a second box-like corner cluster
    const copy = mesh.clone();
    const firstVert = copy.vertices[0];
    const dup = copy.addVertex(
      firstVert.position[0] + 0.001,
      firstVert.position[1],
      firstVert.position[2],
    );
    // Swap one face to reference the near-coincident duplicate
    copy.faces[0].vertexIds = copy.faces[0].vertexIds.map((id) =>
      id === firstVert.id ? dup.id : id,
    );
    copy.rebuildIndices();
    expect(copy.vertices.length).toBe(9);

    const welded = weldCloseVerticesSafe(copy, 0.005);
    expect(welded.mergedCount).toBe(1);
    expect(welded.mesh.vertices.length).toBe(8);
    expect(computeMeshSignedVolume(welded.mesh.toJSON())).toBeCloseTo(8.0, 2);
  });

  it('evaluates UNION of a box and UV sphere cleanly with minimal n-gons only at the seam', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const sphereB = createUVSphereMesh(1.0, 14, 10).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      sphereB,
      { operation: 'union', targetObjectId: 'cutter', solver: 'exact', materialHandling: 'transfer' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    const vol = computeMeshSignedVolume(res.mesh);
    // Half of sphere protrudes past x=1 => ≈ 8 + 2.09 = 10.09
    expect(vol).toBeGreaterThan(9.5);
    expect(vol).toBeLessThan(10.6);

    // Must not shatter flat cube faces into dozens of radiating BSP fan n-gons
    expect(res.diagnostic.ngonCount).toBeLessThanOrEqual(10);

    // Opposite untouched cube face (x = -1) must remain a single exact 4-vertex quad
    const fused = EditableMesh.fromJSON(res.mesh);
    const backFaces = fused.faces.filter((face) =>
      face.vertexIds.every((vid) => Math.abs((fused.getVertex(vid)?.position[0] ?? 99) + 1) < 1e-4),
    );
    expect(backFaces.length).toBe(1);
    expect(backFaces[0].vertexIds.length).toBe(4);
  });

  it('keeps UNION of a box and corner-offset UV sphere clean (no 47 radiating n-gons)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const sphereB = createUVSphereMesh(1.0, 16, 12).toJSON();

    const res = evaluateBooleanModifier(
      boxA,
      sphereB,
      { operation: 'union', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [0.85, 0.25, 0.85], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    const vol = computeMeshSignedVolume(res.mesh);
    expect(vol).toBeGreaterThan(8.5);
    expect(vol).toBeLessThan(12.2);
    // Previously shattered into 47+ n-gons; now only seam faces should be n-gons
    expect(res.diagnostic.ngonCount).toBeLessThanOrEqual(16);

    // Log counts for verification in test output
    // Non-intersected faces of the cube (back x=-1, bottom y=-1, far z=-1) must remain single exact quads
    const fused = EditableMesh.fromJSON(res.mesh);
    const bottomFaces = fused.faces.filter((face) =>
      face.vertexIds.every((vid) => Math.abs((fused.getVertex(vid)?.position[1] ?? 99) + 1) < 1e-4),
    );
    expect(bottomFaces.length).toBe(1);
    expect(bottomFaces[0].vertexIds.length).toBe(4);
  });

  it('merges overlapping boxes UNION into clean minimal faces without flat-face shatter', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // x in [-1, 1]
    const boxB = createBoxMesh(2, 2, 2).toJSON(); // x in [0, 2]

    const res = evaluateBooleanModifier(
      boxA,
      boxB,
      { operation: 'union', targetObjectId: 'cutter', solver: 'exact' },
      'mod_bool',
      {
        ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        cutterTransform: { id: 'b', position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      },
    );

    expect(res.diagnostic.status).toBe('ok');
    expect(computeMeshSignedVolume(res.mesh)).toBeCloseTo(12.0, 3);
    expect(res.diagnostic.ngonCount).toBe(0);
    // 2 end caps + 4 top/bottom/front/back strips (1 per box side) = 10 clean quads
    expect(res.mesh.faces.length).toBe(10);
  });
});
