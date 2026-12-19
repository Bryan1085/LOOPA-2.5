import http from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCodeGenerationRouter } from './codeGenerationRouter';
import { parseLoopaCodeModel } from './codeTransfer';
import {
  createExternalCodeGenerationAdapter,
  createMultiProviderCodeRegistry,
} from './multiProviderCodeAdapter';

function mockJsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('LOOPA CODE multi-provider AI adapters', () => {
  const originalEnv = { ...process.env };
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    process.env = { ...originalEnv };
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it('generates and validates a procedural 3D model via Groq (with markdown fence stripping)', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        choices: [
          {
            message: {
              content: [
                '```json',
                JSON.stringify({
                  mode: 'javascript',
                  name: 'Copa Groq',
                  summary: 'Copa torneada generada con Llama.',
                  script: `function build(loopa) {
  const cup = loopa.mesh.lathe([[0.01, 0], [0.22, 0.04], [0.06, 0.25], [0.25, 0.65]], 20);
  return {
    title: 'Copa Groq',
    objects: [{ name: 'Copa', mesh: cup, color: '#bae6fd', roughness: 0.1, metalness: 0.05 }]
  };
}`,
                }),
                '```',
              ].join('\n'),
            },
          },
        ],
      }),
    );

    const adapter = createExternalCodeGenerationAdapter({
      providerId: 'groq',
      apiKey: 'test-groq-key',
      defaultModel: 'llama-3.3-70b-versatile',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const serialized = await adapter.generate({
      prompt: 'Crea una copa de vidrio',
      referenceImages: [],
      model: 'llama-3.3-70b-versatile',
    });

    const parsed = parseLoopaCodeModel(serialized);
    expect(parsed.name).toBe('Copa Groq');
    expect(parsed.language).toBe('javascript');
    expect(parsed.mesh.vertices.length).toBeGreaterThan(20);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(JSON.parse(String(init.body)).model).toBe('llama-3.3-70b-versatile');
  });

  it('exposes configured providers in /api/code/status and routes explicit Groq requests safely', async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.GROQ_API_KEY = 'gsk-test-123';

    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                mode: 'javascript',
                name: 'Pedestal OpenAI',
                summary: 'Generado por GPT-4.1.',
                script: `function build(loopa) {
  const base = loopa.mesh.createCylinder(0.4, 0.8, 16);
  loopa.mesh.translate(base, 0, 0, 0.4);
  return { title: 'Pedestal OpenAI', objects: [{ name: 'Columna', mesh: base, color: '#cbd5e1' }] };
}`,
              }),
            },
          },
        ],
      }),
    );

    const registry = createMultiProviderCodeRegistry({
      getGeminiClient: () => null,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const app = express();
    app.use(express.json());
    app.use('/api/code', createCodeGenerationRouter(registry));
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    cleanups.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Could not bind test server');
    }
    const baseUrl = `http://127.0.0.1:${address.port}/api/code`;

    const statusRes = await fetch(`${baseUrl}/status`);
    const statusJson = (await statusRes.json()) as {
      available: boolean;
      provider: string;
      providers: Array<{ id: string; configured: boolean }>;
    };
    expect(statusJson.available).toBe(true);
    expect(statusJson.provider).toBe('groq');
    expect(statusJson.providers.find((p) => p.id === 'groq')?.configured).toBe(true);
    expect(statusJson.providers.find((p) => p.id === 'gemini')?.configured).toBe(false);

    const unconfiguredRes = await fetch(`${baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Crea un pedestal',
        provider: 'openai',
        model: 'gpt-4o',
      }),
    });
    expect(unconfiguredRes.status).toBe(400);

    const genRes = await fetch(`${baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Crea un pedestal',
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
      }),
    });
    expect(genRes.status).toBe(200);
    const genJson = (await genRes.json()) as {
      model: string;
      provider: string;
      modelId: string;
    };
    expect(genJson.provider).toBe('groq');
    expect(genJson.modelId).toBe('llama-3.3-70b-versatile');
    expect(parseLoopaCodeModel(genJson.model).name).toBe('Pedestal OpenAI');
  });
});
