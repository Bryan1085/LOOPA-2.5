import {
  canonicalEdgeKey,
  EditableMesh,
  MeshFace,
  MeshVertex,
  Vec2,
  Vec3,
} from './EditableMesh';
import { EditSelectionMode } from './operations';

export type SelectionTool = 'circle' | 'flatten' | 'smooth';

export interface SelectionToolParams {
  factor?: number;
  iterations?: number;
}

export interface SelectionToolResult {
  mesh: EditableMesh;
  nextSelectedIds: Set<string>;
  error?: string;
}

function getFaceUVs(mesh: EditableMesh, face: MeshFace): Vec2[] | null {
  if (face.uvs?.length === face.vertexIds.length) {
    return face.uvs.map((uv) => [...uv] as Vec2);
  }
  const uvs: Vec2[] = [];
  for (const vertexId of face.vertexIds) {
    const uv = mesh.getVertex(vertexId)?.uv;
    if (!uv) return null;
    uvs.push([...uv] as Vec2);
  }
  return uvs;
}

function averageUV(uvs: Vec2[]): Vec2 {
  const total: Vec2 = [0, 0];
  for (const uv of uvs) {
    total[0] += uv[0] / uvs.length;
    total[1] += uv[1] / uvs.length;
  }
  return total;
}

export function convertNgonToQuads(
  mesh: EditableMesh,
  selectedIds: Set<string>,
): SelectionToolResult {
  const nextSelectedIds = new Set<string>();
  const selectedNgons = mesh.faces.filter(
    (face) =>
      selectedIds.has(face.id) &&
      face.vertexIds.length > 4 &&
      !face.hidden,
  );

  if (selectedNgons.length === 0) {
    return {
      mesh,
      nextSelectedIds,
      error: 'Selecciona al menos un Ngon para convertirlo a Quads',
    };
  }

  const midpointByEdge = new Map<string, MeshVertex>();
  const faceIdsToDelete = new Set<string>();

  for (const face of selectedNgons) {
    const vertexIds = face.vertexIds;
    const faceUVs = getFaceUVs(mesh, face);
    const centerPosition = mesh.computeFaceCenter(face);
    const centerVertex = mesh.addVertex(...centerPosition);
    const centerUV = faceUVs ? averageUV(faceUVs) : null;
    if (centerUV) centerVertex.uv = centerUV;

    const midpoints: MeshVertex[] = [];
    const midpointUVs: Vec2[] = [];
    for (let index = 0; index < vertexIds.length; index++) {
      const startId = vertexIds[index];
      const endId = vertexIds[(index + 1) % vertexIds.length];
      const edgeKey = canonicalEdgeKey(startId, endId);
      let midpoint = midpointByEdge.get(edgeKey);
      if (!midpoint) {
        const start = mesh.getVertex(startId);
        const end = mesh.getVertex(endId);
        if (!start || !end) continue;
        midpoint = mesh.addVertex(
          (start.position[0] + end.position[0]) * 0.5,
          (start.position[1] + end.position[1]) * 0.5,
          (start.position[2] + end.position[2]) * 0.5,
        );
        if (faceUVs) {
          midpoint.uv = [
            (faceUVs[index][0] + faceUVs[(index + 1) % faceUVs.length][0]) * 0.5,
            (faceUVs[index][1] + faceUVs[(index + 1) % faceUVs.length][1]) * 0.5,
          ];
        }
        midpointByEdge.set(edgeKey, midpoint);
      }
      midpoints.push(midpoint);
      if (faceUVs) {
        midpointUVs.push([
          (faceUVs[index][0] + faceUVs[(index + 1) % faceUVs.length][0]) * 0.5,
          (faceUVs[index][1] + faceUVs[(index + 1) % faceUVs.length][1]) * 0.5,
        ]);
      }
    }

    if (midpoints.length !== vertexIds.length) {
      continue;
    }

    for (let index = 0; index < vertexIds.length; index++) {
      const nextIndex = (index + 1) % vertexIds.length;
      const quad = mesh.addFace(
        [
          vertexIds[index],
          midpoints[index].id,
          centerVertex.id,
          midpoints[(index + vertexIds.length - 1) % vertexIds.length].id,
        ],
        face.materialId,
      );
      if (!quad) continue;
      if (faceUVs) {
        quad.uvs = [
          [...faceUVs[index]] as Vec2,
          [...midpointUVs[index]] as Vec2,
          [...centerUV!] as Vec2,
          [...midpointUVs[(index + vertexIds.length - 1) % vertexIds.length]] as Vec2,
        ];
      }
      nextSelectedIds.add(quad.id);
    }
    faceIdsToDelete.add(face.id);
  }

  mesh.deleteFaces(faceIdsToDelete);
  mesh.clearCustomNormals();
  mesh.rebuildIndices();

  if (nextSelectedIds.size === 0) {
    return {
      mesh,
      nextSelectedIds,
      error: 'No se pudo convertir el Ngon seleccionado a Quads',
    };
  }
  return { mesh, nextSelectedIds };
}

