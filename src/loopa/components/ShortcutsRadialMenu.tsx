import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Brush, Keyboard, X } from 'lucide-react';
import {
  FloatingMenuCorner,
  FloatingMenuSize,
  SculptBrushType,
  WorkMode,
} from '../core/project/types';
import { SCULPT_BRUSH_DEFS } from '../core/mesh/sculptBrushes';
import type { WorkspaceId } from './TopBar';
import { SculptBrushThumbnail } from './SculptBrushThumbnail';

export type PhysicalShortcutKey =
  | 'e'
  | 's'
  | 'r'
  | 'g'
  | 'j'
  | 'i'
  | 'm'
  | 'l'
  | 'p'
  | 'a'
  | 'h'
  | 'd';

interface ShortcutSlotDef {
  key: PhysicalShortcutKey;
  action: 'extrude' | 'scale' | 'rotate' | 'move' | 'connect' | 'inset' | 'merge' | 'linked' | 'separate' | 'select_all' | 'hide_toggle' | 'duplicate';
  badge: string;
  label: string;
  editOnly?: boolean;
}

const SHORTCUT_SLOTS: ShortcutSlotDef[] = [
  { key: 'e', action: 'extrude', badge: 'E', label: 'Extruir', editOnly: true },
  { key: 's', action: 'scale', badge: 'S', label: 'Escalar' },
  { key: 'r', action: 'rotate', badge: 'R', label: 'Rotar' },
  { key: 'g', action: 'move', badge: 'G', label: 'Mover' },
  { key: 'j', action: 'connect', badge: 'J', label: 'Conectar', editOnly: true },
  { key: 'i', action: 'inset', badge: 'I', label: 'Inset', editOnly: true },
  { key: 'm', action: 'merge', badge: 'M', label: 'Unir', editOnly: true },
  { key: 'l', action: 'linked', badge: 'L', label: 'Linked', editOnly: true },
  { key: 'p', action: 'separate', badge: 'P', label: 'Separar', editOnly: true },
  { key: 'a', action: 'select_all', badge: 'A', label: 'Seleccionar todo', editOnly: false },
  { key: 'h', action: 'hide_toggle', badge: 'H', label: 'Ocultar / Mostrar', editOnly: false },
  { key: 'd', action: 'duplicate', badge: 'D', label: 'Duplicar', editOnly: false },
];

const SIZE_PX: Record<FloatingMenuSize, number> = {
  small: 48,
  medium: 56,
  large: 64,
};

const RING_RADIUS: Record<FloatingMenuSize, number> = {
  small: 112,
  medium: 128,
  large: 142,
};

const CUSTOM_POS_STORAGE_KEY = 'loopa_shortcuts_radial_pos_v1';

function loadSavedPos(): { xPct: number; yPct: number } | null {
  try {
    const raw = window.localStorage.getItem(CUSTOM_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'xPct' in parsed &&
      'yPct' in parsed &&
      typeof parsed.xPct === 'number' &&
      typeof parsed.yPct === 'number' &&
      Number.isFinite(parsed.xPct) &&
      Number.isFinite(parsed.yPct)
    ) {
      return { xPct: parsed.xPct, yPct: parsed.yPct };
    }
  } catch {
    // Ignore storage read failure
  }
  return null;
}

function saveCustomPos(pos: { xPct: number; yPct: number } | null) {
  try {
    if (!pos) {
      window.localStorage.removeItem(CUSTOM_POS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CUSTOM_POS_STORAGE_KEY, JSON.stringify(pos));
    }
  } catch {
    // Ignore storage write failure
  }
}

export interface ShortcutsRadialMenuProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeWorkspace: WorkspaceId;
  workMode: WorkMode;
  hasSelectedObject: boolean;
  hasSelectedComponents: boolean;
  corner: FloatingMenuCorner;
  size: FloatingMenuSize;
  controlledIsOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onTriggerShortcut: (key: PhysicalShortcutKey) => void;
  visibleModifierKeys?: Array<'shift' | 'ctrl' | 'alt'>;
  effectiveModifiers?: { shift: boolean; ctrl: boolean; alt: boolean };
  screenModifiers?: { shift: boolean; ctrl: boolean; alt: boolean };
  isHoldMode?: boolean;
  onSetModifier?: (key: 'shift' | 'ctrl' | 'alt', active: boolean) => void;
  onToggleModifier?: (key: 'shift' | 'ctrl' | 'alt') => void;
  onReleaseAllModifiers?: () => void;
  shortcutBindings?: Record<'extrude' | 'scale' | 'rotate' | 'move' | 'connect' | 'inset' | 'merge' | 'linked' | 'separate' | 'select_all' | 'hide_toggle' | 'duplicate', string>;
  sculptBrush?: SculptBrushType;
  onSelectSculptBrush?: (brush: SculptBrushType) => void;
}

