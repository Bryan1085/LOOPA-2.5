import { EditableMesh, type SerializedEditableMesh, type Vec3 } from '../mesh/EditableMesh.ts';
import { appendTransformedMeshGeometry, applyObjectTransformToMesh } from '../mesh/operations.ts';
import {
  createPrimitiveMesh,
  PRIMITIVE_LABELS,
  type PrimitiveType,
} from '../mesh/primitives.ts';
import type { CodeGeneratedPart } from './codeGeometryTypes.ts';

export interface LocalGeometryPart {
  shape: PrimitiveType;
  position: Vec3;
  scale: Vec3;
  rotation?: Vec3;
  component?: string;
}

export interface LocalGeometryDesign {
  id: string;
  name: string;
  summary: string;
  code: string;
  mesh: SerializedEditableMesh;
  parts: LocalGeometryPart[];
  language?: 'primitives' | 'json' | 'javascript';
  proceduralCode?: string;
  previewParts?: CodeGeneratedPart[];
}

interface LocalGeometryRecipe {
  id: string;
  name: string;
  parts: LocalGeometryPart[];
}

const IDENTITY_TRANSFORM = {
  position: [0, 0, 0] as Vec3,
  rotation: [0, 0, 0] as Vec3,
  scale: [1, 1, 1] as Vec3,
};

function normalizePrompt(prompt: string): string {
  return prompt
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.,x×\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function includesWord(prompt: string, words: string[]): boolean {
  return words.some((word) => new RegExp(`\\b${word}\\b`).test(prompt));
}

function clampDimension(value: number): number {
  return Math.max(0.1, Math.min(20, value));
}

function parseBoxDimensions(prompt: string): Vec3 | null {
  const match = prompt.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)\b/,
  );
  if (!match) return null;

  return [
    clampDimension(Number(match[1].replace(',', '.'))),
    clampDimension(Number(match[2].replace(',', '.'))),
    clampDimension(Number(match[3].replace(',', '.'))),
  ];
}

function parseRequestedSize(prompt: string): number | null {
  const match = prompt.match(
    /\b(?:de|tamano|size|escala)\s+(\d+(?:[.,]\d+)?)(?:\s*(?:unidades?|metros?|m))?\b/,
  );
  if (!match) return null;
  return clampDimension(Number(match[1].replace(',', '.')));
}

