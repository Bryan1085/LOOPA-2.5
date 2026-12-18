import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LoopaEcosystemLanding } from './LoopaEcosystemLanding';
import { LearnedModelsModal } from './LearnedModelsModal';
import { createCubeMesh } from '../core/mesh/primitives';
import type { ProjectSummary, SceneObjectData } from '../core/project/types';

function makeMeshObject(id: string, name: string, offsetX: number): SceneObjectData {
  return {
    id,
    name,
    objectType: 'mesh',
    primitiveType: 'cube',
    collectionId: 'col_1',
    visible: true,
    locked: false,
    transform: {
      position: [offsetX, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    mesh: createCubeMesh(1).toJSON(),
    material: {
      color: '#cccccc',
      roughness: 0.5,
      metalness: 0,
    },
    modifiers: [],
  };
}

describe('Galería: subir proyecto a la base de datos', () => {
  it('muestra el botón Subir a BD en la miniatura y llama onUploadProjectToDb sin abrir el proyecto', () => {
    const onOpenProject = vi.fn().mockResolvedValue(true);
    const onUploadProjectToDb = vi.fn();
    const projects: ProjectSummary[] = [
      {
        id: 'proj_xmas',
        name: 'Escena Invierno',
        createdAt: 1000,
        updatedAt: 2000,
        objectCount: 3,
        folderId: null,
        thumbnailDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ];

    render(
      <LoopaEcosystemLanding
        projects={projects}
        folders={[]}
        activeProjectId="other"
        onOpenProject={onOpenProject}
        onCreateProjectModal={vi.fn()}
        onSyncProject={vi.fn()}
        onRenameProject={vi.fn()}
        onDuplicateProject={vi.fn()}
        onDeleteProjects={vi.fn()}
        onImportModelFiles={vi.fn()}
        onOpenModeler={vi.fn()}
        onOpenSculpt={vi.fn()}
        onOpenMaterials={vi.fn()}
        onOpenUVs={vi.fn()}
        onOpenNodes={vi.fn()}
        onOpenCode={vi.fn()}
        onOpenTimelapse={vi.fn()}
        onUploadProjectToDb={onUploadProjectToDb}
        onNotify={vi.fn()}
      />,
    );

    const uploadBtn = screen.getByTestId('gallery-upload-db-proj_xmas');
    expect(uploadBtn).toBeTruthy();
    fireEvent.click(uploadBtn);

    expect(onUploadProjectToDb).toHaveBeenCalledTimes(1);
    expect(onUploadProjectToDb).toHaveBeenCalledWith(projects[0]);
    expect(onOpenProject).not.toHaveBeenCalled();
  });

  it('ofrece subir el proyecto completo combinado cuando tiene múltiples objetos de malla', () => {
    const onUploadModel = vi.fn().mockResolvedValue({
      record: { id: 'lm_1', name: 'Cabaña' },
      omittedDenseMesh: false,
    });

    render(
      <LearnedModelsModal
        isOpen
        initialTab="upload"
        user={{ uid: 'u1', displayName: 'Bryan' } as never}
        authReady
        isSigningIn={false}
        authError={null}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        models={[]}
        isLoadingModels={false}
        dbError={null}
        onRefreshModels={vi.fn()}
        onUploadModel={onUploadModel}
        onDeleteModel={vi.fn()}
        currentDesign={null}
        projectNameHint="Cabaña"
        sceneObjects={[
          makeMeshObject('o1', 'Paredes', 0),
          makeMeshObject('o2', 'Techo', 2),
        ]}
        onClose={vi.fn()}
      />,
    );

    const nameInput = screen.getByLabelText('Nombre del modelo') as HTMLInputElement;
    expect(nameInput.value).toBe('Cabaña');
    expect(screen.getByText(/16 vértices · 12 caras/)).toBeTruthy();

    const categorySelect = screen.getByLabelText('Categoría') as HTMLSelectElement;
    expect(categorySelect.value).toBe('architecture');
    const tagsInput = screen.getByLabelText('Etiquetas (separadas por coma)') as HTMLInputElement;
    expect(tagsInput.value).toContain('cabana');
    expect(screen.getByText(/Se compartirá en la BD web pública para que la IA vaya aprendiendo/i)).toBeTruthy();
  });

  it('revela el botón Compartir al hacer clic derecho en la miniatura sin abrir el proyecto', () => {
    const onOpenProject = vi.fn().mockResolvedValue(true);
    const onShareProject = vi.fn();
    const projects: ProjectSummary[] = [
      {
        id: 'proj_chair',
        name: 'Silla Moderna',
        createdAt: 1000,
        updatedAt: 2000,
        objectCount: 1,
        folderId: null,
        thumbnailDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ];

    render(
      <LoopaEcosystemLanding
        projects={projects}
        folders={[]}
        activeProjectId="other"
        onOpenProject={onOpenProject}
        onCreateProjectModal={vi.fn()}
        onSyncProject={vi.fn()}
        onRenameProject={vi.fn()}
        onDuplicateProject={vi.fn()}
        onDeleteProjects={vi.fn()}
        onImportModelFiles={vi.fn()}
        onOpenModeler={vi.fn()}
        onOpenSculpt={vi.fn()}
        onOpenMaterials={vi.fn()}
        onOpenUVs={vi.fn()}
        onOpenNodes={vi.fn()}
        onOpenCode={vi.fn()}
        onShareProject={onShareProject}
        onNotify={vi.fn()}
      />,
    );

    const card = screen.getByTestId('gallery-project-card');
    expect(card.getAttribute('data-swiped')).toBe('false');

    fireEvent.contextMenu(card);
    expect(card.getAttribute('data-swiped')).toBe('true');

    fireEvent.click(screen.getByTestId('gallery-share-proj_chair'));
    expect(onShareProject).toHaveBeenCalledWith(projects[0]);
    expect(onOpenProject).not.toHaveBeenCalled();
  });

  it('no precarga datos de una escena navideña previa y permite cargar archivo externo y limpiar campos', () => {
    const staleChristmasDesign = {
      id: 'christmas_abc123',
      name: 'Escena Navideña Procedural',
      summary: 'Escena navideña con cabaña y muñeco de nieve.',
      code: '{}',
      parts: [],
      mesh: createCubeMesh(1).toJSON(),
    };

    render(
      <LearnedModelsModal
        isOpen
        initialTab="upload"
        user={{ uid: 'u1', displayName: 'Bryan' } as never}
        authReady
        isSigningIn={false}
        authError={null}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        models={[]}
        isLoadingModels={false}
        dbError={null}
        onRefreshModels={vi.fn()}
        onUploadModel={vi.fn()}
        onDeleteModel={vi.fn()}
        currentDesign={staleChristmasDesign}
        currentPromptHint="hazme una escena navideña"
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByDisplayValue(/Escena Navideña/i)).toBeNull();
    expect(screen.getByText('Cargar archivo 3D')).toBeTruthy();
  });
});
