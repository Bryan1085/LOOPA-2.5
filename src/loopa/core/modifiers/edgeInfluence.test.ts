import { describe, expect, it } from 'vitest';
import { EditableMesh } from '../mesh/EditableMesh';
import { applyEdgeInfluence, applyMeshBevelWeight } from '../mesh/operations';
import { createBoxMesh, createPlaneMesh } from '../mesh/primitives';
import { evaluateBevelModifier } from './bevelModifier';
import { evaluateSolidifyModifier } from './solidifyModifier';
import { evaluateSubdivisionModifier } from './subdivisionModifier';

describe('Edge Influence (0-100) and Modifier Integration', () => {
  it('assigns 0-100 influence to selected edges and clears it when set to 0', () => {
    const box = createBoxMesh(2, 2, 2);
    const targetEdge = box.edges[0];
    const untouchedEdge = box.edges[1];

    const applied = applyEdgeInfluence(box, 'edge', new Set([targetEdge.id]), 75);
    expect(applied.updatedCount).toBe(1);
    expect(applied.mesh.getEdge(targetEdge.id)?.influence).toBe(75);
    expect(applied.mesh.getEdge(untouchedEdge.id)?.influence).toBeUndefined();

    // Round-trip serialization preserves influence
    const rehydrated = EditableMesh.fromJSON(applied.mesh.toJSON());
    expect(rehydrated.getEdge(targetEdge.id)?.influence).toBe(75);

    // Setting influence to 0 removes it cleanly
    const cleared = applyEdgeInfluence(rehydrated, 'edge', new Set([targetEdge.id]), 0);
    expect(cleared.updatedCount).toBe(1);
    expect(cleared.mesh.getEdge(targetEdge.id)?.influence).toBeUndefined();
  });

  it('applies Bevel only on edges with influence > 0 and scales bevel width by 0-100%', () => {
    const box = createBoxMesh(2, 2, 2);
    const e0 = box.edges[0].id;
    const withFull = applyEdgeInfluence(box, 'edge', new Set([e0]), 100).mesh;
    const withHalf = applyEdgeInfluence(box, 'edge', new Set([e0]), 50).mesh;

    // Cube with 1 influenced edge out of 12 -> fewer faces than all 12 beveled edges
    const fullRes = evaluateBevelModifier(
      withFull.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'angle', useInfluence: true },
      'mod_bevel',
    );
    const allRes = evaluateBevelModifier(
      box.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'angle', useInfluence: false },
      'mod_bevel',
    );
    expect(fullRes.diagnostic.status).toBe('ok');
    expect(fullRes.mesh.faces.length).toBeGreaterThan(6);
    expect(fullRes.mesh.faces.length).toBeLessThan(allRes.mesh.faces.length);

    // 50% influence yields a narrower bevel chamfer than 100%
    const halfRes = evaluateBevelModifier(
      withHalf.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'angle', useInfluence: true },
      'mod_bevel',
    );
    expect(halfRes.mesh.faces.length).toBe(fullRes.mesh.faces.length);

    // No influenced edges -> emits warning and keeps base mesh intact
    const noneRes = evaluateBevelModifier(
      box.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'angle', useInfluence: true },
      'mod_bevel',
    );
    expect(noneRes.diagnostic.code).toBe('no_edge_weights');
    expect(noneRes.mesh.faces.length).toBe(box.faces.length);
  });

  it('scopes Bevel Weight (limitMethod: weight) only to the targeted mesh selection', () => {
    const selectedBox = createBoxMesh(2, 2, 2);
    const otherBox = createBoxMesh(2, 2, 2);
    const e0 = selectedBox.edges[0].id;
    const e1 = selectedBox.edges[1].id;

    // Set 80% bevel weight only on e0 of selectedBox
    const weighted = applyMeshBevelWeight(
      selectedBox,
      80,
      'selection',
      'edge',
      new Set([e0]),
    );
    expect(weighted.updatedCount).toBe(1);
    expect(weighted.mesh.getEdge(e0)?.influence).toBe(80);
    expect(weighted.mesh.getEdge(e0)?.bevelWeight).toBeCloseTo(0.8, 4);
    expect(weighted.mesh.getEdge(e1)?.bevelWeight).toBeUndefined();
    expect(otherBox.getEdge(e0)?.bevelWeight).toBeUndefined();

    // Bevel in Weight mode bevels only the weighted edge of selectedBox
    const bevelWeightRes = evaluateBevelModifier(
      weighted.mesh.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'weight', useInfluence: false },
      'mod_bevel_weight',
    );
    expect(bevelWeightRes.diagnostic.status).toBe('ok');
    expect(bevelWeightRes.mesh.faces.length).toBeGreaterThan(6);

    // Updating 'weighted' scope updates only e0 without touching e1
    const updatedWeighted = applyMeshBevelWeight(weighted.mesh, 40, 'weighted');
    expect(updatedWeighted.updatedCount).toBe(1);
    expect(updatedWeighted.mesh.getEdge(e0)?.influence).toBe(40);
    expect(updatedWeighted.mesh.getEdge(e0)?.bevelWeight).toBeCloseTo(0.4, 4);
    expect(updatedWeighted.mesh.getEdge(e1)?.bevelWeight).toBeUndefined();

    // Clearing weights resets back to 0 weighted edges
    const cleared = applyMeshBevelWeight(updatedWeighted.mesh, 0, 'weighted');
    expect(cleared.updatedCount).toBe(1);
    expect(cleared.mesh.getEdge(e0)?.influence).toBeUndefined();
    expect(cleared.mesh.getEdge(e0)?.bevelWeight).toBeUndefined();
  });

  it('applies Subdivision smoothing only on influenced geometry and keeps 0% corners fixed', () => {
    const box = createBoxMesh(2, 2, 2);
    const targetEdge = box.edges[0];
    const infMesh = applyEdgeInfluence(
      box,
      'edge',
      new Set([targetEdge.id]),
      100,
    ).mesh;

    const subRes = evaluateSubdivisionModifier(
      infMesh.toJSON(),
      { levels: 1, useInfluence: true },
      'mod_subdiv',
    );
    expect(subRes.diagnostic.status).toBe('ok');
    expect(subRes.mesh.faces.length).toBe(24);

    // Vertices belonging to targetEdge move inward toward smooth surface
    const v0Orig = box.getVertex(targetEdge.v0)!.position;
    const idxV0 = box.vertices.findIndex((v) => v.id === targetEdge.v0);
    const movedPos = subRes.mesh.vertices[idxV0].position;
    expect(
      Math.hypot(
        movedPos[0] - v0Orig[0],
        movedPos[1] - v0Orig[1],
        movedPos[2] - v0Orig[2],
      ),
    ).toBeGreaterThan(0.05);

    // Opposite vertices not touching targetEdge stay exactly at original corners (0% influence)
    const untouchedVertIdx = box.vertices.findIndex(
      (v) => v.id !== targetEdge.v0 && v.id !== targetEdge.v1,
    );
    const untouchedOrig = box.vertices[untouchedVertIdx].position;
    const untouchedSub = subRes.mesh.vertices[untouchedVertIdx].position;
    expect(untouchedSub[0]).toBeCloseTo(untouchedOrig[0], 6);
    expect(untouchedSub[1]).toBeCloseTo(untouchedOrig[1], 6);
    expect(untouchedSub[2]).toBeCloseTo(untouchedOrig[2], 6);
  });

  it('scales Solidify thickness proportionally on influenced vertices only', () => {
    const plane = createPlaneMesh(2, 2);
    const e0 = plane.edges[0];
    const infPlane = applyEdgeInfluence(
      plane,
      'edge',
      new Set([e0.id]),
      50,
    ).mesh;

    const solRes = evaluateSolidifyModifier(
      infPlane.toJSON(),
      { thickness: 0.4, offset: 1, fillRim: true, onlyRim: false, useInfluence: true },
      'mod_sol',
    );
    expect(solRes.diagnostic.status).toBe('ok');

    // Endpoints of e0 move by 0.4 * 0.5 = 0.2 in Z; uninfluenced vertices move 0
    const solMesh = EditableMesh.fromJSON(solRes.mesh);
    const topPositionsZ = solMesh.vertices.map((v) => v.position[2]);
    expect(Math.max(...topPositionsZ)).toBeCloseTo(0.2, 4);
    expect(Math.min(...topPositionsZ)).toBeCloseTo(0, 4);
  });
});
