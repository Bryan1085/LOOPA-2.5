/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AiProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'groq'
  | 'openrouter'
  | 'xai'
  | 'tripo';

export interface AiModelOption {
  id: string;
  label: string;
  supportsImages: boolean;
}

export interface AiProviderCatalogEntry {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  envVarName: string;
  defaultModel: string;
  models: AiModelOption[];
}

export interface CodeApiProviderStatus extends AiProviderCatalogEntry {
  configured: boolean;
}

export interface CodeApiStatusResponse {
  available: boolean;
  provider: string;
  supportsImages: boolean;
  activeDefault?: {
    provider: AiProviderId;
    model: string;
  } | null;
  providers?: CodeApiProviderStatus[];
}

export const AI_PROVIDERS_CATALOG: AiProviderCatalogEntry[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    envVarName: 'GEMINI_API_KEY',
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', supportsImages: true },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', supportsImages: true },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Alta precisión)', supportsImages: true },
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    shortLabel: 'ChatGPT',
    envVarName: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4o',
    models: [
      { id: 'gpt-4o', label: 'ChatGPT GPT-4o', supportsImages: true },
      { id: 'gpt-4.1', label: 'ChatGPT GPT-4.1', supportsImages: true },
      { id: 'gpt-4o-mini', label: 'ChatGPT GPT-4o mini', supportsImages: true },
      { id: 'o3-mini', label: 'OpenAI o3-mini (Razonamiento)', supportsImages: false },
    ],
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    shortLabel: 'Claude',
    envVarName: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-sonnet-4-20250514',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', supportsImages: true },
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', supportsImages: false },
    ],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    envVarName: 'DEEPSEEK_API_KEY',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek Chat (V3)', supportsImages: false },
      { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner (R1)', supportsImages: false },
    ],
  },
  {
    id: 'groq',
    label: 'Groq (Llama)',
    shortLabel: 'Groq',
    envVarName: 'GROQ_API_KEY',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', supportsImages: false },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Multi-modelo)',
    shortLabel: 'OpenRouter',
    envVarName: 'OPENROUTER_API_KEY',
    defaultModel: 'openai/gpt-4o',
    models: [
      { id: 'openai/gpt-4o', label: 'GPT-4o (OpenRouter)', supportsImages: true },
      { id: 'anthropic/claude-3.7-sonnet', label: 'Claude 3.7 Sonnet (OpenRouter)', supportsImages: true },
      { id: 'qwen/qwen-2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B', supportsImages: false },
      { id: 'deepseek/deepseek-chat', label: 'DeepSeek V3 (OpenRouter)', supportsImages: false },
    ],
  },
  {
    id: 'xai',
    label: 'xAI (Grok)',
    shortLabel: 'Grok',
    envVarName: 'XAI_API_KEY',
    defaultModel: 'grok-3',
    models: [
      { id: 'grok-3', label: 'Grok 3', supportsImages: false },
      { id: 'grok-3-mini', label: 'Grok 3 Mini', supportsImages: false },
    ],
  },
  {
    id: 'tripo',
    label: 'Tripo AI (3D Directo)',
    shortLabel: 'Tripo AI',
    envVarName: 'TRIPO_API_KEY',
    defaultModel: 'v3.1-20260211',
    models: [
      { id: 'v3.1-20260211', label: 'Tripo v3.1 (Alta fidelidad 3D)', supportsImages: true },
      { id: 'v3.0-20250812', label: 'Tripo v3.0 (Estable 3D)', supportsImages: true },
      { id: 'P2-20260801', label: 'Tripo P2 (Quad / Low-Poly)', supportsImages: true },
      { id: 'v2.5-20250123', label: 'Tripo v2.5 (Clásico)', supportsImages: true },
    ],
  },
];

export function isAiProviderId(value: string): value is AiProviderId {
  return AI_PROVIDERS_CATALOG.some((entry) => entry.id === value);
}

export function getProviderCatalogEntry(
  providerId: AiProviderId,
): AiProviderCatalogEntry {
  return (
    AI_PROVIDERS_CATALOG.find((entry) => entry.id === providerId) ??
    AI_PROVIDERS_CATALOG[0]
  );
}

export function getModelOption(
  providerId: AiProviderId,
  modelId?: string,
): AiModelOption {
  const entry = getProviderCatalogEntry(providerId);
  const found = modelId
    ? entry.models.find((item) => item.id === modelId)
    : undefined;
  return found ?? entry.models[0];
}
