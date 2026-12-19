/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AiProviderId =
  | 'gemini'
  | 'groq';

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
    id: 'groq',
    label: 'Groq (Llama)',
    shortLabel: 'Groq',
    envVarName: 'GROQ_API_KEY',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', supportsImages: false },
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
