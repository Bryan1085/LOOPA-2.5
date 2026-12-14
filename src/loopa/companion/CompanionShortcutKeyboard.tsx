import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type {
  CompanionShortcutKey,
  CompanionShortcutModifiers,
} from './protocol';

export interface CompanionShortcutKeyboardProps {
  visible: boolean;
  onHide: () => void;
  onTriggerShortcut: (
    key: CompanionShortcutKey,
    modifiers: CompanionShortcutModifiers,
  ) => void;
}

type KeySpec =
  | {
      kind: 'modifier';
      id: keyof CompanionShortcutModifiers;
      label: 'CTRL' | 'SHIFT' | 'ALT';
      testId: string;
      flexGrow?: number;
    }
  | {
      kind: 'layer';
      label: string;
      ariaLabel: string;
      testId: string;
      flexGrow?: number;
    }
  | {
      kind: 'action';
      keyValue: string;
      label: string;
      ariaLabel?: string;
      testId: string;
      isLetter?: boolean;
      flexGrow?: number;
    };

function keyAction(
  keyValue: string,
  testId: string,
  label = keyValue,
  options?: { ariaLabel?: string; isLetter?: boolean; flexGrow?: number },
): KeySpec {
  return {
    kind: 'action',
    keyValue,
    label,
    testId,
    ariaLabel: options?.ariaLabel,
    isLetter: options?.isLetter,
    flexGrow: options?.flexGrow,
  };
}

function letterKey(ch: string): KeySpec {
  const lower = ch.toLowerCase();
  const upper = ch.toUpperCase();
  return keyAction(lower, `companion-key-${lower}`, upper, {
    ariaLabel: upper,
    isLetter: true,
  });
}

const ALPHA_ROWS: KeySpec[][] = [
  [
    keyAction('Escape', 'companion-key-escape', 'ESC', {
      ariaLabel: 'Escape',
      flexGrow: 1.15,
    }),
    keyAction('1', 'companion-key-1'),
    keyAction('2', 'companion-key-2'),
    keyAction('3', 'companion-key-3'),
    keyAction('4', 'companion-key-4'),
    keyAction('5', 'companion-key-5'),
    keyAction('6', 'companion-key-6'),
    keyAction('7', 'companion-key-7'),
    keyAction('8', 'companion-key-8'),
    keyAction('9', 'companion-key-9'),
    keyAction('0', 'companion-key-0'),
    keyAction('Delete', 'companion-key-delete', 'DEL', {
      ariaLabel: 'Delete',
      flexGrow: 1.15,
    }),
  ],
  [
    keyAction('Tab', 'companion-key-tab', 'TAB', {
      ariaLabel: 'Tab',
      flexGrow: 1.2,
    }),
    letterKey('q'),
    letterKey('w'),
    letterKey('e'),
    letterKey('r'),
    letterKey('t'),
    letterKey('y'),
    letterKey('u'),
    letterKey('i'),
    letterKey('o'),
    letterKey('p'),
    keyAction('Backspace', 'companion-key-backspace', '⌫', {
      ariaLabel: 'Backspace',
      flexGrow: 1.2,
    }),
  ],
  [
    {
      kind: 'modifier',
      id: 'ctrl',
      label: 'CTRL',
      testId: 'companion-key-ctrl',
      flexGrow: 1.35,
    },
    letterKey('a'),
    letterKey('s'),
    letterKey('d'),
    letterKey('f'),
    letterKey('g'),
    letterKey('h'),
    letterKey('j'),
    letterKey('k'),
    letterKey('l'),
    keyAction('[', 'companion-key-bracket-left'),
    keyAction(']', 'companion-key-bracket-right'),
  ],
  [
    {
      kind: 'modifier',
      id: 'shift',
      label: 'SHIFT',
      testId: 'companion-key-shift',
      flexGrow: 1.35,
    },
    letterKey('z'),
    letterKey('x'),
    letterKey('c'),
    letterKey('v'),
    letterKey('b'),
    letterKey('n'),
    letterKey('m'),
    keyAction(',', 'companion-key-comma'),
    keyAction('.', 'companion-key-period'),
    keyAction('-', 'companion-key-minus'),
    keyAction('Enter', 'companion-key-enter', 'ENT', {
      ariaLabel: 'Enter',
      flexGrow: 1.35,
    }),
  ],
  [
    {
      kind: 'modifier',
      id: 'alt',
      label: 'ALT',
      testId: 'companion-key-alt',
      flexGrow: 1.2,
    },
    {
      kind: 'layer',
      label: '!@#',
      ariaLabel: 'Símbolos',
      testId: 'companion-key-symbols',
      flexGrow: 1.2,
    },
    keyAction('/', 'companion-key-slash'),
    keyAction(' ', 'companion-key-space', 'Espacio', {
      ariaLabel: 'Espacio',
      flexGrow: 4.4,
    }),
    keyAction('ArrowLeft', 'companion-key-arrow-left', '←', {
      ariaLabel: 'Flecha izquierda',
    }),
    keyAction('ArrowUp', 'companion-key-arrow-up', '↑', {
      ariaLabel: 'Flecha arriba',
    }),
    keyAction('ArrowDown', 'companion-key-arrow-down', '↓', {
      ariaLabel: 'Flecha abajo',
    }),
    keyAction('ArrowRight', 'companion-key-arrow-right', '→', {
      ariaLabel: 'Flecha derecha',
    }),
  ],
];

