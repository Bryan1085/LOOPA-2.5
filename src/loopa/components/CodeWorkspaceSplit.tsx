import React, { ReactNode, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface CodeWorkspaceSplitProps {
  enabled: boolean;
  children: ReactNode;
  editor: ReactNode;
  reserveTopLeftCorner?: boolean;
  reserveTopLeftWrench?: boolean;
}

const MIN_SCENE_RATIO = 0.28;
const MAX_SCENE_RATIO = 0.72;

export const CodeWorkspaceSplit: React.FC<CodeWorkspaceSplitProps> = ({
  enabled,
  children,
  editor,
  reserveTopLeftCorner = false,
  reserveTopLeftWrench = false,
}) => {
  const [sceneVisible, setSceneVisible] = useState(true);
  const [sceneRatio, setSceneRatio] = useState(0.5);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  if (!enabled) return <>{children}</>;

  const resizeFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    const bounds = splitRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0) return;
    const nextRatio = (event.clientX - bounds.left) / bounds.width;
    setSceneRatio(Math.min(MAX_SCENE_RATIO, Math.max(MIN_SCENE_RATIO, nextRatio)));
  };

  const stopResizing = (event: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    activePointerIdRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const fallbackButtonPositionClass =
    reserveTopLeftCorner && reserveTopLeftWrench
      ? 'top-[106px] left-14 sm:top-2 sm:left-[196px]'
      : reserveTopLeftWrench
        ? 'top-[50px] left-14 sm:top-2 sm:left-[196px]'
        : 'top-3 left-3';

  return (
    <div
      ref={splitRef}
      data-testid="code-workspace-split"
      className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden"
    >
      <div
        data-testid="code-world-viewport"
        aria-label="Visor 3D de LOOPA Code"
        className="relative h-full min-h-0 min-w-[240px] overflow-hidden transition-all duration-200"
        style={{
          display: sceneVisible ? 'block' : 'none',
          flex: `0 0 ${sceneRatio * 100}%`,
        }}
      >
        {children}
        {sceneVisible && (
          <button
            type="button"
            data-testid="code-toggle-3d-viewport"
            aria-label="Ocultar visor 3D"
            title="Ocultar visor 3D y expandir el editor de código"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setSceneVisible(false);
            }}
            className="absolute top-3 right-3 z-30 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#60a5fa]/70 bg-[#181b22]/90 text-[#cbd5e1] shadow-lg backdrop-blur-sm hover:border-[#60a5fa] hover:bg-[#252a34] hover:text-white touch-manipulation"
          >
            <EyeOff className="h-5 w-5 text-[#60a5fa]" />
          </button>
        )}
      </div>

      <div
        role="separator"
        aria-label="Ajustar tamaño entre visor 3D y editor de código"
        aria-orientation="vertical"
        aria-valuemin={MIN_SCENE_RATIO * 100}
        aria-valuemax={MAX_SCENE_RATIO * 100}
        aria-valuenow={Math.round(sceneRatio * 100)}
        tabIndex={0}
        data-testid="code-workspace-divider"
        className="relative z-20 flex w-2 shrink-0 cursor-col-resize touch-none items-center justify-center bg-[#252a33] transition-colors hover:bg-[#60a5fa] focus-visible:bg-[#60a5fa] focus-visible:outline-none"
        style={{ display: sceneVisible ? 'flex' : 'none' }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const direction = event.key === 'ArrowRight' ? 1 : -1;
          setSceneRatio((current) =>
            Math.min(
              MAX_SCENE_RATIO,
              Math.max(MIN_SCENE_RATIO, current + direction * 0.03),
            ),
          );
        }}
        onPointerDown={(event) => {
          event.preventDefault();
          activePointerIdRef.current = event.pointerId;
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerMove={resizeFromPointer}
        onPointerUp={stopResizing}
        onPointerCancel={stopResizing}
      />

      {!sceneVisible && (
        <button
          type="button"
          data-testid="code-toggle-3d-viewport"
          aria-label="Mostrar visor 3D"
          title="Mostrar visor 3D"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setSceneVisible(true)}
          className={`absolute ${fallbackButtonPositionClass} z-50 flex h-10 touch-manipulation items-center gap-2 rounded-lg border-2 border-[#60a5fa]/70 bg-[#181b22]/95 px-3.5 text-[11px] font-semibold text-[#e2e8f0] shadow-lg backdrop-blur-sm hover:border-[#60a5fa] hover:bg-[#252a34] hover:text-white`}
        >
          <Eye className="h-4 w-4 text-[#60a5fa]" />
          <span>Mostrar visor 3D</span>
        </button>
      )}

      <div
        data-testid="code-editor-viewport"
        aria-label="Editor LOOPA Code"
        className="h-full min-h-0 min-w-[280px] flex-1 overflow-hidden"
      >
        {editor}
      </div>
    </div>
  );
};
