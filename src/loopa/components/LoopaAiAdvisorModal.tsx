import React, { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  GraduationCap,
  Lightbulb,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { TutorialModelIllustration } from '../core/academy/illustrations';
import { answerTutorialQuestionOffline } from '../core/academy/offlineAdvisorKb';
import { computeAcademyUserLevel } from '../core/academy/progressStorage';
import { ACADEMY_TUTORIALS, getTutorialById } from '../core/academy/tutorials';
import type {
  AcademyProgressState,
  TutorialDifficulty,
} from '../core/academy/types';
import { SceneObjectData, WorkMode } from '../core/project/types';

export type AdvisorModalTab = 'academy' | 'advisor';

interface LoopaAiAdvisorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedObject: SceneObjectData | null;
  workMode: WorkMode;
  activeAppId: string | null;
  sceneObjects: SceneObjectData[];
  initialTab?: AdvisorModalTab;
  academyProgress?: AcademyProgressState;
  activeTutorialId?: string | null;
  onStartTutorial?: (tutorialId: string, stepIndex?: number) => void;
}

export const LoopaAiAdvisorModal: React.FC<LoopaAiAdvisorModalProps> = ({
  isOpen,
  onClose,
  selectedObject,
  workMode,
  activeAppId,
  sceneObjects,
  initialTab = 'academy',
  academyProgress,
  activeTutorialId = null,
  onStartTutorial,
}) => {
  const [tab, setTab] = useState<AdvisorModalTab>(initialTab);
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | TutorialDifficulty>('all');

  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [advice, setAdvice] = useState<string | null>(null);
  const [adviceNote, setAdviceNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const completedIds = academyProgress?.completedTutorialIds ?? [];
  const principianteCount = ACADEMY_TUTORIALS.filter(
    (tutorial) => tutorial.difficulty === 'principiante',
  ).length;
  const basicoCount = ACADEMY_TUTORIALS.filter(
    (tutorial) => tutorial.difficulty === 'basico',
  ).length;
  const userLevel = useMemo(
    () => computeAcademyUserLevel(completedIds.length, ACADEMY_TUTORIALS.length),
    [completedIds.length],
  );

  const filteredTutorials = useMemo(() => {
    if (difficultyFilter === 'all') return ACADEMY_TUTORIALS;
    return ACADEMY_TUTORIALS.filter((t) => t.difficulty === difficultyFilter);
  }, [difficultyFilter]);

  const resumableSession = academyProgress?.activeSession ?? null;
  const resumableTutorial = resumableSession
    ? getTutorialById(resumableSession.tutorialId)
    : undefined;

  if (!isOpen) return null;

  const quickPrompts = [
    '¿Cuál es la mejor forma de modelar un personaje orgánico?',
    '¿Cómo uso el modificador Boolean para recortar geometría?',
    '¿Cómo creo un material PBR con relieve y rugosidad?',
    '¿Qué diferencia hay entre Subdivision y Multiresolución para esculpir?',
  ];

  const handleAsk = async (questionText?: string) => {
    const query = questionText || prompt;
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    setAdvice(null);
    setAdviceNote(null);

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setAdvice(
          answerTutorialQuestionOffline(query, {
            selectedObject,
            workMode,
            sceneObjects,
          }),
        );
        setAdviceNote('Modo sin conexión — respuesta de la guía local de LOOPA');
        return;
      }

      const projectContext = {
        activeApp: activeAppId ?? 'modeler',
        workMode,
        selectedObject: selectedObject
          ? {
              name: selectedObject.name,
              type: selectedObject.objectType,
              vertices: selectedObject.mesh.vertices.length,
              faces: selectedObject.mesh.faces.length,
              modifiers: selectedObject.modifiers?.map((m) => m.type) ?? [],
              hasMultires: Boolean(selectedObject.multires),
            }
          : null,
        totalObjectsInScene: sceneObjects.length,
      };

      const res = await fetch('/api/ai/advise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: query, projectContext }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Servicio remoto no disponible');
      }

      setAdvice(data.advice);
    } catch {
      setAdvice(
        answerTutorialQuestionOffline(query, {
          selectedObject,
          workMode,
          sceneObjects,
        }),
      );
      setAdviceNote('Modo local de LOOPA — guía offline disponible sin internet');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      data-testid="loopa-ai-advisor-modal"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-4xl rounded-xl bg-[#161920] border border-[#2e3442] shadow-2xl flex flex-col overflow-hidden max-h-[88vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#1a1e27] border-b border-[#2e3442] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#5ecd6e]/15 border border-[#5ecd6e]/30 flex items-center justify-center shrink-0">
              {tab === 'academy' ? (
                <GraduationCap className="w-5 h-5 text-[#5ecd6e]" />
              ) : (
                <Bot className="w-5 h-5 text-[#5ecd6e]" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {tab === 'academy' ? 'Academia LOOPA' : 'LOOPA AI Advisor'}
              </h2>
              <p className="text-[11px] text-[#9ca3af]">
                {tab === 'academy'
                  ? 'Aprende modelado 3D paso a paso guiado sobre la interfaz real'
                  : 'Asesor inteligente para herramientas y flujo de trabajo en LOOPA'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {/* Clean Mode Tabs */}
            <div
              role="tablist"
              aria-label="Secciones de LOOPA AI Advisor"
              className="flex items-center rounded-lg bg-[#111318] border border-[#282e3b] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'academy'}
                data-testid="advisor-tab-academy"
                onClick={() => setTab('academy')}
                className={`min-h-[34px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  tab === 'academy'
                    ? 'bg-[#5ecd6e] text-[#0f1316]'
                    : 'text-[#9ca3af] hover:text-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Academia LOOPA</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'advisor'}
                data-testid="advisor-tab-ai"
                onClick={() => setTab('advisor')}
                className={`min-h-[34px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  tab === 'advisor'
                    ? 'bg-[#5ecd6e] text-[#0f1316]'
                    : 'text-[#9ca3af] hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Asesor IA</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="w-9 h-9 rounded-lg text-[#9ca3af] hover:text-white hover:bg-[#252b38] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Body */}
        {tab === 'academy' ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-4 cad-scroll">
            {/* Progress & Skill Summary */}
            <div className="rounded-xl bg-[#111318] border border-[#262c38] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <span>Nivel actual: {userLevel.label}</span>
                  <span className="text-[11px] font-mono-tabular font-normal text-[#5ecd6e]">
                    {userLevel.completedCount}/{userLevel.totalCount} completados
                  </span>
                </div>
                <p className="text-[11px] text-[#9ca3af]">{userLevel.description}</p>
              </div>
              <div className="w-full sm:w-52 space-y-1 shrink-0">
                <div className="flex justify-between text-[10px] font-mono-tabular text-[#9ca3af]">
                  <span>Progreso general</span>
                  <span>{userLevel.progressPercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#1e232d] overflow-hidden">
                  <div
                    className="h-full bg-[#5ecd6e] transition-[width] duration-300"
                    style={{ width: `${userLevel.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Active / Paused Resumable Session Banner */}
            {resumableTutorial && resumableSession && onStartTutorial && (
              <div className="rounded-xl bg-[#142019] border border-[#5ecd6e]/40 p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5ecd6e]">
                    Tutorial en progreso
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {resumableTutorial.title} — Paso {resumableSession.stepIndex + 1} de{' '}
                    {resumableTutorial.steps.length}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartTutorial(resumableTutorial.id, resumableSession.stepIndex);
                    onClose();
                  }}
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#5ecd6e] hover:bg-[#4bc05b] text-[#0f1316] font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Continuar donde lo dejaste</span>
                </button>
              </div>
            )}

            {/* Difficulty Filter Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-[#252b36] pb-2">
              <div className="flex items-center gap-4 text-xs">
                <button
                  type="button"
                  data-testid="academy-filter-all"
                  onClick={() => setDifficultyFilter('all')}
                  className={`pb-1.5 font-semibold border-b-2 transition-colors ${
                    difficultyFilter === 'all'
                      ? 'border-[#5ecd6e] text-white'
                      : 'border-transparent text-[#8c95a6] hover:text-white'
                  }`}
                >
                  Todos ({ACADEMY_TUTORIALS.length})
                </button>
                <button
                  type="button"
                  data-testid="academy-filter-principiante"
                  onClick={() => setDifficultyFilter('principiante')}
                  className={`pb-1.5 font-semibold border-b-2 transition-colors ${
                    difficultyFilter === 'principiante'
                      ? 'border-[#5ecd6e] text-white'
                      : 'border-transparent text-[#8c95a6] hover:text-white'
                  }`}
                >
                  Principiante ({principianteCount})
                </button>
                <button
                  type="button"
                  data-testid="academy-filter-basico"
                  onClick={() => setDifficultyFilter('basico')}
                  className={`pb-1.5 font-semibold border-b-2 transition-colors ${
                    difficultyFilter === 'basico'
                      ? 'border-[#5ecd6e] text-white'
                      : 'border-transparent text-[#8c95a6] hover:text-white'
                  }`}
                >
                  Básico ({basicoCount})
                </button>
              </div>
              <span className="hidden sm:inline text-[11px] text-[#7c8596]">
                100% disponible sin conexión
              </span>
            </div>

            {/* Visual Tutorial Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredTutorials.map((tutorial) => {
                const isCompleted = completedIds.includes(tutorial.id);
                const bookmarkedStep =
                  academyProgress?.tutorialStepBookmarks?.[tutorial.id];
                const hasBookmark =
                  typeof bookmarkedStep === 'number' &&
                  bookmarkedStep > 0 &&
                  bookmarkedStep < tutorial.steps.length;
                const isRunningNow = activeTutorialId === tutorial.id;
                const difficultyLabel =
                  tutorial.difficulty === 'principiante'
                    ? 'Principiante'
                    : 'Básico';

                return (
                  <article
                    key={tutorial.id}
                    data-testid={`academy-card-${tutorial.id}`}
                    className={`rounded-xl border bg-[#12151c] overflow-hidden flex flex-col sm:flex-row transition-colors ${
                      isRunningNow
                        ? 'border-[#5ecd6e]'
                        : 'border-[#272d3a] hover:border-[#3c465a]'
                    }`}
                  >
                    {/* Finished Model Reference Illustration */}
                    <div className="sm:w-40 h-36 sm:h-auto shrink-0 bg-[#0d1016] border-b sm:border-b-0 sm:border-r border-[#232935] relative">
                      <TutorialModelIllustration id={tutorial.illustrationId} />
                    </div>

                    {/* Content */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-white leading-snug">
                            {tutorial.order}. {tutorial.title}
                          </h3>
                          {isCompleted && (
                            <CheckCircle2
                              aria-label="Tutorial completado"
                              className="w-4 h-4 text-[#5ecd6e] shrink-0 mt-0.5"
                            />
                          )}
                        </div>

                        <div className="text-[11px] text-[#9ca3af] flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-[#cbd5e1]">
                            {difficultyLabel}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {tutorial.estimatedMinutes} min
                          </span>
                          <span>·</span>
                          <span>{tutorial.steps.length} pasos</span>
                        </div>

                        <p className="text-xs text-[#a5adbc] leading-relaxed line-clamp-2">
                          {tutorial.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          data-testid={`academy-start-${tutorial.id}`}
                          onClick={() => {
                            onStartTutorial?.(
                              tutorial.id,
                              hasBookmark ? bookmarkedStep : 0,
                            );
                            onClose();
                          }}
                          className={`min-h-[36px] px-3.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors ${
                            isCompleted && !hasBookmark
                              ? 'bg-[#212734] hover:bg-[#2c3445] text-[#e4e6eb]'
                              : 'bg-[#5ecd6e] hover:bg-[#4bc05b] text-[#0f1316]'
                          }`}
                        >
                          {isCompleted && !hasBookmark ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Practicar de nuevo</span>
                            </>
                          ) : hasBookmark ? (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Continuar (Paso {bookmarkedStep + 1})</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Comenzar</span>
                            </>
                          )}
                        </button>

                        {hasBookmark && (
                          <button
                            type="button"
                            onClick={() => {
                              onStartTutorial?.(tutorial.id, 0);
                              onClose();
                            }}
                            className="min-h-[36px] px-2.5 rounded-lg text-[11px] text-[#9ca3af] hover:text-white transition-colors"
                          >
                            Desde inicio
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* AI Advisor Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 cad-scroll">
              <div className="rounded-lg bg-[#111318] border border-[#252b36] p-2.5 text-[11px] text-[#9ca3af] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 truncate">
                  <Sparkles className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
                  <span className="truncate">
                    Objeto: <strong className="text-white">{selectedObject?.name ?? 'Ninguno'}</strong> ({workMode})
                  </span>
                </div>
                <span className="font-mono-tabular text-[10px] text-[#6b7280] shrink-0">
                  {sceneObjects.length} objeto(s) en escena
                </span>
              </div>

              {!advice && !loading && (
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-[#9ca3af] flex items-center gap-1">
                    <Lightbulb className="w-3.5 h-3.5 text-[#fbbf24]" />
                    <span>Preguntas sugeridas:</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {quickPrompts.map((qp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setPrompt(qp);
                          void handleAsk(qp);
                        }}
                        className="text-left p-2.5 rounded-lg bg-[#1b202a] hover:bg-[#232a38] border border-[#2b3342] text-xs text-[#e4e6eb] transition-colors leading-snug"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loading && (
                <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-8 h-8 rounded-full border-2 border-[#5ecd6e] border-t-transparent animate-spin" />
                  <p className="text-xs text-[#9ca3af]">Analizando tus herramientas y proyecto actual...</p>
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-[#2a1417] border border-[#ef4444]/50 p-3 text-xs text-[#fca5a5]">
                  {error}
                </div>
              )}

              {advice && (
                <div className="rounded-lg bg-[#13161d] border border-[#343e52] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5ecd6e]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Recomendación:</span>
                    </div>
                    {adviceNote && (
                      <span className="text-[10px] text-[#9ca3af]">{adviceNote}</span>
                    )}
                  </div>
                  <div className="text-xs text-[#e4e6eb] whitespace-pre-wrap leading-relaxed font-sans">
                    {advice}
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 bg-[#1a1e27] border-t border-[#2e3442] flex items-center gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAsk();
                }}
                placeholder="¿Qué te gustaría lograr o qué herramienta necesitas?"
                className="flex-1 h-9 px-3 rounded-lg bg-[#111318] border border-[#2e3442] text-xs text-white placeholder-[#6b7280] outline-none focus:border-[#5ecd6e]"
              />
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={() => void handleAsk()}
                className="h-9 px-4 rounded-lg bg-[#5ecd6e] hover:bg-[#4bc05b] disabled:opacity-50 text-[#111317] font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <span>Preguntar</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
