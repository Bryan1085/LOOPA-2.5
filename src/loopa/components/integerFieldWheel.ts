export function handleIntegerFieldWheel(event: WheelEvent): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.type !== 'number') return;

  const input = target;
  const step = input.step === '' ? 1 : Number(input.step);
  const value = input.valueAsNumber;
  if (
    input.disabled ||
    input.readOnly ||
    !Number.isInteger(step) ||
    step <= 0 ||
    !Number.isFinite(value) ||
    event.deltaY === 0
  ) {
    return;
  }

  event.preventDefault();
  const direction = event.deltaY < 0 ? 1 : -1;
  const min = input.min === '' ? -Infinity : Number(input.min);
  const max = input.max === '' ? Infinity : Number(input.max);
  const next = Math.max(min, Math.min(max, value + direction * step));
  if (next === value) return;

  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  if (!setValue) return;
  setValue.call(input, String(next));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
