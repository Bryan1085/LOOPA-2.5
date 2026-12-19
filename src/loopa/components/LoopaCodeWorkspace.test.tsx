import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoopaCodeWorkspace } from './LoopaCodeWorkspace';
import * as assistantClient from '../core/nodes/customNodeAssistantClient';
import { loadCodeMemory } from '../core/code/codeMemory';
import { generateLocalGeometry } from '../core/code/localGeometryGenerator';
import { serializeLoopaCodeModel } from '../core/code/codeTransfer';
import { getDefaultTemplateForLanguage } from '../core/code/codeTemplates';
import * as codeGenerationClient from '../core/code/codeGenerationClient';

vi.mock('./CustomNodePreview3D', () => ({
  CustomNodePreview3D: () => <div data-testid="custom-node-preview-3d" />,
}));

vi.mock('../core/firebase/learnedModelsService', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../core/firebase/learnedModelsService')>();
  return {
    ...actual,
    fetchLearnedModels: vi.fn(async () => []),
    fetchPublicLearnedModels: vi.fn(async () => []),
  };
});

describe('LOOPA CODE workspace', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ available: false }),
      })),
    );
    vi.spyOn(assistantClient, 'fetchNodeAssistantStatus');
    vi.spyOn(assistantClient, 'generateCustomNodeWithAssistant');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens supported source files as read-only text', async () => {
    const { container } = render(
      <LoopaCodeWorkspace
        projectId="project-reader"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'object-reader')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );
    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();

    fireEvent.change(fileInput!, {
      target: {
        files: [
          new File(['print("hola")'], 'ejemplo.py', {
            type: 'text/x-python',
          }),
        ],
      },
    });

    expect(await screen.findByText(/ejemplo.py · Python/)).toBeTruthy();
    expect(screen.getByText('print("hola")')).toBeTruthy();
    expect(screen.getByText(/Otros formatos solo se leen/)).toBeTruthy();
  });

  it('reproduces uploaded LOOPA JSON with the play button', async () => {
    const { container } = render(
      <LoopaCodeWorkspace
        projectId="project-source-play"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'object-source')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );
    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();

    fireEvent.change(fileInput!, {
      target: {
        files: [
          new File(
            [getDefaultTemplateForLanguage('json').code],
            'mesa.json',
            { type: 'application/json' },
          ),
        ],
      },
    });

    fireEvent.click(
      await screen.findByRole('button', { name: 'Reproducir archivo' }),
    );

    expect(await screen.findByText(/Visor 3D · Mesa Arquitectónica/)).toBeTruthy();
    expect(screen.getByTestId('custom-node-preview-3d')).toBeTruthy();
  });

  it('sends the chat prompt when Enter is pressed', async () => {
    render(
      <LoopaCodeWorkspace
        projectId="project-enter-send"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'object-enter')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );

    const prompt = screen.getByRole('textbox', { name: 'Descripción del diseño' });
    fireEvent.change(prompt, { target: { value: 'Crea un cubo' } });
    fireEvent.keyDown(prompt, { key: 'Enter', code: 'Enter' });

    expect(await screen.findByText(/Cubo ·/)).toBeTruthy();
  });

  it('uses the online AI provider when it is configured', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ available: true }),
      })),
    );
    const onlineDesign = generateLocalGeometry('Crea una mesa');
    const onlineSpy = vi
      .spyOn(codeGenerationClient, 'generateLoopaCodeOnline')
      .mockResolvedValue(onlineDesign);

    render(
      <LoopaCodeWorkspace
        projectId="project-online-ai"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'object-online')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );

    expect(await screen.findByText(/IA online conectada/)).toBeTruthy();
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Descripción del diseño' }),
      { target: { value: 'Crea una mesa' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() =>
      expect(onlineSpy).toHaveBeenCalledWith({
        prompt: 'Crea una mesa',
      }),
    );
    expect(await screen.findByText('LOOPA IA')).toBeTruthy();
  });

  it('sends the selected external AI provider and model (Groq) when chosen in the selector', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          available: true,
          provider: 'gemini',
          supportsImages: true,
          activeDefault: { provider: 'gemini', model: 'gemini-2.5-flash' },
          providers: [
            {
              id: 'gemini',
              label: 'Google Gemini',
              shortLabel: 'Gemini',
              envVarName: 'GEMINI_API_KEY',
              defaultModel: 'gemini-2.5-flash',
              configured: true,
              models: [
                { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', supportsImages: true },
              ],
            },
            {
              id: 'groq',
              label: 'Groq (Llama)',
              shortLabel: 'Groq',
              envVarName: 'GROQ_API_KEY',
              defaultModel: 'llama-3.3-70b-versatile',
              configured: true,
              models: [
                { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', supportsImages: false },
              ],
            },
          ],
        }),
      })),
    );
    const onlineDesign = generateLocalGeometry('Crea una mesa');
    const onlineSpy = vi
      .spyOn(codeGenerationClient, 'generateLoopaCodeOnline')
      .mockResolvedValue(onlineDesign);

    render(
      <LoopaCodeWorkspace
        projectId="project-groq-select"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'object-groq')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );

    const modelSelect = await screen.findByLabelText('Modelo de IA');
    await waitFor(() => {
      expect(
        Array.from((modelSelect as HTMLSelectElement).options).some(
          (opt) => opt.value === 'groq::llama-3.3-70b-versatile',
        ),
      ).toBe(true);
    });
    fireEvent.change(modelSelect, { target: { value: 'groq::llama-3.3-70b-versatile' } });
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Descripción del diseño' }),
      { target: { value: 'Crea un jarrón elegante' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() =>
      expect(onlineSpy).toHaveBeenCalledWith({
        prompt: 'Crea un jarrón elegante',
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
      }),
    );
    expect(await screen.findByText(/LOOPA ·/)).toBeTruthy();
  });

  it('opens the local 3D viewer without calling Gemini and remembers accepted designs', async () => {
    const onAddGeneratedGeometry = vi.fn(() => 'generated-object');
    render(
      <LoopaCodeWorkspace
        projectId="project-geometry"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={onAddGeneratedGeometry}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción del diseño' }), {
      target: { value: 'Crea un cubo de 3 unidades' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Enviar' }),
    );

    expect(await screen.findByText('Visor 3D · Cubo')).toBeTruthy();
    expect(screen.getByTestId('custom-node-preview-3d')).toBeTruthy();
    expect(assistantClient.fetchNodeAssistantStatus).not.toHaveBeenCalled();
    expect(assistantClient.generateCustomNodeWithAssistant).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Añadir al proyecto' })[0],
    );

    await waitFor(() => {
      expect(onAddGeneratedGeometry).toHaveBeenCalledWith(
        expect.objectContaining({
          vertices: expect.any(Array),
          faces: expect.any(Array),
        }),
        'Cubo',
      );
    });
    expect(loadCodeMemory('project-geometry')).toHaveLength(1);
    expect(screen.getByText(/Geometría confirmada y vinculada al proyecto/)).toBeTruthy();
  });

  it('updates the linked project geometry after a follow-up request', async () => {
    const onAddGeneratedGeometry = vi.fn(() => 'generated-object');
    const onUpdateGeneratedGeometry = vi.fn(() => true);
    render(
      <LoopaCodeWorkspace
        projectId="project-follow-up"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={onAddGeneratedGeometry}
        onUpdateGeneratedGeometry={onUpdateGeneratedGeometry}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción del diseño' }), {
      target: { value: 'Crea un vehículo' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Añadir al proyecto' }))[0],
    );
    await waitFor(() => expect(onAddGeneratedGeometry).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción del diseño' }), {
      target: { value: 'Quita las ruedas' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => expect(onUpdateGeneratedGeometry).toHaveBeenCalledWith(
      'generated-object',
      expect.objectContaining({
        vertices: expect.any(Array),
        faces: expect.any(Array),
      }),
      'Vehículo',
    ));
    expect(screen.getByText(/Quité wheel de Vehículo/)).toBeTruthy();
  });

  it('keeps the project object when its chat is deleted', async () => {
    const onAddGeneratedGeometry = vi.fn(() => 'generated-object');
    const onDeleteGeneratedGeometry = vi.fn(() => true);
    render(
      <LoopaCodeWorkspace
        projectId="project-delete-chat"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={onAddGeneratedGeometry}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={onDeleteGeneratedGeometry}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción del diseño' }), {
      target: { value: 'Crea una mesa' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Añadir al proyecto' }))[0],
    );
    await waitFor(() => expect(onAddGeneratedGeometry).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar conversación' }));
    await waitFor(() => expect(screen.getByText(/objetos del proyecto se conservaron/)).toBeTruthy());
    expect(onAddGeneratedGeometry).toHaveBeenCalledTimes(1);
    expect(onDeleteGeneratedGeometry).not.toHaveBeenCalled();
  });

  it('deletes a linked project object only when the prompt removes the whole design', async () => {
    const onDeleteGeneratedGeometry = vi.fn(() => true);
    render(
      <LoopaCodeWorkspace
        projectId="project-remove-object"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'generated-object')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={onDeleteGeneratedGeometry}
      />,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción del diseño' }), {
      target: { value: 'Crea un vehículo' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Añadir al proyecto' }))[0],
    );
    await waitFor(() => expect(onDeleteGeneratedGeometry).not.toHaveBeenCalled());

    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción del diseño' }), {
      target: { value: 'Elimina el vehículo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => expect(onDeleteGeneratedGeometry).toHaveBeenCalledWith(
      'generated-object',
    ));
    expect(screen.getByText(/Geometría eliminada del chat y del proyecto/)).toBeTruthy();
  });

  it('previews a valid pasted LOOPA CODE model package', async () => {
    render(
      <LoopaCodeWorkspace
        projectId="project-import-code"
        projectName="Proyecto"
        onClose={vi.fn()}
        onAddGeneratedGeometry={vi.fn(() => 'generated-object')}
        onUpdateGeneratedGeometry={vi.fn(() => true)}
        onDeleteGeneratedGeometry={vi.fn(() => true)}
      />,
    );

    fireEvent.click(screen.getByText('Importar código de LOOPA CODE Web'));
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Código JSON para importar un modelo' }),
      { target: { value: serializeLoopaCodeModel(generateLocalGeometry('Crea un perro')) } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Previsualizar modelo' }));

    expect(await screen.findByText('Visor 3D · Perro')).toBeTruthy();
    expect(screen.getByText(/Importé “Perro”/)).toBeTruthy();
  });
});
