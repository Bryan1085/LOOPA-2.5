import { describe, expect, it } from 'vitest';
import { EditableMesh } from './EditableMesh';
import { applySelectionTool } from './selectionTools';

function createQuad(points: [number, number, number][]) {
  const mesh = new EditableMesh();
  const vertices = points.map((point) => mesh.addVertex(...point));
  const face = mesh.addFace(vertices.map((vertex) => vertex.id));
  if (!face) throw new Error('Failed to create test face');
  return { mesh, vertices, face };
}

describe('selection mesh tools', () => {
  it('moves selected face vertices onto a common circle with equal edge lengths and supports scale', () => {
    const { mesh, face } = createQuad([
      [-2, -1, 0],
      [2, -1, 0],
      [2, 1, 0],
      [-2, 1, 0],
    ]);

    const result = applySelectionTool(
      mesh,
      'face',
      new Set([face.id]),
      'circle',
    );

    expect(result.error).toBeUndefined();
    const radii = mesh.vertices.map((vertex) =>
      Math.hypot(vertex.position[0], vertex.position[1]),
    );
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(1e-8);

    const ordered = face.vertexIds.map((id) => mesh.getVertex(id)!.position);
    const edgeLengths = ordered.map((pos, idx) => {
      const next = ordered[(idx + 1) % ordered.length];
      return Math.hypot(next[0] - pos[0], next[1] - pos[1], next[2] - pos[2]);
    });
    expect(Math.max(...edgeLengths) - Math.min(...edgeLengths)).toBeLessThan(1e-8);

    const baseRadius = radii[0];
    const scaled = applySelectionTool(
      mesh.clone(),
      'face',
      new Set([face.id]),
      'circle',
      { scale: 2 },
    );
    const scaledRadii = scaled.mesh.vertices.map((vertex) =>
      Math.hypot(vertex.position[0], vertex.position[1]),
    );
    expect(Math.abs(scaledRadii[0] - baseRadius * 2)).toBeLessThan(1e-8);
  });

  it('keeps interior vertices and edges centered inside the circle on a 2x2 and 3x3 grid', () => {
    // 2x2 rectangular grid (center vertex initially offset from origin)
    const mesh2x2 = new EditableMesh();
    const xs2 = [-2, 0.25, 2];
    const ys2 = [-1, -0.15, 1];
    const grid2 = ys2.map((y) => xs2.map((x) => mesh2x2.addVertex(x, y, 0)));
    const faces2: string[] = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const f = mesh2x2.addFace([
          grid2[row][col].id,
          grid2[row][col + 1].id,
          grid2[row + 1][col + 1].id,
          grid2[row + 1][col].id,
        ]);
        if (f) faces2.push(f.id);
      }
    }

    const res2 = applySelectionTool(mesh2x2, 'face', new Set(faces2), 'circle');
    expect(res2.error).toBeUndefined();

    const boundaryLoop2 = [
      grid2[0][0],
      grid2[0][1],
      grid2[0][2],
      grid2[1][2],
      grid2[2][2],
      grid2[2][1],
      grid2[2][0],
      grid2[1][0],
    ];
    const loopCenter2 = boundaryLoop2.reduce(
      (acc, v) => [
        acc[0] + v.position[0] / boundaryLoop2.length,
        acc[1] + v.position[1] / boundaryLoop2.length,
      ],
      [0, 0],
    );
    const boundaryRadii2 = boundaryLoop2.map((v) =>
      Math.hypot(v.position[0] - loopCenter2[0], v.position[1] - loopCenter2[1]),
    );
    expect(Math.max(...boundaryRadii2) - Math.min(...boundaryRadii2)).toBeLessThan(1e-8);

    const boundaryEdgeLengths2 = boundaryLoop2.map((v, idx) => {
      const next = boundaryLoop2[(idx + 1) % boundaryLoop2.length];
      return Math.hypot(
        next.position[0] - v.position[0],
        next.position[1] - v.position[1],
      );
    });
    expect(Math.max(...boundaryEdgeLengths2) - Math.min(...boundaryEdgeLengths2)).toBeLessThan(1e-8);

    // Center vertex must stay at the exact center of the circle, not pushed onto the perimeter
    const centerVert = mesh2x2.getVertex(grid2[1][1].id)!;
    const centerDist = Math.hypot(
      centerVert.position[0] - loopCenter2[0],
      centerVert.position[1] - loopCenter2[1],
    );
    expect(centerDist).toBeLessThan(1e-6);

    // 3x3 grid (4 interior vertices)
    const mesh3x3 = new EditableMesh();
    const xs3 = [-3, -1, 1, 3];
    const ys3 = [-1.5, -0.5, 0.5, 1.5];
    const grid3 = ys3.map((y) => xs3.map((x) => mesh3x3.addVertex(x, y, 0)));
    const faces3: string[] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const f = mesh3x3.addFace([
          grid3[row][col].id,
          grid3[row][col + 1].id,
          grid3[row + 1][col + 1].id,
          grid3[row + 1][col].id,
        ]);
        if (f) faces3.push(f.id);
      }
    }

    const res3 = applySelectionTool(mesh3x3, 'face', new Set(faces3), 'circle');
    expect(res3.error).toBeUndefined();

    const outerRadius3 = Math.hypot(
      grid3[0][0].position[0],
      grid3[0][0].position[1],
    );
    for (const row of [1, 2]) {
      for (const col of [1, 2]) {
        const inner = mesh3x3.getVertex(grid3[row][col].id)!;
        const r = Math.hypot(inner.position[0], inner.position[1]);
        expect(r).toBeLessThan(outerRadius3 * 0.65);
        expect(r).toBeGreaterThan(outerRadius3 * 0.15);
      }
    }
  });

  it('flattens selected vertices to their best-fit plane', () => {
    const { mesh, face } = createQuad([
      [0, 0, 0],
      [2, 0, 2],
      [2, 1, 2],
      [0, 1, 0],
    ]);
    const normal = [Math.SQRT1_2, 0, -Math.SQRT1_2];

    const result = applySelectionTool(
      mesh,
      'face',
      new Set([face.id]),
      'flatten',
    );

    expect(result.error).toBeUndefined();
    const planeOffsets = mesh.vertices.map(
      (vertex) =>
        (vertex.position[0] - 1) * normal[0] +
        (vertex.position[2] - 1) * normal[2],
    );
    expect(Math.max(...planeOffsets) - Math.min(...planeOffsets)).toBeLessThan(
      1e-8,
    );
  });

  it('smooths selected vertices with an adjustable iteration count', () => {
    const mesh = new EditableMesh();
    const center = mesh.addVertex(0, 0, 1);
    const neighbors = [
      mesh.addVertex(1, 0, 0),
      mesh.addVertex(-1, 0, 0),
      mesh.addVertex(0, 1, 0),
      mesh.addVertex(0, -1, 0),
    ];
    for (const neighbor of neighbors) mesh.addEdge(center.id, neighbor.id);

    const result = applySelectionTool(
      mesh,
      'vertex',
      new Set([center.id]),
      'smooth',
      { factor: 1, iterations: 1 },
    );

    expect(result.error).toBeUndefined();
    expect(mesh.getVertex(center.id)?.position).toEqual([0, 0, 0]);
  });
});
