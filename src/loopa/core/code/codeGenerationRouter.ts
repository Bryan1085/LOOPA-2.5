import express from 'express';
import { validateAssistantReferenceImages } from '../nodes/assistantRouter.ts';
import {
  parseLoopaCodeModel,
  serializeLoopaCodeModel,
} from './codeTransfer.ts';

type ValidatedReferenceImages = ReturnType<
  typeof validateAssistantReferenceImages
>;

export interface CodeGenerationRequest {
  prompt: string;
  referenceImages: ValidatedReferenceImages;
  currentModel?: string;
}

export interface CodeGenerationAdapter {
  name?: string;
  supportsImages: boolean;
  generate(request: CodeGenerationRequest): Promise<string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function createCodeGenerationRouter(
  adapter?: CodeGenerationAdapter,
): express.Router {
  const router = express.Router();

  router.get('/status', (_req, res) => {
    res.json({
      available: Boolean(adapter),
      provider: adapter ? adapter.name ?? 'configured' : 'not_configured',
      supportsImages: adapter?.supportsImages ?? false,
    });
  });

  router.post('/generate', async (req, res) => {
    if (!adapter) {
      res.status(503).json({
        code: 'AI_PROVIDER_NOT_CONFIGURED',
        error: 'El proveedor de LOOPA CODE todavía no está configurado.',
      });
      return;
    }

    if (!isRecord(req.body)) {
      res.status(400).json({ error: 'La solicitud debe ser un objeto JSON.' });
      return;
    }
    if (
      typeof req.body.prompt !== 'string' ||
      req.body.prompt.trim().length === 0 ||
      req.body.prompt.length > 4000
    ) {
      res.status(400).json({
        error: 'Escribe una solicitud de hasta 4000 caracteres.',
      });
      return;
    }

    let referenceImages: ValidatedReferenceImages;
    try {
      referenceImages = validateAssistantReferenceImages(
        req.body.referenceImages,
      );
    } catch (validationError) {
      res.status(400).json({
        error:
          validationError instanceof Error
            ? validationError.message
            : 'No se pudieron validar las imágenes de referencia.',
      });
      return;
    }
    if (referenceImages.length > 0 && !adapter.supportsImages) {
      res.status(400).json({
        error: 'El proveedor configurado no admite imágenes de referencia.',
      });
      return;
    }

    let currentModel: string | undefined;
    if (req.body.currentModel !== undefined) {
      if (typeof req.body.currentModel !== 'string') {
        res.status(400).json({ error: 'El modelo actual debe ser texto JSON.' });
        return;
      }
      try {
        currentModel = serializeLoopaCodeModel(
          parseLoopaCodeModel(req.body.currentModel),
        );
      } catch (validationError) {
        res.status(400).json({
          error:
            validationError instanceof Error
              ? validationError.message
              : 'El modelo actual no es válido.',
        });
        return;
      }
    }

    try {
      const generatedCode = await adapter.generate({
        prompt: req.body.prompt.trim(),
        referenceImages,
        ...(currentModel ? { currentModel } : {}),
      });
      const model = parseLoopaCodeModel(generatedCode);
      res.json({ model: serializeLoopaCodeModel(model) });
    } catch (generationError) {
      console.error('LOOPA CODE generation failed:', generationError);
      res.status(502).json({
        code: 'AI_GENERATION_FAILED',
        error: 'El servicio no pudo generar un paquete de modelo válido.',
      });
    }
  });

  return router;
}
