import { describe, expect, it } from 'vitest';
import { EditableMesh, Vec3 } from '../mesh/EditableMesh';
import { subdivideMesh } from '../mesh/advancedOperations';
import { loopCutMesh } from '../mesh/loopCut';
import { applyMeshBevelWeight } from '../mesh/operations';
import { createBoxMesh } from '../mesh/primitives';
import { createProjectFromTemplate, normalizeProjectHierarchy } from '../project/hierarchy';
import { evaluateBevelModifier } from './bevelModifier';
import { applySingleModifierToMesh, evaluateObjectModifiers } from './evaluateModifiers';
import { createDefaultBevelParams, ModifierSlot } from './types';

function assertValidClosedManifoldMesh(mesh: EditableMesh, label = 'mesh') {
  expect(mesh.vertices.length, `${label}: should have vertices`).toBeGreaterThanOrEqual(4);
  expect(mesh.faces.length, `${label}: should have faces`).toBeGreaterThanOrEqual(4);

  // 1. No orphan vertices
  for (const v of mesh.vertices) {
    const incFaces = mesh.getFacesForVertex(v.id);
    expect(
      incFaces.length,
      `${label}: vertex ${v.id} at [${v.position.join(',')}] should belong to >= 3 faces`,
    ).toBeGreaterThanOrEqual(3);
  }

  // 2. No duplicate face vertex sets & no degenerate faces
  const faceKeys = new Set<string>();
  const directedEdges = new Set<string>();

  for (const f of mesh.faces) {
    expect(f.vertexIds.length, `${label}: face ${f.id} >= 3 verts`).toBeGreaterThanOrEqual(3);
    expect(new Set(f.vertexIds).size, `${label}: face ${f.id} unique verts`).toBe(
      f.vertexIds.length,
    );
    const key = [...f.vertexIds].sort().join('|');
    expect(faceKeys.has(key), `${label}: duplicate face ${key}`).toBe(false);
    faceKeys.add(key);

    const n = f.vertexIds.length;
    for (let i = 0; i < n; i++) {
      const a = f.vertexIds[i];
      const b = f.vertexIds[(i + 1) % n];
      const pa = mesh.getVertex(a)!.position;
      const pb = mesh.getVertex(b)!.position;
      const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]);
      expect(len, `${label}: zero-length edge ${a}->${b} on face ${f.id}`).toBeGreaterThan(1e-5);

      const dirKey = `${a}->${b}`;
      expect(
        directedEdges.has(dirKey),
        `${label}: inconsistent winding / non-manifold directed edge ${dirKey}`,
      ).toBe(false);
      directedEdges.add(dirKey);
    }
  }

  // 3. Every edge is watertight & manifold (exactly 2 adjacent faces with opposite winding)
  for (const e of mesh.edges) {
    const adj = mesh.getFacesForEdge(e.id);
    expect(
      adj.length,
      `${label}: edge ${e.id} (${e.v0}..${e.v1}) should have exactly 2 adjacent faces, got ${adj.length}`,
    ).toBe(2);
    expect(
      directedEdges.has(`${e.v0}->${e.v1}`) && directedEdges.has(`${e.v1}->${e.v0}`),
      `${label}: edge ${e.id} opposite half-edges missing`,
    ).toBe(true);
  }
}

function edgeMidpoint(mesh: EditableMesh, edgeId: string): Vec3 {
  const e = mesh.getEdge(edgeId)!;
  const a = mesh.getVertex(e.v0)!.position;
  const b = mesh.getVertex(e.v1)!.position;
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
}

function signedDistanceFromOriginalEdge(p: Vec3, a: Vec3, b: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap: Vec3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const abLen = Math.hypot(ab[0], ab[1], ab[2]);
  const cross = [
    ap[1] * ab[2] - ap[2] * ab[1],
    ap[2] * ab[0] - ap[0] * ab[2],
    ap[0] * ab[1] - ap[1] * ab[0],
  ];
  return Math.hypot(cross[0], cross[1], cross[2]) / abLen;
}