const SYMBOL_ROWS: KeySpec[][] = [
  [
    keyAction('Escape', 'companion-key-escape', 'ESC', {
      ariaLabel: 'Escape',
      flexGrow: 1.15,
    }),
    keyAction('!', 'companion-key-excl'),
    keyAction('@', 'companion-key-at'),
    keyAction('#', 'companion-key-hash'),
    keyAction('$', 'companion-key-dollar'),
    keyAction('%', 'companion-key-percent'),
    keyAction('^', 'companion-key-caret'),
    keyAction('&', 'companion-key-amp'),
    keyAction('*', 'companion-key-asterisk'),
    keyAction('(', 'companion-key-paren-left'),
    keyAction(')', 'companion-key-paren-right'),
    keyAction('Delete', 'companion-key-delete', 'DEL', {
      ariaLabel: 'Delete',
      flexGrow: 1.15,
    }),
  ],
  [
    keyAction('Tab', 'companion-key-tab', 'TAB', {
      ariaLabel: 'Tab',
      flexGrow: 1.2,
    }),
    keyAction('~', 'companion-key-tilde'),
    keyAction('`', 'companion-key-backquote'),
    keyAction('_', 'companion-key-underscore'),
    keyAction('+', 'companion-key-plus'),
    keyAction('=', 'companion-key-equal'),
    keyAction('{', 'companion-key-brace-left'),
    keyAction('}', 'companion-key-brace-right'),
    keyAction('[', 'companion-key-bracket-left'),
    keyAction(']', 'companion-key-bracket-right'),
    keyAction('|', 'companion-key-pipe'),
    keyAction('Backspace', 'companion-key-backspace', '⌫', {
      ariaLabel: 'Backspace',
      flexGrow: 1.2,
    }),
  ],
  [
    {
      kind: 'modifier',
      id: 'ctrl',
      label: 'CTRL',
      testId: 'companion-key-ctrl',
      flexGrow: 1.35,
    },
    keyAction('\\', 'companion-key-backslash'),
    keyAction(':', 'companion-key-colon'),
    keyAction(';', 'companion-key-semicolon'),
    keyAction('"', 'companion-key-dquote'),
    keyAction("'", 'companion-key-squote'),
    keyAction('<', 'companion-key-lt'),
    keyAction('>', 'companion-key-gt'),
    keyAction('?', 'companion-key-question'),
    keyAction('/', 'companion-key-slash'),
    keyAction(',', 'companion-key-comma'),
    keyAction('.', 'companion-key-period'),
  ],
  [
    {
      kind: 'modifier',
      id: 'shift',
      label: 'SHIFT',
      testId: 'companion-key-shift',
      flexGrow: 1.35,
    },
    keyAction('0', 'companion-key-0'),
    keyAction('1', 'companion-key-1'),
    keyAction('2', 'companion-key-2'),
    keyAction('3', 'companion-key-3'),
    keyAction('4', 'companion-key-4'),
    keyAction('5', 'companion-key-5'),
    keyAction('6', 'companion-key-6'),
    keyAction('7', 'companion-key-7'),
    keyAction('8', 'companion-key-8'),
    keyAction('9', 'companion-key-9'),
    keyAction('Enter', 'companion-key-enter', 'ENT', {
      ariaLabel: 'Enter',
      flexGrow: 1.35,
    }),
  ],
  [
    {
      kind: 'modifier',
      id: 'alt',
      label: 'ALT',
      testId: 'companion-key-alt',
      flexGrow: 1.2,
    },
    {
      kind: 'layer',
      label: 'ABC',
      ariaLabel: 'Letras',
      testId: 'companion-key-alpha',
      flexGrow: 1.2,
    },
    keyAction('-', 'companion-key-minus'),
    keyAction(' ', 'companion-key-space', 'Espacio', {
      ariaLabel: 'Espacio',
      flexGrow: 4.4,
    }),
    keyAction('ArrowLeft', 'companion-key-arrow-left', '←', {
      ariaLabel: 'Flecha izquierda',
    }),
    keyAction('ArrowUp', 'companion-key-arrow-up', '↑', {
      ariaLabel: 'Flecha arriba',
    }),
    keyAction('ArrowDown', 'companion-key-arrow-down', '↓', {
      ariaLabel: 'Flecha abajo',
    }),
    keyAction('ArrowRight', 'companion-key-arrow-right', '→', {
      ariaLabel: 'Flecha derecha',
    }),
  ],
];

export const CompanionShortcutKeyboard: React.FC<
  CompanionShortcutKeyboardProps