export const ShortcutsRadialMenu: React.FC<ShortcutsRadialMenuProps> = ({
  containerRef,
  activeWorkspace,
  workMode,
  hasSelectedObject,
  hasSelectedComponents,
  corner,
  size,
  controlledIsOpen,
  onOpenChange,
  onTriggerShortcut,
  visibleModifierKeys = [],
  effectiveModifiers,
  screenModifiers,
  isHoldMode = false,
  onSetModifier,
  onToggleModifier,
  onReleaseAllModifiers,
  shortcutBindings,
  sculptBrush,
  onSelectSculptBrush,
}) => {
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 600 });
  const [customPos, setCustomPos] = useState<{ xPct: number; yPct: number } | null>(
    () => (typeof window !== 'undefined' ? loadSavedPos() : null),
  );
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const btnSize = SIZE_PX[size];

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({
        width: Math.max(240, el.clientWidth),
        height: Math.max(240, el.clientHeight),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  const buttonPos = useMemo(() => {
    const padX = 16;
    const padTop = 58;
    const padBottom = 16;
    const maxX = Math.max(padX, viewportSize.width - btnSize - padX);
    const maxY = Math.max(padTop, viewportSize.height - btnSize - padBottom);
    const stackStep = btnSize + 12;

    if (dragPos) {
      return {
        x: Math.max(8, Math.min(viewportSize.width - btnSize - 8, dragPos.x)),
        y: Math.max(8, Math.min(viewportSize.height - btnSize - 8, dragPos.y)),
      };
    }

    if (customPos) {
      return {
        x: Math.max(
          8,
          Math.min(
            viewportSize.width - btnSize - 8,
            customPos.xPct * viewportSize.width - btnSize / 2,
          ),
        ),
        y: Math.max(
          8,
          Math.min(
            viewportSize.height - btnSize - 8,
            customPos.yPct * viewportSize.height - btnSize / 2,
          ),
        ),
      };
    }

    const stackOffset = 2 * stackStep;
    switch (corner) {
      case 'top-left':
        return { x: padX, y: Math.min(maxY, padTop + stackOffset) };
      case 'top-right':
        return { x: maxX, y: Math.min(maxY, padTop + stackOffset) };
      case 'bottom-left':
        return { x: padX, y: Math.max(padTop, maxY - stackOffset) };
      case 'bottom-right':
      default:
        return { x: maxX, y: Math.max(padTop, maxY - stackOffset) };
    }
  }, [btnSize, corner, customPos, dragPos, viewportSize]);

  const effectiveRadius = useMemo(() => {
    const maxAllowed = Math.min(viewportSize.width, viewportSize.height) / 2 - 54;
    return Math.max(92, Math.min(RING_RADIUS[size] + 10, maxAllowed));
  }, [size, viewportSize]);

  const wheelCenter = useMemo(() => {
    const rawCx = buttonPos.x + btnSize / 2;
    const rawCy = buttonPos.y + btnSize / 2;
    const safeMargin = effectiveRadius + 46;
    return {
      x: Math.max(safeMargin, Math.min(viewportSize.width - safeMargin, rawCx)),
      y: Math.max(
        safeMargin + 16,
        Math.min(viewportSize.height - safeMargin - 20, rawCy),
      ),
    };
  }, [btnSize, buttonPos, effectiveRadius, viewportSize]);

  if (activeWorkspace === 'code') {
    return null;
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: buttonPos.x,
      origY: buttonPos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
    }
    if (drag.moved) {
      setDragPos({ x: drag.origX + dx, y: drag.origY + dy });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    if (drag.moved) {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const finalX = Math.max(
        8,
        Math.min(viewportSize.width - btnSize - 8, drag.origX + dx),
      );
      const finalY = Math.max(
        8,
        Math.min(viewportSize.height - btnSize - 8, drag.origY + dy),
      );
      const nextPos = {
        xPct: (finalX + btnSize / 2) / viewportSize.width,
        yPct: (finalY + btnSize / 2) / viewportSize.height,
      };
      setDragPos(null);
      setCustomPos(nextPos);
      saveCustomPos(nextPos);
    } else {
      onOpenChange(!controlledIsOpen);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragPos(null);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const isSlotDisabled = (slot: ShortcutSlotDef): boolean => {
    if (slot.editOnly) {
      return workMode !== 'edit' || !hasSelectedComponents;
    }
    return workMode === 'edit' ? !hasSelectedComponents : !hasSelectedObject;
  };

  return (
    <>
      {controlledIsOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/30 pointer-events-auto transition-opacity duration-150"
          onPointerDown={(e) => {
            e.stopPropagation();
            onOpenChange(false);
          }}
        />
      )}

      {!controlledIsOpen && (
        <button
          type="button"
          data-testid="floating-radial-shortcuts-btn"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          style={{
            width: btnSize,
            height: btnSize,
            left: buttonPos.x,
            top: buttonPos.y,
            touchAction: 'none',
          }}
          className="absolute z-30 pointer-events-auto rounded-full bg-[#181a1f] hover:bg-[#22252d] border-2 border-cyan-400/55 shadow-xl flex flex-col items-center justify-center text-cyan-300 transition-colors select-none cursor-grab active:cursor-grabbing"
          title="Abrir menú radial de teclas (E, S, R, G, J, I, M, L, P) (arrastrar para reubicar)"
          aria-label="Abrir menú radial de teclas físicas"
        >
          {workMode === 'sculpt' ? (
            <>
              <Brush className="w-5 h-5" />
              <span className="text-[8px] font-bold tracking-wider leading-none text-cyan-200">
                PINCEL
              </span>
            </>
          ) : (
            <>
              <Keyboard className="w-5 h-5" />
              <span className="text-[8px] font-bold tracking-wider leading-none mt-0.5 text-cyan-200">
                TECLAS
              </span>
            </>
          )}
        </button>
      )}

      {controlledIsOpen && (
        <div
          data-testid="floating-radial-shortcuts-wheel"
          style={{
            left: wheelCenter.x,
            top: wheelCenter.y,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        >
          <div className="relative pointer-events-auto transition-transform duration-150 ease-out scale-100">
            <div
              style={{
                width: effectiveRadius * 2,
                height: effectiveRadius * 2,
              }}
              className="rounded-full border border-cyan-400/35 bg-[#12161f]/75 -translate-x-1/2 -translate-y-1/2 absolute left-0 top-0 pointer-events-none backdrop-blur-sm"
            />

            {workMode === 'sculpt' &&
              SCULPT_BRUSH_DEFS.map((brush, idx) => {
                const angle =
                  -Math.PI / 2 + (idx / SCULPT_BRUSH_DEFS.length) * Math.PI * 2;
                const ix = Math.cos(angle) * effectiveRadius;
                const iy = Math.sin(angle) * effectiveRadius;
                const active = sculptBrush === brush.id;
                return (
                  <button
                    key={brush.id}
                    type="button"
                    data-testid={`floating-radial-sculpt-brush-${brush.id}`}
                    onClick={() => {
                      onSelectSculptBrush?.(brush.id);
                      onOpenChange(false);
                    }}
                    style={{ left: ix, top: iy }}
                    title={brush.description}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-[66px] h-[58px] rounded-xl border shadow-lg flex flex-col items-center justify-center gap-1 px-1 transition-transform duration-150 active:scale-95 touch-manipulation ${
                      active
                        ? 'border-cyan-300 bg-cyan-950/90 text-white ring-2 ring-cyan-300/60'
                        : 'bg-[#1a202c] hover:bg-[#252e3f] border-cyan-400/45 text-[#f3f4f6]'
                    }`}
                  >
                    <SculptBrushThumbnail
                      brush={brush.id}
                      active={active}
                      compact
                    />
                    <span className="text-[10px] font-semibold leading-none tracking-tight truncate max-w-[60px]">
                      {brush.shortLabel}
                    </span>
                  </button>
                );
              })}

            {workMode !== 'sculpt' && SHORTCUT_SLOTS.map((slot, idx) => {
              const configuredKey = shortcutBindings?.[slot.action] || slot.badge;
              const displayKey = configuredKey.length === 1 ? configuredKey.toUpperCase() : configuredKey;
              const angle =
                -Math.PI / 2 + (idx / SHORTCUT_SLOTS.length) * Math.PI * 2;
              const ix = Math.cos(angle) * effectiveRadius;
              const iy = Math.sin(angle) * effectiveRadius;
              const disabled = isSlotDisabled(slot);

              return (
                <button
                  key={slot.key}
                  type="button"
                  data-testid={`floating-radial-shortcut-${slot.key}`}
                  disabled={disabled}
                  onClick={() => {
                    onTriggerShortcut(slot.key);
                    onOpenChange(false);
                  }}
                  style={{ left: ix, top: iy }}
                  title={`Tecla ${displayKey}: ${slot.label}`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-[66px] h-[58px] rounded-xl border shadow-lg flex flex-col items-center justify-center gap-1 px-1 transition-transform duration-150 active:scale-95 touch-manipulation ${
                    disabled
                      ? 'bg-[#1a1c22] border-[#2c303a] text-[#6b7280] opacity-45 cursor-not-allowed'
                      : 'bg-[#1a202c] hover:bg-[#252e3f] border-cyan-400/45 text-[#f3f4f6]'
                  }`}
                >
                  <span className="w-6 h-6 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-mono text-xs font-extrabold flex items-center justify-center">
                    {displayKey}
                  </span>
                  <span className="text-[10px] font-semibold leading-none tracking-tight truncate max-w-[60px]">
                    {slot.label}
                  </span>
                </button>
              );
            })}

            <div className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1">
              {visibleModifierKeys.length > 0 && (
                <div className="relative mb-1 h-[116px] w-[116px] rounded-full border border-violet-400/35 bg-[#181a20]/95 shadow-xl">
                  {visibleModifierKeys.map((key) => {
                    const active = effectiveModifiers?.[key] ?? false;
                    const latched = screenModifiers?.[key] ?? false;
                    const label = key.toUpperCase();
                    const position =
                      key === 'shift'
                        ? 'left-1/2 top-1 -translate-x-1/2'
                        : key === 'ctrl'
                          ? 'bottom-1 left-1'
                          : 'bottom-1 right-1';
                    return (
                      <button
                        key={key}
                        type="button"
                        data-testid={`shortcuts-radial-modifier-${key}`}
                        aria-pressed={active}
                        aria-label={label}
                        title={`${label} (${isHoldMode ? 'Mantener pulsado' : 'Tocar para activar/desactivar'})`}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          if (isHoldMode) onSetModifier?.(key, true);
                        }}
                        onPointerUp={(event) => {
                          event.stopPropagation();
                          if (isHoldMode) onSetModifier?.(key, false);
                        }}
                        onPointerCancel={(event) => {
                          event.stopPropagation();
                          if (isHoldMode) onSetModifier?.(key, false);
                        }}
                        onClick={() => {
                          if (!isHoldMode) onToggleModifier?.(key);
                        }}
                        className={`absolute ${position} h-8 w-10 rounded-full border text-[9px] font-bold transition-colors ${
                          active
                            ? key === 'shift'
                              ? 'border-[#5ecd6e] bg-[#16261a] text-[#7def8e]'
                              : key === 'ctrl'
                                ? 'border-[#38bdf8] bg-[#112738] text-[#7dd3fc]'
                                : 'border-[#a78bfa] bg-[#221a35] text-[#ddd6fe]'
                            : 'border-[#343947] bg-[#20232b] text-[#cbd5e1]'
                        } ${latched ? 'ring-1 ring-white/35' : ''}`}
                      >
                        {label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-400/75 bg-[#242832] text-[#f3f4f6] shadow-xl flex items-center justify-center transition-colors touch-manipulation"
                    aria-label="Cerrar menú radial de teclas"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
