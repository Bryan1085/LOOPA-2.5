import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SerializedEditableMesh } from '../core/mesh/EditableMesh';
import { createDefaultTouchSettings } from '../core/project/storage';
import { EmulatedMouseButton } from '../core/project/types';
import { TouchGestureManager } from '../engine/TouchGestureManager';
import { EditOperatorParams, EditOperatorSession } from '../state/useModelerStore';
import { EditOperatorBar } from './EditOperatorBar';
import { MouseEmulationBar } from './MouseEmulationBar';
import { NodeEditorCanvas } from './NodeEditorCanvas';
import { NumericSliderBar } from './NumericSliderBar';

const emptyMesh: SerializedEditableMesh = {
  vertices: [],
  edges: [],
  faces: [],
  nextVertexNum: 1,
  nextEdgeNum: 1,
  nextFaceNum: 1,
};

function createSession(config: EditOperatorParams): EditOperatorSession {
  return {
    objectId: 'object-1',
    baseMesh: emptyMesh,
    baseSelectionMode: 'edge',
    baseSelectedIds: [],
    config,
  };
}

function createPointerEvent(
  type: string,
  values: Record<string, string | number | boolean>,
): Event {
  const event = new Event(type, { bubbles: true });
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(event, key, { value });
  }
  return event;
}

afterEach(() => {
  cleanup();
});

describe('NumericSliderBar', () => {
  it('marks only the first change per drag gesture as isFirstDragStep=true', () => {
    const calls: Array<{ val: number; isFirst: boolean }> = [];
    const Harness = () => {
      const [val, setVal] = useState(0);
      return (
        <NumericSliderBar
          value={val}
          min={-10}
          max={10}
          step={0.5}
          ariaLabel="Posición X"
          onChangeValue={(next, isFirst) => {
            calls.push({ val: next, isFirst });
            setVal(next);
          }}
        />
      );
    };

    render(<Harness />);
    const slider = screen.getByRole('slider', { name: 'Posición X' });

    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '2.5' } });
    fireEvent.change(slider, { target: { value: '4' } });
    fireEvent.pointerUp(slider);

    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '5' } });
    fireEvent.pointerUp(slider);

    expect(calls).toEqual([
      { val: 2.5, isFirst: true },
      { val: 4, isFirst: false },
      { val: 5, isFirst: true },
    ]);
  });

  it('centers an unbounded sliding window around large coordinates when dragging', () => {
    const Harness = () => {
      const [val, setVal] = useState(120);
      return (
        <NumericSliderBar
          value={val}
          windowRadius={8}
          step={0.5}
          ariaLabel="Coordenada libre"
          onChangeValue={(next) => setVal(next)}
        />
      );
    };

    render(<Harness />);
    const slider = screen.getByRole('slider', {
      name: 'Coordenada libre',
    }) as HTMLInputElement;
    expect(Number(slider.min)).toBe(112);
    expect(Number(slider.max)).toBe(128);

    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '126' } });
    fireEvent.pointerUp(slider);

    expect(Number(slider.value)).toBe(126);
    expect(Number(slider.min)).toBe(118);
    expect(Number(slider.max)).toBe(134);
  });
});

