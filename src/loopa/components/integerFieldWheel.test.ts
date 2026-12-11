import { describe, expect, it, vi } from 'vitest';
import { handleIntegerFieldWheel } from './integerFieldWheel';

describe('handleIntegerFieldWheel', () => {
  it('increments an integer field on wheel-up and clamps it to its maximum', () => {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = '3';
    input.value = '2';
    const onInput = vi.fn();
    input.addEventListener('input', onInput);

    const increment = new WheelEvent('wheel', {
      deltaY: -1,
      cancelable: true,
    });
    Object.defineProperty(increment, 'target', { value: input });
    handleIntegerFieldWheel(increment);
    expect(input.value).toBe('3');
    expect(increment.defaultPrevented).toBe(true);
    expect(onInput).toHaveBeenCalledOnce();

    const atMaximum = new WheelEvent('wheel', {
      deltaY: -1,
      cancelable: true,
    });
    Object.defineProperty(atMaximum, 'target', { value: input });
    handleIntegerFieldWheel(atMaximum);
    expect(input.value).toBe('3');
  });

  it('leaves decimal, disabled, and empty fields unchanged', () => {
    const decimal = document.createElement('input');
    decimal.type = 'number';
    decimal.step = '0.1';
    decimal.value = '1.5';
    const decimalWheel = new WheelEvent('wheel', {
      deltaY: -1,
      cancelable: true,
    });
    Object.defineProperty(decimalWheel, 'target', { value: decimal });
    handleIntegerFieldWheel(decimalWheel);
    expect(decimal.value).toBe('1.5');
    expect(decimalWheel.defaultPrevented).toBe(false);

    const disabled = document.createElement('input');
    disabled.type = 'number';
    disabled.disabled = true;
    disabled.value = '2';
    const disabledWheel = new WheelEvent('wheel', {
      deltaY: -1,
      cancelable: true,
    });
    Object.defineProperty(disabledWheel, 'target', { value: disabled });
    handleIntegerFieldWheel(disabledWheel);
    expect(disabled.value).toBe('2');

    const empty = document.createElement('input');
    empty.type = 'number';
    const emptyWheel = new WheelEvent('wheel', {
      deltaY: -1,
      cancelable: true,
    });
    Object.defineProperty(emptyWheel, 'target', { value: empty });
    handleIntegerFieldWheel(emptyWheel);
    expect(empty.value).toBe('');
  });
});
