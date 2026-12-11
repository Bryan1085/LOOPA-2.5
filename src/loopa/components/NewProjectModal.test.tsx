import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PROJECT_TEMPLATE_META } from '../core/project/thumbnail';
import { NewProjectModal } from './NewProjectModal';

describe('NewProjectModal', () => {
  it('selects a template on single tap without submitting, and creates immediately on double tap', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <NewProjectModal
        folders={[]}
        defaultFolderId={null}
        onClose={onClose}
        onCreate={onCreate}
      />,
    );

    const sphereBtn = screen
      .getByText(PROJECT_TEMPLATE_META.uv_sphere.label)
      .closest('button')!;

    // Single click selects without creating
    fireEvent.click(sphereBtn);
    expect(sphereBtn).toHaveAttribute('aria-pressed', 'true');
    expect(onCreate).not.toHaveBeenCalled();

    // Second rapid click creates immediately with that template and without duplicate call on doubleClick
    fireEvent.click(sphereBtn);
    fireEvent.doubleClick(sphereBtn);

    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith({
      name: PROJECT_TEMPLATE_META.uv_sphere.label,
      templateId: 'uv_sphere',
      folderId: null,
    });
  });

  it('does not submit when rapidly clicking two different templates, and supports doubleClick on empty template', () => {
    const onCreate = vi.fn();

    render(
      <NewProjectModal
        folders={[{ id: 'f1', name: 'Mis Modelos', createdAt: 1 }]}
        defaultFolderId="f1"
        onClose={vi.fn()}
        onCreate={onCreate}
      />,
    );

    const planeBtn = screen
      .getByText(PROJECT_TEMPLATE_META.plane.label)
      .closest('button')!;
    const emptyBtn = screen
      .getByText(PROJECT_TEMPLATE_META.empty.label)
      .closest('button')!;

    fireEvent.click(planeBtn);
    fireEvent.click(emptyBtn);
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.doubleClick(emptyBtn);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith({
      name: 'Escena Vacía',
      templateId: 'empty',
      folderId: 'f1',
    });
  });
});
