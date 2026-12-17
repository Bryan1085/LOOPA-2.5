/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AI_PROVIDERS_CATALOG,
  getModelOption,
  getProviderCatalogEntry,
  isAiProviderId,
  type AiProviderId,
  type CodeApiProviderStatus,
  type CodeApiStatusResponse,
} from './aiProvidersCatalog.ts';
import type {
  CodeGenerationAdapter,
  CodeGenerationRegistry,
  CodeGenerationRequest,
} from './codeGenerationRouter.ts';
import { serializeLoopaCodeModel } from './codeTransfer.ts';
import {
  buildCodeGenerationUserContent,
  CODE_GENERATION_SYSTEM_INSTRUCTION,
  createGeminiCodeGenerationAdapter,
  evaluateAiGeometryResponse,
  type GeminiCodeGenerationClient,
} from './geminiCodeGenerationAdapter.ts';
import { getGeminiModelName } from './geminiModelConfig.ts';
import { createTripoCodeGenerationAdapter } from './tripoCodeAdapter.ts';

type ExternalProviderId = Exclude<AiProviderId, 'gemini' | 'tripo'>;

const PROVIDER_ENDPOINTS: Readonly<Record<ExternalProviderId, string>> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  anthropic: 'https://api.anthropic.com/v1/messages',
  deepseek: 'https://api.deepseek.com/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  xai: 'https://api.x.ai/v1/chat/completions',
};

const EXTERNAL_JSON_SCHEMA_APPENDIX = `

FORMATO DE RESPUESTA JSON ESTRICTO:
Responde ÚNICAMENTE con un objeto JSON válido (sin texto adicional antes ni después) con esta estructura exacta:
{
  "mode": "javascript",
  "name": "Nombre corto del modelo",
  "summary": "Resumen breve en español de qué se modeló",
  "script": "function build(loopa) { ... return { title: \\"...\\", objects: [...] }; }"
}
Alternativamente puedes usar "mode": "json" con "jsonSpec": "{ ... }", o "mode": "parts" con "parts": [...].`;

const PROVIDER_TIMEOUT_MS = 90_000;

export type FetchLike = typeof fetch;

function getEnvApiKey(providerId: AiProviderId): string | null {
  const entry = getProviderCatalogEntry(providerId);
  const raw = process.env[entry.envVarName]?.trim();
  return raw && raw.length > 0 ? raw : null;
}

function buildSystemInstructionForExternalProvider(): string {
  return `${CODE_GENERATION_SYSTEM_INSTRUCTION}${EXTERNAL_JSON_SCHEMA_APPENDIX}`;
}

function shouldUseJsonResponseFormat(
  providerId: ExternalProviderId,
  modelId: string,
): boolean {
  if (providerId === 'openai') {
    return !/^o[1-9]/i.test(modelId);
  }
  if (providerId === 'deepseek') {
    return modelId === 'deepseek-chat';
  }
  return providerId === 'groq' || providerId === 'xai';
}

function parseProviderErrorStatus(
  providerLabel: string,
  envVarName: string,
  status: number,
  detail: string,
): Error {
  if (status === 401 || status === 403) {
    return new Error(
      `La clave ${envVarName} de ${providerLabel} es inválida o no tiene permisos. Verifícala en Settings > Secrets.`,
    );
  }
  if (status === 429) {
    return new Error(
      `Se agotó el límite o cuota de ${providerLabel} (HTTP 429). Intenta de nuevo en unos momentos.`,
    );
  }
  if (status === 404) {
    return new Error(
      `El modelo seleccionado de ${providerLabel} no está disponible o no tienes acceso (HTTP 404).`,
    );
  }
  return new Error(
    detail
      ? `${providerLabel} devolvió un error (HTTP ${status}): ${detail.slice(0, 240)}`
      : `${providerLabel} devolvió un error HTTP ${status}.`,
  );
}

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string } | string;
        message?: string;
      };
      if (typeof parsed.error === 'string') return parsed.error;
      if (parsed.error && typeof parsed.error.message === 'string') {
        return parsed.error.message;
      }
      if (typeof parsed.message === 'string') return parsed.message;
    } catch {
      return text;
    }
    return text;
  } catch {
    return '';
  }
}

