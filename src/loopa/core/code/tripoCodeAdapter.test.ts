import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseLoopaCodeModel } from './codeTransfer';
import { createMultiProviderCodeRegistry } from './multiProviderCodeAdapter';
import {
  createTripoCodeGenerationAdapter,
  parseGlbBufferToLoopaMesh,
} from './tripoCodeAdapter';

function buildMinimalCubeGlbBuffer(): ArrayBuffer {
  // Simple triangle tetrahedron in Y-up coordinates
  const positions = new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
    0, 0, 1,
  ]);
  const indices = new Uint16Array([
    0, 2, 1,
    0, 1, 3,
    1, 2, 3,
    2, 0, 3,
  ]);

  const posBytes = new Uint8Array(positions.buffer);
  const idxBytes = new Uint8Array(indices.buffer);
  const binLength = posBytes.byteLength + idxBytes.byteLength;
  const binPaddedLength = Math.ceil(binLength / 4) * 4;

  const gltfDoc = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'TripoTetra', mesh: 0 }],
    meshes: [
      {
        name: 'TripoTetraMesh',
        primitives: [
          {
            attributes: { POSITION: 0 },
            indices: 1,
            material: 0,
            mode: 4,
          },
        ],
      },
    ],
    materials: [
      {
        name: 'TripoPBR',
        pbrMetallicRoughness: {
          baseColorFactor: [0.2, 0.6, 0.9, 1],
          roughnessFactor: 0.35,
          metallicFactor: 0.15,
        },
      },
    ],
    accessors: [
      {
        bufferView: 0,
        byteOffset: 0,
        componentType: 5126, // FLOAT
        count: 4,
        type: 'VEC3',
      },
      {
        bufferView: 1,
        byteOffset: 0,
        componentType: 5123, // UNSIGNED_SHORT
        count: 12,
        type: 'SCALAR',
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength },
      {
        buffer: 0,
        byteOffset: posBytes.byteLength,
        byteLength: idxBytes.byteLength,
      },
    ],
    buffers: [{ byteLength: binLength }],
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltfDoc));
  const jsonPadding = (4 - (jsonBytes.length % 4)) % 4;
  const jsonPaddedLength = jsonBytes.length + jsonPadding;

  const totalLength = 12 + 8 + jsonPaddedLength + 8 + binPaddedLength;
  const out = new ArrayBuffer(totalLength);
  const view = new DataView(out);
  const u8 = new Uint8Array(out);

  // Header
  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);

  // JSON chunk
  let offset = 12;
  view.setUint32(offset, jsonPaddedLength, true);
  view.setUint32(offset + 4, 0x4e4f534a, true); // JSON
  u8.set(jsonBytes, offset + 8);
  for (let i = 0; i < jsonPadding; i++) {
    u8[offset + 8 + jsonBytes.length + i] = 0x20;
  }

  // BIN chunk
  offset += 8 + jsonPaddedLength;
  view.setUint32(offset, binPaddedLength, true);
  view.setUint32(offset + 4, 0x004e4942, true); // BIN
  u8.set(posBytes, offset + 8);
  u8.set(idxBytes, offset + 8 + posBytes.byteLength);

  return out;
}

