import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  MousePointerClick,
} from 'lucide-react';
import type {
  TutorialStep,
  TutorialValidationContext,
} from '../../core/academy/types';

interface TutorialSpotlightOverlayProps {
  active: boolean;
  paused: boolean;
  step: TutorialStep | null;
  validationCtx: TutorialValidationContext;
  stepCompleted: boolean;
}

interface ResolvedTarget {
  element: HTMLElement;
  rect: DOMRect;
  label: string;
  preferredPlacement: 'top' | 'bottom' | 'left' | 'right' | 'auto';
  isPrerequisite: boolean;
}

function findVisibleElement(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  try {
    const matches = document.querySelectorAll(selector);
    for (const node of matches) {
      if (!(node instanceof HTMLElement)) continue;
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        continue;
      }
      const rect = node.getBoundingClientRect();
      if (rect.width > 2 && rect.height > 2) {
        return node;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveTarget(
  step: TutorialStep | null,
  validationCtx: TutorialValidationContext,
): ResolvedTarget | null {
  if (!step?.target) return null;

  const primary = findVisibleElement(step.target.selector);
  if (primary) {
    return {
      element: primary,
      rect: primary.getBoundingClientRect(),
      label: step.target.label,
      preferredPlacement: step.target.placement ?? 'auto',
      isPrerequisite: false,
    };
  }

  for (const prereq of step.target.prerequisites ?? []) {
    if (prereq.skipWhen?.(validationCtx)) {
      continue;
    }
    const el = findVisibleElement(prereq.selector);
    if (el) {
      return {
        element: el,
        rect: el.getBoundingClientRect(),
        label: prereq.hint,
        preferredPlacement: 'auto',
        isPrerequisite: true,
      };
    }
  }

  return null;
}

function computeCalloutPosition(
  rect: DOMRect,
  preferred: 'top' | 'bottom' | 'left' | 'right' | 'auto',
  viewportW: number,
  viewportH: number,
): {
  top: number;
  left: number;
  side: 'top' | 'bottom' | 'left' | 'right';
} {
  const cardW = 248;
  const cardH = 56;
  const gap = 14;
  const margin = 12;

  const spaces = {
    right: viewportW - rect.right - gap,
    left: rect.left - gap,
    bottom: viewportH - rect.bottom - gap,
    top: rect.top - gap,
  };

  let side: 'top' | 'bottom' | 'left' | 'right';
  if (preferred !== 'auto') {
    const fitsPreferred =
      (preferred === 'right' && spaces.right >= cardW) ||
      (preferred === 'left' && spaces.left >= cardW) ||
      (preferred === 'bottom' && spaces.bottom >= cardH) ||
      (preferred === 'top' && spaces.top >= cardH);
    if (fitsPreferred) {
      side = preferred;
    } else {
      side = (['right', 'left', 'bottom', 'top'] as const).reduce((best, cur) =>
        spaces[cur] > spaces[best] ? cur : best,
      );
    }
  } else {
    if (spaces.right >= cardW) side = 'right';
    else if (spaces.left >= cardW) side = 'left';
    else if (spaces.bottom >= cardH) side = 'bottom';
    else side = 'top';
  }

  let left = rect.left;
  let top = rect.top;

  if (side === 'right') {
    left = rect.right + gap;
    top = rect.top + rect.height / 2 - cardH / 2;
  } else if (side === 'left') {
    left = rect.left - cardW - gap;
    top = rect.top + rect.height / 2 - cardH / 2;
  } else if (side === 'bottom') {
    left = rect.left + rect.width / 2 - cardW / 2;
    top = rect.bottom + gap;
  } else {
    left = rect.left + rect.width / 2 - cardW / 2;
    top = rect.top - cardH - gap;
  }

  return {
    side,
    left: Math.max(margin, Math.min(viewportW - cardW - margin, left)),
    top: Math.max(margin, Math.min(viewportH - cardH - margin, top)),
  };
}

export const TutorialSpotlightOverlay: React.FC<TutorialSpotlightOverlayProps> = ({
  active,
  paused,
  step,
  validationCtx,
  stepCompleted,
}) => {
  const maskId = useId().replace(/:/g, '_');
  const [resolved, setResolved] = useState<ResolvedTarget | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const lastScrolledRef = useRef<string | null>(null);
  const ctxRef = useRef(validationCtx);
  ctxRef.current = validationCtx;

  useEffect(() => {
    if (!active || paused || !step) {
      setResolved(null);
      return;
    }

    let resizeObserver: ResizeObserver | null = null;
    let observedEl: HTMLElement | null = null;

    const refresh = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
      const next = resolveTarget(step, ctxRef.current);
      setResolved(next);

      if (next?.element && next.element !== observedEl) {
        resizeObserver?.disconnect();
        observedEl = next.element;
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            const updated = resolveTarget(step, ctxRef.current);
            setResolved(updated);
          });
          resizeObserver.observe(next.element);
        }

        const scrollKey = `${step.id}::${next.isPrerequisite ? 'pre' : 'main'}`;
        if (lastScrolledRef.current !== scrollKey) {
          lastScrolledRef.current = scrollKey;
          const r = next.rect;
          if (r.top < 0 || r.bottom > window.innerHeight) {
            next.element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }
        }
      }
    };

    refresh();

    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            refresh();
          })
        : null;

    mutationObserver?.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-expanded', 'disabled'],
    });

    window.addEventListener('resize', refresh);
    window.addEventListener('scroll', refresh, true);
    const interval = window.setInterval(refresh, 200);

    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('resize', refresh);
      window.removeEventListener('scroll', refresh, true);
      window.clearInterval(interval);
    };
  }, [active, paused, step, validationCtx.linerOpen, validationCtx.linerTab, validationCtx.workMode, validationCtx.activeView]);

  if (!active || paused || !step || !resolved) {
    return null;
  }

  const pad = 6;
  const x = Math.max(2, resolved.rect.left - pad);
  const y = Math.max(2, resolved.rect.top - pad);
  const w = Math.max(12, resolved.rect.width + pad * 2);
  const h = Math.max(12, resolved.rect.height + pad * 2);

  const callout = computeCalloutPosition(
    resolved.rect,
    resolved.preferredPlacement,
    viewportSize.w,
    viewportSize.h,
  );

  const accentColor = stepCompleted ? '#34d399' : resolved.isPrerequisite ? '#fbbf24' : '#5ecd6e';

  const DirectionIcon =
    callout.side === 'right'
      ? ArrowLeft
      : callout.side === 'left'
        ? ArrowRight
        : callout.side === 'bottom'
          ? ArrowUp
          : ArrowDown;

  return (
    <div
      data-testid="tutorial-spotlight-overlay"
      className="fixed inset-0 z-[55] pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* Dimming scrim with luminous cutout — never blocks clicks or orbit */}
      <svg
        width={viewportSize.w}
        height={viewportSize.h}
        className="fixed inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <mask id={maskId}>
            <rect x={0} y={0} width={viewportSize.w} height={viewportSize.h} fill="white" />
            <rect x={x} y={y} width={w} height={h} rx={10} ry={10} fill="black" />
          </mask>
        </defs>
        <rect
          x={0}
          y={0}
          width={viewportSize.w}
          height={viewportSize.h}
          fill="rgba(7, 9, 13, 0.42)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Luminous contour box around real UI control */}
      <div
        data-testid="tutorial-spotlight-ring"
        className="fixed pointer-events-none rounded-[10px] transition-[top,left,width,height] duration-150"
        style={{
          left: x,
          top: y,
          width: w,
          height: h,
          border: `2px solid ${accentColor}`,
          boxShadow: `0 0 0 1px rgba(255,255,255,0.22), 0 0 22px ${
            stepCompleted
              ? 'rgba(52, 211, 153, 0.52)'
              : resolved.isPrerequisite
                ? 'rgba(251, 191, 36, 0.48)'
                : 'rgba(94, 205, 110, 0.48)'
          }`,
        }}
      />

      {/* Floating directional callout label */}
      <div
        data-testid="tutorial-spotlight-callout"
        className="fixed pointer-events-none w-[248px] rounded-lg border bg-[#12161e]/95 px-3 py-2 shadow-2xl transition-[top,left] duration-150"
        style={{
          left: callout.left,
          top: callout.top,
          borderColor: accentColor,
        }}
      >
        <div className="flex items-start gap-2">
          <div
            className="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0"
            style={{
              backgroundColor: stepCompleted
                ? 'rgba(52,211,153,0.16)'
                : resolved.isPrerequisite
                  ? 'rgba(251,191,36,0.16)'
                  : 'rgba(94,205,110,0.16)',
              color: accentColor,
            }}
          >
            {stepCompleted ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : resolved.isPrerequisite ? (
              <DirectionIcon className="w-3.5 h-3.5" />
            ) : (
              <MousePointerClick className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div
              className="text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: accentColor }}
            >
              {stepCompleted
                ? 'Acción completada'
                : resolved.isPrerequisite
                  ? 'Paso previo requerido'
                  : 'Toca aquí'}
            </div>
            <div className="text-[11px] font-medium text-[#f3f4f6] leading-snug">
              {stepCompleted ? 'Pulsa Siguiente para avanzar' : resolved.label}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
