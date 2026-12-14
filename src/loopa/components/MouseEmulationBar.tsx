import React from 'react';
import { EmulatedMouseButton } from '../core/project/types';

interface MouseEmulationBarProps {
  activeButton: EmulatedMouseButton;
  onToggleButton: (button: 'left' | 'right') => void;
  boundsClassName?: string;
  hasOperatorSession?: boolean;
  hasModalTransform?: boolean;
}

const MiniMouseIcon: React.FC<{ side: 'left' | 'right'; active: boolean }> = ({
  side,
  active,
}) => {
  const activeColor = side === 'left' ? '#5ecd6e' : '#38bdf8';
  const inactiveFill = 'rgba(148, 163, 184, 0.16)';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 22"
      className="h-4 w-3.5 shrink-0"
      fill="none"
    >
      {/* Mouse body */}
      <rect
        x="2"
        y="1.5"
        width="14"
        height="19"
        rx="7"
        stroke="currentColor"
        strokeWidth="1.4"
        fill="rgba(18, 20, 26, 0.9)"
      />
      {/* Left mouse button */}
      <path
        d="M2.7 8.5V7.5C2.7 4.4 5.1 2.2 8.5 2.2V8.5H2.7Z"
        fill={side === 'left' ? (active ? activeColor : 'rgba(226, 232, 240, 0.45)') : inactiveFill}
      />
      {/* Right mouse button */}
      <path
        d="M9.5 2.2C12.9 2.2 15.3 4.4 15.3 7.5V8.5H9.5V2.2Z"
        fill={side === 'right' ? (active ? activeColor : 'rgba(226, 232, 240, 0.45)') : inactiveFill}
      />
      {/* Center divider */}
      <line
        x1="9"
        y1="2"
        x2="9"
        y2="9.2"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <line
        x1="2.4"
        y1="9.2"
        x2="15.6"
        y2="9.2"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </svg>
  );
};

export const MouseEmulationBar: React.FC<MouseEmulationBarProps> = ({
  activeButton,
  onToggleButton,
  boundsClassName = 'left-0 right-0',
  hasOperatorSession = false,
  hasModalTransform = false,
}) => {
  const bottomStyle = hasOperatorSession
    ? { bottom: 'calc(7rem + env(safe-area-inset-bottom, 0px))' }
    : hasModalTransform
      ? { bottom: 'calc(4rem + env(safe-area-inset-bottom, 0px))' }
      : { bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' };

  return (
    <div
      className={`pointer-events-none absolute top-0 bottom-0 z-30 transition-[left,right] duration-200 ease-out ${boundsClassName}`}
    >
      <div
        data-testid="mouse-emulation-bar"
        role="group"
        aria-label="Emulación de botones del ratón"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        style={bottomStyle}
        className="pointer-events-auto absolute left-3 flex items-center gap-1 rounded-lg border border-[#2f3542] bg-[#161920]/92 p-1 shadow-lg backdrop-blur-sm transition-[bottom] duration-150"
      >
        <button
          type="button"
          data-testid="mouse-emulation-left-btn"
          aria-label="Emular botón izquierdo del ratón"
          aria-pressed={activeButton === 'left'}
          title="Botón izquierdo del ratón (seleccionar / recuadro de selección / confirmar)"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={() => onToggleButton('left')}
          className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold tracking-tight transition-colors touch-manipulation ${
            activeButton === 'left'
              ? 'border-[#5ecd6e] bg-[#1d2e22] text-[#b7f4c2]'
              : 'border-[#2c313d] bg-[#1c2028] text-[#cbd5e1] hover:border-[#3e4656] hover:bg-[#232832]'
          }`}
        >
          <MiniMouseIcon side="left" active={activeButton === 'left'} />
          <span>Izq</span>
        </button>

        <button
          type="button"
          data-testid="mouse-emulation-right-btn"
          aria-label="Emular botón derecho del ratón"
          aria-pressed={activeButton === 'right'}
          title="Botón derecho del ratón (Loop Tools en edición / menú contextual / paneo)"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={() => onToggleButton('right')}
          className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold tracking-tight transition-colors touch-manipulation ${
            activeButton === 'right'
              ? 'border-[#38bdf8] bg-[#172836] text-[#bae6fd]'
              : 'border-[#2c313d] bg-[#1c2028] text-[#cbd5e1] hover:border-[#3e4656] hover:bg-[#232832]'
          }`}
        >
          <MiniMouseIcon side="right" active={activeButton === 'right'} />
          <span>Der</span>
        </button>
      </div>
    </div>
  );
};