describe('Bevel Weight Blender Compatibility Diagnostics (PRUEBA 1-9)', () => {
  it('PRUEBA 1: Selective bevel on 4 top edges of a cube leaves bottom edges sharp & manifold', () => {
    const box = createBoxMesh(2, 2, 2); // [-1, 1]^3
    const topEdges = box.edges.filter((e) => {
      const mid = edgeMidpoint(box, e.id);
      return mid[2] > 0.99;
    });
    expect(topEdges).toHaveLength(4);

    const weighted = applyMeshBevelWeight(
      box,
      100,
      'selection',
      'edge',
      new Set(topEdges.map((e) => e.id)),
    ).mesh;

    const res = evaluateBevelModifier(
      weighted.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'weight', clampOverlap: true },
      'mod_bevel',
    );
    expect(res.diagnostic.status).toBe('ok');
    const out = EditableMesh.fromJSON(res.mesh);
    assertValidClosedManifoldMesh(out, 'PRUEBA 1 top4');

    // Bottom 4 edges should remain completely un-beveled at z = -1
    const bottomEdges = out.edges.filter((e) => {
      const a = out.getVertex(e.v0)!.position;
      const b = out.getVertex(e.v1)!.position;
      return Math.abs(a[2] + 1) < 1e-5 && Math.abs(b[2] + 1) < 1e-5;
    });
    expect(bottomEdges).toHaveLength(4);

    // Top 4 edges chamfered by exactly 0.2: top face inset to [-0.8, 0.8]^2 at z = +1
    const topFace = out.faces.find((f) => {
      const c = out.computeCentroid(f.vertexIds)!;
      return c[2] > 0.99;
    });
    expect(topFace).toBeDefined();
    for (const vid of topFace!.vertexIds) {
      const p = out.getVertex(vid)!.position;
      expect(Math.abs(p[0])).toBeCloseTo(0.8, 4);
      expect(Math.abs(p[1])).toBeCloseTo(0.8, 4);
      expect(p[2]).toBeCloseTo(1, 4);
    }
  });

  it('PRUEBA 2: Mixed bevel weights (1.0, 0.5, 0.0) on cube produce exact proportional widths and valid corners', () => {
    const box = createBoxMesh(2, 2, 2);
    // Pick 4 vertical edges or 2 top + 2 bottom + 0 rest:
    // Case A: top-front (y=+1,z=+1) & top-back (y=-1,z=+1) weight 1.0,
    //         top-left (x=-1,z=+1) & top-right (x=+1,z=+1) weight 0.5,
    //         all others 0.0!
    // This tests adjacent unequal weights AND zero-weight edges at every top corner!
    const topFront = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[1] > 0.99;
    })!;
    const topBack = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[1] < -0.99;
    })!;
    const topLeft = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[0] < -0.99;
    })!;
    const topRight = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[0] > 0.99;
    })!;

    let mesh = applyMeshBevelWeight(box, 100, 'selection', 'edge', new Set([topFront.id, topBack.id])).mesh;
    mesh = applyMeshBevelWeight(mesh, 50, 'selection', 'edge', new Set([topLeft.id, topRight.id])).mesh;

    // Verify unselected edges kept their independent weights!
    expect(mesh.getEdge(topFront.id)?.bevelWeight).toBeCloseTo(1.0, 4);
    expect(mesh.getEdge(topBack.id)?.bevelWeight).toBeCloseTo(1.0, 4);
    expect(mesh.getEdge(topLeft.id)?.bevelWeight).toBeCloseTo(0.5, 4);
    expect(mesh.getEdge(topRight.id)?.bevelWeight).toBeCloseTo(0.5, 4);

    const res = evaluateBevelModifier(
      mesh.toJSON(),
      { amount: 0.2, segments: 1, limitMethod: 'weight', clampOverlap: true },
      'mod_bevel',
    );
    expect(res.diagnostic.status).toBe('ok');
    const out = EditableMesh.fromJSON(res.mesh);
    assertValidClosedManifoldMesh(out, 'PRUEBA 2 mixed adjacent');

    // Top face vertices should be inset by 0.10 in X (from 0.5 weight on left/right) and 0.20 in Y (from 1.0 weight on front/back)
    const topFace = out.faces.find((f) => out.computeCentroid(f.vertexIds)![2] > 0.99)!;
    for (const vid of topFace.vertexIds) {
      const p = out.getVertex(vid)!.position;
      expect(Math.abs(p[0])).toBeCloseTo(0.9, 4); // 1.0 - 0.2*0.5
      expect(Math.abs(p[1])).toBeCloseTo(0.8, 4); // 1.0 - 0.2*1.0
      expect(p[2]).toBeCloseTo(1.0, 4);
    }

    // Check vertical drop on front face (y=+1, touched by weight=1.0 -> drop 0.2 to z=0.8) vs right face (x=+1, touched by weight=0.5 -> drop 0.1 to z=0.9)!
    // Check that front face and right face do NOT share skewed impossible split on the corner edge!
    const frontFace = out.faces.find((f) => out.computeCentroid(f.vertexIds)![1] > 0.99)!;
    const rightFace = out.faces.find((f) => out.computeCentroid(f.vertexIds)![0] > 0.99)!;
    const frontTopZ = Math.max(
      ...frontFace.vertexIds.map((id) => out.getVertex(id)!.position[2]),
    );
    const rightTopZ = Math.max(
      ...rightFace.vertexIds.map((id) => out.getVertex(id)!.position[2]),
    );
    expect(frontTopZ).toBeCloseTo(0.8, 4);
    expect(rightTopZ).toBeCloseTo(0.9, 4);
  });

  it('PRUEBA 2b: Two bevel edges meeting an unweighted vertical edge at a corner with unequal weights (1.0 vs 0.5)', () => {
    const box = createBoxMesh(2, 2, 2);
    // Corner at (+1, +1, +1): front-top (y=+1,z=+1) has w=1.0, right-top (x=+1,z=+1) has w=0.5, vertical (+1,+1,z) has w=0.0
    const frontTop = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[1] > 0.99;
    })!;
    const rightTop = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[0] > 0.99;
    })!;
    let mesh = applyMeshBevelWeight(box, 100, 'selection', 'edge', new Set([frontTop.id])).mesh;
    mesh = applyMeshBevelWeight(mesh, 50, 'selection', 'edge', new Set([rightTop.id])).mesh;

    const res = evaluateBevelModifier(
      mesh.toJSON(),
      { amount: 0.2, segments: 2, limitMethod: 'weight', clampOverlap: true },
      'mod_bevel',
    );
    expect(res.diagnostic.status).toBe('ok');
    const out = EditableMesh.fromJSON(res.mesh);
    assertValidClosedManifoldMesh(out, 'PRUEBA 2b unequal corner seg2');
  });

  it('PRUEBA 6: Segments 1, 2, 3, 5, and 8 all succeed cleanly on Weight bevel', () => {
    const box = createBoxMesh(2, 2, 2);
    const eIds = box.edges.slice(0, 4).map((e) => e.id);
    const weighted = applyMeshBevelWeight(box, 100, 'selection', 'edge', new Set(eIds)).mesh;

    for (const segs of [1, 2, 3, 5, 8]) {
      const res = evaluateBevelModifier(
        weighted.toJSON(),
        { amount: 0.15, segments: segs, limitMethod: 'weight', clampOverlap: true },
        'mod_bevel',
      );
      expect(res.diagnostic.status, `segments=${segs}`).toBe('ok');
      const out = EditableMesh.fromJSON(res.mesh);
      assertValidClosedManifoldMesh(out, `PRUEBA 6 segs=${segs}`);
    }
  });

  it('PRUEBA 7: 3 converging weighted edges at a corner (both uniform and mixed weights)', () => {
    const box = createBoxMesh(2, 2, 2);
    // Find vertex (+1, +1, +1) and its 3 incident edges
    const cornerV = box.vertices.find(
      (v) => v.position[0] > 0.9 && v.position[1] > 0.9 && v.position[2] > 0.9,
    )!;
    const incEdges = box.getEdgesForVertex(cornerV.id);
    expect(incEdges).toHaveLength(3);

    // Uniform 1.0 on 3 converging edges with 1, 2, 3, 5 segments
    const uniformMesh = applyMeshBevelWeight(
      box,
      100,
      'selection',
      'edge',
      new Set(incEdges),
    ).mesh;

    for (const segs of [1, 2, 3, 5]) {
      const res = evaluateBevelModifier(
        uniformMesh.toJSON(),
        { amount: 0.2, segments: segs, limitMethod: 'weight', clampOverlap: true },
        'mod_bevel',
      );
      expect(res.diagnostic.status).toBe('ok');
      assertValidClosedManifoldMesh(EditableMesh.fromJSON(res.mesh), `PRUEBA 7 uniform seg=${segs}`);
    }

    // Mixed weights on the 3 converging edges: 1.0, 0.5, 0.25
    let mixedMesh = applyMeshBevelWeight(box, 100, 'selection', 'edge', new Set([incEdges[0]])).mesh;
    mixedMesh = applyMeshBevelWeight(mixedMesh, 50, 'selection', 'edge', new Set([incEdges[1]])).mesh;
    mixedMesh = applyMeshBevelWeight(mixedMesh, 25, 'selection', 'edge', new Set([incEdges[2]])).mesh;

    for (const segs of [1, 2, 3]) {
      const res = evaluateBevelModifier(
        mixedMesh.toJSON(),
        { amount: 0.2, segments: segs, limitMethod: 'weight', clampOverlap: true },
        'mod_bevel',
      );
      expect(res.diagnostic.status).toBe('ok');
      assertValidClosedManifoldMesh(EditableMesh.fromJSON(res.mesh), `PRUEBA 7 mixed seg=${segs}`);
    }
  });

  it('PRUEBA 7b: 4 converging weighted edges on vertex valence 4', () => {
    const box = createBoxMesh(2, 2, 2);
    const e0 = box.edges[0].id;
    const cut1 = loopCutMesh(box, { edgeId: e0, cuts: 1, slide: 0 }).result.mesh;
    // Find another orthogonal edge to cut -> creates valence-4 poles on top/bottom faces
    const orthoEdge = cut1.edges.find((e) => {
      const fAdj = cut1.getFacesForEdge(e.id);
      return fAdj.length === 2 && edgeMidpoint(cut1, e.id)[2] > 0.99;
    })!;
    const cut2 = loopCutMesh(cut1, { edgeId: orthoEdge.id, cuts: 1, slide: 0 }).result.mesh;
    const poleV = cut2.vertices.find(
      (v) => cut2.getEdgesForVertex(v.id).length === 4,
    )!;
    expect(poleV).toBeDefined();
    const poleEdges = cut2.getEdgesForVertex(poleV.id);
    const weighted = applyMeshBevelWeight(cut2, 100, 'selection', 'edge', new Set(poleEdges)).mesh;

    const res = evaluateBevelModifier(
      weighted.toJSON(),
      { amount: 0.1, segments: 2, limitMethod: 'weight', clampOverlap: true },
      'mod_bevel',
    );
    expect(res.diagnostic.status).toBe('ok');
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(res.mesh), 'PRUEBA 7b 4-converging');
  });

  it('PRUEBA 3 & 4: Deselected components still bevel by stored weights, and live edits scale single edge cleanly', () => {
    const box = createBoxMesh(2, 2, 2);
    const topFront = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[1] > 0.99;
    })!;
    const topBack = box.edges.find((e) => {
      const m = edgeMidpoint(box, e.id);
      return m[2] > 0.99 && m[1] < -0.99;
    })!;

    // Assign weight 1.0 to two parallel edges, then evaluate with EMPTY selection (as in Object mode / deselected)
    const mesh1 = applyMeshBevelWeight(
      box,
      100,
      'selection',
      'edge',
      new Set([topFront.id, topBack.id]),
    ).mesh;

    const bevelMod: ModifierSlot = {
      id: 'mod_bevel_3_4',
      type: 'bevel',
      name: 'Bevel',
      enabled: true,
      showInViewport: true,
      params: { ...createDefaultBevelParams(), amount: 0.2, segments: 1, limitMethod: 'weight' },
    };

    const eval1 = evaluateObjectModifiers(mesh1.toJSON(), [bevelMod]);
    expect(eval1.hasActiveModifiers).toBe(true);
    const out1 = EditableMesh.fromJSON(eval1.mesh);
    assertValidClosedManifoldMesh(out1, 'PRUEBA 3 empty selection');
    const top1 = out1.faces.find((f) => out1.computeCentroid(f.vertexIds)![2] > 0.99)!;
    for (const vid of top1.vertexIds) {
      expect(Math.abs(out1.getVertex(vid)!.position[1])).toBeCloseTo(0.8, 4);
    }

    // PRUEBA 4: Modify ONLY topFront weight from 1.0 -> 0.25 (25%); topBack must stay 1.0
    const mesh2 = applyMeshBevelWeight(
      mesh1,
      25,
      'selection',
      'edge',
      new Set([topFront.id]),
    ).mesh;
    expect(mesh2.getEdge(topFront.id)?.bevelWeight).toBeCloseTo(0.25, 4);
    expect(mesh2.getEdge(topBack.id)?.bevelWeight).toBeCloseTo(1.0, 4);

    const eval2 = evaluateObjectModifiers(mesh2.toJSON(), [bevelMod]);
    const out2 = EditableMesh.fromJSON(eval2.mesh);
    assertValidClosedManifoldMesh(out2, 'PRUEBA 4 live weight 1.0 -> 0.25');
    const top2 = out2.faces.find((f) => out2.computeCentroid(f.vertexIds)![2] > 0.99)!;
    const ys = top2.vertexIds.map((vid) => out2.getVertex(vid)!.position[1]);
    expect(Math.max(...ys)).toBeCloseTo(0.95, 4); // 1.0 - 0.20 * 0.25
    expect(Math.min(...ys)).toBeCloseTo(-0.8, 4); // 1.0 - 0.20 * 1.0 (unchanged)
  });

  it('PRUEBA 5: Switching Limit Method (Angle <-> Weight <-> None) preserves stored edge bevelWeight', () => {
    const box = createBoxMesh(2, 2, 2);
    const topEdge = box.edges.find((e) => edgeMidpoint(box, e.id)[2] > 0.99)!;
    const weighted = applyMeshBevelWeight(box, 60, 'selection', 'edge', new Set([topEdge.id])).mesh;

    const baseJson = weighted.toJSON();
    const angleRes = evaluateObjectModifiers(baseJson, [
      {
        id: 'm1',
        type: 'bevel',
        name: 'Bevel',
        enabled: true,
        showInViewport: true,
        params: { ...createDefaultBevelParams(), amount: 0.1, segments: 2, limitMethod: 'angle', angleLimit: 30 },
      },
    ]);
    // Cube has 12 90° edges -> Angle bevels all 12
    expect(angleRes.mesh.faces.length).toBeGreaterThan(20);
    // Stored base mesh edge weights must never be destroyed when switching to Angle
    expect(baseJson.edges.find((e) => e.id === topEdge.id)?.bevelWeight).toBeCloseTo(0.6, 4);

    const weightRes = evaluateObjectModifiers(baseJson, [
      {
        id: 'm1',
        type: 'bevel',
        name: 'Bevel',
        enabled: true,
        showInViewport: true,
        params: { ...createDefaultBevelParams(), amount: 0.1, segments: 2, limitMethod: 'weight' },
      },
    ]);
    // Weight bevels only the 1 weighted edge -> significantly fewer faces than Angle (all 12 edges)
    expect(weightRes.mesh.faces.length).toBeLessThan(angleRes.mesh.faces.length);
    expect(weightRes.mesh.faces.length).toBeGreaterThan(baseJson.faces.length);
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(weightRes.mesh), 'PRUEBA 5 switch back to weight');
  });

  it('PRUEBA 6b: Profile (0.25 vs 0.85), Harden Normals, and Clamp Overlap integrate with Weight', () => {
    const box = createBoxMesh(2, 2, 2);
    const topEdges = box.edges.filter((e) => edgeMidpoint(box, e.id)[2] > 0.99).map((e) => e.id);
    const weighted = applyMeshBevelWeight(box, 100, 'selection', 'edge', new Set(topEdges)).mesh;

    const concave = evaluateBevelModifier(
      weighted.toJSON(),
      { amount: 0.2, segments: 4, profile: 0.25, limitMethod: 'weight', hardenNormals: true, clampOverlap: true },
      'm_prof',
    );
    const convex = evaluateBevelModifier(
      weighted.toJSON(),
      { amount: 0.2, segments: 4, profile: 0.85, limitMethod: 'weight', hardenNormals: true, clampOverlap: true },
      'm_prof',
    );
    expect(concave.diagnostic.status).toBe('ok');
    expect(convex.diagnostic.status).toBe('ok');
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(concave.mesh), 'PRUEBA 6b concave');
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(convex.mesh), 'PRUEBA 6b convex');

    // Convex profile pushes intermediate top-ring vertices further outward than concave profile
    const avgTopRadius = (m: EditableMesh) => {
      const topVerts = m.vertices.filter((v) => v.position[2] > 0.5);
      return (
        topVerts.reduce(
          (sum, v) => sum + Math.hypot(v.position[0], v.position[1], v.position[2]),
          0,
        ) / topVerts.length
      );
    };
    expect(avgTopRadius(EditableMesh.fromJSON(convex.mesh))).toBeGreaterThan(
      avgTopRadius(EditableMesh.fromJSON(concave.mesh)),
    );

    // Clamp Overlap prevents extreme width from self-intersecting / inverting
    const clamped = evaluateBevelModifier(
      weighted.toJSON(),
      { amount: 5.0, segments: 2, limitMethod: 'weight', clampOverlap: true },
      'm_clamp',
    );
    expect(clamped.diagnostic.status).toBe('ok');
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(clamped.mesh), 'PRUEBA 6b clampOverlap');
  });

  it('PRUEBA 8: Project save/reload JSON round-trip preserves bevelWeight and Weight Bevel modifier', () => {
    const project = createProjectFromTemplate({ name: 'Cube Save Test', templateId: 'cube' });
    const scene0 = project.scenes[0];
    const obj = scene0.objects.find((o) => o.objectType === 'mesh')!;
    const mesh = EditableMesh.fromJSON(obj.mesh);
    const e0 = mesh.edges[0].id;
    const e1 = mesh.edges[1].id;
    let updated = applyMeshBevelWeight(mesh, 80, 'selection', 'edge', new Set([e0])).mesh;
    updated = applyMeshBevelWeight(updated, 35, 'selection', 'edge', new Set([e1])).mesh;

    const savedProject = {
      ...project,
      scenes: project.scenes.map((sc, idx) =>
        idx === 0
          ? {
              ...sc,
              objects: sc.objects.map((o) =>
                o.id === obj.id
                  ? {
                      ...o,
                      mesh: updated.toJSON(),
                      modifiers: [
                        {
                          id: 'bevel_saved',
                          type: 'bevel' as const,
                          name: 'Bevel',
                          enabled: true,
                          showInViewport: true,
                          params: { ...createDefaultBevelParams(), amount: 0.12, segments: 3, limitMethod: 'weight' as const },
                        },
                      ],
                    }
                  : o,
              ),
            }
          : sc,
      ),
    };

    const reloaded = normalizeProjectHierarchy(JSON.parse(JSON.stringify(savedProject)));
    const reloadedObj = reloaded.scenes[0].objects.find((o) => o.id === obj.id)!;
    const reloadedMesh = EditableMesh.fromJSON(reloadedObj.mesh);
    expect(reloadedMesh.getEdge(e0)?.bevelWeight).toBeCloseTo(0.8, 4);
    expect(reloadedMesh.getEdge(e1)?.bevelWeight).toBeCloseTo(0.35, 4);
    expect(reloadedMesh.getEdge(mesh.edges[2].id)?.bevelWeight).toBeUndefined();

    const evalRes = evaluateObjectModifiers(reloadedObj.mesh, reloadedObj.modifiers);
    expect(evalRes.hasActiveModifiers).toBe(true);
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(evalRes.mesh), 'PRUEBA 8 reloaded');
  });

  it('PRUEBA 9: Disabling or removing Bevel restores exact unmodified base geometry; Apply bakes geometry', () => {
    const box = createBoxMesh(2, 2, 2);
    const topEdges = box.edges.filter((e) => edgeMidpoint(box, e.id)[2] > 0.99).map((e) => e.id);
    const weighted = applyMeshBevelWeight(box, 100, 'selection', 'edge', new Set(topEdges)).mesh;
    const baseJson = weighted.toJSON();

    const mod: ModifierSlot = {
      id: 'mod_9',
      type: 'bevel',
      name: 'Bevel',
      enabled: true,
      showInViewport: true,
      params: { ...createDefaultBevelParams(), amount: 0.15, segments: 2, limitMethod: 'weight' },
    };

    const activeRes = evaluateObjectModifiers(baseJson, [mod]);
    expect(activeRes.mesh.faces.length).toBeGreaterThan(baseJson.faces.length);

    // Disable modifier -> exact unmodified base geometry returned, weights preserved
    const disabledRes = evaluateObjectModifiers(baseJson, [{ ...mod, enabled: false }]);
    expect(disabledRes.hasActiveModifiers).toBe(false);
    expect(disabledRes.mesh.vertices.length).toBe(baseJson.vertices.length);
    expect(disabledRes.mesh.faces.length).toBe(baseJson.faces.length);
    expect(EditableMesh.fromJSON(baseJson).getEdge(topEdges[0])?.bevelWeight).toBeCloseTo(1.0, 4);

    // Remove modifier -> exact unmodified base geometry
    const removedRes = evaluateObjectModifiers(baseJson, []);
    expect(removedRes.mesh.faces.length).toBe(baseJson.faces.length);

    // Apply modifier -> bakes real bevel geometry permanently
    const applyRes = applySingleModifierToMesh(baseJson, [mod], mod.id);
    expect(applyRes.success).toBe(true);
    expect(applyRes.remainingModifiers).toHaveLength(0);
    expect(applyRes.mesh!.faces.length).toBe(activeRes.mesh.faces.length);
    assertValidClosedManifoldMesh(EditableMesh.fromJSON(applyRes.mesh!), 'PRUEBA 9 applied');
  });

  it('Topology updates (Subdivide / Loop Cut) preserve bevelWeight on split edges', () => {
    const box = createBoxMesh(2, 2, 2);
    const targetEdge = box.edges[0];
    const weighted = applyMeshBevelWeight(box, 75, 'selection', 'edge', new Set([targetEdge.id])).mesh;

    // Subdivide selected weighted edge -> both resulting sub-edges should retain bevelWeight = 0.75
    const sub = subdivideMesh(weighted, 'edge', new Set([targetEdge.id]), {
      cuts: 1,
      smoothness: 0,
      fractal: 0,
    });
    const weightedSubEdges = sub.mesh.edges.filter(
      (e) => typeof e.bevelWeight === 'number' && Math.abs(e.bevelWeight - 0.75) < 1e-4,
    );
    expect(weightedSubEdges).toHaveLength(2);

    // Loop Cut crossing a weighted edge preserves its bevelWeight on both split halves
    const cut = loopCutMesh(weighted, { edgeId: targetEdge.id, cuts: 1, slide: 0 }).result.mesh;
    const weightedCutEdges = cut.edges.filter(
      (e) => typeof e.bevelWeight === 'number' && Math.abs(e.bevelWeight - 0.75) < 1e-4,
    );
    expect(weightedCutEdges).toHaveLength(2);
  });

  it('Limit Method None bevels all manifold edges regardless of angle or weight', () => {
    const box = createBoxMesh(2, 2, 2);
    const e0 = box.edges[0].id;
    const cut = loopCutMesh(box, { edgeId: e0, cuts: 1, slide: 0 }).result.mesh;
    // Coplanar loop cut edges have dihedral angle 0°! Angle=30 skips them; None must bevel them too
    const noneRes = evaluateBevelModifier(
      cut.toJSON(),
      { amount: 0.05, segments: 1, limitMethod: 'none', clampOverlap: true },
      'mod_bevel',
    );
    const angleRes = evaluateBevelModifier(
      cut.toJSON(),
      { amount: 0.05, segments: 1, limitMethod: 'angle', angleLimit: 30, clampOverlap: true },
      'mod_bevel',
    );
    expect(noneRes.mesh.faces.length).toBeGreaterThan(angleRes.mesh.faces.length);
  });
});
