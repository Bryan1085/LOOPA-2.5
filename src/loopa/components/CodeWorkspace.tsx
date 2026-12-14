/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Braces,
  CheckCircle2,
  Code2,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import type {
  CodeEditorLanguage,
  CodeEvaluationResult,
} from '../core/code/codeGeometryTypes';
import { evaluateLoopaCode } from '../core/code/codeSandbox';
import { getDefaultTemplateForLanguage } from '../core/code/codeTemplates';

interface CodeWorkspaceProps {
  language: CodeEditorLanguage;
  code: string;
  evaluation: CodeEvaluationResult | null;
  onChangeLanguage: (next: CodeEditorLanguage) => void;
  onChangeCode: (nextCode: string) => void;
  onEvaluationChange: (result: CodeEvaluationResult | null) => void;
  onCommitGeometry: (result: CodeEvaluationResult) => void;
  onClearPreview: () => void;
  onNotify?: (msg: string) => void;
}



export const CodeWorkspace: React.FC<CodeWorkspaceProps> = ({
  language,
  code,
  evaluation,
  onChangeLanguage,
  onChangeCode,
  onEvaluationChange,
  onCommitGeometry,
  onClearPreview,
  onNotify,
}) => {
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lineNumberRef = useRef<HTMLDivElement | null>(null);
  const evalSeqRef = useRef(0);

  const lineCount = useMemo(() => Math.max(1, code.split('\n').length), [code]);

  const runEvaluation = useCallback(
    async (targetLang: CodeEditorLanguage, source: string, showToastOnOk = false) => {
      const seq = ++evalSeqRef.current;
      setIsEvaluating(true);
      try {
        const res = await evaluateLoopaCode(targetLang, source);
        if (evalSeqRef.current !== seq) return res;
        onEvaluationChange(res);
        if (showToastOnOk && res.ok) {
          onNotify?.(
            `Vista 3D actualizada: ${res.stats.partCount} objeto(s), ${res.stats.vertexCount} vértices.`,
          );
        }
        return res;
      } finally {
        if (evalSeqRef.current === seq) {
          setIsEvaluating(false);
        }
      }
    },
    [onEvaluationChange, onNotify],
  );

  // Live preview whenever code or language changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runEvaluation(language, code, false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [code, language, runEvaluation]);

  const handleSelectLanguage = (nextLang: CodeEditorLanguage) => {
    if (nextLang === language) return;
    onChangeLanguage(nextLang);
    const tpl = getDefaultTemplateForLanguage(nextLang);
    onChangeCode(tpl.code);
  };

  const handleGenerateWithAi = async (customPrompt?: string) => {
    const query = (customPrompt ?? aiPrompt).trim();
    if (!query || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    setAiSummary(null);

    const nextMessages = [...messages, { role: 'user' as const, text: query }];
    setMessages(nextMessages);
    setAiPrompt('');

    try {
      const res = await fetch('/api/ai/generate-geometry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          targetFormat: 'auto',
          currentCode: code.trim() ? code : undefined,
          currentLanguage: language,
          chatHistory: nextMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo generar geometría con IA.');
      }

      const nextLang: CodeEditorLanguage =
        data.format === 'javascript' ? 'javascript' : 'json';
      const nextCode = typeof data.code === 'string' ? data.code : '';
      onChangeLanguage(nextLang);
      onChangeCode(nextCode);

      const summary = data.summary || `Geometría "${data.title || 'IA'}" generada correctamente.`;
      setAiSummary(summary);
      setMessages([...nextMessages, { role: 'assistant', text: summary }]);
      await runEvaluation(nextLang, nextCode, true);
    } catch (err) {
      const errMessage =
        err instanceof Error ? err.message : 'Error consultando el generador de geometría.';
      setAiError(errMessage);
      setMessages([...nextMessages, { role: 'assistant', text: `Error: ${errMessage}` }]);
    } finally {
      setAiLoading(false);
    }
  };

  const canCommit = Boolean(evaluation && evaluation.ok && evaluation.parts.length > 0);

  return (
    <div
      data-testid="loopa-code-workspace"
      className="flex h-full w-full flex-col bg-[#11141a] text-[#e4e6eb] select-text"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#252b36] bg-[#161a22] px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 pr-1">
            <Code2 className="w-4 h-4 text-[#60a5fa]" />
            <span className="text-xs font-bold tracking-wide text-white">LOOPA Code</span>
          </div>

          <div
            role="tablist"
            aria-label="Formato de código"
            className="flex items-center rounded-lg bg-[#0f1217] border border-[#28303e] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={language === 'json'}
              data-testid="code-lang-json"
              onClick={() => handleSelectLanguage('json')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                language === 'json'
                  ? 'bg-[#60a5fa] text-[#0c111a]'
                  : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              <Braces className="w-3.5 h-3.5" />
              <span>JSON 3D</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={language === 'javascript'}
              data-testid="code-lang-js"
              onClick={() => handleSelectLanguage('javascript')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                language === 'javascript'
                  ? 'bg-[#60a5fa] text-[#0c111a]'
                  : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>JavaScript</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="code-run-preview-btn"
            onClick={() => void runEvaluation(language, code, true)}
            disabled={isEvaluating}
            className="h-8 px-3 rounded-lg bg-[#222938] hover:bg-[#2b3447] border border-[#3a455c] text-[11px] font-semibold text-[#93c5fd] flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isEvaluating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>Previsualizar 3D</span>
          </button>

          <button
            type="button"
            data-testid="code-commit-geometry-btn"
            disabled={!canCommit}
            onClick={() => {
              if (evaluation && evaluation.ok) {
                onCommitGeometry(evaluation);
              }
            }}
            className="h-8 px-3.5 rounded-lg bg-[#5ecd6e] hover:bg-[#4bc05b] disabled:opacity-40 disabled:cursor-not-allowed text-[#0e1314] text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Box className="w-3.5 h-3.5" />
            <span>Convertir a geometría</span>
          </button>
        </div>
      </div>

      {/* AI Chat Bar */}
      <div className="border-b border-[#252b36] bg-[#141821] px-3 py-2.5 space-y-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#fbbf24] shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Chat IA 3D</span>
          </div>

          <input
            type="text"
            data-testid="code-ai-prompt-input"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleGenerateWithAi();
              }
            }}
            placeholder="Pídele al chat de IA que genere o modifique la geometría 3D en lenguaje real..."
            className="flex-1 h-8 px-3 rounded-lg bg-[#0d1016] border border-[#2c3444] text-xs text-white placeholder-[#6b7280] outline-none focus:border-[#60a5fa]"
          />

          <button
            type="button"
            data-testid="code-ai-generate-btn"
            disabled={aiLoading || !aiPrompt.trim()}
            onClick={() => void handleGenerateWithAi()}
            className="h-8 px-3.5 rounded-lg bg-[#60a5fa] hover:bg-[#3b82f6] disabled:opacity-45 text-[#09101a] font-bold text-[11px] flex items-center gap-1.5 transition-colors shrink-0"
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{aiLoading ? 'Generando...' : 'Enviar'}</span>
          </button>
        </div>



        {messages.length > 0 && (
          <div className="max-h-24 overflow-y-auto space-y-1 rounded bg-[#0f1218] p-2 border border-[#232a38] text-[11px] cad-scroll">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex gap-1.5 ${
                  m.role === 'user' ? 'text-[#93c5fd]' : 'text-[#86efac]'
                }`}
              >
                <span className="font-bold shrink-0">{m.role === 'user' ? 'Tú:' : 'IA:'}</span>
                <span className="truncate">{m.text}</span>
              </div>
            ))}
          </div>
        )}

        {aiSummary && (
          <div className="flex items-center gap-1.5 rounded-lg bg-[#14231b] border border-[#5ecd6e]/40 px-2.5 py-1 text-[11px] text-[#bbf7d0]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5ecd6e] shrink-0" />
            <span className="truncate">{aiSummary}</span>
          </div>
        )}

        {aiError && (
          <div className="flex items-center gap-1.5 rounded-lg bg-[#2a1518] border border-[#ef4444]/40 px-2.5 py-1 text-[11px] text-[#fca5a5]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}
      </div>

      {/* Main Code Editor Area */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden bg-[#0c0e13]">
        <div
          ref={lineNumberRef}
          aria-hidden="true"
          className="w-11 shrink-0 overflow-hidden border-r border-[#1f2430] bg-[#0f1218] py-3 pr-2 text-right font-mono text-[11px] leading-[1.55] text-[#4b5563] select-none"
        >
          {Array.from({ length: lineCount }, (_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          data-testid="code-editor-textarea"
          aria-label="Editor de código y JSON 3D"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={code}
          onChange={(e) => onChangeCode(e.target.value)}
          onScroll={(e) => {
            if (lineNumberRef.current) {
              lineNumberRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const target = e.currentTarget;
              const start = target.selectionStart;
              const end = target.selectionEnd;
              const next = code.slice(0, start) + '  ' + code.slice(end);
              onChangeCode(next);
              window.requestAnimationFrame(() => {
                target.setSelectionRange(start + 2, start + 2);
              });
            }
          }}
          className="flex-1 h-full resize-none bg-transparent p-3 font-mono text-xs leading-[1.55] text-[#e2e8f0] outline-none cad-scroll"
        />
      </div>

      {/* Error / Status Footer */}
      {evaluation && !evaluation.ok && evaluation.errors.length > 0 && (
        <div
          data-testid="code-validation-errors"
          className="border-t border-[#ef4444]/40 bg-[#241316] px-3 py-2 text-[11px] text-[#fca5a5] space-y-0.5 max-h-28 overflow-y-auto"
        >
          {evaluation.errors.map((err, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{err}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#252b36] bg-[#161a22] px-3 py-1.5 text-[11px] text-[#9ca3af]">
        <div className="flex items-center gap-3">
          {evaluation?.ok ? (
            <span className="flex items-center gap-1 text-[#5ecd6e] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Vista previa 3D activa: {evaluation.title}</span>
            </span>
          ) : (
            <span className="text-[#9ca3af]">
              Edita el {language === 'json' ? 'JSON' : 'código JS'} para visualizar en 3D
            </span>
          )}
        </div>
        {evaluation?.ok && (
          <div className="flex items-center gap-3 font-mono text-[10px] text-[#cbd5e1]">
            <span>{evaluation.stats.partCount} objeto(s)</span>
            <span>{evaluation.stats.vertexCount} vértices</span>
            <span>{evaluation.stats.faceCount} caras</span>
            <span>{evaluation.durationMs} ms</span>
          </div>
        )}
      </div>
    </div>
  );
};
