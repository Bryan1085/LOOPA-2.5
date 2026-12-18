import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, GripHorizontal, ImagePlus, Trash2, X } from 'lucide-react';
import { loadReferenceImageFile } from '../core/io/imageReference';
import type { TimelapseCameraState } from '../core/timelapse/types';

export interface FloatingReferenceImageItem {
  id: string;
  name: string;
  fileName: string;
  mimeType: string;
  imageDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  sourceKind?: 'uploaded' | 'live_model_capture';
  capturedCameraState?: TimelapseCameraState | null;
}

interface FloatingReferenceWindowProps {
  isOpen: boolean;
  images: FloatingReferenceImageItem[];
  activeImageId: string | null;
  onAddImages: (items: FloatingReferenceImageItem[]) => void;
  onSelectImage?: (id: string) => void;
  onCaptureModelThumbnail?: () => void | Promise<void>;
  onRemoveImage: (id: string) => void;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

interface WindowLayoutPrefs {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

interface ViewportTransform {
  zoom: number;
  rotation: number;
  panX: number;
  panY: number;
}

const DEFAULT_TRANSFORM: ViewportTransform = {
  zoom: 1,
  rotation: 0,
  panX: 0,
  panY: 0,
};

const PREFS_STORAGE_KEY = 'loopa_reference_window_prefs_v1';
const MIN_WIDTH = 248;
const MIN_HEIGHT = 180;
const DEFAULT_WIDTH = 296;
const DEFAULT_HEIGHT = 280;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;

function isPngOrJpegFile(file: { name: string; type: string }): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg') {
    return true;
  }
  const lower = file.name.toLowerCase();
  return lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg');
}

function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - height - 8);
  return {
    x: Math.min(maxX, Math.max(8, Math.round(x))),
    y: Math.min(maxY, Math.max(8, Math.round(y))),
  };
}

function loadInitialLayoutPrefs(): WindowLayoutPrefs {
  const fallbackX =
    typeof window !== 'undefined'
      ? Math.max(16, window.innerWidth - DEFAULT_WIDTH - 24)
      : 40;
  const fallbackY = 76;
  const fallback: WindowLayoutPrefs = {
    x: fallbackX,
    y: fallbackY,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    opacity: 100,
  };

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<WindowLayoutPrefs>;
    const width = Math.min(
      Math.max(MIN_WIDTH, Number(parsed.width) || DEFAULT_WIDTH),
      Math.max(MIN_WIDTH, window.innerWidth - 16),
    );
    const height = Math.min(
      Math.max(MIN_HEIGHT, Number(parsed.height) || DEFAULT_HEIGHT),
      Math.max(MIN_HEIGHT, window.innerHeight - 16),
    );
    const clamped = clampPosition(
      Number.isFinite(parsed.x) ? Number(parsed.x) : fallbackX,
      Number.isFinite(parsed.y) ? Number(parsed.y) : fallbackY,
      width,
      height,
    );
    const opacity = Math.min(
      100,
      Math.max(25, Number(parsed.opacity) || 100),
    );
    return { x: clamped.x, y: clamped.y, width, height, opacity };
  } catch {
    return fallback;
  }
}

function normalizeAngleDelta(deltaDeg: number): number {
  return ((deltaDeg + 540) % 360) - 180;
}

function computeTwoFingerMetrics(
  a: { x: number; y: number },
  b: { x: number; y: number },
): {
  dist: number;
  angleDeg: number;
  midX: number;
  midY: number;
} {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    dist: Math.hypot(dx, dy),
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
    midX: (a.x + b.x) * 0.5,
    midY: (a.y + b.y) * 0.5,
  };
}

