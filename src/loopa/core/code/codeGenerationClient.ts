import {
  parseLoopaCodeModel,
  serializeLoopaCodeModel,
} from './codeTransfer';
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
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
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
