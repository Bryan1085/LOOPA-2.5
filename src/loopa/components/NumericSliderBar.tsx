import React, { useEffect, useRef, useState } from 'react';

export interface NumericSliderBarProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  windowRadius?: number;
  disabled?: boolean;
  ariaLabel?: string;
  testId?: string;
  accentClassName?: string;
  className?: string;
  onChangeValue: (nextValue: number, isFirstDragStep: boolean) => void;
}

function snapToStep(val: number, step: number): number {
  if (!Number.isFinite(val)) return 0;
  if (!Number.isFinite(step) || step <= 0) return val;
  const inv = 1 / step;
  const rounded = Math.round(val * inv) / inv;
  return Number(rounded.toFixed(6));
}

function computeRangeWindow(
  value: number,
  min?: number,
  max?: number,
  windowRadius = 5,
): { rangeMin: number; rangeMax: number } {
  const safeVal = Number.isFinite(value) ? value : 0;
  const hasMin = typeof min === 'number' && Number.isFinite(min);
  const hasMax = typeof max === 'number' && Number.isFinite(max);

  if (hasMin && hasMax) {
    return { rangeMin: min!, rangeMax: Math.max(min!, max!) };
  }
  if (hasMin) {
    const span = Math.max(windowRadius * 2, Math.abs(safeVal - min!) + windowRadius);
    const rangeMin = min!;
    const rangeMax = Math.max(rangeMin + windowRadius, snapToStep(min! + span, 0.01));
    return { rangeMin, rangeMax };
  }
  if (hasMax) {
    const span = Math.max(windowRadius * 2, Math.abs(max! - safeVal) + windowRadius);
    const rangeMax = max!;
    const rangeMin = Math.min(rangeMax - windowRadius, snapToStep(max! - span, 0.01));
    return { rangeMin, rangeMax };
  }

  return {
    rangeMin: snapToStep(safeVal - windowRadius, 0.01),
    rangeMax: snapToStep(safeVal + windowRadius, 0.01),
  };
}

export const NumericSliderBar: React.FC<NumericSliderBarProps> = ({
  value,
  min,
  max,
  step = 0.05,
  windowRadius = 5,
  disabled = false,
  ariaLabel,
  testId,
  accentClassName = 'accent-[#5ecd6e]',
  className = '',
  onChangeValue,
}) => {
  const safeValue = Number.isFinite(value) ? value : (min ?? 0);
  const draggingRef = useRef(false);
  const firstStepPendingRef = useRef(false);
  const [lockedWindow, setLockedWindow] = useState<{
    rangeMin: number;
    rangeMax: number;
  } | null>(null);

  useEffect(() => {
    const handleGlobalRelease = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      firstStepPendingRef.current = false;
      setLockedWindow(null);
    };
    window.addEventListener('pointerup', handleGlobalRelease);
    window.addEventListener('pointercancel', handleGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', handleGlobalRelease);
      window.removeEventListener('pointercancel', handleGlobalRelease);
    };
  }, []);

  const activeWindow =
    lockedWindow ?? computeRangeWindow(safeValue, min, max, windowRadius);
  const clampedValue = Math.max(
    activeWindow.rangeMin,
    Math.min(activeWindow.rangeMax, safeValue),
  );

  return (
    <input
      type="range"
      data-testid={testId}
      aria-label={ariaLabel}
      disabled={disabled}
      min={activeWindow.rangeMin}
      max={activeWindow.rangeMax}
      step={step}
      value={clampedValue}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (disabled) return;
        draggingRef.current = true;
        firstStepPendingRef.current = true;
        setLockedWindow(computeRangeWindow(safeValue, min, max, windowRadius));
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        draggingRef.current = false;
        firstStepPendingRef.current = false;
        setLockedWindow(null);
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
        firstStepPendingRef.current = false;
        setLockedWindow(null);
      }}
      onBlur={() => {
        draggingRef.current = false;
        firstStepPendingRef.current = false;
        setLockedWindow(null);
      }}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        if (!Number.isFinite(parsed)) return;
        let next = parsed;
        if (typeof min === 'number') next = Math.max(min, next);
        if (typeof max === 'number') next = Math.min(max, next);
        const isFirst = firstStepPendingRef.current || !draggingRef.current;
        firstStepPendingRef.current = false;
        onChangeValue(next, isFirst);
      }}
      className={`w-full h-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${accentClassName} ${className}`}
    />
  );
};