export const FloatingReferenceWindow: React.FC<FloatingReferenceWindowProps> = ({
  isOpen,
  images,
  activeImageId,
  onAddImages,
  onCaptureModelThumbnail,
  onRemoveImage,
  onClose,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<WindowLayoutPrefs>(() =>
    loadInitialLayoutPrefs(),
  );
  const [isDraggingWindow, setIsDraggingWindow] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isGesturingImage, setIsGesturingImage] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewTransform, setViewTransform] =
    useState<ViewportTransform>(DEFAULT_TRANSFORM);

  const windowDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const resizeDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originW: number;
    originH: number;
  } | null>(null);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );

  const activeImage =
    images.find((img) => img.id === activeImageId) ?? images[0] ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Ignore storage quota errors
    }
  }, [layout]);

  useEffect(() => {
    const handleResize = () => {
      setLayout((prev) => {
        const width = Math.min(
          prev.width,
          Math.max(MIN_WIDTH, window.innerWidth - 16),
        );
        const height = Math.min(
          prev.height,
          Math.max(MIN_HEIGHT, window.innerHeight - 16),
        );
        const clamped = clampPosition(prev.x, prev.y, width, height);
        if (
          clamped.x === prev.x &&
          clamped.y === prev.y &&
          width === prev.width &&
          height === prev.height
        ) {
          return prev;
        }
        return { ...prev, ...clamped, width, height };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    setViewTransform(DEFAULT_TRANSFORM);
    activePointersRef.current.clear();
    setIsGesturingImage(false);
  }, [activeImage?.id]);

  const handleFilesSelected = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setIsLoadingFile(true);
      setErrorMessage(null);
      const added: FloatingReferenceImageItem[] = [];
      let rejectedCount = 0;

      for (const file of Array.from(fileList)) {
        if (!isPngOrJpegFile(file)) {
          rejectedCount += 1;
          continue;
        }
        try {
          const loaded = await loadReferenceImageFile(file);
          added.push({
            id: `ref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            name: loaded.name,
            fileName: loaded.fileName,
            mimeType: loaded.mimeType,
            imageDataUrl: loaded.imageDataUrl,
            naturalWidth: loaded.naturalWidth,
            naturalHeight: loaded.naturalHeight,
          });
          break;
        } catch (err) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la imagen PNG o JPEG.',
          );
        }
      }

      if (rejectedCount > 0 && added.length === 0) {
        setErrorMessage('Solo se admiten imágenes en formato PNG o JPEG.');
      } else if (rejectedCount > 0) {
        onNotify?.('Se omitieron archivos que no eran PNG o JPEG.');
      }

      if (added.length > 0) {
        onAddImages(added);
      }
      setIsLoadingFile(false);
    },
    [onAddImages, onNotify],
  );

  const handleCaptureModel = useCallback(async () => {
    if (!onCaptureModelThumbnail || isLoadingFile) return;
    setIsLoadingFile(true);
    setErrorMessage(null);
    try {
      await onCaptureModelThumbnail();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo capturar la miniatura PNG del modelo 3D.',
      );
    } finally {
      setIsLoadingFile(false);
    }
  }, [isLoadingFile, onCaptureModelThumbnail]);

  const handleViewportPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!activeImage) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore capture failure in non-browser test environments
      }
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
      setIsGesturingImage(true);
    },
    [activeImage],
  );

  const handleViewportPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pointers = activePointersRef.current;
      const prevPoint = pointers.get(e.pointerId);
      if (!prevPoint) return;
      e.stopPropagation();

      if (pointers.size === 1) {
        const dx = e.clientX - prevPoint.x;
        const dy = e.clientY - prevPoint.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (dx === 0 && dy === 0) return;

        setViewTransform((prev) => ({
          ...prev,
          panX: prev.panX + dx,
          panY: prev.panY + dy,
        }));
        return;
      }

      const entries = Array.from(pointers.entries());
      const firstId = entries[0][0];
      const secondId = entries[1][0];
      if (e.pointerId !== firstId && e.pointerId !== secondId) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        return;
      }

      const prevMetrics = computeTwoFingerMetrics(entries[0][1], entries[1][1]);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const nextA = pointers.get(firstId);
      const nextB = pointers.get(secondId);
      if (!nextA || !nextB) return;

      const nextMetrics = computeTwoFingerMetrics(nextA, nextB);
      const scaleFactor =
        prevMetrics.dist > 4 && nextMetrics.dist > 0
          ? nextMetrics.dist / prevMetrics.dist
          : 1;
      const deltaAngle = normalizeAngleDelta(
        nextMetrics.angleDeg - prevMetrics.angleDeg,
      );
      const dmX = nextMetrics.midX - prevMetrics.midX;
      const dmY = nextMetrics.midY - prevMetrics.midY;

      const rect = viewportRef.current?.getBoundingClientRect();
      const hasLayoutRect = Boolean(rect && rect.width > 0 && rect.height > 0);
      const mx = hasLayoutRect
        ? prevMetrics.midX - (rect!.left + rect!.width * 0.5)
        : 0;
      const my = hasLayoutRect
        ? prevMetrics.midY - (rect!.top + rect!.height * 0.5)
        : 0;

      setViewTransform((prev) => {
        const nextZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, prev.zoom * scaleFactor),
        );
        const appliedScale = prev.zoom > 0 ? nextZoom / prev.zoom : 1;
        const nextRotation = prev.rotation + deltaAngle;

        if (!hasLayoutRect) {
          return {
            zoom: nextZoom,
            rotation: nextRotation,
            panX: prev.panX + dmX,
            panY: prev.panY + dmY,
          };
        }

        const relX = prev.panX - mx;
        const relY = prev.panY - my;
        const rad = (deltaAngle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rotX = relX * cos - relY * sin;
        const rotY = relX * sin + relY * cos;

        return {
          zoom: nextZoom,
          rotation: nextRotation,
          panX: mx + rotX * appliedScale + dmX,
          panY: my + rotY * appliedScale + dmY,
        };
      });
    },
    [],
  );

  const handleViewportPointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pointers = activePointersRef.current;
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        setIsGesturingImage(false);
      }
    },
    [],
  );

  if (!isOpen) return null;

  return (
    <section
      data-testid="floating-reference-window"
      role="dialog"
      aria-modal="false"
      aria-label="Ventana de referencias"
      onPointerDown={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        setIsDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        void handleFilesSelected(e.dataTransfer.files);
      }}
      style={{
        left: `${layout.x}px`,
        top: `${layout.y}px`,
        width: `${layout.width}px`,
        height: `${layout.height}px`,
        opacity: layout.opacity / 100,
      }}
      className={`fixed z-[65] flex flex-col overflow-hidden rounded-xl border bg-[#0c0e13]/95 text-[#e5e7eb] shadow-2xl backdrop-blur-md transition-shadow ${
        isDragOver
          ? 'border-cyan-400 ring-2 ring-cyan-400/40'
          : 'border-[#2f3644]'
      }`}
    >
      <input
        ref={fileInputRef}
        data-testid="floating-reference-file-input"
        type="file"
        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />

      {/* Barra superior traslúcida superpuesta sobre la imagen: 6 puntos, opacidad e iconos */}
      <header
        data-testid="floating-reference-drag-handle"
        aria-label="Mover ventana de referencias"
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            // Ignore in test environments
          }
          windowDragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            originX: layout.x,
            originY: layout.y,
          };
          setIsDraggingWindow(true);
        }}
        onPointerMove={(e) => {
          const drag = windowDragRef.current;
          if (!drag || drag.pointerId !== e.pointerId) return;
          e.stopPropagation();
          const next = clampPosition(
            drag.originX + (e.clientX - drag.startX),
            drag.originY + (e.clientY - drag.startY),
            layout.width,
            layout.height,
          );
          setLayout((prev) => ({ ...prev, ...next }));
        }}
        onPointerUp={(e) => {
          if (windowDragRef.current?.pointerId === e.pointerId) {
            windowDragRef.current = null;
            setIsDraggingWindow(false);
          }
        }}
        onPointerCancel={() => {
          windowDragRef.current = null;
          setIsDraggingWindow(false);
        }}
        className={`absolute left-0 right-0 top-0 z-20 flex h-9 select-none items-center justify-between gap-2 border-b border-white/10 bg-[#0d1016]/55 px-2.5 backdrop-blur-md touch-none ${
          isDraggingWindow ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex shrink-0 items-center text-[#b0b8c8]"
            title="Arrastrar ventana"
          >
            <GripHorizontal className="h-4 w-4 shrink-0" />
          </span>

          <label
            className="flex min-w-0 items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <input
              type="range"
              data-testid="floating-reference-opacity-slider"
              min={25}
              max={100}
              step={5}
              value={layout.opacity}
              aria-label="Opacidad de ventana de referencias"
              title="Opacidad de la ventana"
              onChange={(e) => {
                const opacity = Number(e.currentTarget.value);
                setLayout((prev) => ({ ...prev, opacity }));
              }}
              className="h-3 w-14 cursor-pointer accent-cyan-400"
            />
            <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#cbd5e1]">
              {layout.opacity}%
            </span>
          </label>
        </div>

        <div
          className="flex shrink-0 items-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {onCaptureModelThumbnail && (
            <button
              type="button"
              data-testid="floating-reference-capture-model-btn"
              onClick={() => void handleCaptureModel()}
              disabled={isLoadingFile}
              aria-label="Capturar miniatura PNG de la escena"
              title="Capturar miniatura PNG de la escena"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#12161f]/75 text-emerald-300 transition-colors hover:border-emerald-400/60 hover:text-white disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            data-testid="floating-reference-upload-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoadingFile}
            aria-label="Cambiar imagen PNG o JPEG"
            title="Cambiar imagen PNG o JPEG"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#12161f]/75 text-[#7dd3fc] transition-colors hover:border-cyan-400/60 hover:text-white disabled:opacity-50"
          >
            <ImagePlus className="h-3.5 w-3.5" />
          </button>

          {activeImage && (
            <button
              type="button"
              data-testid="floating-reference-remove-btn"
              onClick={() => onRemoveImage(activeImage.id)}
              aria-label="Eliminar imagen"
              title="Eliminar imagen"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#12161f]/75 text-rose-300 transition-colors hover:border-rose-400/60 hover:bg-rose-950/70 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            data-testid="floating-reference-close-btn"
            onClick={onClose}
            aria-label="Cerrar ventana de referencias"
            title="Cerrar ventana"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#12161f]/75 text-[#cbd5e1] transition-colors hover:border-rose-400/60 hover:bg-rose-950/70 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Viewport táctil de la imagen: ocupa toda la ventana por debajo de la barra traslúcida */}
      <div
        ref={viewportRef}
        data-testid="floating-reference-viewport"
        onDoubleClick={() => {
          if (!activeImage) return;
          setViewTransform(DEFAULT_TRANSFORM);
        }}
        onWheel={(e) => {
          if (!activeImage) return;
          e.stopPropagation();
          const factor = Math.exp(-e.deltaY * 0.002);
          setViewTransform((prev) => ({
            ...prev,
            zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.zoom * factor)),
          }));
        }}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerEnd}
        onPointerCancel={handleViewportPointerEnd}
        className={`relative flex h-full w-full flex-1 items-center justify-center overflow-hidden bg-[#0c0e13] select-none touch-none ${
          activeImage ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {errorMessage && (
          <div
            role="alert"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-2 right-2 top-11 z-20 flex items-center justify-between gap-2 rounded-lg border border-rose-400/40 bg-rose-950/90 px-2.5 py-1.5 text-[11px] text-rose-100"
          >
            <span className="min-w-0 truncate">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Descartar error"
              className="shrink-0 text-rose-200 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeImage ? (
          <img
            data-testid="floating-reference-image"
            data-live-capture={
              activeImage.sourceKind === 'live_model_capture' ? 'true' : 'false'
            }
            src={activeImage.imageDataUrl}
            alt="Imagen de referencia"
            referrerPolicy="no-referrer"
            draggable={false}
            data-zoom={viewTransform.zoom.toFixed(4)}
            data-rotation={viewTransform.rotation.toFixed(2)}
            data-pan-x={viewTransform.panX.toFixed(2)}
            data-pan-y={viewTransform.panY.toFixed(2)}
            style={{
              transform: `translate3d(${viewTransform.panX}px, ${viewTransform.panY}px, 0) scale(${viewTransform.zoom}) rotate(${viewTransform.rotation}deg)`,
            }}
            className={`pointer-events-none h-full w-full select-none object-contain ${
              isGesturingImage ? 'transition-none' : 'transition-transform duration-100'
            }`}
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2.5 p-4 pt-11 text-center">
            <button
              type="button"
              data-testid="floating-reference-empty-upload-btn"
              disabled={isLoadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{isLoadingFile ? 'Cargando...' : 'Subir PNG o JPEG'}</span>
            </button>
            {onCaptureModelThumbnail && (
              <button
                type="button"
                data-testid="floating-reference-empty-capture-btn"
                disabled={isLoadingFile}
                onClick={() => void handleCaptureModel()}
                className="flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                <span>Capturar escena (PNG)</span>
              </button>
            )}
            <p className="max-w-[210px] text-[11px] leading-relaxed text-[#8d96a6]">
              Arrastra una imagen o captura la escena 3D en PNG.
            </p>
          </div>
        )}

        {/* Esquina redimensionable superpuesta sin ocupar espacio del viewport */}
        <div
          data-testid="floating-reference-resize-handle"
          role="presentation"
          aria-label="Redimensionar ventana de referencias"
          onPointerDown={(e) => {
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // Ignore in test environments
            }
            resizeDragRef.current = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              originW: layout.width,
              originH: layout.height,
            };
            setIsResizing(true);
          }}
          onPointerMove={(e) => {
            const drag = resizeDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            const maxW =
              typeof window !== 'undefined'
                ? Math.min(820, window.innerWidth - layout.x - 8)
                : 820;
            const maxH =
              typeof window !== 'undefined'
                ? Math.min(780, window.innerHeight - layout.y - 8)
                : 780;
            const nextW = Math.min(
              Math.max(MIN_WIDTH, drag.originW + (e.clientX - drag.startX)),
              Math.max(MIN_WIDTH, maxW),
            );
            const nextH = Math.min(
              Math.max(MIN_HEIGHT, drag.originH + (e.clientY - drag.startY)),
              Math.max(MIN_HEIGHT, maxH),
            );
            setLayout((prev) => ({ ...prev, width: nextW, height: nextH }));
          }}
          onPointerUp={(e) => {
            if (resizeDragRef.current?.pointerId === e.pointerId) {
              resizeDragRef.current = null;
              setIsResizing(false);
            }
          }}
          onPointerCancel={() => {
            resizeDragRef.current = null;
            setIsResizing(false);
          }}
          className={`absolute bottom-0 right-0 z-20 flex h-5 w-5 touch-none items-end justify-end p-1 ${
            isResizing
              ? 'cursor-nwse-resize text-cyan-300'
              : 'cursor-nwse-resize text-[#6e7787] hover:text-white'
          }`}
        >
          <span className="block h-2.5 w-2.5 border-b-2 border-r-2 border-current" />
        </div>
      </div>
    </section>
  );
};