function createPrimitiveRecipe(prompt: string): LocalGeometryRecipe | null {
  const boxDimensions = parseBoxDimensions(prompt);
  const requestedSize = parseRequestedSize(prompt);
  const size = requestedSize ?? 2;
  const halfSize = size / 2;
  let shape: PrimitiveType;
  let name: string;

  if (includesWord(prompt, ['cubo', 'caja', 'cuboide', 'cube', 'box'])) {
    shape = 'cube';
    name = boxDimensions ? 'Caja rectangular' : 'Cubo';
  } else if (includesWord(prompt, ['esfera', 'bola', 'sphere', 'ball'])) {
    shape = 'uv_sphere';
    name = 'Esfera';
  } else if (includesWord(prompt, ['cilindro', 'cylinder'])) {
    shape = 'cylinder';
    name = 'Cilindro';
  } else if (includesWord(prompt, ['cono', 'cone'])) {
    shape = 'cone';
    name = 'Cono';
  } else if (includesWord(prompt, ['piramide', 'pyramid'])) {
    shape = 'pyramid';
    name = 'Pirámide';
  } else if (includesWord(prompt, ['toroide', 'anillo', 'dona', 'donut', 'torus'])) {
    shape = 'torus';
    name = 'Toroide';
  } else if (includesWord(prompt, ['circulo', 'disco', 'circle', 'disc'])) {
    shape = 'cylinder';
    name = 'Disco';
  } else {
    return null;
  }

  let partScale: Vec3 = [halfSize, halfSize, halfSize];
  if (shape === 'uv_sphere' && requestedSize === null) {
    partScale = [1, 1, 1];
  }
  if (shape === 'torus') {
    partScale = [size / 2.7, size / 2.7, size / 2.7];
  }
  if (shape === 'cylinder' && name === 'Disco') {
    partScale = [halfSize, halfSize, Math.max(0.05, size * 0.06)];
  }
  if (shape === 'cube' && boxDimensions) {
    partScale = boxDimensions.map((dimension) => dimension / 2) as Vec3;
  }

  return {
    id: `local_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name,
    parts: [
      {
        shape,
        position: [0, 0, 0],
        scale: partScale,
        component: 'primary',
      },
    ],
  };
}

function createObjectRecipe(prompt: string): LocalGeometryRecipe | null {
  if (includesWord(prompt, ['vehiculo', 'auto', 'coche', 'carro', 'car', 'vehicle'])) {
    const parts: LocalGeometryPart[] = [
      { shape: 'cube', position: [0, 0, 0.55], scale: [0.52, 1.15, 0.28], component: 'body' },
      { shape: 'cube', position: [0, 0.05, 0.98], scale: [0.4, 0.62, 0.2], component: 'cabin' },
      { shape: 'cube', position: [0, -1.15, 0.42], scale: [0.52, 0.12, 0.08], component: 'bumper' },
      { shape: 'cube', position: [0, 1.15, 0.42], scale: [0.52, 0.12, 0.08], component: 'bumper' },
    ];
    for (const x of [-0.55, 0.55]) {
      for (const y of [-0.72, 0.72]) {
        parts.push({
          shape: 'cylinder',
          position: [x, y, 0.3],
          rotation: [0, Math.PI / 2, 0],
          scale: [0.22, 0.22, 0.09],
          component: 'wheel',
        });
      }
    }
    return { id: 'local_vehicle', name: 'Vehículo', parts };
  }

  if (includesWord(prompt, ['perro', 'cachorro', 'dog', 'puppy'])) {
    const parts: LocalGeometryPart[] = [
      { shape: 'uv_sphere', position: [0, 0.1, 0.92], scale: [0.43, 0.84, 0.38], component: 'body' },
      { shape: 'uv_sphere', position: [0, -0.66, 1.12], scale: [0.38, 0.4, 0.4], component: 'head' },
      { shape: 'uv_sphere', position: [0, -0.98, 0.94], scale: [0.25, 0.28, 0.2], component: 'muzzle' },
      { shape: 'uv_sphere', position: [0, -1.23, 0.98], scale: [0.09, 0.08, 0.08], component: 'nose' },
      { shape: 'uv_sphere', position: [-0.28, -0.68, 1.42], scale: [0.13, 0.16, 0.27], component: 'ear' },
      { shape: 'uv_sphere', position: [0.28, -0.68, 1.42], scale: [0.13, 0.16, 0.27], component: 'ear' },
      { shape: 'cone', position: [0, 0.88, 1.17], scale: [0.1, 0.1, 0.3], component: 'tail' },
    ];
    for (const x of [-0.27, 0.27]) {
      for (const y of [-0.45, 0.58]) {
        parts.push({
          shape: 'cylinder',
          position: [x, y, 0.36],
          scale: [0.12, 0.12, 0.36],
          component: 'leg',
        });
      }
    }
    return { id: 'local_dog', name: 'Perro', parts };
  }

  if (includesWord(prompt, ['arbol', 'pino', 'tree'])) {
    return {
      id: 'local_tree',
      name: 'Árbol',
      parts: [
        { shape: 'cylinder', position: [0, 0, 0.25], scale: [0.12, 0.12, 0.25], component: 'trunk' },
        { shape: 'cone', position: [0, 0, 0.62], scale: [0.48, 0.48, 0.42], component: 'foliage' },
        { shape: 'cone', position: [0, 0, 1.02], scale: [0.38, 0.38, 0.4], component: 'foliage' },
        { shape: 'cone', position: [0, 0, 1.39], scale: [0.28, 0.28, 0.37], component: 'foliage' },
      ],
    };
  }

  if (includesWord(prompt, ['escalera', 'peldano', 'peldanos', 'escalon', 'escalones', 'staircase', 'stairs'])) {
    const countMatch = prompt.match(/\b(\d+)\s+(?:peldanos|escalones|steps)\b/);
    const stepCount = Math.max(2, Math.min(20, Number(countMatch?.[1] ?? 6)));
    const stepRun = 0.34;
    const stepRise = 0.24;
    const parts = Array.from({ length: stepCount }, (_, index) => {
      const height = (index + 1) * stepRise;
      return {
        shape: 'cube' as const,
        position: [
          (index - (stepCount - 1) / 2) * stepRun,
          0,
          height / 2,
        ] as Vec3,
        scale: [stepRun / 2, 0.42, height / 2] as Vec3,
        component: 'step',
      };
    });
    return { id: 'local_stairs', name: 'Escalera', parts };
  }

  if (includesWord(prompt, ['lampara', 'luminaria', 'lamp'])) {
    return {
      id: 'local_lamp',
      name: 'Lámpara',
      parts: [
        { shape: 'cylinder', position: [0, 0, 0.07], scale: [0.48, 0.48, 0.07], component: 'base' },
        { shape: 'cylinder', position: [0, 0, 0.78], scale: [0.07, 0.07, 0.72], component: 'stem' },
        { shape: 'cone', position: [0, 0, 1.72], scale: [0.52, 0.52, 0.36], component: 'shade' },
      ],
    };
  }

  if (includesWord(prompt, ['mesa', 'table', 'escritorio', 'desk'])) {
    const roundTop = includesWord(prompt, ['redonda', 'circular', 'round']);
    const parts: LocalGeometryPart[] = [
      {
        shape: roundTop ? 'cylinder' : 'cube',
        position: [0, 0, 1],
        scale: roundTop ? [0.65, 0.65, 0.09] : [1, 0.65, 0.09],
        component: 'tabletop',
      },
    ];
    for (const x of [-0.82, 0.82]) {
      for (const y of [-0.47, 0.47]) {
        parts.push({
          shape: 'cube',
          position: [x, y, 0.47],
          scale: [0.09, 0.09, 0.47],
          component: 'leg',
        });
      }
    }
    return { id: 'local_table', name: roundTop ? 'Mesa redonda' : 'Mesa', parts };
  }

  if (includesWord(prompt, ['silla', 'chair'])) {
    const parts: LocalGeometryPart[] = [
      {
        shape: 'cube',
        position: [0, 0, 0.9],
        scale: [0.55, 0.55, 0.08],
        component: 'seat',
      },
      {
        shape: 'cube',
        position: [0, 0.49, 1.45],
        scale: [0.55, 0.07, 0.55],
        component: 'backrest',
      },
    ];
    for (const x of [-0.43, 0.43]) {
      for (const y of [-0.43, 0.43]) {
        parts.push({
          shape: 'cube',
          position: [x, y, 0.43],
          scale: [0.06, 0.06, 0.43],
          component: 'leg',
        });
      }
    }
    return { id: 'local_chair', name: 'Silla', parts };
  }

  if (includesWord(prompt, ['casa', 'house'])) {
    return {
      id: 'local_house',
      name: 'Casa',
      parts: [
        { shape: 'cube', position: [0, 0, 0.72], scale: [1, 0.9, 0.72], component: 'body' },
        { shape: 'pyramid', position: [0, 0, 1.62], scale: [1.12, 1.02, 0.48], component: 'roof' },
      ],
    };
  }

  return null;
}

function applyUniformScale(recipe: LocalGeometryRecipe, prompt: string): void {
  const match = prompt.match(
    /\b(?:escala|tamano|size)\s+(\d+(?:[.,]\d+)?)\b/,
  );
  if (!match) return;

  const scale = clampDimension(Number(match[1].replace(',', '.')));
  for (const part of recipe.parts) {
    part.position = part.position.map((value) => value * scale) as Vec3;
    part.scale = part.scale.map((value) => value * scale) as Vec3;
  }
}

function buildLocalDesign(
  id: string,
  name: string,
  request: string,
  sourceParts: LocalGeometryPart[],
  summary: string,
  generatorName = 'LOOPA local',
): LocalGeometryDesign {
  if (sourceParts.length > 200) {
    throw new Error('Este chat alcanzó el límite local de partes por objeto.');
  }
  const parts = sourceParts.map((part) => ({
    ...part,
    position: [...part.position] as Vec3,
    scale: [...part.scale] as Vec3,
    ...(part.rotation ? { rotation: [...part.rotation] as Vec3 } : {}),
  }));
  const mesh = new EditableMesh();
  for (const part of parts) {
    appendTransformedMeshGeometry(
      mesh,
      createPrimitiveMesh(part.shape),
      {
        position: part.position,
        rotation: part.rotation ?? [0, 0, 0],
        scale: part.scale,
      },
      IDENTITY_TRANSFORM,
    );
  }

  const serializedMesh = mesh.toJSON();
  if (
    serializedMesh.vertices.length === 0 ||
    serializedMesh.faces.length === 0 ||
    serializedMesh.vertices.some((vertex) =>
      vertex.position.some((value) => !Number.isFinite(value)),
    )
  ) {
    throw new Error('El generador local produjo una malla inválida.');
  }

  const code = JSON.stringify(
    {
      generador: generatorName,
      version: 1,
      objeto: name,
      solicitud: request.trim(),
      partes: parts.map((part) => ({
        forma: part.shape,
        componente: part.component,
        posicion: part.position,
        escala: part.scale,
        rotacion: part.rotation ?? [0, 0, 0],
      })),
    },
    null,
    2,
  );

  return {
    id,
    name,
    summary: `${summary}${
      parts.length > 1
        ? ' Las piezas compuestas aún no se fusionan mediante una operación booleana.'
        : ''
    }`,
    code,
    mesh: serializedMesh,
    parts,
  };
}

export function createLocalGeometryDesignFromParts(
  id: string,
  name: string,
  request: string,
  parts: LocalGeometryPart[],
  summary: string,
  generatorName = 'LOOPA local',
): LocalGeometryDesign {
  if (!id.trim() || id.length > 120 || !name.trim() || name.length > 120) {
    throw new Error('La receta generada no tiene un identificador o nombre válido.');
  }
  if (parts.length === 0 || parts.length > 60) {
    throw new Error('La receta debe contener entre 1 y 60 partes.');
  }

  for (const part of parts) {
    if (
      !Object.prototype.hasOwnProperty.call(PRIMITIVE_LABELS, part.shape) ||
      part.position.some((value) => !Number.isFinite(value) || Math.abs(value) > 20) ||
      part.scale.some((value) => !Number.isFinite(value) || value <= 0 || value > 20) ||
      (part.rotation?.some(
        (value) => !Number.isFinite(value) || Math.abs(value) > 360,
      ) ??
        false) ||
      (part.component !== undefined &&
        (part.component.trim().length === 0 || part.component.length > 60))
    ) {
      throw new Error('La receta contiene una parte fuera de los límites permitidos.');
    }
  }

  return buildLocalDesign(
    id,
    name.trim(),
    request,
    parts,
    summary.trim().slice(0, 500) || `${name.trim()} generado por LOOPA CODE.`,
    generatorName,
  );
}

export function mergeCodeGeneratedPartsToMesh(
  parts: CodeGeneratedPart[],
): SerializedEditableMesh | null {
  if (parts.length === 0) return null;

  const merged = new EditableMesh();
  for (const part of parts) {
    const transformed = applyObjectTransformToMesh(
      EditableMesh.fromJSON(part.mesh),
      part.transform,
    );
    const vertexIds = new Map<string, string>();
    for (const vertex of transformed.vertices) {
      const nextVertex = merged.addVertex(
        vertex.position[0],
        vertex.position[1],
        vertex.position[2],
      );
      vertexIds.set(vertex.id, nextVertex.id);
    }
    for (const face of transformed.faces) {
      merged.addFace(
        face.vertexIds.map((id) => vertexIds.get(id) ?? id),
        face.materialId,
      );
    }
  }
  return merged.vertices.length > 0 && merged.faces.length > 0
    ? merged.toJSON()
    : null;
}

export function createProceduralGeometryDesign(params: {
  id: string;
  name: string;
  summary: string;
  language: 'json' | 'javascript';
  proceduralCode: string;
  previewParts: CodeGeneratedPart[];
}): LocalGeometryDesign {
  const cleanName = params.name.trim().slice(0, 120) || 'Modelo Procedural';
  const merged = mergeCodeGeneratedPartsToMesh(params.previewParts);
  if (!merged) {
    throw new Error('El script procedural no generó caras visibles.');
  }
  const cleanCode = params.proceduralCode.trim();
  return {
    id: params.id.trim().slice(0, 120) || `proc_${Date.now().toString(36)}`,
    name: cleanName,
    summary:
      params.summary.trim().slice(0, 500) ||
      `${cleanName} generado con geometría procedural (${params.previewParts.length} partes).`,
    code: cleanCode,
    mesh: merged,
    parts: [],
    language: params.language,
    proceduralCode: cleanCode,
    previewParts: params.previewParts,
  };
}

export function generateLocalGeometry(promptText: string): LocalGeometryDesign {
  const prompt = normalizePrompt(promptText);
  if (!prompt) {
    throw new Error('Describe una forma para generar geometría local.');
  }

  const recipe = createObjectRecipe(prompt) ?? createPrimitiveRecipe(prompt);
  if (!recipe) {
    throw new Error(
      'Aún no reconozco ese diseño. Prueba con cubo, caja, esfera, cilindro, cono, pirámide, toroide, disco, perro, vehículo, árbol, escalera, mesa, silla, lámpara o casa.',
    );
  }
  applyUniformScale(recipe, prompt);

  return buildLocalDesign(
    recipe.id,
    recipe.name,
    promptText,
    recipe.parts,
    `${recipe.name} creado localmente con ${recipe.parts.length} ${
      recipe.parts.length === 1 ? 'forma' : 'formas'
    }. No se usó una API.`,
  );
}

const COMPONENT_TARGETS = [
  { component: 'wheel', words: ['rueda', 'ruedas', 'llanta', 'llantas'] },
  { component: 'leg', words: ['pata', 'patas', 'pierna', 'piernas'] },
  { component: 'roof', words: ['techo', 'tejado'] },
  { component: 'tail', words: ['cola'] },
  { component: 'ear', words: ['oreja', 'orejas'] },
  { component: 'foliage', words: ['hoja', 'hojas', 'rama', 'ramas', 'follaje'] },
  { component: 'step', words: ['escalon', 'escalones', 'peldano', 'peldanos'] },
  { component: 'seat', words: ['asiento'] },
  { component: 'backrest', words: ['respaldo'] },
  { component: 'tabletop', words: ['tablero', 'cubierta'] },
  { component: 'shade', words: ['pantalla'] },
  { component: 'stem', words: ['tallo', 'poste'] },
  { component: 'base', words: ['base'] },
];

function findComponentTarget(prompt: string): string | null {
  return (
    COMPONENT_TARGETS.find(({ words }) => includesWord(prompt, words))
      ?.component ?? null
  );
}

function findRecipeForDesign(design: LocalGeometryDesign): LocalGeometryRecipe | null {
  const name = normalizePrompt(design.name);
  return createObjectRecipe(name) ?? createPrimitiveRecipe(name);
}

function getPartOffsetX(design: LocalGeometryDesign): number {
  if (design.mesh.vertices.length === 0) return 2;
  const xValues = design.mesh.vertices.map((vertex) => vertex.position[0]);
  return Math.max(...xValues) - Math.min(...xValues) + 1.5;
}

export function applyLocalGeometryEdit(
  current: LocalGeometryDesign,
  instruction: string,
): LocalGeometryDesign | null {
  const prompt = normalizePrompt(instruction);
  if (!prompt) {
    throw new Error('Escribe qué quieres agregar o quitar.');
  }

  const removeIntent = includesWord(prompt, [
    'quita',
    'quitar',
    'elimina',
    'eliminar',
    'borra',
    'borrar',
    'remove',
    'delete',
  ]);
  const addIntent = includesWord(prompt, [
    'agrega',
    'agregar',
    'anade',
    'anadir',
    'pon',
    'poner',
    'incorpora',
    'incorporar',
    'add',
  ]);

  if (removeIntent) {
    const component = findComponentTarget(prompt);
    if (component) {
      const parts = current.parts.filter(
        (part) => part.component !== component,
      );
      if (parts.length === current.parts.length) {
        throw new Error(`Este objeto no tiene ${component} para quitar.`);
      }
      if (parts.length === 0) return null;
      return buildLocalDesign(
        current.id,
        current.name,
        instruction,
        parts,
        `Quité ${component} de ${current.name}.`,
      );
    }

    const matchingRecipe =
      createObjectRecipe(prompt) ?? createPrimitiveRecipe(prompt);
    if (
      includesWord(prompt, ['todo', 'completo', 'completa']) ||
      matchingRecipe?.id === current.id
    ) {
      return null;
    }
    throw new Error(
      'No reconocí qué parte quieres quitar. Prueba con ruedas, patas, techo, cola, orejas, ramas, escalones, asiento o respaldo.',
    );
  }

  if (addIntent) {
    const component = findComponentTarget(prompt);
    const template = findRecipeForDesign(current);
    if (component && template) {
      const componentParts = template.parts.filter(
        (part) => part.component === component,
      );
      if (componentParts.length > 0) {
        if (current.parts.some((part) => part.component === component)) {
          throw new Error(`Este objeto ya tiene ${component}.`);
        }
        return buildLocalDesign(
          current.id,
          current.name,
          instruction,
          [...current.parts, ...componentParts],
          `Agregué ${component} a ${current.name}.`,
        );
      }
    }

    const recipe = createObjectRecipe(prompt) ?? createPrimitiveRecipe(prompt);
    if (!recipe) {
      throw new Error(
        'No reconocí qué agregar. Prueba con un cubo, esfera, cilindro, ruedas, patas, techo o una forma compatible.',
      );
    }
    const offsetX = getPartOffsetX(current);
    const newParts = recipe.parts.map((part) => ({
      ...part,
      position: [part.position[0] + offsetX, part.position[1], part.position[2]] as Vec3,
    }));
    return buildLocalDesign(
      current.id,
      `${current.name} + ${recipe.name}`,
      instruction,
      [...current.parts, ...newParts],
      `Agregué ${recipe.name} junto a ${current.name}.`,
    );
  }

  const replacement = createObjectRecipe(prompt) ?? createPrimitiveRecipe(prompt);
  if (replacement) {
    applyUniformScale(replacement, prompt);
    return buildLocalDesign(
      replacement.id,
      replacement.name,
      instruction,
      replacement.parts,
      `Reemplacé la geometría por ${replacement.name}.`,
    );
  }

  const larger = includesWord(prompt, ['grande', 'agranda', 'agrandalo']);
  const smaller = includesWord(prompt, ['pequeno', 'pequena', 'reduce', 'reducele']);
  if (larger || smaller) {
    const factor = larger ? 1.2 : 0.8;
    const parts = current.parts.map((part) => ({
      ...part,
      position: part.position.map((value) => value * factor) as Vec3,
      scale: part.scale.map((value) => value * factor) as Vec3,
    }));
    return buildLocalDesign(
      current.id,
      current.name,
      instruction,
      parts,
      `${larger ? 'Agrandé' : 'Reduje'} ${current.name}.`,
    );
  }

  throw new Error(
    'Por ahora puedo reemplazar la forma, hacerla más grande o pequeña, y agregar o quitar partes compatibles.',
  );
}
