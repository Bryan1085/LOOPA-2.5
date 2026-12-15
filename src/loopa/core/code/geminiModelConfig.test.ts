/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { getGeminiModelName } from './geminiModelConfig';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Gemini model configuration', () => {
  it('uses the default model when the configured value is invalid', () => {
    vi.stubEnv('LOOPA_CODE_GEMINI_MODEL', 'invalid-provider-model');

    expect(getGeminiModelName()).toBe('gemini-3.5-flash-lite');
  });

  it('preserves a valid configured Gemini model name', () => {
    vi.stubEnv('LOOPA_CODE_GEMINI_MODEL', 'gemini-4-hydrogen');

    expect(getGeminiModelName()).toBe('gemini-4-hydrogen');
  });
});
