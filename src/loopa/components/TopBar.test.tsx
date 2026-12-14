import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TopBar } from './TopBar';

function createTopBarProps(barhomeVisible = true) {
  return {
    projectName: 'Proyecto Prueba',
    hasUnsavedChanges: false,
    saveStatus: 'saved' as const,
    barhomeVisible,
    onToggleBarhome: vi.fn(),
    hasSelectedObject: true,
    displayMode: 'solid' as const,
    xrayTransparency: 50,
    showFaceOrientation: false,
    showGrid: true,
    showAxes: true,
    projection: 'perspective' as const,
    showLiner: false,
    onReturnToGallery: vi.fn(),
    onCreateProjectModal: vi.fn(),
    onOpenProjectModal: vi.fn(),
    onSaveProject: vi.fn(),
    onSaveAsProjectModal: vi.fn(),
    onImportNativeProject: vi.fn(),
    onExportNativeProject: vi.fn(),
    onImportExternal: vi.fn(),
    onExportExternal: vi.fn(),
    onOpenSettingsModal: vi.fn(),
    onImportObj: vi.fn(),
    onImportStl: vi.fn(),
    onImportJpg: vi.fn(),
    onImportPng: vi.fn(),
    onExportSelected: vi.fn(),
    onExportScene: vi.fn(),
    onExportObj: vi.fn(),
    onExportStl: vi.fn(),
    onSelectDisplayMode: vi.fn(),
    onChangeXrayTransparency: vi.fn(),
    onToggleFaceOrientation: vi.fn(),
    onToggleGrid: vi.fn(),
    onToggleAxes: vi.fn(),
    onChangeProjection: vi.fn(),
    onSelectCameraPreset: vi.fn(),
    onFocusSelected: vi.fn(),
    onToggleLiner: vi.fn(),
    onOpenApp: vi.fn(),
  };
}

describe('TopBar iPad top spacing', () => {
  it('adds ~2mm (0.5rem) top clearance to BARHOME and the top-left corner anchor', () => {
    const { rerender } = render(<TopBar {...createTopBarProps(true)} />);

    const corner = screen.getByTestId('loopa-corner-anchor');
    const barhome = screen.getByTestId('barhome');

    expect(corner.style.paddingTop).toBe('calc(0.5rem + env(safe-area-inset-top, 0px))');
    expect(corner.style.height).toBe('calc(3.5rem + env(safe-area-inset-top, 0px))');
    expect(barhome.style.paddingTop).toBe('calc(0.5rem + env(safe-area-inset-top, 0px))');
    expect(barhome.style.height).toBe('calc(3.5rem + env(safe-area-inset-top, 0px))');

    rerender(<TopBar {...createTopBarProps(false)} />);
    expect(corner.style.paddingTop).toBe('calc(0.5rem + env(safe-area-inset-top, 0px))');
    expect(corner.style.height).toBe('calc(3.5rem + env(safe-area-inset-top, 0px))');
    expect(barhome.style.paddingTop).toBe('0px');
    expect(barhome.style.height).toBe('0px');
  });
});
