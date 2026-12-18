import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as imageRefModule from '../core/io/imageReference';
import {
  FloatingReferenceWindow,
  type FloatingReferenceImageItem,
} from './FloatingReferenceWindow';
import { TopBar } from './TopBar';
import { WorkspaceQuickControls } from './WorkspaceQuickControls';

const SAMPLE_IMAGE: FloatingReferenceImageItem = {
  id: 'ref_1',
  name: 'Vista Frontal Secreta',
  fileName: 'frontal.png',
  mimeType: 'image/png',
  imageDataUrl: 'data:image/png;base64,AAA=',
  naturalWidth: 400,
  naturalHeight: 400,
};

describe('FloatingReferenceWindow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'innerWidth', {
      value: 1280,
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', {
      value: 800,
      configurable: true,
    });
    if (!HTMLElement.prototype.setPointerCapture) {
      HTMLElement.prototype.setPointerCapture = vi.fn();
    }
  });

  it('permite moverla por cualquier lado de la pantalla desde los 6 puntos y cerrarla', () => {
    const onClose = vi.fn();
    render(
      <FloatingReferenceWindow
        isOpen
        images={[]}
        activeImageId={null}
        onAddImages={vi.fn()}
        onRemoveImage={vi.fn()}
        onClose={onClose}
      />,
    );

    const win = screen.getByTestId('floating-reference-window');
    const handle = screen.getByTestId('floating-reference-drag-handle');

    const startLeft = parseFloat(win.style.left);
    const startTop = parseFloat(win.style.top);

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      button: 0,
      pointerType: 'mouse',
      clientX: 400,
      clientY: 100,
    });
    fireEvent.pointerMove(handle, {
      pointerId: 1,
      clientX: 250,
      clientY: 320,
    });
    fireEvent.pointerUp(handle, { pointerId: 1 });

    expect(parseFloat(win.style.left)).toBe(startLeft - 150);
    expect(parseFloat(win.style.top)).toBe(startTop + 220);

    fireEvent.click(screen.getByTestId('floating-reference-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('oculta el nombre de la imagen y los botones de zoom/paneo, superpone barra traslúcida y controla la opacidad desde arriba', () => {
    const onRemoveImage = vi.fn();

    render(
      <FloatingReferenceWindow
        isOpen
        images={[SAMPLE_IMAGE]}
        activeImageId="ref_1"
        onAddImages={vi.fn()}
        onRemoveImage={onRemoveImage}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText('Vista Frontal Secreta')).not.toBeInTheDocument();
    expect(screen.queryByText('Referencias')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Acercar imagen/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Alejar imagen/i)).not.toBeInTheDocument();

    const header = screen.getByTestId('floating-reference-drag-handle');
    expect(header).toHaveClass('absolute', 'top-0', 'z-20', 'backdrop-blur-md');

    const slider = screen.getByTestId('floating-reference-opacity-slider');
    expect(header).toContainElement(slider);

    fireEvent.change(slider, { target: { value: '60' } });
    const win = screen.getByTestId('floating-reference-window');
    expect(win.style.opacity).toBe('0.6');
    expect(screen.getByText('60%')).toBeInTheDocument();

    const img = screen.getByTestId('floating-reference-image');
    expect(img).toHaveClass('h-full', 'w-full', 'object-contain');

    expect(screen.getByTestId('floating-reference-upload-btn')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('floating-reference-remove-btn'));
    expect(onRemoveImage).toHaveBeenCalledWith('ref_1');
  });

  it('acepta subir imágenes PNG y JPEG y rechaza formatos inválidos', async () => {
    const loadSpy = vi
      .spyOn(imageRefModule, 'loadReferenceImageFile')
      .mockResolvedValue({
        name: 'boceto',
        fileName: 'boceto.png',
        mimeType: 'image/png',
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        naturalWidth: 512,
        naturalHeight: 512,
        wasResizedForWebGL: false,
      });

    const onAddImages = vi.fn();
    render(
      <FloatingReferenceWindow
        isOpen
        images={[]}
        activeImageId={null}
        onAddImages={onAddImages}
        onRemoveImage={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByTestId(
      'floating-reference-file-input',
    ) as HTMLInputElement;

    const badFile = new File(['hello'], 'notas.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [badFile] } });

    expect(
      await screen.findByText(/Solo se admiten imágenes en formato PNG o JPEG/),
    ).toBeInTheDocument();
    expect(loadSpy).not.toHaveBeenCalled();

    const jpegFile = new File(['img'], 'referencia.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(input, { target: { files: [jpegFile] } });

    await waitFor(() => {
      expect(onAddImages).toHaveBeenCalledTimes(1);
    });
    expect(onAddImages.mock.calls[0][0][0]).toMatchObject({
      name: 'boceto',
      mimeType: 'image/png',
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
  });

  it('permite agregar una miniatura PNG del modelo 3D actual tanto desde el estado vacío como desde la barra superior', async () => {
    const onCaptureModelThumbnail = vi.fn();

    const { rerender } = render(
      <FloatingReferenceWindow
        isOpen
        images={[]}
        activeImageId={null}
        onAddImages={vi.fn()}
        onCaptureModelThumbnail={onCaptureModelThumbnail}
        onRemoveImage={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('floating-reference-empty-capture-btn'));
    await waitFor(() => {
      expect(onCaptureModelThumbnail).toHaveBeenCalledTimes(1);
    });

    rerender(
      <FloatingReferenceWindow
        isOpen
        images={[SAMPLE_IMAGE]}
        activeImageId="ref_1"
        onAddImages={vi.fn()}
        onCaptureModelThumbnail={onCaptureModelThumbnail}
        onRemoveImage={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('floating-reference-capture-model-btn'));
    await waitFor(() => {
      expect(onCaptureModelThumbnail).toHaveBeenCalledTimes(2);
    });
  });

  it('conserva zoom, paneo y rotación cuando la captura PNG del modelo 3D se actualiza automáticamente', () => {
    const firstCapture: FloatingReferenceImageItem = {
      id: 'ref_live_model_capture',
      name: 'Escena (PNG)',
      fileName: 'escena.png',
      mimeType: 'image/png',
      imageDataUrl: 'data:image/png;base64,FRAME1',
      naturalWidth: 512,
      naturalHeight: 512,
      sourceKind: 'live_model_capture',
      capturedCameraState: {
        position: [0, -6, 0],
        target: [0, 0, 0],
        projection: 'orthographic',
        orthoHeight: 4.5,
      },
    };

    const { rerender } = render(
      <FloatingReferenceWindow
        isOpen
        images={[firstCapture]}
        activeImageId="ref_live_model_capture"
        onAddImages={vi.fn()}
        onRemoveImage={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const viewport = screen.getByTestId('floating-reference-viewport');
    fireEvent.pointerDown(viewport, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 135,
      clientY: 120,
    });
    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: 'touch' });

    const updatedCapture: FloatingReferenceImageItem = {
      ...firstCapture,
      imageDataUrl: 'data:image/png;base64,FRAME2',
    };

    rerender(
      <FloatingReferenceWindow
        isOpen
        images={[updatedCapture]}
        activeImageId="ref_live_model_capture"
        onAddImages={vi.fn()}
        onRemoveImage={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const img = screen.getByTestId('floating-reference-image');
    expect(img).toHaveAttribute('src', 'data:image/png;base64,FRAME2');
    expect(img).toHaveAttribute('data-live-capture', 'true');
    expect(parseFloat(img.getAttribute('data-pan-x') || '0')).toBeCloseTo(35, 1);
    expect(parseFloat(img.getAttribute('data-pan-y') || '0')).toBeCloseTo(20, 1);
  });

  it('soporta paneo con 1 dedo y zoom + rotación con 2 dedos dentro del viewport', () => {
    render(
      <FloatingReferenceWindow
        isOpen
        images={[SAMPLE_IMAGE]}
        activeImageId="ref_1"
        onAddImages={vi.fn()}
        onRemoveImage={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const viewport = screen.getByTestId('floating-reference-viewport');
    const img = screen.getByTestId('floating-reference-image');

    // 1. Paneo con 1 dedo
    fireEvent.pointerDown(viewport, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 145,
      clientY: 130,
    });
    fireEvent.pointerUp(viewport, { pointerId: 1, pointerType: 'touch' });

    expect(parseFloat(img.getAttribute('data-pan-x') || '0')).toBeCloseTo(45, 1);
    expect(parseFloat(img.getAttribute('data-pan-y') || '0')).toBeCloseTo(30, 1);

    // 2. Zoom + rotación con 2 dedos (de horizontal dist=100 a vertical dist=200 => zoom ~2x, rot ~+90°)
    fireEvent.pointerDown(viewport, {
      pointerId: 10,
      pointerType: 'touch',
      clientX: 150,
      clientY: 200,
    });
    fireEvent.pointerDown(viewport, {
      pointerId: 11,
      pointerType: 'touch',
      clientX: 250,
      clientY: 200,
    });

    // Dedo 1 se mueve a (200, 100) y dedo 2 a (200, 300): mismo centro (200,200), doble distancia y giro 90°
    fireEvent.pointerMove(viewport, {
      pointerId: 10,
      pointerType: 'touch',
      clientX: 200,
      clientY: 100,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 11,
      pointerType: 'touch',
      clientX: 200,
      clientY: 300,
    });
    fireEvent.pointerUp(viewport, { pointerId: 10, pointerType: 'touch' });
    fireEvent.pointerUp(viewport, { pointerId: 11, pointerType: 'touch' });

    expect(parseFloat(img.getAttribute('data-zoom') || '1')).toBeGreaterThan(1.7);
    expect(parseFloat(img.getAttribute('data-rotation') || '0')).toBeCloseTo(90, 0);

    // 3. Doble clic / toque restablece encuadre
    fireEvent.doubleClick(viewport);
    expect(parseFloat(img.getAttribute('data-zoom') || '0')).toBe(1);
    expect(parseFloat(img.getAttribute('data-rotation') || '99')).toBe(0);
    expect(parseFloat(img.getAttribute('data-pan-x') || '99')).toBe(0);
    expect(parseFloat(img.getAttribute('data-pan-y') || '99')).toBe(0);
  });

  it('solo expone el botón de Ventana de referencias en modeler, sculpt y materials', () => {
    const onToggleReferenceWindow = vi.fn();
    const baseProps = {
      toolbarMode: 'hidden' as const,
      fullscreen: true,
      toolbarControlsId: 'loopa-left-toolbar',
      workMode: 'object' as const,
      canEdit: true,
      onToggleToolbar: vi.fn(),
      onToggleWorkMode: vi.fn(),
      referenceWindowOpen: false,
      onToggleReferenceWindow,
    };

    const { rerender } = render(
      <WorkspaceQuickControls {...baseProps} activeAppId="modeler" />,
    );
    expect(screen.getByTestId('reference-window-toggle-btn')).toBeInTheDocument();

    rerender(<WorkspaceQuickControls {...baseProps} activeAppId="sculpt" />);
    expect(screen.getByTestId('reference-window-toggle-btn')).toBeInTheDocument();

    rerender(<WorkspaceQuickControls {...baseProps} activeAppId="materials" />);
    expect(screen.getByTestId('reference-window-toggle-btn')).toBeInTheDocument();

    rerender(<WorkspaceQuickControls {...baseProps} activeAppId="uvs" />);
    expect(screen.queryByTestId('reference-window-toggle-btn')).not.toBeInTheDocument();

    rerender(<WorkspaceQuickControls {...baseProps} activeAppId="nodes" />);
    expect(screen.queryByTestId('reference-window-toggle-btn')).not.toBeInTheDocument();

    rerender(<WorkspaceQuickControls {...baseProps} activeAppId="code" />);
    expect(screen.queryByTestId('reference-window-toggle-btn')).not.toBeInTheDocument();
  });

  it('permite abrir la ventana de referencias desde el menú Viewport de BARHOME cuando corresponde', () => {
    const onToggleReferenceWindow = vi.fn();
    render(
      <TopBar
        projectName="Proyecto"
        hasUnsavedChanges={false}
        saveStatus="saved"
        barhomeVisible
        onToggleBarhome={vi.fn()}
        hasSelectedObject
        displayMode="solid"
        xrayTransparency={50}
        showFaceOrientation={false}
        showGrid
        showAxes
        projection="perspective"
        showLiner={false}
        onReturnToGallery={vi.fn()}
        onCreateProjectModal={vi.fn()}
        onOpenProjectModal={vi.fn()}
        onSaveProject={vi.fn()}
        onSaveAsProjectModal={vi.fn()}
        onImportNativeProject={vi.fn()}
        onExportNativeProject={vi.fn()}
        onImportExternal={vi.fn()}
        onExportExternal={vi.fn()}
        onOpenSettingsModal={vi.fn()}
        onImportObj={vi.fn()}
        onImportStl={vi.fn()}
        onImportJpg={vi.fn()}
        onImportPng={vi.fn()}
        onExportSelected={vi.fn()}
        onExportScene={vi.fn()}
        onExportObj={vi.fn()}
        onExportStl={vi.fn()}
        onSelectDisplayMode={vi.fn()}
        onChangeXrayTransparency={vi.fn()}
        onToggleFaceOrientation={vi.fn()}
        onToggleGrid={vi.fn()}
        onToggleAxes={vi.fn()}
        onChangeProjection={vi.fn()}
        onSelectCameraPreset={vi.fn()}
        onFocusSelected={vi.fn()}
        onToggleLiner={vi.fn()}
        onOpenApp={vi.fn()}
        referenceWindowOpen={false}
        onToggleReferenceWindow={onToggleReferenceWindow}
      />,
    );

    fireEvent.click(screen.getByTestId('topbar-viewport-btn'));
    fireEvent.click(screen.getByTestId('topbar-reference-window-toggle'));
    expect(onToggleReferenceWindow).toHaveBeenCalledTimes(1);
  });
});
