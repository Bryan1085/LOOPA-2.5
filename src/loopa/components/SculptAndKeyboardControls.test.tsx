import React, { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  sendCommand: vi.fn(),
  onSnapshot: null as ((snap: unknown) => void) | null,
  onStatus: null as ((status: string) => void) | null,
}));

vi.mock('../companion/bridgeClient', () => ({
  CompanionBridgeClient: class {
    constructor(handlers: {
      onSnapshot?: (snap: unknown) => void;
      onStatusChange?: (status: string) => void;
    }) {
      mocks.onSnapshot = handlers.onSnapshot ?? null;
      mocks.onStatus = handlers.onStatusChange ?? null;
    }

    connect(...args: unknown[]) {
      mocks.connect(...args);
    }

    disconnect() {}

    sendCommand(action: unknown) {
      mocks.sendCommand(action);
      return 'cmd-test';
    }

    requestResync() {}
  },
  loadSavedCompanionCredentials: () => null,
  resolvePairingInput: vi.fn(),
}));

vi.mock('../companion/CompanionViewport', () => ({
  CompanionViewport: () => <div data-testid="mock-companion-viewport" />,
}));

import { SculptQuickSlidersBar } from './SculptQuickSlidersBar';
import { CompanionShortcutKeyboard } from '../companion/CompanionShortcutKeyboard';
import CompanionApp from '../companion/CompanionApp';
import { dispatchRemoteKeyboardEvent } from '../companion/keyboardDispatch';
import type { CompanionProjectSnapshot } from '../companion/protocol';

const EXPECTED_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const EXPECTED_DIGITS = '0123456789'.split('');
const EXPECTED_SYMBOLS = [
  '!',
  '@',
  '#',
  '$',
  '%',
  '^',
  '&',
  '*',
  '(',
  ')',
  '~',
  '`',
  '_',
  '+',
  '=',
  '{',
  '}',
  '[',
  ']',
  '|',
  '\\',
  ':',
  ';',
  '"',
  "'",
  '<',
  '>',
  '?',
  '/',
  ',',
  '.',
  '-',
];

