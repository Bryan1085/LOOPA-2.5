import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripHorizontal,
  HelpCircle,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Trophy,
  X,
} from 'lucide-react';
import { answerTutorialQuestionOffline } from '../../core/academy/offlineAdvisorKb';
import {
  StepConceptDiagram,
  TutorialModelIllustration,
} from '../../core/academy/illustrations';
import type {
  TutorialDefinition,
  TutorialMistakeFeedback,
} from '../../core/academy/types';
import type { WorkMode } from '../../core/project/types';

interface TutorialFloatingHudProps {
  tutorial: TutorialDefinition;
  stepIndex: number;
  paused: boolean;
  stepCompleted: boolean;
  mistakeFeedback: TutorialMistakeFeedback | null;
  tutorialCompletedScreen: boolean;
  nextTutorial: TutorialDefinition | null;
  selectedObjectName: string | null;
  workMode: WorkMode;
  activeAppId: string | null;
  onNext: () => void;
  onPrev: () => void;
  onRepeatStep: () => void;
  onTogglePause: () => void;
  onExit: () => void;
  onFinishTutorial: () => void;
  onRestartTutorial: () => void;
  onStartNextTutorial: (tutorialId: string) => void;
  onOpenAcademyLibrary: () => void;
}

export const TutorialFloatingHud: React.FC<TutorialFloatingHudProps> = ({
  tutorial,
  stepIndex,
  paused,
  stepCompleted,
  mistakeFeedback,
  tutorialCompletedScreen,
  nextTutorial,
  selectedObjectName,
  workMode,
  activeAppId,
  onNext,
  onPrev,
  onRepeatStep,
  onTogglePause,
  onExit,
  onFinishTutorial,
  onRestartTutorial,
  onStartNextTutorial,
  onOpenAcademyLibrary,
}) => {
  const step = tutorial.steps[stepIndex] ?? tutorial.steps[0];
  const isLastStep = stepIndex >= tutorial.steps.length - 1;
  const totalSteps = tutorial.steps.length;
  const progressPercent = tutorialCompletedScreen
    ? 100
    : Math.round(((stepIndex + (stepCompleted ? 1 : 0.15)) / Math.max(1, totalSteps)) * 100);

  const [minimized, setMinimized] = useState(false);
  const [showVisualRef, setShowVisualRef] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [qaInput, setQaInput] = useState('');
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [qaSourceNote, setQaSourceNote] = useState<string | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  // Draggable floating coordinates (anchored bottom-right initially)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 120 };
    return {
      x: Math.max(16, window.innerWidth - 384),
      y: Math.max(68, window.innerHeight - 430),
    };
  });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    setQaAnswer(null);
    setQaSourceNote(null);
    setQaInput('');
  }, [step?.id, tutorial.id]);

  useEffect(() => {
    const clampToViewport = () => {
      const width = minimized ? 280 : 368;
      setPos((prev) => ({
        x: Math.max(12, Math.min(window.innerWidth - width - 12, prev.x)),
        y: Math.max(56, Math.min(window.innerHeight - 110, prev.y)),
      }));
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [minimized]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current?.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const width = minimized ? 280 : 368;
    setPos({
      x: Math.max(12, Math.min(window.innerWidth - width - 12, dragRef.current.origX + dx)),
      y: Math.max(52, Math.min(window.innerHeight - 96, dragRef.current.origY + dy)),
    });
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.active) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleAskStepQuestion = async () => {
    const query =
      qaInput.trim() || `¿Cómo hago "${step.title}" en el tutorial ${tutorial.title}?`;
    setQaLoading(true);

    // Offline-first immediate answer
    const offlineAnswer = answerTutorialQuestionOffline(query, {
      tutorial,
      step,
      workMode,
    });
    setQaAnswer(offlineAnswer);
    setQaSourceNote('Guía interactiva Academia LOOPA');

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      const res = await fetch('/api/ai/advise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Estoy en el tutorial "${tutorial.title}", paso "${step.title}": ${query}`,
          projectContext: {
            activeApp: activeAppId ?? 'modeler',
            workMode,
            selectedObject: selectedObjectName ? { name: selectedObjectName } : null,
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.advice === 'string' && data.advice.trim()) {
          setQaAnswer(data.advice.trim());
          setQaSourceNote('LOOPA AI Advisor');
        }
      }
    } catch {
      // Keep offline answer seamlessly
    } finally {
      setQaLoading(false);
    }
  };

  if (minimized) {
    return (
      <div
        data-testid="tutorial-floating-hud-minimized"
        className="fixed z-[56] w-[280px] rounded-xl border border-[#2f3644] bg-[#161920]/96 backdrop-blur-md shadow-2xl pointer-events-auto"
        style={{ left: pos.x, top: pos.y }}
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          className="px-3 py-2 flex items-center justify-between gap-2 cursor-move"
        >
          <div className="min-w-0">
            <div className="text-[10px] font-mono-tabular text-[#5ecd6e] uppercase">
              Paso {stepIndex + 1} de {totalSteps}
              {paused ? ' · En pausa' : ''}
            </div>
            <div className="text-xs font-semibold text-white truncate">{step.title}</div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized(false)}
              title="Expandir guía"
              className="w-8 h-8 rounded-lg bg-[#222733] hover:bg-[#2c3342] text-[#e4e6eb] flex items-center justify-center transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onExit}
              title="Salir del tutorial"
              className="w-8 h-8 rounded-lg hover:bg-[#2a1d21] text-[#9ca3af] hover:text-[#fca5a5] flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <aside
      data-testid="tutorial-floating-hud"
      aria-label={`Tutorial interactivo: ${tutorial.title}`}
      className="fixed z-[56] w-[368px] max-w-[calc(100vw-24px)] rounded-xl border border-[#2f3644] bg-[#161920]/96 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden pointer-events-auto"
      style={{ left: pos.x, top: pos.y }}
    >
      {/* Draggable Header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        className="px-3.5 py-2.5 bg-[#1b1f29] border-b border-[#2a303d] flex items-center justify-between gap-2 cursor-move select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-[#6b7280] shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-white truncate">
              {tutorial.title}
            </div>
            <div className="text-[10px] font-mono-tabular text-[#9ca3af]">
              {tutorialCompletedScreen
                ? 'Tutorial completado'
                : `Paso ${stepIndex + 1} de ${totalSteps}${paused ? ' · En pausa' : ''}`}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Minimizar ventana"
            className="w-8 h-8 rounded-lg text-[#9ca3af] hover:text-white hover:bg-[#272d3b] flex items-center justify-center transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onExit}
            data-testid="tutorial-exit-btn"
            title="Salir del tutorial"
            className="w-8 h-8 rounded-lg text-[#9ca3af] hover:text-[#fca5a5] hover:bg-[#2b1a1f] flex items-center justify-center transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Strip */}
      <div className="h-1.5 w-full bg-[#101217]">
        <div
          className="h-full bg-[#5ecd6e] transition-[width] duration-300"
          style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
        />
      </div>

      {tutorialCompletedScreen ? (
        <div className="p-4 space-y-3.5 max-h-[65vh] overflow-y-auto cad-scroll">
          <div className="flex items-center gap-3">
            <div className="w-20 h-16 rounded-lg overflow-hidden border border-[#2d3442] shrink-0 bg-[#111318]">
              <TutorialModelIllustration id={tutorial.illustrationId} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5ecd6e]">
                <Trophy className="w-4 h-4 shrink-0" />
                <span>¡Modelo completado!</span>
              </div>
              <h3 className="text-sm font-bold text-white leading-snug mt-0.5">
                Terminaste &ldquo;{tutorial.title}&rdquo;
              </h3>
              <p className="text-[11px] text-[#9ca3af] mt-0.5">
                {tutorial.objectSummary}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#111318] border border-[#262c38] p-2.5 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#9ca3af]">
              Lo que practicaste
            </div>
            <ul className="space-y-1">
              {tutorial.skillsLearned.map((skill) => (
                <li
                  key={skill}
                  className="text-[11px] text-[#d1d5db] flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3 h-3 text-[#5ecd6e] shrink-0" />
                  <span>{skill}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            {nextTutorial && (
              <button
                type="button"
                onClick={() => onStartNextTutorial(nextTutorial.id)}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#5ecd6e] hover:bg-[#4ec15d] text-[#0f1316] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Siguiente: {nextTutorial.title}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRestartTutorial}
                className="min-h-[36px] px-3 rounded-lg border border-[#2f3644] bg-[#1b202a] hover:bg-[#242b38] text-xs font-medium text-[#e4e6eb] flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repetir</span>
              </button>
              <button
                type="button"
                onClick={onOpenAcademyLibrary}
                className="min-h-[36px] px-3 rounded-lg border border-[#2f3644] bg-[#1b202a] hover:bg-[#242b38] text-xs font-medium text-[#e4e6eb] flex items-center justify-center gap-1.5 transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Academia</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3.5 space-y-3 max-h-[68vh] overflow-y-auto cad-scroll">
          {/* Action title + concise beginner guidance */}
          <div className="space-y-1.5">
            <h3
              data-testid="tutorial-step-title"
              className="text-sm font-bold text-white leading-snug"
            >
              {step.title}
            </h3>
            <p className="text-xs text-[#d1d5db] leading-relaxed">
              {step.explanation}
            </p>
          </div>

          {step.tip && (
            <div className="rounded-lg bg-[#11141a] border border-[#262c38] px-2.5 py-2 flex items-start gap-2">
              <Lightbulb className="w-3.5 h-3.5 text-[#fbbf24] shrink-0 mt-0.5" />
              <p className="text-[11px] text-[#aeb6c4] leading-snug">{step.tip}</p>
            </div>
          )}

          {/* Visual Reference Toggle */}
          {(step.diagramId || tutorial.illustrationId) && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowVisualRef((v) => !v)}
                className="text-[11px] font-medium text-[#93c5fd] hover:text-[#bfdbfe] flex items-center gap-1.5 transition-colors"
              >
                {showVisualRef ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                <span>
                  {showVisualRef
                    ? 'Ocultar referencia visual'
                    : 'Ver referencia visual del paso'}
                </span>
              </button>
              {showVisualRef && (
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#272d3a] bg-[#111318] p-2">
                  {step.diagramId && <StepConceptDiagram id={step.diagramId} />}
                  <div className="flex items-center gap-2.5">
                    <div className="w-20 h-14 rounded border border-[#252b36] overflow-hidden shrink-0">
                      <TutorialModelIllustration id={tutorial.illustrationId} />
                    </div>
                    <div className="text-[11px] text-[#9ca3af] leading-snug">
                      Objetivo final: <strong className="text-[#e4e6eb]">{tutorial.objectSummary}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Live feedback banner */}
          {paused ? (
            <div
              data-testid="tutorial-paused-banner"
              className="rounded-lg border border-[#3b4252] bg-[#1b202b] px-2.5 py-2 text-[11px] text-[#cbd5e1]"
            >
              Tutorial en pausa. Puedes mover la cámara o probar herramientas libremente y pulsar Reanudar cuando quieras.
            </div>
          ) : stepCompleted ? (
            <div
              data-testid="tutorial-step-completed-banner"
              className="rounded-lg border border-[#34d399]/50 bg-[#0f291e] px-2.5 py-2 flex items-center gap-2 text-[11px] font-medium text-[#6ee7b7]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>¡Bien hecho! Acción detectada. Pulsa Siguiente para continuar.</span>
            </div>
          ) : mistakeFeedback ? (
            <div
              data-testid="tutorial-mistake-banner"
              className="rounded-lg border border-[#f59e0b]/45 bg-[#291f10] px-2.5 py-2 flex items-start gap-2 text-[11px] text-[#fde68a]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#fbbf24]" />
              <span>{mistakeFeedback.message}</span>
            </div>
          ) : null}

          {/* Control Bar */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={onPrev}
              disabled={stepIndex === 0}
              data-testid="tutorial-prev-btn"
              className="min-h-[36px] px-2.5 rounded-lg border border-[#2f3644] bg-[#1c212b] hover:bg-[#252c39] disabled:opacity-40 text-xs font-medium text-[#e4e6eb] flex items-center gap-1 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              onClick={onRepeatStep}
              data-testid="tutorial-repeat-btn"
              title="Reiniciar detección de este paso"
              className="min-h-[36px] px-2.5 rounded-lg border border-[#2f3644] bg-[#1c212b] hover:bg-[#252c39] text-xs font-medium text-[#e4e6eb] flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Repetir</span>
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              data-testid="tutorial-pause-btn"
              className="min-h-[36px] px-2.5 rounded-lg border border-[#2f3644] bg-[#1c212b] hover:bg-[#252c39] text-xs font-medium text-[#e4e6eb] flex items-center gap-1 transition-colors"
            >
              {paused ? (
                <>
                  <Play className="w-3.5 h-3.5 text-[#5ecd6e]" />
                  <span>Reanudar</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pausar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={isLastStep ? onFinishTutorial : onNext}
              disabled={!stepCompleted && !step.allowManualAdvance}
              data-testid="tutorial-next-btn"
              className="ml-auto min-h-[36px] px-3 rounded-lg bg-[#5ecd6e] hover:bg-[#4bc05b] disabled:bg-[#253029] disabled:text-[#6b7280] text-[#0f1316] font-bold text-xs flex items-center gap-1 transition-colors"
            >
              <span>{isLastStep ? 'Finalizar' : 'Siguiente'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!stepCompleted && !step.allowManualAdvance && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={isLastStep ? onFinishTutorial : onNext}
                className="text-[10px] text-[#7e8796] hover:text-[#cbd5e1] underline underline-offset-2 transition-colors"
              >
                Ya lo hice, avanzar al siguiente paso
              </button>
            </div>
          )}

          {/* Contextual inline Q&A */}
          <div className="border-t border-[#262c38] pt-2">
            <button
              type="button"
              onClick={() => setQaOpen((v) => !v)}
              data-testid="tutorial-qa-toggle"
              className="text-[11px] font-medium text-[#9ca3af] hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#5ecd6e]" />
              <span>¿Tienes dudas sobre este paso?</span>
            </button>

            {qaOpen && (
              <div className="mt-2 space-y-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleAskStepQuestion();
                    }}
                    placeholder="Ej. ¿Por qué no encuentro el botón?"
                    className="flex-1 h-8 px-2.5 rounded-lg bg-[#101217] border border-[#2d3442] text-[11px] text-white placeholder-[#6b7280] outline-none focus:border-[#5ecd6e]"
                  />
                  <button
                    type="button"
                    disabled={qaLoading}
                    onClick={() => void handleAskStepQuestion()}
                    data-testid="tutorial-qa-send"
                    className="h-8 px-2.5 rounded-lg bg-[#242b38] hover:bg-[#2f3848] text-white text-[11px] font-medium flex items-center gap-1 transition-colors"
                  >
                    <Send className="w-3 h-3" />
                  </button>
                </div>
                {qaAnswer && (
                  <div
                    data-testid="tutorial-qa-answer"
                    className="rounded-lg bg-[#111318] border border-[#2b3342] p-2.5 text-[11px] text-[#d1d5db] leading-relaxed whitespace-pre-wrap"
                  >
                    {qaAnswer}
                    {qaSourceNote && (
                      <div className="mt-1.5 text-[10px] text-[#6b7280]">
                        Fuente: {qaSourceNote}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
