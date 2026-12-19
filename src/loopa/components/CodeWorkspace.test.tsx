/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeWorkspace } from './CodeWorkspace';
import type { CodeEditorLanguage, CodeEvaluationResult } from '../core/code/codeGeometryTypes';
import { LOOPA_CODE_TEMPLATES } from '../core/code/codeTemplates';

describe('LOOPA Code UI', () => {
  it('switches JSON/JS modes, evaluates geometry preview, and commits real scene geometry', async () => {
    const onCommitGeometry = vi.fn();
    const onClearPreview = vi.fn();

    const Harness = () => {
      const [language, setLanguage] = useState<CodeEditorLanguage>('json');
      const [code, setCode] = useState(LOOPA_CODE_TEMPLATES[0].code);
      const [evaluation, setEvaluation] = useState<CodeEvaluationResult | null>(null);

      return (
        <CodeWorkspace
          language={language}
          code={code}
          evaluation={evaluation}
          onChangeLanguage={setLanguage}
          onChangeCode={setCode}
          onEvaluationChange={setEvaluation}
          onCommitGeometry={onCommitGeometry}
          onClearPreview={onClearPreview}
        />
      );
    };

    render(<Harness />);

    fireEvent.click(screen.getByTestId('code-run-preview-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('code-commit-geometry-btn')).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId('code-commit-geometry-btn'));
    expect(onCommitGeometry).toHaveBeenCalledTimes(1);
    expect(onCommitGeometry.mock.calls[0][0].parts.length).toBe(5);

    fireEvent.click(screen.getByTestId('code-lang-js'));
    await waitFor(() => {
      const editor = screen.getByTestId('code-editor-textarea') as HTMLTextAreaElement;
      expect(editor.value).toContain('function build(loopa)');
    });

    fireEvent.click(screen.getByTestId('code-run-preview-btn'));
    await waitFor(() => {
      expect(screen.getByText(/Vista previa 3D activa: Escalera Espiral/)).toBeInTheDocument();
    });
  });
});
