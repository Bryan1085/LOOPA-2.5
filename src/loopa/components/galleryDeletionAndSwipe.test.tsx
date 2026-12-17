import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoopaEcosystemLanding, GALLERY_CUSTOMIZATION_KEY } from './LoopaEcosystemLanding';
import { ExportModelModal } from './FileIoModals';
import { createCubeMesh } from '../core/mesh/primitives';
import { createNewProject, deleteProjectsAsync, listSavedProjectsAsync, saveProjectAsync } from '../core/project/storage';
import { normalizeProjectHierarchy } from '../core/project/hierarchy';
import type { ProjectSummary } from '../core/project/types';

const SAMPLE_PROJECTS: ProjectSummary[] = [
  {
    id: 'proj_1',
    name: 'Jarrón Cristal',
    createdAt: 1000,
    updatedAt: 3000,
    objectCount: 2,
    folderId: null,
    thumbnailDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  },
  {
    id: 'proj_2',
    name: 'Silla Roble',
    createdAt: 1500,
    updatedAt: 2000,
    objectCount: 1,
    folderId: null,
    thumbnailDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  },
];

describe('Galería LOOPA: miniaturas sin recuadro, deslizar con 4 acciones y personalización', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('muestra solo la miniatura sin recuadro y el nombre en reposo, y al deslizar revela eliminar, duplicar, compartir y renombrar', async () => {
    const onOpenProject = vi.fn().mockResolvedValue(true);
    const onDeleteProjects = vi.fn().mockResolvedValue(true);
    const onDuplicateProject = vi.fn();
    const onShareProject = vi.fn();

    render(
      <LoopaEcosystemLanding
        projects={SAMPLE_PROJECTS}
        folders={[]}
        activeProjectId="proj_1"
        onOpenProject={onOpenProject}
        onCreateProjectModal={vi.fn()}
        onSyncProject={vi.fn()}
        onRenameProject={vi.fn()}
        onDuplicateProject={onDuplicateProject}
        onDeleteProjects={onDeleteProjects}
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

    const cards = screen.getAllByTestId('gallery-project-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].getAttribute('data-swiped')).toBe('false');
    expect(cards[0].getAttribute('data-shape')).toBe('free');

    // Only thumbnail + project name at rest (no modified date/object count clutter)
    expect(screen.getByText('Jarrón Cristal')).toBeTruthy();
    expect(screen.getByText('Silla Roble')).toBeTruthy();
    expect(screen.queryByText('Modificado')).toBeNull();
    expect(screen.queryByText(/objetos/i)).toBeNull();

    // Swipe left via touch on first project
    const thumbLayer = screen.getByTestId('gallery-thumb-layer-proj_1');
    fireEvent.touchStart(thumbLayer, { touches: [{ clientX: 200, clientY: 50 }] });
    fireEvent.touchMove(thumbLayer, { touches: [{ clientX: 110, clientY: 52 }] });
    fireEvent.touchEnd(thumbLayer);

    expect(cards[0].getAttribute('data-swiped')).toBe('true');
    expect(onOpenProject).not.toHaveBeenCalled();

    // Exactly the 4 requested actions are present in the drawer
    const actionsDrawer = screen.getByTestId('gallery-actions-proj_1');
    expect(actionsDrawer.querySelectorAll('button')).toHaveLength(4);
    expect(screen.getByTestId('gallery-rename-proj_1')).toBeTruthy();
    expect(screen.getByTestId('gallery-duplicate-proj_1')).toBeTruthy();
    expect(screen.getByTestId('gallery-share-proj_1')).toBeTruthy();
    expect(screen.getByTestId('gallery-delete-proj_1')).toBeTruthy();

    // Share triggers callback without opening the project
    fireEvent.click(screen.getByTestId('gallery-share-proj_1'));
    expect(onShareProject).toHaveBeenCalledWith(SAMPLE_PROJECTS[0]);
    expect(onOpenProject).not.toHaveBeenCalled();

    // Duplicate triggers callback
    fireEvent.click(screen.getByTestId('gallery-duplicate-proj_1'));
    expect(onDuplicateProject).toHaveBeenCalledWith('proj_1');

    // Delete opens confirmation modal and deletes project
    fireEvent.click(screen.getByTestId('gallery-delete-proj_1'));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => {
      expect(onDeleteProjects).toHaveBeenCalledWith(['proj_1']);
    });
  });

  it('permite abrir renombrado desde el cajón deslizado y confirmar nuevo nombre', () => {
    const onRenameProject = vi.fn();

    render(
      <LoopaEcosystemLanding
        projects={SAMPLE_PROJECTS}
        folders={[]}
        activeProjectId="other"
        onOpenProject={vi.fn().mockResolvedValue(true)}
        onCreateProjectModal={vi.fn()}
        onSyncProject={vi.fn()}
        onRenameProject={onRenameProject}
        onDuplicateProject={vi.fn()}
        onDeleteProjects={vi.fn()}
        onImportModelFiles={vi.fn()}
        onOpenModeler={vi.fn()}
        onOpenSculpt={vi.fn()}
        onOpenMaterials={vi.fn()}
        onOpenUVs={vi.fn()}
        onOpenNodes={vi.fn()}
        onOpenCode={vi.fn()}
        onShareProject={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const cards = screen.getAllByTestId('gallery-project-card');
    fireEvent.wheel(cards[1], { deltaX: 40, deltaY: 0 });
    expect(cards[1].getAttribute('data-swiped')).toBe('true');

    fireEvent.click(screen.getByLabelText('Renombrar Silla Roble'));
    const input = screen.getByLabelText('Nuevo nombre del proyecto') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Silla Nueva' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onRenameProject).toHaveBeenCalledWith('proj_2', 'Silla Nueva');
  });

  it('permite personalizar tamaño, forma y visibilidad del nombre y lo persiste', () => {
    const { unmount } = render(
      <LoopaEcosystemLanding
        projects={SAMPLE_PROJECTS}
        folders={[]}
        activeProjectId="other"
        onOpenProject={vi.fn().mockResolvedValue(true)}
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
        onShareProject={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('gallery-customize-toggle'));
    expect(screen.getByTestId('gallery-customize-panel')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Grande' }));
    fireEvent.click(screen.getByRole('button', { name: 'Circular' }));

    const grid = screen.getByTestId('gallery-project-grid');
    expect(grid.getAttribute('data-thumb-size')).toBe('lg');
    expect(grid.getAttribute('data-thumb-shape')).toBe('circle');

    const stored = JSON.parse(localStorage.getItem(GALLERY_CUSTOMIZATION_KEY) || '{}');
    expect(stored.thumbnailSize).toBe('lg');
    expect(stored.thumbnailShape).toBe('circle');

    unmount();

    // Re-mounting restores customized layout
    render(
      <LoopaEcosystemLanding
        projects={SAMPLE_PROJECTS}
        folders={[]}
        activeProjectId="other"
        onOpenProject={vi.fn().mockResolvedValue(true)}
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
        onShareProject={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    const gridRestored = screen.getByTestId('gallery-project-grid');
    expect(gridRestored.getAttribute('data-thumb-size')).toBe('lg');
    expect(gridRestored.getAttribute('data-thumb-shape')).toBe('circle');
  });

  it('elimina proyectos guardados incluyendo chats locales y no los resucita al listar', async () => {
    const p1 = createNewProject('Proyecto A', 'cube');
    const p2 = createNewProject('Proyecto B', 'cube');
    await saveProjectAsync(p1, { createBackup: false });
    await saveProjectAsync(p2, { createBackup: false });
    localStorage.setItem(`loopa_code_chats_v1:${p1.id}`, '[]');

    const before = await listSavedProjectsAsync();
    expect(before.some((p) => p.id === p1.id)).toBe(true);

    const delRes = await deleteProjectsAsync([p1.id]);
    expect(delRes.ok).toBe(true);
    expect(localStorage.getItem(`loopa_code_chats_v1:${p1.id}`)).toBeNull();

    const after = await listSavedProjectsAsync();
    expect(after.some((p) => p.id === p1.id)).toBe(false);
    expect(after.some((p) => p.id === p2.id)).toBe(true);
  });

  it('conserva IDs numéricos heredados como texto estable al normalizar para permitir su eliminación', () => {
    const normalized = normalizeProjectHierarchy({ id: 42, name: 'Legacy' });
    expect(normalized?.id).toBe('42');
  });

  it('permite seleccionar formato PNG (Solo 3D) en el modal de exportación', () => {
    const onExport = vi.fn();
    render(
      <ExportModelModal
        initialFormat="obj"
        initialScope="scene"
        sceneObjects={[
          {
            id: 'obj_1',
            name: 'Cubo',
            objectType: 'mesh',
            primitiveType: 'cube',
            collectionId: 'col_1',
            visible: true,
            locked: false,
            transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            mesh: createCubeMesh(1).toJSON(),
            material: { color: '#cccccc', roughness: 0.5, metalness: 0 },
            modifiers: [],
          },
        ]}
        selectedObjectId="obj_1"
        onCancel={vi.fn()}
        onExport={onExport}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'PNG (Solo 3D)' }));
    expect(screen.getByText(/Imagen PNG sin fondo ni recuadro/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Exportar/i }));
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExport.mock.calls[0][0].format).toBe('png');
  });
});