> = ({ visible, onHide, onTriggerShortcut }) => {
  const [modifiers, setModifiers] = useState<CompanionShortcutModifiers>({
    ctrl: false,
    shift: false,
    alt: false,
  });
  const [layer, setLayer] = useState<'alpha' | 'symbols'>('alpha');

  if (!visible) return null;

  const activeModifierLabels = (
    [
      modifiers.ctrl ? 'CTRL' : null,
      modifiers.shift ? 'SHIFT' : null,
      modifiers.alt ? 'ALT' : null,
    ] as const
  ).filter((item): item is 'CTRL' | 'SHIFT' | 'ALT' => item !== null);

  const toggleModifier = (id: keyof CompanionShortcutModifiers) => {
    setModifiers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleActionKey = (spec: Extract<KeySpec, { kind: 'action' }>) => {
    const emittedKey =
      spec.isLetter && modifiers.shift
        ? spec.keyValue.toUpperCase()
        : spec.keyValue;
    onTriggerShortcut(emittedKey, modifiers);
  };

  const rows = layer === 'alpha' ? ALPHA_ROWS : SYMBOL_ROWS;

  return (
    <section
      data-testid="companion-shortcut-keyboard"
      aria-label="Teclado"
      className="shrink-0 border-t border-[#2b2e36] bg-[#15181e]/95 px-1.5 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md"
    >
      <div className="mx-auto max-w-4xl space-y-1">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[11px] font-medium text-[#94a3b8]">
            Teclado
            {activeModifierLabels.length > 0
              ? ` · ${activeModifierLabels.join(' + ')}`
              : ''}
          </span>
          <button
            type="button"
            data-testid="companion-keyboard-hide"
            aria-label="Ocultar teclado"
            onClick={onHide}
            className="flex h-7 items-center gap-1 rounded-md border border-[#323640] bg-[#20242c] px-2 text-[11px] font-medium text-[#cbd5e1] transition-colors hover:bg-[#2a2f3a] hover:text-white"
          >
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Ocultar</span>
          </button>
        </div>

        <div className="space-y-1" role="group" aria-label="Teclas del teclado">
          {rows.map((row, rowIndex) => (
            <div key={rowIndex} className="flex items-stretch gap-1">
              {row.map((spec) => {
                const flexStyle = { flex: spec.flexGrow ?? 1 };
                if (spec.kind === 'modifier') {
                  const active = modifiers[spec.id];
                  return (
                    <button
                      key={spec.testId}
                      type="button"
                      data-testid={spec.testId}
                      aria-pressed={active}
                      aria-label={spec.label}
                      style={flexStyle}
                      onPointerDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() => toggleModifier(spec.id)}
                      className={`flex min-h-[38px] min-w-0 items-center justify-center rounded-md border px-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap transition-colors touch-manipulation sm:min-h-[42px] sm:text-[11px] ${
                        active
                          ? 'border-[#38bdf8] bg-[#162b38] text-[#bae6fd] shadow-inner'
                          : 'border-[#353b48] bg-[#20242d] text-[#cbd5e1] hover:border-[#4b5563] hover:bg-[#282d38] hover:text-white'
                      }`}
                    >
                      {spec.label}
                    </button>
                  );
                }

                if (spec.kind === 'layer') {
                  return (
                    <button
                      key={spec.testId}
                      type="button"
                      data-testid={spec.testId}
                      aria-label={spec.ariaLabel}
                      aria-pressed={layer === 'symbols'}
                      style={flexStyle}
                      onPointerDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() =>
                        setLayer((prev) => (prev === 'alpha' ? 'symbols' : 'alpha'))
                      }
                      className={`flex min-h-[38px] min-w-0 items-center justify-center rounded-md border px-0.5 text-[10px] font-bold whitespace-nowrap transition-colors touch-manipulation sm:min-h-[42px] sm:text-[11px] ${
                        layer === 'symbols'
                          ? 'border-[#5ecd6e]/60 bg-[#16261a] text-[#5ecd6e]'
                          : 'border-[#353b48] bg-[#20242d] text-[#cbd5e1] hover:border-[#4b5563] hover:bg-[#282d38] hover:text-white'
                      }`}
                    >
                      {spec.label}
                    </button>
                  );
                }

                const displayLabel = spec.isLetter
                  ? modifiers.shift
                    ? spec.keyValue.toUpperCase()
                    : spec.keyValue.toLowerCase()
                  : spec.label;
                const comboPrefix =
                  activeModifierLabels.length > 0
                    ? `${activeModifierLabels.join('+')}+`
                    : '';
                return (
                  <button
                    key={spec.testId}
                    type="button"
                    data-testid={spec.testId}
                    aria-label={spec.ariaLabel ?? spec.label}
                    title={`${comboPrefix}${spec.ariaLabel ?? spec.label}`}
                    style={flexStyle}
                    onPointerDown={(e) => {
                      e.preventDefault();
                    }}
                    onClick={() => handleActionKey(spec)}
                    className="flex min-h-[38px] min-w-0 items-center justify-center rounded-md border border-[#323640] bg-[#1b1f27] px-0.5 text-[11px] font-semibold text-[#f1f5f9] transition-colors touch-manipulation hover:border-[#5ecd6e]/60 hover:bg-[#232933] active:border-[#5ecd6e] active:bg-[#16261a] active:text-[#86efac] sm:min-h-[42px] sm:text-xs"
                  >
                    {displayLabel}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
