import type { CompanionShortcutModifiers } from './protocol';

const NAMED_KEY_CODES: Record<string, string> = {
  Escape: 'Escape',
  Tab: 'Tab',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ' ': 'Space',
};

const PUNCTUATION_CODES: Record<string, string> = {
  '`': 'Backquote',
  '~': 'Backquote',
  '-': 'Minus',
  _: 'Minus',
  '=': 'Equal',
  '+': 'Equal',
  '[': 'BracketLeft',
  '{': 'BracketLeft',
  ']': 'BracketRight',
  '}': 'BracketRight',
  '\\': 'Backslash',
  '|': 'Backslash',
  ';': 'Semicolon',
  ':': 'Semicolon',
  "'": 'Quote',
  '"': 'Quote',
  ',': 'Comma',
  '<': 'Comma',
  '.': 'Period',
  '>': 'Period',
  '/': 'Slash',
  '?': 'Slash',
  '!': 'Digit1',
  '@': 'Digit2',
  '#': 'Digit3',
  $: 'Digit4',
  '%': 'Digit5',
  '^': 'Digit6',
  '&': 'Digit7',
  '*': 'Digit8',
  '(': 'Digit9',
  ')': 'Digit0',
};

export function resolveKeyboardEventCode(key: string): string {
  if (NAMED_KEY_CODES[key]) return NAMED_KEY_CODES[key];
  if (PUNCTUATION_CODES[key]) return PUNCTUATION_CODES[key];
  if (/^[a-zA-Z]$/.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  return key;
}

const TEXT_SELECTION_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'password',
]);

function setNativeEditableValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function applyNativeTextInputEdit(
  target: HTMLElement,
  key: string,
): void {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
    if (target.disabled || target.readOnly) return;
    const isTextInput =
      target instanceof HTMLTextAreaElement ||
      TEXT_SELECTION_INPUT_TYPES.has(target.type);
    const nonTextSupportedTypes = new Set(['number', 'email']);
    if (!isTextInput && !nonTextSupportedTypes.has(target.type)) return;

    const current = target.value;
    let selStart = current.length;
    let selEnd = current.length;
    if (isTextInput) {
      try {
        selStart = target.selectionStart ?? current.length;
        selEnd = target.selectionEnd ?? current.length;
      } catch {
        selStart = current.length;
        selEnd = current.length;
      }
    }

    let nextValue = current;
    let nextCaret = selEnd;

    if (key.length === 1) {
      nextValue =
        current.slice(0, selStart) + key + current.slice(selEnd);
      nextCaret = selStart + key.length;
    } else if (key === 'Backspace') {
      if (selStart !== selEnd) {
        nextValue = current.slice(0, selStart) + current.slice(selEnd);
        nextCaret = selStart;
      } else if (selStart > 0) {
        nextValue = current.slice(0, selStart - 1) + current.slice(selEnd);
        nextCaret = selStart - 1;
      } else {
        return;
      }
    } else if (key === 'Delete') {
      if (selStart !== selEnd) {
        nextValue = current.slice(0, selStart) + current.slice(selEnd);
        nextCaret = selStart;
      } else if (selEnd < current.length) {
        nextValue = current.slice(0, selStart) + current.slice(selEnd + 1);
        nextCaret = selStart;
      } else {
        return;
      }
    } else {
      return;
    }

    setNativeEditableValue(target, nextValue);
    if (isTextInput) {
      try {
        target.setSelectionRange(nextCaret, nextCaret);
      } catch {
        // Ignore selection errors on unsupported input elements
      }
    }
    return;
  }

  if (target.isContentEditable) {
    if (key.length === 1) {
      target.textContent = `${target.textContent ?? ''}${key}`;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (key === 'Backspace' && target.textContent) {
      target.textContent = target.textContent.slice(0, -1);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}

export function dispatchRemoteKeyboardEvent(
  key: string,
  modifiers: Partial<CompanionShortcutModifiers> = {},
): { ok: boolean; message?: string; error?: string } {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { ok: false, error: 'Entorno de teclado no disponible.' };
  }

  const ctrlKey = Boolean(modifiers.ctrl);
  const shiftKey = Boolean(modifiers.shift);
  const altKey = Boolean(modifiers.alt);
  const code = resolveKeyboardEventCode(key);
  const target =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : document.body;

  const eventInit: KeyboardEventInit = {
    key,
    code,
    ctrlKey,
    shiftKey,
    altKey,
    metaKey: false,
    bubbles: true,
    cancelable: true,
  };

  const keyDownEvent = new KeyboardEvent('keydown', eventInit);
  const notPrevented = target
    ? target.dispatchEvent(keyDownEvent)
    : window.dispatchEvent(keyDownEvent);

  if (notPrevented && target && !ctrlKey && !altKey) {
    applyNativeTextInputEdit(target, key);
  }

  const keyUpEvent = new KeyboardEvent('keyup', eventInit);
  if (target) {
    target.dispatchEvent(keyUpEvent);
  } else {
    window.dispatchEvent(keyUpEvent);
  }

  return { ok: true };
}
