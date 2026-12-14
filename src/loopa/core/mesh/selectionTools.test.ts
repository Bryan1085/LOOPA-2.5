import { describe, expect, it } from 'vitest';
import { EditableMesh } from './EditableMesh';
import {
  applySelectionTool,
  convertNgonToQuads,
} from './selectionTools';

function createQuad(points: [number, number, number][]) {
  const mesh = new EditableMesh();
  const vertices = points.map((point) => mesh.addVertex(...point));
  const face = mesh.addFace(vertices.map((vertex) => vertex.id));
  if (!face) throw new Error('Failed to create test face');
  return { mesh, vertices, face };
}

describe('selection mesh tools', () => {
  it('converts a selected Ngon into quads and preserves face UVs', () => {
    const mesh = new EditableMesh();
    const points = [
      [0, 0, 0],
      [2, 0, 0],
      [2.5, 1.5, 0],
      [1, 2.5, 0],
      [-0.5, 1.5, 0],
    ] as [number, number, number][];
    const vertices = points.map((point) => mesh.addVertex(...point));
    const face = mesh.addFace(vertices.map((vertex) => vertex.id));
    if (!face) throw new Error('Failed to create test Ngon');
    face.uvs = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0.5, 1],
      [0, 1],
    ];

    const result = convertNgonToQuads(mesh, new Set([face.id]));

    expect(result.error).toBeUndefined();
    expect(mesh.faces).toHaveLength(5);
    expect(mesh.faces.every((candidate) => candidate.vertexIds.length === 4)).toBe(
      true,
    );
    expect(result.nextSelectedIds.size).toBe(5);
    expect(mesh.faces.every((candidate) => candidate.uvs?.length === 4)).toBe(
      true,
    );
  });

  it('moves selected face vertices onto a common circle', () => {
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
