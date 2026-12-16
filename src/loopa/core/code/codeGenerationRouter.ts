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

export type CodeGenerationAdapterProvider =
  | CodeGenerationAdapter
  | (() => CodeGenerationAdapter | undefined);

export function createCodeGenerationRouter(
  adapterOrProvider?: CodeGenerationAdapterProvider,
): express.Router {
  const router = express.Router();
  const resolveAdapter = (): CodeGenerationAdapter | undefined =>
    typeof adapterOrProvider === 'function'
      ? adapterOrProvider()
      : adapterOrProvider;

  router.get('/status', (_req, res) => {
    const adapter = resolveAdapter();
    res.json({
      available: Boolean(adapter),
      provider: adapter ? adapter.name ?? 'configured' : 'not_configured',
      supportsImages: adapter?.supportsImages ?? false,
    });
  });

  router.post('/generate', async (req, res) => {
    const adapter = resolveAdapter();
    if (!adapter) {
      res.status(503).json({
        code: 'AI_PROVIDER_NOT_CONFIGURED',
        error:
          'Gemini no está conectado: falta configurar GEMINI_API_KEY en Settings > Secrets (o en .env en el servidor).',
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
      const rawMessage =
        generationError instanceof Error ? generationError.message : '';
      let errorMessage =
        'El servicio no pudo generar un paquete de modelo válido.';
      if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(rawMessage)) {
        errorMessage =
          'La clave GEMINI_API_KEY es inválida o no tiene permisos. Verifica tu clave en Settings > Secrets.';
      } else if (/RESOURCE_EXHAUSTED|429|quota/i.test(rawMessage)) {
        errorMessage =
          'Se agotó la cuota de la API de Gemini (429). Revisa tu plan o espera un momento.';
      } else if (/NOT_FOUND|404/i.test(rawMessage)) {
        errorMessage = `El modelo de Gemini configurado no está disponible: ${rawMessage}`;
      } else if (rawMessage) {
        errorMessage = rawMessage;
      }
      res.status(502).json({
        code: 'AI_GENERATION_FAILED',
        error: errorMessage,
      });
    }
  });

  return router;
}