function getSelectedVertices(
  mesh: EditableMesh,
  mode: EditSelectionMode,
  selectedIds: Set<string>,
) {
  return Array.from(mesh.getVertexIdsFromSelection(mode, selectedIds))
    .map((id) => mesh.getVertex(id))
    .filter((vertex): vertex is MeshVertex => Boolean(vertex && !vertex.hidden));
}

function getBestFitPlaneNormal(points: Vec3[]): Vec3 | null {
  if (points.length < 3) return null;
  const center: Vec3 = [0, 0, 0];
  for (const point of points) {
    center[0] += point[0] / points.length;
    center[1] += point[1] / points.length;
    center[2] += point[2] / points.length;
  }

  const matrix = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const point of points) {
    const delta = [
      point[0] - center[0],
      point[1] - center[1],
      point[2] - center[2],
    ];
    for (let row = 0; row < 3; row++) {
      for (let col = row; col < 3; col++) {
        matrix[row][col] += delta[row] * delta[col];
        matrix[col][row] = matrix[row][col];
      }
    }
  }

  const vectors = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let iteration = 0; iteration < 24; iteration++) {
    let p = 0;
    let q = 1;
    let largest = Math.abs(matrix[p][q]);
    for (const [row, col] of [
      [0, 2],
      [1, 2],
    ]) {
      const candidate = Math.abs(matrix[row][col]);
      if (candidate > largest) {
        p = row;
        q = col;
        largest = candidate;
      }
    }
    if (largest < 1e-12) break;

    const angle =
      0.5 * Math.atan2(2 * matrix[p][q], matrix[q][q] - matrix[p][p]);
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const app = matrix[p][p];
    const aqq = matrix[q][q];
    const apq = matrix[p][q];
    for (let index = 0; index < 3; index++) {
      if (index === p || index === q) continue;
      const aip = matrix[index][p];
      const aiq = matrix[index][q];
      matrix[index][p] = matrix[p][index] = cosine * aip - sine * aiq;
      matrix[index][q] = matrix[q][index] = sine * aip + cosine * aiq;
    }
    matrix[p][p] =
      cosine * cosine * app -
      2 * sine * cosine * apq +
      sine * sine * aqq;
    matrix[q][q] =
      sine * sine * app +
      2 * sine * cosine * apq +
      cosine * cosine * aqq;
    matrix[p][q] = matrix[q][p] = 0;

    for (let index = 0; index < 3; index++) {
      const vip = vectors[index][p];
      const viq = vectors[index][q];
      vectors[index][p] = cosine * vip - sine * viq;
      vectors[index][q] = sine * vip + cosine * viq;
    }
  }

  const eigenvalues = [matrix[0][0], matrix[1][1], matrix[2][2]];
  const sorted = [...eigenvalues].sort((a, b) => a - b);
  if (sorted[1] < Math.max(sorted[2] * 1e-12, 1e-24)) return null;
  const smallestIndex = eigenvalues.indexOf(sorted[0]);
  const normal: Vec3 = [
    vectors[0][smallestIndex],
    vectors[1][smallestIndex],
    vectors[2][smallestIndex],
  ];
  const length = Math.hypot(...normal);
  if (length < 1e-10) return null;
  return [normal[0] / length, normal[1] / length, normal[2] / length];
}

