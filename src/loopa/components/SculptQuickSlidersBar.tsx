import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface SculptQuickSlidersBarProps {
  radius: number;
  strength: number;
  onChangeRadius: (radius: number) => void;
  onChangeStrength: (strength: number) => void;
  boundsClassName?: string;
  testIdPrefix?: string;
}

const MIN_RADIUS = 0.05;
const MAX_RADIUS = 3;
const RADIUS_STEP = 0.02;

const MIN_STRENGTH = 0.02;
const MAX_STRENGTH = 1;
const STRENGTH_STEP = 0.02;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function quantize(value: number, step: number, min: number, max: number): number {
  const clamped = clamp(value, min, max);
  const snapped = Math.round(clamped / step) * step;
  return Number(clamp(snapped, min, max).toFixed(4));
}

interface VerticalProcreateSliderProps {
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accentColor: string;
  trackGlowColor: string;
  onChange: (nextValue: number) => void;
  testId: string;
  indicatorVariant: 'size' | 'strength';
}

const VerticalProcreateSlider: React.FC<VerticalProcreateSliderProps> = ({
  label,
  valueText,
  value,
  min,
  max,
  step,
  accentColor,
  trackGlowColor,
  onChange,
  testId,
  indicatorVariant,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clampedValue = clamp(value, min, max);
  const ratio = clamp((clampedValue - min) / (max - min), 0, 1);

  const computeValueFromClientY = useCallback(
    (clientY: number) => {
      const el = trackRef.current;
      if (!el) return clampedValue;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return clampedValue;
      const rawRatio = clamp((rect.bottom - clientY) / rect.height, 0, 1);
      return quantize(min + rawRatio * (max - min), step, min, max);
    },
    [clampedValue, max, min, step],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic test environments without pointer capture support
    }
    const next = computeValueFromClientY(e.clientY);
    onChange(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
    const next = computeValueFromClientY(e.clientY);
    onChange(next);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic pointer errors
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    const coarse = step * 5;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      next = quantize(clampedValue + step, step, min, max);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      next = quantize(clampedValue - step, step, min, max);
    } else if (e.key === 'PageUp') {
      next = quantize(clampedValue + coarse, step, min, max);
    } else if (e.key === 'PageDown') {
      next = quantize(clampedValue - coarse, step, min, max);
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }
    if (next !== null) {
      e.preventDefault();
      e.stopPropagation();
      onChange(next);
    }
  };

  const thumbSize = indicatorVariant === 'size' ? 6 + ratio * 10 : 12;

  return (
    <div className="relative flex flex-col items-center gap-1 select-none">
      {/* Live Procreate-style floating numeric hint next to active thumb */}
      {dragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-12 z-40 whitespace-nowrap rounded-md border border-[#3a4150] bg-[#14171d]/95 px-2 py-1 text-[11px] font-semibold font-mono-tabular text-white shadow-lg"
          style={{ bottom: `calc(${Math.round(ratio * 100)}% - 2px)` }}
        >
          {label} · {valueText}
        </div>
      )}

      <div
        ref={trackRef}
        data-testid={testId}
        role="slider"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(clampedValue.toFixed(2))}
        aria-valuetext={valueText}
        title={`${label}: ${valueText}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        style={{ touchAction: 'none' }}
        className="relative flex h-28 w-8 cursor-ns-resize items-end justify-center rounded-xl border border-[#2f3542] bg-[#111318]/90 p-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#5ecd6e] sm:h-32"
      >
        {/* Inner track fill rising from bottom */}
        <div className="relative h-full w-2.5 overflow-hidden rounded-full bg-[#232732]">
          <div
            className="absolute bottom-0 left-0 right-0 rounded-full transition-[height] duration-75"
            style={{
              height: `${Math.max(6, Math.round(ratio * 100))}%`,
              background: accentColor,
              boxShadow: dragging ? `0 0 10px ${trackGlowColor}` : undefined,
            }}
          />
        </div>

        {/* Procreate-inspired tactile thumb handle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-[#181b22] shadow-md transition-[bottom,transform] duration-75"
          style={{
            bottom: `calc(8px + ${(ratio * 100).toFixed(2)}% * 0.84)`,
            width: `${Math.round(thumbSize + 8)}px`,
            height: `${Math.round(thumbSize + 8)}px`,
            borderColor: dragging ? accentColor : '#f8fafc',
          }}
        >
          {indicatorVariant === 'size' ? (
            <span
              className="block h-full w-full rounded-full"
              style={{
                background: `${accentColor}44`,
              }}
            />
          ) : (
            <span
              className="block h-full w-full rounded-full"
              style={{
                background: accentColor,
                opacity: 0.25 + ratio * 0.75,
              }}
            />
          )}
        </div>
      </div>

      <span className="text-[9px] font-medium leading-none tracking-tight text-[#cbd5e1]">
        {label}
      </span>
      <span
        data-testid={`${testId}-value`}
        className="font-mono-tabular text-[9px] font-semibold leading-none text-[#f8fafc]"
      >
        {valueText}
      </span>
    </div>
  );
};

export const SculptQuickSlidersBar: React.FC<SculptQuickSlidersBarProps> = ({
  radius,
  strength,
  onChangeRadius,
  onChangeStrength,
  boundsClassName = 'left-0 right-0',
  testIdPrefix = 'sculpt-procreate',
}) => {
  const [localRadius, setLocalRadius] = useState(radius);
  const [localStrength, setLocalStrength] = useState(strength);

  useEffect(() => {
    setLocalRadius(radius);
  }, [radius]);

  useEffect(() => {
    setLocalStrength(strength);
  }, [strength]);

  const handleRadiusChange = useCallback(
    (next: number) => {
      setLocalRadius(next);
      onChangeRadius(next);
    },
    [onChangeRadius],
  );

  const handleStrengthChange = useCallback(
    (next: number) => {
      setLocalStrength(next);
      onChangeStrength(next);
    },
    [onChangeStrength],
  );

  return (
    <div
      className={`pointer-events-none absolute top-0 bottom-0 z-30 transition-[left,right] duration-200 ease-out ${boundsClassName}`}
    >
      <div
        data-testid={`${testIdPrefix}-bar`}
        role="group"
        aria-label="Controles rápidos de pincel de escultura"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="pointer-events-auto absolute left-2.5 top-1/2 flex -translate-y-1/2 flex-col items-center gap-3 rounded-2xl border border-[#2f3542] bg-[#161920]/90 px-1.5 py-2.5 shadow-xl backdrop-blur-md"
      >
        <VerticalProcreateSlider
          label="Tamaño"
          valueText={localRadius.toFixed(2)}
          value={localRadius}
          min={MIN_RADIUS}
          max={MAX_RADIUS}
          step={RADIUS_STEP}
          accentColor="#fbbf24"
          trackGlowColor="rgba(251, 191, 36, 0.45)"
          onChange={handleRadiusChange}
          testId={`${testIdPrefix}-size-slider`}
          indicatorVariant="size"
        />

        <div className="h-px w-6 bg-[#2c3240]" aria-hidden="true" />

        <VerticalProcreateSlider
          label="Fuerza"
          valueText={`${Math.round(clamp(localStrength, MIN_STRENGTH, MAX_STRENGTH) * 100)}%`}
          value={localStrength}
          min={MIN_STRENGTH}
          max={MAX_STRENGTH}
          step={STRENGTH_STEP}
          accentColor="#38bdf8"
          trackGlowColor="rgba(56, 189, 248, 0.45)"
          onChange={handleStrengthChange}
          testId={`${testIdPrefix}-strength-slider`}
          indicatorVariant="strength"
        />
      </div>
    </div>
  );
};
