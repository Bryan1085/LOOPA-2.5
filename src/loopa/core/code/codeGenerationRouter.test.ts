import http from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateLocalGeometry } from './localGeometryGenerator';
import {
  createCodeGenerationRouter,
  type CodeGenerationAdapter,
} from './codeGenerationRouter';
import { serializeLoopaCodeModel } from './codeTransfer';

async function startServer(adapter?: CodeGenerationAdapter) {
  const app = express();
  app.use(express.json({ limit: '8mb' }));
  app.use('/api/code', createCodeGenerationRouter(adapter));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('No se pudo iniciar el servidor de prueba.');
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}/api/code`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('LOOPA CODE generation API adapter', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  it('reports the provider as unavailable and rejects generation without a key', async () => {
    const server = await startServer();
    cleanups.push(server.close);

    const status = await fetch(`${server.baseUrl}/status`);
    expect(await status.json()).toEqual({
      available: false,
      provider: 'not_configured',
      supportsImages: false,
    });

    const response = await fetch(`${server.baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Un animal orgánico' }),
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: 'AI_PROVIDER_NOT_CONFIGURED',
    });
  });

  it('validates input and normalizes output through the provider adapter contract', async () => {
    const model = serializeLoopaCodeModel(generateLocalGeometry('Crea un perro'));
    const generate = vi.fn(async () => model);
    const server = await startServer({ generate, supportsImages: true });
    cleanups.push(server.close);

    const response = await fetch(`${server.baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Crea un animal orgánico',
        referenceImages: [
          {
            name: 'ref.png',
            mimeType: 'image/png',
            dataUrl: 'data:image/png;base64,aGVsbG8=',
          },
        ],
      }),
    });

    expect(response.status).toBe(200);
    const result = (await response.json()) as { model: string };
    expect(JSON.parse(result.model).format).toBe('loopa-code-model');
    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: 'Crea un animal orgánico',
        referenceImages: [
          expect.objectContaining({ name: 'ref.png', mimeType: 'image/png' }),
        ],
      }),
    );
  });

  it('rejects invalid prompt and image inputs before calling the adapter', async () => {
    const generate = vi.fn(async () => 'not used');
    const server = await startServer({ generate, supportsImages: true });
    cleanups.push(server.close);

    const invalidPrompt = await fetch(`${server.baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: '   ',
      }),
    });
    expect(invalidPrompt.status).toBe(400);

    const invalidImage = await fetch(`${server.baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Crea el modelo',
        referenceImages: [{ mimeType: 'image/svg+xml', dataUrl: '<svg/>' }],
      }),
    });
    expect(invalidImage.status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
  });
});
