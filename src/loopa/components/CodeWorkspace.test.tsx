/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeWorkspace } from './CodeWorkspace';
import { LoopaAiAdvisorModal } from './LoopaAiAdvisorModal';
import type { CodeEditorLanguage, CodeEvaluationResult } from '../core/code/codeGeometryTypes';
import { LOOPA_CODE_TEMPLATES } from '../core/code/codeTemplates';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('LOOPA Code UI & AI Natural Language Geometry Generator', () => {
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

  it('generates 3D geometry from natural language in LoopaAiAdvisorModal and opens or commits it', async () => {
    const generatedJson = JSON.stringify({
      name: 'Podio Doble',
      units: 'm',
      objects: [
        { name: 'Base', type: 'box', width: 2, depth: 1.5, height: 0.4, position: [0, 0, 0.2], color: '#475569' },
        { name: 'Columna', type: 'cylinder', radius: 0.35, height: 1.4, position: [0, 0, 1.1], color: '#38bdf8' },
      ],
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        title: 'Podio Doble',
        summary: 'Podio con base rectangular y columna cilíndrica.',
        format: 'json',
        code: generatedJson,
        stats: { partCount: 2, vertexCount: 40, edgeCount: 60, faceCount: 24 },
      }),
    } as Response);

    const onOpenInLoopaCode = vi.fn();
    const onCommitGeneratedGeometry = vi.fn();
    const onClose = vi.fn();

    render(
      <LoopaAiAdvisorModal
        isOpen
        onClose={onClose}
        selectedObject={null}
        workMode="object"
        activeAppId="modeler"
        sceneObjects={[]}
        initialTab="geometry"
        onOpenInLoopaCode={onOpenInLoopaCode}
        onCommitGeneratedGeometry={onCommitGeneratedGeometry}
      />,
    );

    const input = screen.getByTestId('advisor-geometry-input');
    fireEvent.change(input, { target: { value: 'Un podio con columna azul' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', isComposing: false });

    await waitFor(() => {
      expect(screen.getByTestId('advisor-geometry-result')).toBeInTheDocument();
    });
    expect(screen.getByTestId('geometry-chat-user')).toHaveTextContent(
      'Un podio con columna azul',
    );
    expect(screen.getByTestId('geometry-chat-assistant')).toHaveTextContent(
      'Podio con base rectangular y columna cilíndrica.',
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/ai/generate-geometry',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(
      JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)).chatHistory,
    ).toEqual([]);

    fireEvent.click(screen.getByTestId('advisor-open-in-code-btn'));
    expect(onOpenInLoopaCode).toHaveBeenCalledWith('json', generatedJson);

    fireEvent.click(screen.getByTestId('advisor-commit-geometry-btn'));
    expect(onCommitGeneratedGeometry).toHaveBeenCalledTimes(1);
    expect(onCommitGeneratedGeometry.mock.calls[0][0].parts.length).toBe(2);
  });

  it('sends advisor messages with Enter and keeps prior turns in the chat request', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ advice: 'Usa el modificador Espejo.' }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ advice: 'Actívalo en el eje X para modelar ambos lados.' }),
      } as Response);

    render(
      <LoopaAiAdvisorModal
        isOpen
        onClose={vi.fn()}
        selectedObject={null}
        workMode="object"
        activeAppId="modeler"
        sceneObjects={[]}
        initialTab="advisor"
      />,
    );

    const input = screen.getByRole('textbox', {
      name: 'Escribe un mensaje para LOOPA AI',
    });
    fireEvent.change(input, { target: { value: '¿Cómo hago simétrica una pieza?' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', isComposing: false });

    await screen.findByText('Usa el modificador Espejo.');
    fireEvent.change(input, { target: { value: '¿En qué eje?' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', isComposing: false });

    await screen.findByText('Actívalo en el eje X para modelar ambos lados.');
    const secondRequest = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body));
    expect(secondRequest.chatHistory).toEqual([
      { role: 'user', text: '¿Cómo hago simétrica una pieza?' },
      { role: 'assistant', text: 'Usa el modificador Espejo.' },
    ]);
  });

  it('shows online advisor failures instead of presenting offline guidance as an AI reply', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'GEMINI_API_KEY no está configurada.' }),
    } as Response);

    render(
      <LoopaAiAdvisorModal
        isOpen
        onClose={vi.fn()}
        selectedObject={null}
        workMode="object"
        activeAppId="modeler"
        sceneObjects={[]}
        initialTab="advisor"
      />,
    );

    const input = screen.getByRole('textbox', {
      name: 'Escribe un mensaje para LOOPA AI',
    });
    fireEvent.change(input, { target: { value: '¿Cómo activo el espejo?' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', isComposing: false });

    expect(await screen.findByTestId('advisor-chat-assistant')).toHaveTextContent(
      'No se pudo obtener respuesta de la IA: GEMINI_API_KEY no está configurada.',
    );
  });
});
