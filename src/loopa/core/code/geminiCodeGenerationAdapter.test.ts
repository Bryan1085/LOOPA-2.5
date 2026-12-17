import { describe, expect, it } from 'vitest';
import { generateLocalGeometry } from './localGeometryGenerator';
import {
  createGeminiCodeGenerationAdapter,
  evaluateGeminiGeometryResponse,
  parseGeminiGeometryRecipe,
  type GeminiCodeGenerationClient,
} from './geminiCodeGenerationAdapter';
import { serializeLoopaCodeModel, parseLoopaCodeModel } from './codeTransfer';
import { validateAssistantReferenceImages } from '../nodes/assistantRouter';

const onePartRecipe = {
  name: 'Forma orgánica',
  summary: 'Cuerpo principal de referencia.',
  parts: [
    {
      shape: 'uv_sphere',
      component: 'body',
      position: [0, 0, 0],
      scale: [1.2, 0.8, 0.7],
      rotation: [0, 0, 0],
    },
  ],
};

describe('Gemini LOOPA CODE recipe validation', () => {
  it('turns a structured recipe into a validated LOOPA mesh', () => {
    const design = parseGeminiGeometryRecipe(
      JSON.stringify(onePartRecipe),
      { prompt: 'Crea una forma orgánica' },
    );

    expect(design.name).toBe('Forma orgánica');
    expect(design.mesh.vertices.length).toBeGreaterThan(0);
    expect(design.mesh.faces.length).toBeGreaterThan(0);
    expect(design.parts[0].component).toBe('body');
  });

  it('keeps the existing model ID when Gemini returns a follow-up design', () => {
    const current = generateLocalGeometry('Crea un perro');
    const design = parseGeminiGeometryRecipe(
      JSON.stringify(onePartRecipe),
      {
        prompt: 'Haz el cuerpo más redondo',
        currentModel: serializeLoopaCodeModel(current),
      },
    );

    expect(design.id).toBe(current.id);
  });

  it('rejects unknown primitives, unsafe dimensions, and invalid JSON', () => {
    expect(() =>
      parseGeminiGeometryRecipe('{', { prompt: 'Crea una forma' }),
    ).toThrow(/JSON válida/);

    expect(() =>
      parseGeminiGeometryRecipe(
        JSON.stringify({
          ...onePartRecipe,
          parts: [{ ...onePartRecipe.parts[0], shape: 'eval' }],
        }),
        { prompt: 'Crea una forma' },
      ),
    ).toThrow(/parte no permitida/);

    expect(() =>
      parseGeminiGeometryRecipe(
        JSON.stringify({
          ...onePartRecipe,
          parts: [{ ...onePartRecipe.parts[0], position: [500, 0, 0] }],
        }),
        { prompt: 'Crea una forma' },
      ),
    ).toThrow(/posición fuera de los límites/);
  });

  it('sends image references through Gemini and returns a LOOPA transfer package', async () => {
    let capturedRequest: unknown;
    const client: GeminiCodeGenerationClient = {
      models: {
        generateContent: async (request) => {
          capturedRequest = request;
          return { text: JSON.stringify(onePartRecipe) };
        },
      },
    };
    const adapter = createGeminiCodeGenerationAdapter(client);
    const generated = await adapter.generate({
      prompt: 'Diseña un animal usando la referencia',
      referenceImages: validateAssistantReferenceImages([
        {
          name: 'animal.png',
          mimeType: 'image/png',
          dataUrl: 'data:image/png;base64,aGVsbG8=',
        },
      ]),
    });

    expect(adapter.name).toBe('gemini');
    expect(adapter.supportsImages).toBe(true);
    expect(JSON.parse(generated).format).toBe('loopa-code-model');
    expect(capturedRequest).toMatchObject({
      model: expect.any(String),
      config: { responseMimeType: 'application/json' },
      contents: [
        {
          role: 'user',
          parts: expect.arrayContaining([
            {
              inlineData: {
                mimeType: 'image/png',
                data: 'aGVsbG8=',
              },
            },
          ]),
        },
      ],
    });
  });

  it('includes learned database models and proceduralCode in the Gemini prompt context', async () => {
    let capturedText = '';
    const client: GeminiCodeGenerationClient = {
      models: {
        generateContent: async (request) => {
          const firstPart = request.contents?.[0]?.parts?.[0] as
            | { text?: string }
            | undefined;
          capturedText = firstPart?.text ?? '';
          return { text: JSON.stringify(onePartRecipe) };
        },
      },
    };
    const adapter = createGeminiCodeGenerationAdapter(client);
    await adapter.generate({
      prompt: 'Crea un jarrón inspirado en mis modelos',
      referenceImages: [],
      learnedExamples: [
        {
          id: 'lm_1',
          name: 'Jarrón de Vidrio',
          category: 'prop',
          prompt: 'Jarrón curvo de vidrio',
          summary: 'Silueta de revolución con cuello estrecho.',
          proceduralLanguage: 'javascript',
          proceduralCode: 'function build(loopa){ return loopa.mesh.createCube(1); }',
          geometryProfile: {
            boundsSize: [0.9, 0.9, 1.8],
            verticalAxis: 'z',
            isLatheLike: true,
            recommendedOp: 'lathe',
            slices: [{ z: 0, rx: 0.35, ry: 0.35, rAvg: 0.35 }],
            suggestedLatheProfile: [
              [0.35, 0],
              [0.52, 0.7],
              [0.2, 1.4],
              [0.3, 1.8],
            ],
          },
          parts: [
            {
              shape: 'cube',
              component: 'core',
              position: [0, 0, 1],
              scale: [0.6, 0.6, 0.2],
              rotation: [0, 0, 0],
            },
          ],
        },
      ],
    });

    expect(capturedText).toContain('MODELOS APRENDIDOS DE LA BASE DE DATOS');
    expect(capturedText).toContain('Jarrón de Vidrio');
    expect(capturedText).toContain('function build(loopa)');
    expect(capturedText).toContain('suggestedLatheProfile');
  });

  it('evaluates full procedural JavaScript mode and custom JSON mode with PBR colors', async () => {
    const jsDesign = await evaluateGeminiGeometryResponse(
      JSON.stringify({
        mode: 'javascript',
        name: 'Copa Navideña',
        summary: 'Copa generada por revolución con detalle metálico.',
        script: `
          function build(loopa) {
            const cup = loopa.mesh.lathe([[0.01, 0], [0.35, 0.05], [0.1, 0.5], [0.42, 1.1], [0.01, 1.1]], 16);
            const ring = loopa.mesh.sweep(
              [[-0.03, -0.02], [0.03, -0.02], [0.03, 0.02], [-0.03, 0.02]],
              [[0.4, 0, 1.1], [0, 0.4, 1.1], [-0.4, 0, 1.1], [0, -0.4, 1.1]],
              true,
            );
            return {
              title: 'Copa Navideña',
              objects: [
                { name: 'Cuerpo', mesh: cup, color: '#dc2626', roughness: 0.2, metalness: 0.1 },
                { name: 'Borde', mesh: ring, color: '#facc15', roughness: 0.18, metalness: 0.85 },
              ],
            };
          }
        `,
      }),
      { prompt: 'Crea una copa navideña' },
    );

    expect(jsDesign.language).toBe('javascript');
    expect(jsDesign.proceduralCode).toContain('loopa.mesh.lathe');
    expect(jsDesign.previewParts).toHaveLength(2);
    expect(jsDesign.previewParts?.[0].color).toBe('#dc2626');
    expect(jsDesign.previewParts?.[1].metalness).toBe(0.85);
    expect(jsDesign.mesh.vertices.length).toBeGreaterThan(60);

    const jsonDesign = await evaluateGeminiGeometryResponse(
      JSON.stringify({
        mode: 'json',
        name: 'Estrella Custom',
        summary: 'Malla personalizada.',
        jsonSpec: JSON.stringify({
          name: 'Estrella Custom',
          units: 'm',
          objects: [
            {
              name: 'Estrella',
              type: 'custom',
              vertices: [
                [-0.5, -0.5, 0],
                [0.5, -0.5, 0],
                [0.5, 0.5, 0],
                [-0.5, 0.5, 0],
                [0, 0, 0.9],
              ],
              faces: [
                [0, 1, 4],
                [1, 2, 4],
                [2, 3, 4],
                [3, 0, 4],
                [3, 2, 1, 0],
              ],
              color: '#facc15',
            },
          ],
        }),
      }),
      { prompt: 'Crea una estrella custom' },
    );

    expect(jsonDesign.language).toBe('json');
    expect(jsonDesign.previewParts).toHaveLength(1);
    expect(jsonDesign.mesh.vertices.length).toBe(5);
  });

  it('performs 1-shot sandbox self-repair when the initial procedural script throws', async () => {
    let calls = 0;
    const client: GeminiCodeGenerationClient = {
      models: {
        generateContent: async () => {
          calls += 1;
          if (calls === 1) {
            return {
              text: JSON.stringify({
                mode: 'javascript',
                name: 'Árbol roto',
                summary: 'Intento inicial.',
                script: 'function build(loopa) { return nonExistentHelper(); }',
              }),
            };
          }
          return {
            text: JSON.stringify({
              mode: 'javascript',
              name: 'Árbol reparado',
              summary: 'Pino con capas procedurales.',
              script: `
                function build(loopa) {
                  return {
                    title: 'Árbol reparado',
                    objects: [
                      { name: 'Pino', mesh: loopa.mesh.createCone(0.8, 1.8, 16), color: '#15803d' },
                    ],
                  };
                }
              `,
            }),
          };
        },
      },
    };

    const adapter = createGeminiCodeGenerationAdapter(client);
    const serialized = await adapter.generate({
      prompt: 'Crea un pino de navidad',
      referenceImages: [],
    });
    const parsed = parseLoopaCodeModel(serialized);
    expect(calls).toBe(2);
    expect(parsed.name).toBe('Árbol reparado');
    expect(parsed.language).toBe('javascript');
    expect(parsed.previewParts?.[0].color).toBe('#15803d');
  });
});
