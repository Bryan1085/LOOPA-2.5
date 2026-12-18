import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../mesh/primitives';
import {
  deserializeMeshFromFirestore,
  getLearnedModelsRevision,
  inferLearnedModelMetadata,
  markLearnedModelsDirty,
  reconstructDesignFromLearnedModel,
  reconstructDesignFromLearnedModelAsync,
  selectRelevantLearnedExamples,
  serializeMeshForFirestore,
  type LearnedModelRecord,
} from './learnedModelsService';

describe('learnedModelsService', () => {
  it('serializes and deserializes EditableMesh to native Firestore arrays without JSON strings', () => {
    const cube = createCubeMesh(2).toJSON();
    const { meshData, stats, omittedDenseMesh } =
      serializeMeshForFirestore(cube);

    expect(omittedDenseMesh).toBe(false);
    expect(meshData).toBeDefined();
    expect(stats.vertexCount).toBe(8);
    expect(stats.faceCount).toBe(6);
    expect(stats.boundsSize).toEqual([2, 2, 2]);

    const restored = deserializeMeshFromFirestore(meshData!);
    expect(restored).not.toBeNull();
    expect(restored!.vertices).toHaveLength(8);
    expect(restored!.faces).toHaveLength(6);
  });

  it('ranks relevant learned models higher when selecting AI examples and preserves proceduralCode', () => {
    const models: LearnedModelRecord[] = [
      {
        id: 'lm_chair',
        ownerUid: 'u1',
        authorName: 'Creador',
        name: 'Silla Moderna',
        prompt: 'Crea una silla de madera con respaldo alto',
        summary: 'Silla con 4 patas y respaldo.',
        category: 'furniture',
        tags: ['silla', 'madera', 'mueble'],
        sourceType: 'loopa_code',
        visibility: 'public',
        proceduralLanguage: 'javascript',
        proceduralCode: 'function build(loopa){ return { title: "Silla", objects: [{ name: "Asiento", mesh: loopa.mesh.createBox(0.5, 0.5, 0.08), color: "#a16207" }] }; }',
        parts: [
          {
            shape: 'cube',
            component: 'seat',
            position: [0, 0, 0.5],
            scale: [0.5, 0.5, 0.08],
            rotation: [0, 0, 0],
          },
        ],
        stats: {
          vertexCount: 8,
          edgeCount: 12,
          faceCount: 6,
          boundsSize: [0.5, 0.5, 1],
        },
        learnedUsageCount: 1,
        createdAtMs: 1000,
        updatedAtMs: 1000,
      },
      {
        id: 'lm_ship',
        ownerUid: 'u1',
        authorName: 'Creador',
        name: 'Cohete Espacial',
        prompt: 'Crea un cohete con propulsores',
        summary: 'Cohete con cono superior.',
        category: 'vehicle',
        tags: ['cohete', 'nave'],
        sourceType: 'loopa_code',
        visibility: 'private',
        parts: [],
        stats: {
          vertexCount: 16,
          edgeCount: 24,
          faceCount: 12,
          boundsSize: [1, 1, 3],
        },
        learnedUsageCount: 0,
        createdAtMs: 2000,
        updatedAtMs: 2000,
      },
    ];

    const selected = selectRelevantLearnedExamples(
      models,
      'Haz una silla con respaldo curvo',
      2,
    );
    expect(selected[0].id).toBe('lm_chair');
    expect(selected[0].parts).toHaveLength(1);
    expect(selected[0].proceduralLanguage).toBe('javascript');
    expect(selected[0].proceduralCode).toContain('function build(loopa)');
  });

  it('reconstructs a full LocalGeometryDesign from stored meshData or proceduralCode', async () => {
    const cube = createCubeMesh(1.5).toJSON();
    const { meshData, stats } = serializeMeshForFirestore(cube);

    const record: LearnedModelRecord = {
      id: 'lm_reconstruct',
      ownerUid: 'u1',
      authorName: 'Creador',
      name: 'Cubo Guardado',
      prompt: 'Cubo mediano',
      summary: 'Cubo guardado en BD.',
      category: 'prop',
      tags: ['cubo'],
      sourceType: 'scene_object',
      visibility: 'private',
      parts: [],
      meshData,
      stats,
      learnedUsageCount: 0,
      createdAtMs: 100,
      updatedAtMs: 100,
    };

    const design = reconstructDesignFromLearnedModel(record);
    expect(design).not.toBeNull();
    expect(design!.name).toBe('Cubo Guardado');
    expect(design!.mesh.vertices).toHaveLength(8);
    expect(design!.mesh.faces).toHaveLength(6);

    const proceduralRecord: LearnedModelRecord = {
      ...record,
      id: 'lm_procedural',
      name: 'Campana Navideña',
      meshData: undefined,
      proceduralLanguage: 'javascript',
      proceduralCode: `
        function build(loopa) {
          const bell = loopa.mesh.lathe([[0.01, 0], [0.45, 0.1], [0.22, 0.6], [0.05, 0.9], [0.01, 0.9]], 14);
          return {
            title: 'Campana Navideña',
            objects: [{ name: 'Campana', mesh: bell, color: '#facc15', metalness: 0.85, roughness: 0.2 }],
          };
        }
      `,
    };

    const asyncDesign = await reconstructDesignFromLearnedModelAsync(proceduralRecord);
    expect(asyncDesign).not.toBeNull();
    expect(asyncDesign!.language).toBe('javascript');
    expect(asyncDesign!.previewParts).toHaveLength(1);
    expect(asyncDesign!.previewParts?.[0].color).toBe('#facc15');
    expect(asyncDesign!.mesh.vertices.length).toBeGreaterThan(40);
  });

  it('extracts lathe geometryProfile from an uploaded glass vase mesh and matches it strongly', async () => {
    const {
      extractGeometryProfileFromMesh,
      buildProceduralScriptFromProfile,
    } = await import('./meshLearningProfile');
    const { findStrongLearnedMatch } = await import('./learnedModelsService');
    const { evaluateLoopaCode } = await import('../code/codeSandbox');

    const vaseEval = await evaluateLoopaCode(
      'javascript',
      `function build(loopa) {
        const v = loopa.mesh.lathe([[0.01,0],[0.38,0.08],[0.55,0.65],[0.2,1.25],[0.32,1.75],[0.01,1.75]], 20);
        return { title: 'Jarrón de Vidrio', objects: [{ name: 'Jarron', mesh: v }] };
      }`,
    );
    expect(vaseEval.ok).toBe(true);
    const vaseMesh = vaseEval.parts[0].mesh;
    const { meshData, stats } = serializeMeshForFirestore(vaseMesh);
    expect(meshData).toBeDefined();

    const profile = extractGeometryProfileFromMesh(vaseMesh);
    expect(profile).toBeDefined();
    expect(profile!.isLatheLike).toBe(true);
    expect(profile!.suggestedLatheProfile!.length).toBeGreaterThanOrEqual(6);

    const synthesizedJs = buildProceduralScriptFromProfile('Jarrón de Vidrio', profile!);
    expect(synthesizedJs).toContain('loopa.mesh.lathe');
    expect(synthesizedJs).toContain('#bae6fd');

    const storedRecord: LearnedModelRecord = {
      id: 'lm_vase',
      ownerUid: 'u1',
      authorName: 'Bryan',
      name: 'Jarrón de Vidrio',
      prompt: 'Crea un jarrón de vidrio elegante',
      summary: 'Jarrón con cuello estrecho y base ancha.',
      category: 'prop',
      tags: ['jarron', 'vidrio'],
      sourceType: 'imported',
      visibility: 'public',
      parts: [],
      meshData,
      stats,
      learnedUsageCount: 0,
      createdAtMs: 500,
      updatedAtMs: 500,
    };

    const selected = selectRelevantLearnedExamples(
      [storedRecord],
      'hazme un jarron de vidrio',
      2,
    );
    expect(selected[0].id).toBe('lm_vase');
    expect(selected[0].geometryProfile?.isLatheLike).toBe(true);
    expect(
      selected[0].geometryProfile?.suggestedLatheProfile?.length,
    ).toBeGreaterThanOrEqual(6);

    const match = findStrongLearnedMatch([storedRecord], 'hazme un jarron de vidrio');
    expect(match?.id).toBe('lm_vase');
  });

  it('infers category and tags automatically and increments cache revision when marked dirty', () => {
    const chair = inferLearnedModelMetadata('Silla Roble', 'Crea una silla moderna');
    expect(chair.category).toBe('furniture');
    expect(chair.tags).toEqual(expect.arrayContaining(['silla', 'roble', 'moderna']));

    const revBefore = getLearnedModelsRevision();
    markLearnedModelsDirty();
    expect(getLearnedModelsRevision()).toBe(revBefore + 1);
  });
});
