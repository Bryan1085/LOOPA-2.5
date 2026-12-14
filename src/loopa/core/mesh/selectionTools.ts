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
  scale?: number;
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

function normalizeVec3(v: Vec3): Vec3 | null {
  const length = Math.hypot(v[0], v[1], v[2]);
  if (length < 1e-12) return null;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function makeTangentBasis(normal: Vec3): { u: Vec3; v: Vec3 } {
  const ref: Vec3 = Math.abs(normal[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const u = normalizeVec3(crossVec3(ref, normal)) ?? [1, 0, 0];
  const v = normalizeVec3(crossVec3(normal, u)) ?? [0, 1, 0];
  return { u, v };
}

function undirectedEdgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function extractOrderedBoundaryChains(
  edges: Array<{ a: string; b: string }>,
): Array<{ vertexIds: string[]; isClosed: boolean }> {
  const adj = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (edge.a === edge.b) continue;
    if (!adj.has(edge.a)) adj.set(edge.a, new Set());
    if (!adj.has(edge.b)) adj.set(edge.b, new Set());
    adj.get(edge.a)!.add(edge.b);
    adj.get(edge.b)!.add(edge.a);
  }

  const visitedEdges = new Set<string>();
  const chains: Array<{ vertexIds: string[]; isClosed: boolean }> = [];

  const walkChain = (startId: string, firstNextId: string) => {
    const vertexIds = [startId];
    const inChain = new Set<string>([startId]);
    let prevId = startId;
    let currId = firstNextId;
    visitedEdges.add(undirectedEdgeKey(startId, firstNextId));
    let isClosed = false;

    while (true) {
      if (currId === startId) {
        isClosed = true;
        break;
      }
      vertexIds.push(currId);
      inChain.add(currId);

      const neighbors = Array.from(adj.get(currId) ?? []);
      const unvisited = neighbors.filter(
        (nid) => nid !== prevId && !visitedEdges.has(undirectedEdgeKey(currId, nid)),
      );
      if (unvisited.length === 0) {
        break;
      }

      // Prefer extending to an unvisited vertex first; only close back to startId when no other extension exists
      const nextId =
        unvisited.find((nid) => nid !== startId && !inChain.has(nid)) ??
        unvisited.find((nid) => nid === startId) ??
        unvisited[0];

      visitedEdges.add(undirectedEdgeKey(currId, nextId));
      prevId = currId;
      currId = nextId;
    }

    chains.push({ vertexIds, isClosed });
  };

  // Pass 1: open chains starting at degree-1 endpoints
  for (const [vid, neighbors] of adj.entries()) {
    if (neighbors.size !== 1) continue;
    for (const nextId of neighbors) {
      if (!visitedEdges.has(undirectedEdgeKey(vid, nextId))) {
        walkChain(vid, nextId);
      }
    }
  }

  // Pass 2: closed loops (and any remaining edge components)
  for (const [vid, neighbors] of adj.entries()) {
    for (const nextId of neighbors) {
      if (!visitedEdges.has(undirectedEdgeKey(vid, nextId))) {
        walkChain(vid, nextId);
      }
    }
  }

  return chains;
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
  const globalNormal = getBestFitPlaneNormal(points);
  if (!globalNormal) {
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
      const distance =
        offset[0] * globalNormal[0] +
        offset[1] * globalNormal[1] +
        offset[2] * globalNormal[2];
      vertex.position = [
        vertex.position[0] - globalNormal[0] * distance,
        vertex.position[1] - globalNormal[1] * distance,
        vertex.position[2] - globalNormal[2] * distance,
      ];
    }
    return { mesh, nextSelectedIds };
  }

  // LoopTools Circle:
  // 1. Identify enclosed selected faces so outer boundary edges are separated from interior edges.
  // 2. Place ordered boundary loop vertices at equal angular increments -> identical edge lengths.
  // 3. Apply user scale factor around the loop center.
  // 4. Relax interior vertices harmonically inside the pinned boundary circle so interior edges remain centered.
  const circleScale = Math.max(
    0.05,
    Number.isFinite(params.scale) ? (params.scale ?? 1) : 1,
  );
  const selectedVertexSet = new Set(selectedVertices.map((vertex) => vertex.id));

  const enclosedFaces = (() => {
    if (mode === 'face') {
      return mesh.faces.filter(
        (face) =>
          !face.hidden &&
          face.vertexIds.length >= 3 &&
          selectedIds.has(face.id) &&
          face.vertexIds.every((vid) => selectedVertexSet.has(vid)),
      );
    }
    if (mode === 'edge') {
      const selectedEdgeKeys = new Set<string>();
      for (const edgeId of selectedIds) {
        const edge = mesh.getEdge(edgeId);
        if (
          edge &&
          !edge.hidden &&
          selectedVertexSet.has(edge.v0) &&
          selectedVertexSet.has(edge.v1)
        ) {
          selectedEdgeKeys.add(undirectedEdgeKey(edge.v0, edge.v1));
        }
      }
      return mesh.faces.filter(
        (face) =>
          !face.hidden &&
          face.vertexIds.length >= 3 &&
          face.vertexIds.every((vid, index) =>
            selectedEdgeKeys.has(
              undirectedEdgeKey(
                vid,
                face.vertexIds[(index + 1) % face.vertexIds.length],
              ),
            ),
          ),
      );
    }
    return mesh.faces.filter(
      (face) =>
        !face.hidden &&
        face.vertexIds.length >= 3 &&
        face.vertexIds.every((vid) => selectedVertexSet.has(vid)),
    );
  })();

  const boundaryEdges: Array<{ a: string; b: string }> = [];
  if (enclosedFaces.length > 0) {
    const incidence = new Map<
      string,
      { count: number; a: string; b: string }
    >();
    for (const face of enclosedFaces) {
      for (let i = 0; i < face.vertexIds.length; i++) {
        const a = face.vertexIds[i];
        const b = face.vertexIds[(i + 1) % face.vertexIds.length];
        if (a === b) continue;
        const key = undirectedEdgeKey(a, b);
        const existing = incidence.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          incidence.set(key, { count: 1, a, b });
        }
      }
    }
    for (const entry of incidence.values()) {
      if (entry.count === 1) {
        boundaryEdges.push({ a: entry.a, b: entry.b });
      }
    }
  } else if (mode === 'edge') {
    for (const edgeId of selectedIds) {
      const edge = mesh.getEdge(edgeId);
      if (
        edge &&
        !edge.hidden &&
        selectedVertexSet.has(edge.v0) &&
        selectedVertexSet.has(edge.v1)
      ) {
        boundaryEdges.push({ a: edge.v0, b: edge.v1 });
      }
    }
  } else {
    for (const edge of mesh.edges) {
      if (
        !edge.hidden &&
        selectedVertexSet.has(edge.v0) &&
        selectedVertexSet.has(edge.v1)
      ) {
        boundaryEdges.push({ a: edge.v0, b: edge.v1 });
      }
    }
  }

  const orderedChains = extractOrderedBoundaryChains(boundaryEdges).filter(
    (chain) => chain.vertexIds.length >= 3,
  );

  const pinnedBoundaryIds = new Set<string>();
  let placedAnyLoop = false;

  for (const chain of orderedChains) {
    const loopVertices = chain.vertexIds
      .map((id) => mesh.getVertex(id))
      .filter((vertex): vertex is MeshVertex => Boolean(vertex && !vertex.hidden));
    if (loopVertices.length < 3) continue;

    const loopPoints = loopVertices.map((vertex) => vertex.position);
    const loopCenter: Vec3 = [0, 0, 0];
    for (const point of loopPoints) {
      loopCenter[0] += point[0] / loopPoints.length;
      loopCenter[1] += point[1] / loopPoints.length;
      loopCenter[2] += point[2] / loopPoints.length;
    }

    const loopNormal = getBestFitPlaneNormal(loopPoints) ?? globalNormal;
    const { u, v } = makeTangentBasis(loopNormal);

    let projU = loopPoints.map(
      (p) =>
        (p[0] - loopCenter[0]) * u[0] +
        (p[1] - loopCenter[1]) * u[1] +
        (p[2] - loopCenter[2]) * u[2],
    );
    let projV = loopPoints.map(
      (p) =>
        (p[0] - loopCenter[0]) * v[0] +
        (p[1] - loopCenter[1]) * v[1] +
        (p[2] - loopCenter[2]) * v[2],
    );

    if (chain.isClosed) {
      let signedArea2 = 0;
      const count = loopVertices.length;
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        signedArea2 += projU[i] * projV[j] - projU[j] * projV[i];
      }
      if (signedArea2 < 0) {
        loopVertices.reverse();
        projU = projU.reverse();
        projV = projV.reverse();
      }
    }

    const baseRadius =
      projU.reduce((sum, coordU, idx) => sum + Math.hypot(coordU, projV[idx]), 0) /
      loopVertices.length;
    if (baseRadius < 1e-10) continue;

    const targetRadius = baseRadius * circleScale;
    const rawAngles = projU.map((coordU, idx) => Math.atan2(projV[idx], coordU));

    if (chain.isClosed) {
      const count = loopVertices.length;
      let sumCos = 0;
      let sumSin = 0;
      for (let i = 0; i < count; i++) {
        const diff = rawAngles[i] - (2 * Math.PI * i) / count;
        sumCos += Math.cos(diff);
        sumSin += Math.sin(diff);
      }
      const theta0 = Math.atan2(sumSin, sumCos);
      for (let i = 0; i < count; i++) {
        const phi = theta0 + (2 * Math.PI * i) / count;
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);
        loopVertices[i].position = [
          loopCenter[0] + (cosPhi * u[0] + sinPhi * v[0]) * targetRadius,
          loopCenter[1] + (cosPhi * u[1] + sinPhi * v[1]) * targetRadius,
          loopCenter[2] + (cosPhi * u[2] + sinPhi * v[2]) * targetRadius,
        ];
        pinnedBoundaryIds.add(loopVertices[i].id);
      }
      placedAnyLoop = true;
    } else {
      const unwrappedAngles = [rawAngles[0]];
      for (let i = 1; i < rawAngles.length; i++) {
        let angle = rawAngles[i];
        while (angle - unwrappedAngles[i - 1] > Math.PI) angle -= 2 * Math.PI;
        while (angle - unwrappedAngles[i - 1] < -Math.PI) angle += 2 * Math.PI;
        unwrappedAngles.push(angle);
      }
      const startAngle = unwrappedAngles[0];
      const span = unwrappedAngles[unwrappedAngles.length - 1] - startAngle;
      const effectiveSpan =
        Math.abs(span) > 1e-6
          ? span
          : (2 * Math.PI * (loopVertices.length - 1)) / loopVertices.length;
      for (let i = 0; i < loopVertices.length; i++) {
        const phi = startAngle + (effectiveSpan * i) / (loopVertices.length - 1);
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);
        loopVertices[i].position = [
          loopCenter[0] + (cosPhi * u[0] + sinPhi * v[0]) * targetRadius,
          loopCenter[1] + (cosPhi * u[1] + sinPhi * v[1]) * targetRadius,
          loopCenter[2] + (cosPhi * u[2] + sinPhi * v[2]) * targetRadius,
        ];
        pinnedBoundaryIds.add(loopVertices[i].id);
      }
      placedAnyLoop = true;
    }
  }

  if (!placedAnyLoop) {
    // Fallback for disconnected vertices or closed shells without boundary edges:
    // sort in plane by polar angle and distribute evenly at target radius.
    const { u, v } = makeTangentBasis(globalNormal);
    const items = selectedVertices.map((vertex) => {
      const dx = vertex.position[0] - center[0];
      const dy = vertex.position[1] - center[1];
      const dz = vertex.position[2] - center[2];
      const pu = dx * u[0] + dy * u[1] + dz * u[2];
      const pv = dx * v[0] + dy * v[1] + dz * v[2];
      return {
        vertex,
        radius: Math.hypot(pu, pv),
        angle: Math.atan2(pv, pu),
      };
    });
    const baseRadius =
      items.reduce((sum, item) => sum + item.radius, 0) / items.length;
    if (baseRadius < 1e-10) {
      return {
        mesh,
        nextSelectedIds,
        error: 'La selección no tiene radio suficiente para formar un círculo',
      };
    }
    items.sort((a, b) => a.angle - b.angle);
    const count = items.length;
    let sumCos = 0;
    let sumSin = 0;
    for (let i = 0; i < count; i++) {
      const diff = items[i].angle - (2 * Math.PI * i) / count;
      sumCos += Math.cos(diff);
      sumSin += Math.sin(diff);
    }
    const theta0 = Math.atan2(sumSin, sumCos);
    const targetRadius = baseRadius * circleScale;
    for (let i = 0; i < count; i++) {
      const phi = theta0 + (2 * Math.PI * i) / count;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      items[i].vertex.position = [
        center[0] + (cosPhi * u[0] + sinPhi * v[0]) * targetRadius,
        center[1] + (cosPhi * u[1] + sinPhi * v[1]) * targetRadius,
        center[2] + (cosPhi * u[2] + sinPhi * v[2]) * targetRadius,
      ];
    }
    return { mesh, nextSelectedIds };
  }

  // Relax interior vertices harmonically inside the circularized boundary loops
  const interiorVertices = selectedVertices.filter(
    (vertex) => !pinnedBoundaryIds.has(vertex.id),
  );
  if (interiorVertices.length > 0) {
    const selectedNeighbors = new Map<string, Set<string>>();
    for (const vertex of selectedVertices) {
      selectedNeighbors.set(vertex.id, new Set());
    }
    for (const edge of mesh.edges) {
      if (
        !edge.hidden &&
        selectedVertexSet.has(edge.v0) &&
        selectedVertexSet.has(edge.v1) &&
        edge.v0 !== edge.v1
      ) {
        selectedNeighbors.get(edge.v0)?.add(edge.v1);
        selectedNeighbors.get(edge.v1)?.add(edge.v0);
      }
    }
    for (const face of enclosedFaces) {
      for (let i = 0; i < face.vertexIds.length; i++) {
        const a = face.vertexIds[i];
        const b = face.vertexIds[(i + 1) % face.vertexIds.length];
        if (a !== b && selectedVertexSet.has(a) && selectedVertexSet.has(b)) {
          selectedNeighbors.get(a)?.add(b);
          selectedNeighbors.get(b)?.add(a);
        }
      }
    }

    const relaxationIterations = 96;
    for (let iter = 0; iter < relaxationIterations; iter++) {
      for (const vertex of interiorVertices) {
        const adjIds = selectedNeighbors.get(vertex.id);
        if (!adjIds || adjIds.size === 0) {
          vertex.position = [...center];
          continue;
        }
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (const neighborId of adjIds) {
          const neighbor = mesh.getVertex(neighborId);
          if (!neighbor) continue;
          sx += neighbor.position[0];
          sy += neighbor.position[1];
          sz += neighbor.position[2];
          count += 1;
        }
        if (count > 0) {
          vertex.position = [sx / count, sy / count, sz / count];
        }
      }
    }
  }

  return { mesh, nextSelectedIds };
}