describe('SculptQuickSlidersBar & Companion Full Keyboard', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    mocks.connect.mockClear();
    mocks.sendCommand.mockClear();
    mocks.onSnapshot = null;
    mocks.onStatus = null;
  });

  it('adjusts brush radius and strength vertically in Procreate-style SculptQuickSlidersBar', () => {
    const onChangeRadius = vi.fn();
    const onChangeStrength = vi.fn();

    render(
      <SculptQuickSlidersBar
        radius={0.45}
        strength={0.5}
        onChangeRadius={onChangeRadius}
        onChangeStrength={onChangeStrength}
        testIdPrefix="main-sculpt-procreate"
      />,
    );

    const sizeSlider = screen.getByTestId('main-sculpt-procreate-size-slider');
    const strengthSlider = screen.getByTestId('main-sculpt-procreate-strength-slider');

    vi.spyOn(sizeSlider, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 32,
      top: 100,
      bottom: 228,
      width: 32,
      height: 128,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    } as DOMRect);

    // Drag near top -> higher radius
    fireEvent.pointerDown(sizeSlider, { clientY: 116, pointerId: 1 });
    expect(onChangeRadius).toHaveBeenCalled();
    expect(onChangeRadius.mock.calls.at(-1)?.[0]).toBeGreaterThan(2);

    // Keyboard step on strength
    fireEvent.keyDown(strengthSlider, { key: 'ArrowUp' });
    expect(onChangeStrength).toHaveBeenCalledWith(0.52);
  });

  it('renders a full normal hideable keyboard with all letters, numbers, symbols, navigation keys, and Shift/Ctrl/Alt modifiers', () => {
    const onHide = vi.fn();
    const onTriggerShortcut = vi.fn();

    render(
      <CompanionShortcutKeyboard
        visible
        onHide={onHide}
        onTriggerShortcut={onTriggerShortcut}
      />,
    );

    const group = screen.getByRole('group', { name: 'Teclas del teclado' });
    const alphaLabels = new Set(
      within(group)
        .getAllByRole('button')
        .map((btn) => btn.textContent?.trim() ?? ''),
    );

    for (const ch of EXPECTED_LETTERS) {
      expect(alphaLabels.has(ch)).toBe(true);
    }
    for (const digit of EXPECTED_DIGITS) {
      expect(alphaLabels.has(digit)).toBe(true);
    }
    expect(alphaLabels.has('ESC')).toBe(true);
    expect(alphaLabels.has('TAB')).toBe(true);
    expect(alphaLabels.has('DEL')).toBe(true);
    expect(alphaLabels.has('ENT')).toBe(true);
    expect(alphaLabels.has('CTRL')).toBe(true);
    expect(alphaLabels.has('SHIFT')).toBe(true);
    expect(alphaLabels.has('ALT')).toBe(true);
    expect(alphaLabels.has('Espacio')).toBe(true);
    expect(alphaLabels.has('←')).toBe(true);
    expect(alphaLabels.has('↑')).toBe(true);
    expect(alphaLabels.has('↓')).toBe(true);
    expect(alphaLabels.has('→')).toBe(true);

    // Latch CTRL and tap R -> sends { key: 'r', modifiers: { ctrl: true, shift: false, alt: false } }
    fireEvent.click(screen.getByTestId('companion-key-ctrl'));
    expect(screen.getByTestId('companion-key-ctrl')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByTestId('companion-key-r'));
    expect(onTriggerShortcut).toHaveBeenCalledWith('r', {
      ctrl: true,
      shift: false,
      alt: false,
    });

    // Latch SHIFT and tap A -> emits uppercase 'A' matching physical Shift+A DOM KeyboardEvent
    fireEvent.click(screen.getByTestId('companion-key-ctrl')); // off
    fireEvent.click(screen.getByTestId('companion-key-shift')); // on
    fireEvent.click(screen.getByTestId('companion-key-a'));
    expect(onTriggerShortcut).toHaveBeenLastCalledWith('A', {
      ctrl: false,
      shift: true,
      alt: false,
    });

    // Switch to Symbols layer and verify all standard symbols are accessible
    fireEvent.click(screen.getByTestId('companion-key-symbols'));
    const symbolLabels = new Set(
      within(group)
        .getAllByRole('button')
        .map((btn) => btn.textContent?.trim() ?? ''),
    );
    for (const sym of EXPECTED_SYMBOLS) {
      expect(symbolLabels.has(sym)).toBe(true);
    }
    fireEvent.click(screen.getByTestId('companion-key-plus'));
    expect(onTriggerShortcut).toHaveBeenLastCalledWith('+', {
      ctrl: false,
      shift: true,
      alt: false,
    });

    // Return to Letters layer
    fireEvent.click(screen.getByTestId('companion-key-alpha'));
    expect(screen.getByTestId('companion-key-q')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('companion-keyboard-hide'));
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('dispatches real KeyboardEvents matching physical keyboard listeners and text editing', () => {
    const receivedKeys: Array<{
      key: string;
      code: string;
      ctrlKey: boolean;
      shiftKey: boolean;
    }> = [];
    const onWindowKeyDown = (e: KeyboardEvent) => {
      receivedKeys.push({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
      });
    };
    window.addEventListener('keydown', onWindowKeyDown);

    try {
      dispatchRemoteKeyboardEvent('r', { ctrl: true, shift: false, alt: false });
      dispatchRemoteKeyboardEvent('[', { ctrl: false, shift: false, alt: false });
      dispatchRemoteKeyboardEvent('ArrowUp', { ctrl: false, shift: true, alt: false });

      expect(receivedKeys).toEqual([
        { key: 'r', code: 'KeyR', ctrlKey: true, shiftKey: false },
        { key: '[', code: 'BracketLeft', ctrlKey: false, shiftKey: false },
        { key: 'ArrowUp', code: 'ArrowUp', ctrlKey: false, shiftKey: true },
      ]);

      const InputHarness = () => {
        const [val, setVal] = useState('Cubo');
        return (
          <input
            aria-label="Nombre de prueba"
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
        );
      };
      render(<InputHarness />);
      const input = screen.getByLabelText('Nombre de prueba') as HTMLInputElement;
      input.focus();

      dispatchRemoteKeyboardEvent(' ', { ctrl: false, shift: false, alt: false });
      dispatchRemoteKeyboardEvent('2', { ctrl: false, shift: false, alt: false });
      dispatchRemoteKeyboardEvent('+', { ctrl: false, shift: false, alt: false });
      expect(input.value).toBe('Cubo 2+');

      dispatchRemoteKeyboardEvent('Backspace', { ctrl: false, shift: false, alt: false });
      expect(input.value).toBe('Cubo 2');
    } finally {
      window.removeEventListener('keydown', onWindowKeyDown);
    }
  });

  it('shows Sculpt Procreate sliders and hideable full keyboard inside CompanionApp', async () => {
    window.history.replaceState(
      {},
      '',
      '/companion?session=host-session&token=one-time-token&host=LOOPA',
    );

    render(<CompanionApp />);

    const sculptSnapshot: CompanionProjectSnapshot = {
      projectId: 'proj-1',
      projectName: 'Escultura Demo',
      activeSceneId: 'scene-1',
      activeSceneName: 'Escena',
      collections: [],
      objects: [],
      materials: [],
      toolState: {
        activeTool: 'select',
        moveSubMode: 'free',
        axisConstraint: 'free',
        workMode: 'sculpt',
        editSelectionMode: 'vertex',
        vertexSelectionTool: 'single',
        edgeSelectionTool: 'single',
        faceSelectionTool: 'single',
        selectedComponentCount: 0,
        displayMode: 'solid',
        showGrid: true,
        showFaceOrientation: false,
        proportionalSettings: {
          enabled: false,
          connectedOnly: false,
          radius: 1,
          falloff: 'smooth',
        },
        sculptSettings: {
          brush: 'draw',
          radius: 0.65,
          strength: 0.4,
          invert: false,
        },
        activeAppId: 'sculpt',
        selectedObjectId: null,
        selectedObjectIds: [],
      },
      updatedAt: Date.now(),
    };

    act(() => {
      mocks.onStatus?.('connected');
      mocks.onSnapshot?.(sculptSnapshot);
    });

    // Procreate left sculpt bar should be present in Companion sculpt mode
    expect(
      await screen.findByTestId('companion-sculpt-procreate-bar'),
    ).toBeInTheDocument();
    const strengthSlider = screen.getByTestId(
      'companion-sculpt-procreate-strength-slider',
    );
    fireEvent.keyDown(strengthSlider, { key: 'ArrowUp' });
    expect(mocks.sendCommand).toHaveBeenCalledWith({
      type: 'SET_SCULPT_SETTINGS',
      patch: { strength: 0.42 },
    });

    // Full keyboard starts hidden and opens/closes with header toggle
    expect(
      screen.queryByTestId('companion-shortcut-keyboard'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('companion-keyboard-toggle'));
    expect(screen.getByTestId('companion-shortcut-keyboard')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('companion-key-g'));
    expect(mocks.sendCommand).toHaveBeenCalledWith({
      type: 'TRIGGER_SHORTCUT',
      key: 'g',
      modifiers: { ctrl: false, shift: false, alt: false },
    });

    fireEvent.click(screen.getByTestId('companion-keyboard-hide'));
    expect(
      screen.queryByTestId('companion-shortcut-keyboard'),
    ).not.toBeInTheDocument();
  });
});
