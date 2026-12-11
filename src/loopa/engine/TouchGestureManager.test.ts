import { describe, expect, it, vi } from 'vitest';
import { createDefaultTouchSettings } from '../core/project/storage';
import { TouchGestureManager } from './TouchGestureManager';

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

describe('TouchGestureManager', () => {
  it('starts rectangular selection on Shift+left-drag with a mouse', () => {
    const element = document.createElement('div');
    const onBoxSelectStart = vi.fn();
    const manager = new TouchGestureManager(element, createDefaultTouchSettings(), {
      isGizmoBusy: () => false,
      getWorkMode: () => 'edit',
      onSingleTap: vi.fn(),
      onTwoFingerTap: vi.fn(),
      onThreeFingerTap: vi.fn(),
      onLongPress: vi.fn(),
      onBoxSelectStart,
      onTouchNavigationChange: vi.fn(),
    });

    element.dispatchEvent(
      createPointerEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        clientX: 10,
        clientY: 10,
        shiftKey: true,
      }),
    );
    element.dispatchEvent(
      createPointerEvent('pointermove', {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        clientX: 30,
        clientY: 30,
        shiftKey: true,
      }),
    );

    expect(onBoxSelectStart).toHaveBeenCalledOnce();
    expect(onBoxSelectStart.mock.calls[0][1].shift).toBe(true);
    manager.dispose();
  });
});
