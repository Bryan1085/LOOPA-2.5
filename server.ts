import 'dotenv/config';
import fs from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { createCompanionBridgeServer } from './src/loopa/companion/bridgeServer.ts';
import { createProjectSyncServer } from './src/loopa/cloud-sync/projectSyncServer.ts';
import { createNodeAssistantRouter } from './src/loopa/core/nodes/assistantRouter.ts';
import { createGeometryAiRouter } from './src/loopa/core/code/geometryAiRouter.ts';
import { createCodeGenerationRouter } from './src/loopa/core/code/codeGenerationRouter.ts';
import { getGeminiModelName } from './src/loopa/core/code/geminiModelConfig.ts';
import {
  adviseWithExternalProvider,
  createMultiProviderCodeRegistry,
} from './src/loopa/core/code/multiProviderCodeAdapter.ts';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeVercelRoute(rawUrl: string): string {
  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const routedPath = parsedUrl.searchParams.get('__route');
  if (!routedPath) return rawUrl;

  parsedUrl.searchParams.delete('__route');
  const query = parsedUrl.searchParams.toString();
  return `/${routedPath.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
}

export async function createLoopaServer(): Promise<ReturnType<typeof createHttpServer>> {
  const app = express();
  app.use((req, _res, next) => {
    req.url = normalizeVercelRoute(req.url ?? '/');
    next();
  });

  const companionBridge = createCompanionBridgeServer();
  const projectSync = createProjectSyncServer({
    createCompanionPairing: companionBridge.createPairingForSession,
  });
  await Promise.all([companionBridge.ready, projectSync.ready]);
  app.use('/api/companion', companionBridge.router);
  app.use('/api/project-sync', projectSync.router);
  app.use(express.json({ limit: '8mb' }));
  const codeAiRegistry = createMultiProviderCodeRegistry({
    getGeminiClient: () => getAiClient(),
  });
  app.use('/api/code', createCodeGenerationRouter(codeAiRegistry));
  app.use('/api/nodes/assistant', createNodeAssistantRouter());
  app.use('/api/ai/generate-geometry', createGeometryAiRouter());

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.post('/api/ai/advise', async (req, res) => {
    try {
      const ai = getAiClient();

      const body = req.body as {
        prompt?: unknown;
        projectContext?: unknown;
        chatHistory?: unknown;
      };
      const prompt =
        typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > 4000) {
        res.status(400).json({
          error: 'Escribe un mensaje de hasta 4000 caracteres.',
        });
        return;
      }

      const chatHistory = Array.isArray(body.chatHistory)
        ? body.chatHistory
            .slice(-8)
            .filter(
              (message): message is { role: string; text: string } =>
                message !== null &&
                typeof message === 'object' &&
                'role' in message &&
                'text' in message &&
                (message.role === 'user' || message.role === 'assistant') &&
                typeof message.text === 'string',
            )
            .map(
              (message) =>
                `${message.role === 'user' ? 'Usuario' : 'Asistente'}: ${message.text.slice(0, 2000)}`,
            )
        : [];
      const systemInstruction = `You are LOOPA AI Advisor, an expert assistant inside LOOPA 3D modeling ecosystem (Modeler, Sculpt, Materials, UVs). Your goal is to guide the user on the best tool, workflow, modifier (Mirror, Solidify, Bevel, Subdivision, Boolean, Multires), or shader option to achieve their creative purpose. Be concise, practical, and specific to the LOOPA UI and features. Remember the previous conversation and respond in Spanish.`;

      const userMessage = [
        `Contexto del proyecto actual:\n${JSON.stringify(body.projectContext ?? {}, null, 2)}`,
        chatHistory.length
          ? `Conversación anterior:\n${chatHistory.join('\n')}`
          : '',
        `Mensaje actual del usuario:\n${prompt}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      if (ai) {
        const response = await ai.models.generateContent({
          model: getGeminiModelName(),
          contents: userMessage,
          config: {
            systemInstruction,
          },
        });
        res.json({ advice: response.text ?? 'No se pudo generar recomendación.' });
        return;
      }

      const externalAdvice = await adviseWithExternalProvider({
        systemInstruction,
        userMessage,
      });
      if (externalAdvice) {
        res.json({ advice: externalAdvice });
        return;
      }

      res.status(503).json({
        error:
          'No hay ningún proveedor de IA configurado en el servidor (GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, etc.).',
      });
    } catch (error: any) {
      console.error('AI Advisor error:', error);
      res.status(500).json({ error: error.message || 'Error al procesar recomendación de IA.' });
    }
  });

  const httpServer = createHttpServer(app);
  httpServer.on('upgrade', (request) => {
    request.url = normalizeVercelRoute(request.url ?? '/');
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isVercelFunction = process.env.VERCEL === '1';
  const useProductionStatic =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndexPath));

  if (isVercelFunction) {
    // Vercel serves the built frontend separately; this function handles API and WebSocket traffic.
  } else if (useProductionStatic && fs.existsSync(distIndexPath)) {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws/')) {
        return next();
      }
      res.sendFile(distIndexPath);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  companionBridge.attachToServer(httpServer);
  projectSync.attachToServer(httpServer);

  return httpServer;
}

async function startServer() {
  const httpServer = await createLoopaServer();
  const rawPort = Number(process.env.PORT);
  const port = Number.isInteger(rawPort) && rawPort > 0 ? rawPort : 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

if (process.env.VERCEL !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