describe('Tripo AI 3D generation adapter', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('parses binary GLB v2 buffers into Z-up LOOPA meshes with PBR materials', () => {
    const glb = buildMinimalCubeGlbBuffer();
    const result = parseGlbBufferToLoopaMesh(glb, 'Tetraedro');

    expect(result.combinedMesh.vertices).toHaveLength(4);
    expect(result.combinedMesh.faces).toHaveLength(4);
    expect(result.previewParts).toHaveLength(1);
    expect(result.previewParts[0].color).toBe('#3399e6');
    expect(result.previewParts[0].roughness).toBeCloseTo(0.35, 2);
    expect(result.previewParts[0].metalness).toBeCloseTo(0.15, 2);
    const minZ = Math.min(...result.combinedMesh.vertices.map((v) => v.position[2]));
    expect(minZ).toBeCloseTo(0, 3);
  });

  it('runs text-to-model generation, task polling, and GLB import cleanly', async () => {
    const glb = buildMinimalCubeGlbBuffer();
    let pollCount = 0;

    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'https://openapi.tripo3d.ai/v3/generation/text-to-model') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ code: 0, data: { task_id: 'task_tripo_1234' } }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://openapi.tripo3d.ai/v3/tasks/task_tripo_1234') {
        pollCount += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              status: pollCount === 1 ? 'running' : 'success',
              output:
                pollCount >= 2
                  ? { model_url: 'https://cdn.tripo3d.ai/outputs/robot.glb' }
                  : {},
            },
          }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://cdn.tripo3d.ai/outputs/robot.glb') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-length': String(glb.byteLength) }),
          arrayBuffer: async () => glb,
        } as unknown as Response;
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const adapter = createTripoCodeGenerationAdapter({
      apiKey: 'tsk_test_key',
      fetchImpl: fetchMock as unknown as typeof fetch,
      pollIntervalMs: 1,
    });

    const serialized = await adapter.generate({
      prompt: 'Crea un robot estilizado',
      referenceImages: [],
      model: 'v3.1-20260211',
    });

    const parsed = parseLoopaCodeModel(serialized);
    expect(parsed.name).toBe('Robot estilizado');
    expect(parsed.mesh.faces.length).toBe(4);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('uploads reference image and invokes image-to-model when an image is attached', async () => {
    const glb = buildMinimalCubeGlbBuffer();
    const calls: string[] = [];

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url === 'https://openapi.tripo3d.ai/v3/files') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { file_token: 'file_tok_999' } }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://openapi.tripo3d.ai/v3/generation/image-to-model') {
        const body = JSON.parse(String(init?.body));
        expect(body.input).toBe('file_tok_999');
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { task_id: 'task_img_555' } }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://openapi.tripo3d.ai/v3/tasks/task_img_555') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              status: 'success',
              output: { model_url: 'https://cdn.tripo3d.ai/outputs/from-img.glb' },
            },
          }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://cdn.tripo3d.ai/outputs/from-img.glb') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-length': String(glb.byteLength) }),
          arrayBuffer: async () => glb,
        } as unknown as Response;
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const adapter = createTripoCodeGenerationAdapter({
      apiKey: 'tsk_test_key',
      fetchImpl: fetchMock as unknown as typeof fetch,
      pollIntervalMs: 1,
    });

    await adapter.generate({
      prompt: 'Convierte esta imagen a 3D',
      referenceImages: [
        {
          name: 'ref.png',
          mimeType: 'image/png',
          data: Buffer.from('fake-png-bytes').toString('base64'),
        },
      ],
    });

    expect(calls).toContain('https://openapi.tripo3d.ai/v3/files');
    expect(calls).toContain('https://openapi.tripo3d.ai/v3/generation/image-to-model');
  });

  it('blocks unsafe internal download URLs returned in Tripo output', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'https://openapi.tripo3d.ai/v3/generation/text-to-model') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { task_id: 'task_ssrf_1' } }),
          text: async () => '',
        } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            status: 'success',
            output: { model_url: 'http://127.0.0.1:8080/secret.glb' },
          },
        }),
        text: async () => '',
      } as unknown as Response;
    });

    const adapter = createTripoCodeGenerationAdapter({
      apiKey: 'tsk_test_key',
      fetchImpl: fetchMock as unknown as typeof fetch,
      pollIntervalMs: 1,
    });

    await expect(
      adapter.generate({
        prompt: 'Casco',
        referenceImages: [],
      }),
    ).rejects.toThrow(/validación de seguridad/);
  });

  it('prioritizes TRIPO_API_KEY automatically in createMultiProviderCodeRegistry when configured', () => {
    process.env.OPENAI_API_KEY = 'sk-openai';
    process.env.TRIPO_API_KEY = 'tsk-tripo';

    const registry = createMultiProviderCodeRegistry({
      getGeminiClient: () => null,
    });
    const status = registry.getStatus();
    expect(status.available).toBe(true);
    expect(status.provider).toBe('tripo');
    expect(status.activeDefault?.provider).toBe('tripo');

    const resolved = registry.resolveAdapter();
    expect(resolved.resolvedProvider).toBe('tripo');
  });

  it('includes learned Web DB examples in Tripo AI text-to-model prompt', async () => {
    const glb = buildMinimalCubeGlbBuffer();
    let capturedPrompt = '';

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === 'https://openapi.tripo3d.ai/v3/generation/text-to-model') {
        const body = JSON.parse(String(init?.body)) as { prompt?: string };
        capturedPrompt = body.prompt ?? '';
        return {
          ok: true,
          status: 200,
          json: async () => ({ code: 0, data: { task_id: 'task_learned_1' } }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://openapi.tripo3d.ai/v3/tasks/task_learned_1') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              status: 'success',
              output: { model_url: 'https://cdn.tripo3d.ai/outputs/vase.glb' },
            },
          }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url === 'https://cdn.tripo3d.ai/outputs/vase.glb') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-length': String(glb.byteLength) }),
          arrayBuffer: async () => glb,
        } as unknown as Response;
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const adapter = createTripoCodeGenerationAdapter({
      apiKey: 'tsk_test_key',
      fetchImpl: fetchMock as unknown as typeof fetch,
      pollIntervalMs: 1,
    });

    await adapter.generate({
      prompt: 'Crea un jarrón elegante',
      referenceImages: [],
      learnedExamples: [
        {
          name: 'Jarrón Cristal',
          category: 'prop',
          prompt: 'Jarrón alto con cuello estrecho',
          summary: 'Silueta curva de revolución',
          tags: ['jarron'],
          boundsSize: [0.5, 0.5, 1.4],
          geometryProfile: {
            isLatheLike: true,
            boundsSize: [0.5, 0.5, 1.4],
            aspect: { widthToDepth: 1, heightToFootprint: 2.8 },
            vertexCount: 40,
          },
          parts: [],
        },
      ],
    });

    expect(capturedPrompt).toContain('Referencia BD: Jarrón Cristal [0.5x0.5x1.4]');
    expect(capturedPrompt).toContain('perfil revolución');
    expect(capturedPrompt).toContain('Silueta curva');
  });
});
