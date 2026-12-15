import { describe, expect, it } from 'vitest';
import { generateLocalGeometry } from './localGeometryGenerator';
import {
  createGeminiCodeGenerationAdapter,
  parseGeminiGeometryRecipe,
  type GeminiCodeGenerationClient,
} from './geminiCodeGenerationAdapter';
import { serializeLoopaCodeModel } from './codeTransfer';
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
});