async function callOpenAiCompatibleChat(params: {
  providerId: ExternalProviderId;
  modelId: string;
  apiKey: string;
  systemInstruction: string;
  messages: Array<{
    role: 'user' | 'assistant';
    text: string;
    images?: CodeGenerationRequest['referenceImages'];
  }>;
  expectJson: boolean;
  fetchImpl: FetchLike;
}): Promise<string> {
  const entry = getProviderCatalogEntry(params.providerId);
  const endpoint = PROVIDER_ENDPOINTS[params.providerId];
  const isReasoningModel =
    (params.providerId === 'openai' && /^o[1-9]/i.test(params.modelId)) ||
    (params.providerId === 'deepseek' && params.modelId === 'deepseek-reasoner');

  const formattedMessages: Array<Record<string, unknown>> = [
    {
      role: params.providerId === 'openai' && isReasoningModel ? 'developer' : 'system',
      content: params.systemInstruction,
    },
    ...params.messages.map((msg) => {
      if (msg.role === 'user' && msg.images && msg.images.length > 0) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: msg.text },
            ...msg.images.map((img) => ({
              type: 'image_url',
              image_url: {
                url: `data:${img.mimeType};base64,${img.data}`,
              },
            })),
          ],
        };
      }
      return {
        role: msg.role,
        content: msg.text,
      };
    }),
  ];

  const payload: Record<string, unknown> = {
    model: params.modelId,
    messages: formattedMessages,
  };
  if (!isReasoningModel) {
    payload.temperature = 0.2;
  }
  if (params.expectJson && shouldUseJsonResponseFormat(params.providerId, params.modelId)) {
    payload.response_format = { type: 'json_object' };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${params.apiKey}`,
  };
  if (params.providerId === 'openrouter') {
    headers['X-Title'] = 'LOOPA CODE 3D';
    if (process.env.APP_URL?.trim()) {
      headers['HTTP-Referer'] = process.env.APP_URL.trim();
    }
  }

  const response = await params.fetchImpl(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw parseProviderErrorStatus(
      entry.shortLabel,
      entry.envVarName,
      response.status,
      detail,
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  };
  const rawContent = data?.choices?.[0]?.message?.content;
  if (typeof rawContent === 'string' && rawContent.trim()) {
    return rawContent;
  }
  if (Array.isArray(rawContent)) {
    const joined = rawContent
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('\n')
      .trim();
    if (joined) return joined;
  }

  throw new Error(`${entry.shortLabel} no devolvió contenido de geometría.`);
}

async function callAnthropicMessages(params: {
  modelId: string;
  apiKey: string;
  systemInstruction: string;
  messages: Array<{
    role: 'user' | 'assistant';
    text: string;
    images?: CodeGenerationRequest['referenceImages'];
  }>;
  fetchImpl: FetchLike;
}): Promise<string> {
  const entry = getProviderCatalogEntry('anthropic');
  const formattedMessages = params.messages.map((msg) => {
    if (msg.role === 'user' && msg.images && msg.images.length > 0) {
      return {
        role: 'user',
        content: [
          ...msg.images.map((img) => ({
            type: 'image',
            source: {
              type: 'base64',
              media_type: img.mimeType,
              data: img.data,
            },
          })),
          { type: 'text', text: msg.text },
        ],
      };
    }
    return {
      role: msg.role,
      content: msg.text,
    };
  });

  const response = await params.fetchImpl(PROVIDER_ENDPOINTS.anthropic, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.modelId,
      max_tokens: 4096,
      temperature: 0.2,
      system: params.systemInstruction,
      messages: formattedMessages,
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw parseProviderErrorStatus(
      entry.shortLabel,
      entry.envVarName,
      response.status,
      detail,
    );
  }

  const data = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = (data?.content ?? [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text ?? '')
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('Claude no devolvió contenido de geometría.');
  }
  return text;
}

export function createExternalCodeGenerationAdapter(params: {
  providerId: ExternalProviderId;
  apiKey: string;
  defaultModel?: string;
  fetchImpl?: FetchLike;
}): CodeGenerationAdapter {
  const entry = getProviderCatalogEntry(params.providerId);
  const fetchImpl = params.fetchImpl ?? fetch;
  const fallbackModel = params.defaultModel ?? entry.defaultModel;
  const defaultSupportsImages = getModelOption(
    params.providerId,
    fallbackModel,
  ).supportsImages;

  return {
    name: params.providerId,
    supportsImages:
      defaultSupportsImages ||
      entry.models.some((modelOption) => modelOption.supportsImages),
    async generate(request) {
      const chosenOption = getModelOption(
        params.providerId,
        request.model ?? fallbackModel,
      );
      const modelId = chosenOption.id;
      if (request.referenceImages.length > 0 && !chosenOption.supportsImages) {
        throw new Error(
          `El modelo ${chosenOption.label} no admite imágenes de referencia. Cambia a un modelo con visión (como GPT-4o, Claude Sonnet 4 o Gemini).`,
        );
      }

      const systemInstruction = buildSystemInstructionForExternalProvider();
      const userPromptText = buildCodeGenerationUserContent(request);

      const invokeProvider = async (
        messages: Array<{
          role: 'user' | 'assistant';
          text: string;
          images?: CodeGenerationRequest['referenceImages'];
        }>,
      ): Promise<string> => {
        if (params.providerId === 'anthropic') {
          return callAnthropicMessages({
            modelId,
            apiKey: params.apiKey,
            systemInstruction,
            messages,
            fetchImpl,
          });
        }
        return callOpenAiCompatibleChat({
          providerId: params.providerId,
          modelId,
          apiKey: params.apiKey,
          systemInstruction,
          messages,
          expectJson: true,
          fetchImpl,
        });
      };

      const firstResponseText = await invokeProvider([
        {
          role: 'user',
          text: userPromptText,
          images: request.referenceImages,
        },
      ]);

      try {
        const design = await evaluateAiGeometryResponse(
          firstResponseText,
          request,
          entry.shortLabel,
        );
        return serializeLoopaCodeModel(design);
      } catch (firstError) {
        const reason =
          firstError instanceof Error ? firstError.message : 'Error de validación';
        const repairResponseText = await invokeProvider([
          {
            role: 'user',
            text: userPromptText,
            images: request.referenceImages,
          },
          {
            role: 'assistant',
            text: firstResponseText.slice(0, 8000),
          },
          {
            role: 'user',
            text: `Tu respuesta anterior tuvo este error al ejecutarse en el sandbox de LOOPA CODE:\n${reason}\n\nDevuelve ÚNICAMENTE el JSON corregido manteniendo el diseño 3D solicitado.`,
          },
        ]);

        if (!repairResponseText.trim()) {
          throw firstError;
        }
        const repairedDesign = await evaluateAiGeometryResponse(
          repairResponseText,
          request,
          entry.shortLabel,
        );
        return serializeLoopaCodeModel(repairedDesign);
      }
    },
  };
}

export function createMultiProviderCodeRegistry(options?: {
  getGeminiClient?: () => GeminiCodeGenerationClient | null;
  fetchImpl?: FetchLike;
}): CodeGenerationRegistry {
  const fetchImpl = options?.fetchImpl ?? fetch;

  const buildProviderStatuses = (): CodeApiProviderStatus[] => {
    const geminiClientAvailable = Boolean(
      options?.getGeminiClient?.() || getEnvApiKey('gemini'),
    );
    return AI_PROVIDERS_CATALOG.map((entry) => {
      if (entry.id === 'gemini') {
        const defaultGeminiModel = getGeminiModelName();
        const models = entry.models.some((m) => m.id === defaultGeminiModel)
          ? entry.models
          : [
              {
                id: defaultGeminiModel,
                label: `Gemini (${defaultGeminiModel})`,
                supportsImages: true,
              },
              ...entry.models,
            ];
        return {
          ...entry,
          defaultModel: defaultGeminiModel,
          models,
          configured: geminiClientAvailable,
        };
      }
      return {
        ...entry,
        configured: Boolean(getEnvApiKey(entry.id)),
      };
    });
  };

  const getStatus = (): CodeApiStatusResponse => {
    const providers = buildProviderStatuses();
    const tripoConfigured = providers.find(
      (item) => item.id === 'tripo' && item.configured,
    );
    const firstConfigured =
      tripoConfigured ?? providers.find((item) => item.configured) ?? null;
    const defaultOption = firstConfigured
      ? getModelOption(firstConfigured.id, firstConfigured.defaultModel)
      : null;

    return {
      available: Boolean(firstConfigured),
      provider: firstConfigured ? firstConfigured.id : 'not_configured',
      supportsImages: defaultOption?.supportsImages ?? false,
      activeDefault: firstConfigured
        ? {
            provider: firstConfigured.id,
            model: firstConfigured.defaultModel,
          }
        : null,
      providers,
    };
  };

  const resolveAdapter = (
    requestedProvider?: string,
    requestedModel?: string,
  ): ReturnType<CodeGenerationRegistry['resolveAdapter']> => {
    const providers = buildProviderStatuses();
    let targetProviderStatus: CodeApiProviderStatus | undefined;

    if (requestedProvider) {
      if (!isAiProviderId(requestedProvider)) {
        return {
          statusCode: 400,
          error: `Proveedor de IA no reconocido: "${requestedProvider}".`,
        };
      }
      targetProviderStatus = providers.find((item) => item.id === requestedProvider);
    } else {
      targetProviderStatus =
        providers.find((item) => item.id === 'tripo' && item.configured) ??
        providers.find((item) => item.configured);
    }

    if (!targetProviderStatus || !targetProviderStatus.configured) {
      const targetEntry = requestedProvider && isAiProviderId(requestedProvider)
        ? getProviderCatalogEntry(requestedProvider)
        : null;
      return {
        statusCode: 503,
        error: targetEntry
          ? `${targetEntry.label} no está conectado: falta configurar ${targetEntry.envVarName} en Settings > Secrets (o en .env en el servidor).`
          : 'No hay ningún modelo de IA conectado en el servidor. Configura GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY u otro proveedor en Settings > Secrets.',
      };
    }

    const chosenModel = requestedModel
      ? targetProviderStatus.models.find((m) => m.id === requestedModel)
      : getModelOption(targetProviderStatus.id, targetProviderStatus.defaultModel);

    if (requestedModel && !chosenModel) {
      return {
        statusCode: 400,
        error: `El modelo "${requestedModel}" no está permitido para ${targetProviderStatus.label}.`,
      };
    }

    const resolvedModelId = chosenModel?.id ?? targetProviderStatus.defaultModel;

    if (targetProviderStatus.id === 'gemini') {
      const geminiClient = options?.getGeminiClient?.();
      if (!geminiClient) {
        return {
          statusCode: 503,
          error:
            'Google Gemini no está conectado: falta configurar GEMINI_API_KEY en Settings > Secrets.',
        };
      }
      const baseAdapter = createGeminiCodeGenerationAdapter(geminiClient);
      return {
        adapter: {
          ...baseAdapter,
          generate: (req) =>
            baseAdapter.generate({
              ...req,
              model: resolvedModelId,
            }),
        },
        resolvedProvider: 'gemini',
        resolvedModel: resolvedModelId,
      };
    }

    const apiKey = getEnvApiKey(targetProviderStatus.id);
    if (!apiKey) {
      return {
        statusCode: 503,
        error: `${targetProviderStatus.label} no está conectado: falta configurar ${targetProviderStatus.envVarName} en Settings > Secrets.`,
      };
    }

    if (targetProviderStatus.id === 'tripo') {
      const tripoAdapter = createTripoCodeGenerationAdapter({
        apiKey,
        defaultModel: resolvedModelId,
        fetchImpl,
      });
      return {
        adapter: {
          ...tripoAdapter,
          generate: (req) =>
            tripoAdapter.generate({
              ...req,
              model: resolvedModelId,
            }),
        },
        resolvedProvider: 'tripo',
        resolvedModel: resolvedModelId,
      };
    }

    const externalAdapter = createExternalCodeGenerationAdapter({
      providerId: targetProviderStatus.id,
      apiKey,
      defaultModel: resolvedModelId,
      fetchImpl,
    });

    return {
      adapter: {
        ...externalAdapter,
        supportsImages: chosenModel?.supportsImages ?? externalAdapter.supportsImages,
        generate: (req) =>
          externalAdapter.generate({
            ...req,
            model: resolvedModelId,
          }),
      },
      resolvedProvider: targetProviderStatus.id,
      resolvedModel: resolvedModelId,
    };
  };

  return {
    getStatus,
    resolveAdapter,
  };
}

export async function adviseWithExternalProvider(params: {
  systemInstruction: string;
  userMessage: string;
  fetchImpl?: FetchLike;
}): Promise<string | null> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const order: ExternalProviderId[] = [
    'openai',
    'anthropic',
    'deepseek',
    'groq',
    'openrouter',
    'xai',
  ];

  for (const providerId of order) {
    const apiKey = getEnvApiKey(providerId);
    if (!apiKey) continue;
    const entry = getProviderCatalogEntry(providerId);
    if (providerId === 'anthropic') {
      return callAnthropicMessages({
        modelId: entry.defaultModel,
        apiKey,
        systemInstruction: params.systemInstruction,
        messages: [{ role: 'user', text: params.userMessage }],
        fetchImpl,
      });
    }
    return callOpenAiCompatibleChat({
      providerId,
      modelId: entry.defaultModel,
      apiKey,
      systemInstruction: params.systemInstruction,
      messages: [{ role: 'user', text: params.userMessage }],
      expectJson: false,
      fetchImpl,
    });
  }

  return null;
}
