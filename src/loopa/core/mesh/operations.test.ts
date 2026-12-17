import { describe, expect, it } from 'vitest';
import { EditableMesh } from './EditableMesh';
import {
  appendTransformedMeshGeometry,
  appendMeshGeometry,
  duplicateSelectedGeometry,
  selectConnectedComponents,
} from './operations';

function createSeparatedTriangles() {
  const mesh = new EditableMesh();
  const first = [
    mesh.addVertex(0, 0, 0),
    mesh.addVertex(1, 0, 0),
    mesh.addVertex(0, 1, 0),
  ];
  const second = [
    mesh.addVertex(3, 0, 0),
    mesh.addVertex(4, 0, 0),
    mesh.addVertex(3, 1, 0),
  ];
  const firstFace = mesh.addFace(first.map((vertex) => vertex.id), 'first');
  const secondFace = mesh.addFace(second.map((vertex) => vertex.id), 'second');
  if (!firstFace || !secondFace) throw new Error('Failed to create test faces');
  firstFace.uvs = [[0, 0], [1, 0], [0, 1]];
  return { mesh, firstFace, secondFace };
}

describe('mesh component selection and duplication', () => {
  it('deletes orphaned edges and vertices when selected faces are removed', () => {
    const { mesh, firstFace, secondFace } = createSeparatedTriangles();

    mesh.deleteFacesWithUnusedGeometry(new Set([firstFace.id]));

    expect(mesh.faces.map((face) => face.id)).toEqual([secondFace.id]);
    expect(mesh.vertices).toHaveLength(3);
    expect(mesh.edges).toHaveLength(3);
  });

  it('preserves vertices and edges that remain referenced by other faces', () => {
    const mesh = new EditableMesh();
    const a = mesh.addVertex(0, 0, 0);
    const b = mesh.addVertex(1, 0, 0);
    const c = mesh.addVertex(1, 1, 0);
    const d = mesh.addVertex(0, 1, 0);
    const first = mesh.addFace([a.id, b.id, c.id]);
    const second = mesh.addFace([a.id, c.id, d.id]);
    if (!first || !second) throw new Error('Failed to create test faces');

    mesh.deleteFacesWithUnusedGeometry(new Set([first.id]));

    expect(mesh.faces.map((face) => face.id)).toEqual([second.id]);
    expect(mesh.vertices.map((vertex) => vertex.id).sort()).toEqual(
      [a.id, c.id, d.id].sort(),
    );
    expect(mesh.edges.every((edge) =>
      mesh.getFacesForEdge(edge.id).length > 0,
    )).toBe(true);
  });

  it('appends primitive geometry using new component identifiers', () => {
    const { mesh: source, firstFace } = createSeparatedTriangles();
    const target = new EditableMesh();
    const targetVertices = [
      target.addVertex(-1, 0, 0),
      target.addVertex(-2, 0, 0),
      target.addVertex(-1, 1, 0),
    ];
    target.addFace(targetVertices.map((vertex) => vertex.id));

    const appended = appendMeshGeometry(target, source);

    expect(target.vertices).toHaveLength(source.vertices.length + 3);
    expect(target.edges).toHaveLength(source.edges.length + 3);
    expect(target.faces).toHaveLength(source.faces.length + 1);
    expect(appended.faceIds.get(firstFace.id)).not.toBe(firstFace.id);
  });

  it('joins transformed geometry into the target object coordinate space', () => {
    const source = new EditableMesh();
    const vertices = [
      source.addVertex(0, 0, 0),
      source.addVertex(1, 0, 0),
      source.addVertex(0, 1, 0),
    ];
    const face = source.addFace(
      vertices.map((vertex) => vertex.id),
      'source-material',
    );
    if (!face) throw new Error('Failed to create source face');

    const target = new EditableMesh();
    const appended = appendTransformedMeshGeometry(
      target,
      source,
      {
        position: [5, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      {
        position: [2, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
    );

    const joinedVertexId = appended.vertexIds.get(vertices[0].id);
    expect(joinedVertexId).toBeDefined();
    expect(target.getVertex(joinedVertexId!)?.position).toEqual([3, 0, 0]);
    expect(target.getFace(appended.faceIds.get(face.id)!)?.materialId).toBe(
      'source-material',
    );
  });

  it('selects only the disconnected island containing the seed component', () => {
    const { mesh, firstFace, secondFace } = createSeparatedTriangles();

    expect(
      selectConnectedComponents(mesh, 'face', new Set([firstFace.id])),
    ).toEqual(new Set([firstFace.id]));
    expect(firstFace.id).not.toBe(secondFace.id);
  });

  it('duplicates selected faces with independent vertices and face data', () => {
    const { mesh, firstFace, secondFace } = createSeparatedTriangles();

    const duplicates = duplicateSelectedGeometry(
      mesh,
      'face',
      new Set([firstFace.id]),
    );

    expect(mesh.faces).toHaveLength(3);
    expect(mesh.vertices).toHaveLength(9);
    expect(mesh.edges).toHaveLength(9);
    expect(mesh.getFace(duplicates.faceIds.get(firstFace.id)!)?.materialId).toBe(
      'first',
    );
    expect(mesh.getFace(duplicates.faceIds.get(firstFace.id)!)?.uvs).toEqual(
      firstFace.uvs,
    );
    expect(duplicates.faceIds.has(secondFace.id)).toBe(false);
    expect(new Set(duplicates.vertexIds.values()).size).toBe(3);
  });
});