export function applySelectionTool(
  mesh: EditableMesh,
  mode: EditSelectionMode,
  selectedIds: Set<string>,
  tool: SelectionTool,
  params: SelectionToolParams = {},
): SelectionToolResult {
  const selectedVertices = getSelectedVertices(mesh, mode, selectedIds);
  const nextSelectedIds = new Set(
    Array.from(selectedIds).filter((id) =>
      mode === 'vertex'
        ? Boolean(mesh.getVertex(id))
        : mode === 'edge'
          ? Boolean(mesh.getEdge(id))
          : Boolean(mesh.getFace(id)),
    ),
  );
  if (selectedVertices.length === 0) {
    return { mesh, nextSelectedIds, error: 'La selección no contiene vértices visibles' };
  }

  if (tool === 'smooth') {
    const selectedIdsSet = new Set(selectedVertices.map((vertex) => vertex.id));
    const neighbors = new Map<string, Set<string>>();
    for (const vertex of selectedVertices) neighbors.set(vertex.id, new Set());
    for (const edge of mesh.edges) {
      if (edge.hidden) continue;
      if (selectedIdsSet.has(edge.v0) && mesh.getVertex(edge.v1) && !mesh.getVertex(edge.v1)?.hidden) {
        neighbors.get(edge.v0)?.add(edge.v1);
      }
      if (selectedIdsSet.has(edge.v1) && mesh.getVertex(edge.v0) && !mesh.getVertex(edge.v0)?.hidden) {
        neighbors.get(edge.v1)?.add(edge.v0);
      }
    }

    const factor = Math.max(0, Math.min(1, params.factor ?? 0.5));
    const iterations = Math.max(1, Math.min(10, Math.round(params.iterations ?? 1)));
    for (let iteration = 0; iteration < iterations; iteration++) {
      const nextPositions = new Map<string, Vec3>();
      for (const vertex of selectedVertices) {
        const adjacent = neighbors.get(vertex.id);
        if (!adjacent?.size) continue;
        const average: Vec3 = [0, 0, 0];
        for (const neighborId of adjacent) {
          const position = mesh.getVertex(neighborId)!.position;
          average[0] += position[0] / adjacent.size;
          average[1] += position[1] / adjacent.size;
          average[2] += position[2] / adjacent.size;
        }
        nextPositions.set(vertex.id, [
          vertex.position[0] + (average[0] - vertex.position[0]) * factor,
          vertex.position[1] + (average[1] - vertex.position[1]) * factor,
          vertex.position[2] + (average[2] - vertex.position[2]) * factor,
        ]);
      }
      for (const [id, position] of nextPositions) {
        const vertex = mesh.getVertex(id);
        if (vertex) vertex.position = position;
      }
    }
    return { mesh, nextSelectedIds };
  }

  if (selectedVertices.length < 3) {
    return {
      mesh,
      nextSelectedIds,
      error: 'Selecciona al menos 3 vértices para esta herramienta',
    };
  }

  const points = selectedVertices.map((vertex) => vertex.position);
  const normal = getBestFitPlaneNormal(points);
  if (!normal) {
    return {
      mesh,
      nextSelectedIds,
      error: 'No se pudo determinar un plano estable para la selección',
    };
  }
  const center: Vec3 = [0, 0, 0];
  for (const point of points) {
    center[0] += point[0] / points.length;
    center[1] += point[1] / points.length;
    center[2] += point[2] / points.length;
  }

  if (tool === 'flatten') {
    for (const vertex of selectedVertices) {
      const offset = [
        vertex.position[0] - center[0],
        vertex.position[1] - center[1],
        vertex.position[2] - center[2],
      ];
      const distance = offset[0] * normal[0] + offset[1] * normal[1] + offset[2] * normal[2];
      vertex.position = [
        vertex.position[0] - normal[0] * distance,
        vertex.position[1] - normal[1] * distance,
        vertex.position[2] - normal[2] * distance,
      ];
    }
    return { mesh, nextSelectedIds };
  }

  const radialVectors = selectedVertices.map((vertex) => {
    const offset = [
      vertex.position[0] - center[0],
      vertex.position[1] - center[1],
      vertex.position[2] - center[2],
    ];
    const distance = offset[0] * normal[0] + offset[1] * normal[1] + offset[2] * normal[2];
    return [
      offset[0] - normal[0] * distance,
      offset[1] - normal[1] * distance,
      offset[2] - normal[2] * distance,
    ];
  });
  const radius =
    radialVectors.reduce((sum, vector) => sum + Math.hypot(...vector), 0) /
    radialVectors.length;
  if (radius < 1e-10) {
    return { mesh, nextSelectedIds, error: 'La selección no tiene radio suficiente para formar un círculo' };
  }
  for (let index = 0; index < selectedVertices.length; index++) {
    const vertex = selectedVertices[index];
    const radial = radialVectors[index];
    const distance = Math.hypot(...radial);
    if (distance < 1e-10) continue;
    vertex.position = [
      center[0] + (radial[0] / distance) * radius,
      center[1] + (radial[1] / distance) * radius,
      center[2] + (radial[2] / distance) * radius,
    ];
  }
  return { mesh, nextSelectedIds };
}
