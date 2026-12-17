import {
  parseLoopaCodeModel,
  serializeLoopaCodeModel,
} from './codeTransfer';
import type {
  AiProviderId,
  CodeApiStatusResponse,
} from './aiProvidersCatalog';
import type { LearnedExampleInput } from './codeGenerationRouter';
import type { LocalGeometryDesign } from './localGeometryGenerator';

export interface CodeGenerationClientRequest {
  prompt: string;
  referenceImages?: Array<{
    name: string;
    mimeType: string;
    dataUrl: string;
  }>;
  currentModel?: LocalGeometryDesign;
  learnedExamples?: LearnedExampleInput[];
  provider?: AiProviderId;
  model?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function fetchCodeGenerationStatus(): Promise<CodeApiStatusResponse> {
  const response = await fetch('/api/code/status');
  if (!response.ok) {
    throw new Error('AI status unavailable');
  }
  const status: unknown = await response.json();
  if (
    !isRecord(status) ||
    typeof status.available !== 'boolean'
  ) {
    throw new Error('Invalid AI status');
  }
  return {
    available: status.available,
    provider:
      typeof status.provider === 'string'
        ? status.provider
        : status.available
          ? 'configured'
          : 'not_configured',
    supportsImages:
      typeof status.supportsImages === 'boolean'
        ? status.supportsImages
        : false,
    ...(isRecord(status.activeDefault) &&
    typeof status.activeDefault.provider === 'string' &&
    typeof status.activeDefault.model === 'string'
      ? {
          activeDefault: {
            provider: status.activeDefault.provider as AiProviderId,
            model: status.activeDefault.model,
          },
        }
      : {}),
    ...(Array.isArray(status.providers)
      ? { providers: status.providers as CodeApiStatusResponse['providers'] }
      : {}),
  };
}

export async function generateLoopaCodeOnline(
  request: CodeGenerationClientRequest,
): Promise<LocalGeometryDesign> {
  const response = await fetch('/api/code/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: request.prompt,
      referenceImages: request.referenceImages ?? [],
      ...(request.provider ? { provider: request.provider } : {}),
      ...(request.model ? { model: request.model } : {}),
      ...(request.currentModel
        ? { currentModel: serializeLoopaCodeModel(request.currentModel) }
        : {}),
      ...(request.learnedExamples && request.learnedExamples.length > 0
        ? { learnedExamples: request.learnedExamples }
        : {}),
    }),
  });

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    throw new Error('El servicio LOOPA CODE devolvió una respuesta inválida.');
  }
  if (!isRecord(responseBody)) {
    throw new Error('El servicio LOOPA CODE devolvió una respuesta inválida.');
  }
  if (!response.ok) {
    throw new Error(
      typeof responseBody.error === 'string'
        ? responseBody.error
        : `No se pudo generar el modelo (HTTP ${response.status}).`,
    );
  }
  if (typeof responseBody.model !== 'string') {
    throw new Error('El servicio no devolvió un paquete de modelo.');
  }
  return parseLoopaCodeModel(responseBody.model);
}