describe('EditOperatorBar numeric slider bars', () => {
  it('renders interactive slider bars for Bevel Segmentos and Loop Cut Cortes', () => {
    const BevelHarness = () => {
      const [session, setSession] = useState(() =>
        createSession({
          type: 'bevel',
          params: {
            width: 0.1,
            segments: 2,
            profile: 0.5,
            clampOverlap: true,
          },
        }),
      );
      return (
        <EditOperatorBar
          session={session}
          onUpdateConfig={(config) => setSession({ ...session, config })}
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
    };

    render(<BevelHarness />);
    const segSlider = screen.getByRole('slider', { name: 'Deslizador Segmentos' });
    fireEvent.change(segSlider, { target: { value: '4' } });
    expect(screen.getByRole('spinbutton', { name: 'Segmentos' })).toHaveValue(4);
    cleanup();

    const LoopHarness = () => {
      const [session, setSession] = useState(() =>
        createSession({
          type: 'loop_cut',
          params: { edgeId: 'edge-1', cuts: 2, slide: 0 },
        }),
      );
      return (
        <EditOperatorBar
          session={session}
          onUpdateConfig={(config) => setSession({ ...session, config })}
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
    };

    render(<LoopHarness />);
    const cutSlider = screen.getByRole('slider', { name: 'Deslizador Cortes' });
    fireEvent.change(cutSlider, { target: { value: '7' } });
    expect(screen.getByRole('spinbutton', { name: 'Cortes' })).toHaveValue(7);
  });

  it('renders XYZ slider bars for Merge Cursor position', () => {
    const onUpdateConfig = vi.fn();
    render(
      <EditOperatorBar
        session={createSession({
          type: 'merge',
          params: {
            mode: 'cursor',
            cursorPosition: [1, 2, 3],
          },
        })}
        onUpdateConfig={onUpdateConfig}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );

    const sliderX = screen.getByRole('slider', { name: 'Deslizador Cursor X' });
    fireEvent.change(sliderX, { target: { value: '2.5' } });
    expect(onUpdateConfig).toHaveBeenCalledWith({
      type: 'merge',
      params: {
        mode: 'cursor',
        cursorPosition: [2.5, 2, 3],
      },
    });
  });
});

describe('MouseEmulationBar & TouchGestureManager mouse emulation', () => {
  it('renders small left and right mouse buttons, toggles states, and stops pointer propagation', () => {
    const parentPointerDown = vi.fn();
    const Harness = () => {
      const [active, setActive] = useState<EmulatedMouseButton>(null);
      return (
        <div onPointerDown={parentPointerDown}>
          <MouseEmulationBar
            activeButton={active}
            onToggleButton={(btn) =>
              setActive((prev) => (prev === btn ? null : btn))
            }
          />
        </div>
      );
    };

    render(<Harness />);
    const leftBtn = screen.getByTestId('mouse-emulation-left-btn');
    const rightBtn = screen.getByTestId('mouse-emulation-right-btn');

    expect(leftBtn).toHaveAttribute('aria-pressed', 'false');
    expect(rightBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.pointerDown(leftBtn);
    fireEvent.click(leftBtn);
    expect(leftBtn).toHaveAttribute('aria-pressed', 'true');
    expect(rightBtn).toHaveAttribute('aria-pressed', 'false');
    expect(parentPointerDown).not.toHaveBeenCalled();

    fireEvent.pointerDown(rightBtn);
    fireEvent.click(rightBtn);
    expect(leftBtn).toHaveAttribute('aria-pressed', 'false');
    expect(rightBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(rightBtn);
    expect(rightBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('triggers onEmulatedRightClick on tap when right mouse emulation is active and Shift+touch drag box selects when left mouse emulation is active', () => {
    const element = document.createElement('div');
    const onSingleTap = vi.fn();
    const onEmulatedRightClick = vi.fn();
    const onBoxSelectStart = vi.fn();

    const manager = new TouchGestureManager(element, createDefaultTouchSettings(), {
      isGizmoBusy: () => false,
      getWorkMode: () => 'object',
      onSingleTap,
      onTwoFingerTap: vi.fn(),
      onThreeFingerTap: vi.fn(),
      onLongPress: vi.fn(),
      onEmulatedRightClick,
      onBoxSelectStart,
      onTouchNavigationChange: vi.fn(),
    });

    // Emulated Right Click via touch tap
    manager.setEmulatedMouseButton('right');
    element.dispatchEvent(
      createPointerEvent('pointerdown', {
        pointerId: 10,
        pointerType: 'touch',
        button: 0,
        clientX: 100,
        clientY: 120,
        shiftKey: false,
      }),
    );
    element.dispatchEvent(
      createPointerEvent('pointerup', {
        pointerId: 10,
        pointerType: 'touch',
        button: 0,
        clientX: 101,
        clientY: 121,
        shiftKey: false,
      }),
    );

    expect(onEmulatedRightClick).toHaveBeenCalledTimes(1);
    expect(onSingleTap).not.toHaveBeenCalled();

    // Emulated Left Button + Shift + touch drag => Box Select
    manager.setEmulatedMouseButton('left');
    element.dispatchEvent(
      createPointerEvent('pointerdown', {
        pointerId: 11,
        pointerType: 'touch',
        button: 0,
        clientX: 20,
        clientY: 20,
        shiftKey: true,
      }),
    );
    element.dispatchEvent(
      createPointerEvent('pointermove', {
        pointerId: 11,
        pointerType: 'touch',
        button: 0,
        clientX: 45,
        clientY: 45,
        shiftKey: true,
      }),
    );

    expect(onBoxSelectStart).toHaveBeenCalledTimes(1);

    // Emulated Left Button WITHOUT Shift: touch drag => non-additive Box Select, touch tap => select even when oneFingerTapSelect is false
    element.dispatchEvent(
      createPointerEvent('pointerup', {
        pointerId: 11,
        pointerType: 'touch',
        button: 0,
        clientX: 45,
        clientY: 45,
        shiftKey: false,
      }),
    );
    manager.dispose();

    const strictOnTap = vi.fn();
    const strictOnBoxStart = vi.fn();
    const strictManager = new TouchGestureManager(
      element,
      { ...createDefaultTouchSettings(), oneFingerTapSelect: false },
      {
        isGizmoBusy: () => false,
        getWorkMode: () => 'edit',
        onSingleTap: strictOnTap,
        onTwoFingerTap: vi.fn(),
        onThreeFingerTap: vi.fn(),
        onLongPress: vi.fn(),
        onBoxSelectStart: strictOnBoxStart,
        onTouchNavigationChange: vi.fn(),
      },
    );
    strictManager.setEmulatedMouseButton('left');

    // Tap selects
    element.dispatchEvent(
      createPointerEvent('pointerdown', {
        pointerId: 12,
        pointerType: 'touch',
        button: 0,
        clientX: 60,
        clientY: 60,
      }),
    );
    element.dispatchEvent(
      createPointerEvent('pointerup', {
        pointerId: 12,
        pointerType: 'touch',
        button: 0,
        clientX: 61,
        clientY: 61,
      }),
    );
    expect(strictOnTap).toHaveBeenCalledTimes(1);

    // Drag without Shift box-selects
    element.dispatchEvent(
      createPointerEvent('pointerdown', {
        pointerId: 13,
        pointerType: 'touch',
        button: 0,
        clientX: 20,
        clientY: 20,
      }),
    );
    element.dispatchEvent(
      createPointerEvent('pointermove', {
        pointerId: 13,
        pointerType: 'touch',
        button: 0,
        clientX: 50,
        clientY: 50,
      }),
    );
    expect(strictOnBoxStart).toHaveBeenCalledTimes(1);
    strictManager.dispose();
  });

  it('pans NodeEditorCanvas identically with physical right mouse button and emulated right touch button even over a node card', () => {
    const graph = {
      id: 'graph-1',
      name: 'Nodos',
      targetObjectId: null,
      nodes: [
        {
          id: 'node-cube',
          type: 'cube' as const,
          label: 'Cube',
          position: { x: 40, y: 40 },
          params: {},
        },
      ],
      links: [],
    };
    const onChange = vi.fn();

    const { rerender } = render(
      <NodeEditorCanvas
        graph={graph}
        onChange={onChange}
        onBeginEdit={vi.fn()}
        emulatedMouseButton={null}
      />,
    );

    const viewport = screen.getByTestId('procedural-node-canvas-viewport');
    const nodeCard = viewport.querySelector('[data-node-card]') as HTMLElement;
    expect(nodeCard).not.toBeNull();

    // 1. Physical Right Mouse drag over node card -> pans canvas, never drags node
    const initialPanX = Number(viewport.getAttribute('data-pan-x'));
    fireEvent.pointerDown(nodeCard, {
      pointerId: 21,
      pointerType: 'mouse',
      button: 2,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 21,
      pointerType: 'mouse',
      button: 2,
      clientX: 145,
      clientY: 120,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 21,
      pointerType: 'mouse',
      button: 2,
      clientX: 145,
      clientY: 120,
    });
    expect(Number(viewport.getAttribute('data-pan-x')) - initialPanX).toBe(45);
    expect(onChange).not.toHaveBeenCalled();

    // 2. Emulated Right Touch drag over node card -> pans canvas identically, never drags node
    rerender(
      <NodeEditorCanvas
        graph={graph}
        onChange={onChange}
        onBeginEdit={vi.fn()}
        emulatedMouseButton="right"
      />,
    );
    const panBeforeEmulated = Number(viewport.getAttribute('data-pan-x'));
    fireEvent.pointerDown(nodeCard, {
      pointerId: 22,
      pointerType: 'touch',
      button: 0,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(viewport, {
      pointerId: 22,
      pointerType: 'touch',
      button: 0,
      clientX: 130,
      clientY: 115,
    });
    fireEvent.pointerUp(viewport, {
      pointerId: 22,
      pointerType: 'touch',
      button: 0,
      clientX: 130,
      clientY: 115,
    });
    expect(Number(viewport.getAttribute('data-pan-x'))).toBe(panBeforeEmulated + 30);
    expect(onChange).not.toHaveBeenCalled();
  });
});
