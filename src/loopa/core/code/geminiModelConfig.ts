/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function getGeminiModelName(): string {
  const configuredModel = process.env.LOOPA_CODE_GEMINI_MODEL?.trim();
  return configuredModel && /^gemini-[a-z0-9][a-z0-9.-]*$/i.test(configuredModel)
    ? configuredModel
    : DEFAULT_GEMINI_MODEL;
}
