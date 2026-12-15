import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Box,
  CheckCircle2,
  Clock,
  Code2,
  GraduationCap,
  Lightbulb,
  Loader2,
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
import type {
  CodeEditorLanguage,
  CodeEvaluationResult,
} from '../core/code/codeGeometryTypes';
import { evaluateLoopaCode } from '../core/code/codeSandbox';
import { SceneObjectData, WorkMode } from '../core/project/types';

export type AdvisorModalTab = 'academy' | 'advisor' | 'geometry';

type AdvisorChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
};

function createAdvisorMessage(
  role: AdvisorChatMessage['role'],
  text: string,
  isError = false,
): AdvisorChatMessage {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    ...(isError ? { isError: true } : {}),
  };
}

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
  onOpenInLoopaCode?: (language: CodeEditorLanguage, code: string) => void;
  onCommitGeneratedGeometry?: (result: CodeEvaluationResult) => void;
}

export const LoopaAiAdvisorModal: React.FC<LoopaAiAdvisorModalProps> = ({
  isOpen,
  onClose,
  selectedObject,
  workMode,
  activeAppId,
  sceneObjects,
  initialTab = 'geometry',
  academyProgress,
  activeTutorialId = null,
  onStartTutorial,
  onOpenInLoopaCode,
  onCommitGeneratedGeometry,
}) => {
  const [tab, setTab] = useState<AdvisorModalTab>(initialTab);
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | TutorialDifficulty>('all');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [advisorMessages, setAdvisorMessages] = useState<AdvisorChatMessage[]>([]);
  const advisorMessagesEndRef = useRef<HTMLDivElement>(null);

  const [geoPrompt, setGeoPrompt] = useState('');
  const [geoFormatPref, setGeoFormatPref] = useState<'auto' | CodeEditorLanguage>('auto');
  const [geoLoading, setGeoLoading] = useState(false);
  const [geometryMessages, setGeometryMessages] = useState<AdvisorChatMessage[]>([]);
  const geometryMessagesEndRef = useRef<HTMLDivElement>(null);
  const [geoResult, setGeoResult] = useState<{
    title: string;
    summary: string;
    format: CodeEditorLanguage;
    code: string;
    evaluation: CodeEvaluationResult;
  } | null>(null);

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

  useEffect(() => {
    const messagesEnd =
      tab === 'geometry'
        ? geometryMessagesEndRef.current
        : advisorMessagesEndRef.current;
    messagesEnd?.scrollIntoView?.({ behavior: 'smooth' });
  }, [advisorMessages.length, geometryMessages.length, loading, geoLoading, tab]);

  if (!isOpen) return null;

  const quickPrompts = [
    '¿Cuál es la mejor forma de modelar un personaje orgánico?',
    '¿Cómo uso el modificador Boolean para recortar geometría?',
    '¿Cómo creo un material PBR con relieve y rugosidad?',
    '¿Qué diferencia hay entre Subdivision y Multiresolución para esculpir?',
  ];

  const quickGeometryPrompts = [
    'Una mesa moderna de comedor con 4 patas metálicas',
    'Un arco arquitectónico clásico con dos columnas y dintel',
    'Una escalera en espiral de 14 peldaños alrededor de un eje',
    'Un satélite estilizado con paneles solares y antena parabólica',
  ];

  const handleAsk = async (questionText?: string) => {
    const query = (questionText ?? prompt).trim();
    if (!query || loading) return;

    const chatHistory = advisorMessages.slice(-8).map(({ role, text }) => ({
      role,
      text,
    }));
    setAdvisorMessages((messages) => [
      ...messages,
      createAdvisorMessage('user', query),
    ]);
    setPrompt('');
    setLoading(true);

    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const answer =
          answerTutorialQuestionOffline(query, {
            selectedObject,
            workMode,
            sceneObjects,
          });
        setAdvisorMessages((messages) => [
          ...messages,
          createAdvisorMessage(
            'assistant',
            `${answer}\n\nModo sin conexión — guía local de LOOPA.`,
          ),
        ]);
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
        body: JSON.stringify({ prompt: query, projectContext, chatHistory }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Servicio remoto no disponible');
      }

      if (typeof data.advice !== 'string' || !data.advice.trim()) {
        throw new Error('El asesor IA no devolvió una respuesta.');
      }
      setAdvisorMessages((messages) => [
        ...messages,
        createAdvisorMessage('assistant', data.advice.trim()),
      ]);
    } catch (err) {
      const message =
        err instanceof Error
          ? `No se pudo obtener respuesta de la IA: ${err.message}`
          : 'No se pudo obtener respuesta de la IA. Comprueba la conexión y la configuración del servidor.';
      setAdvisorMessages((messages) => [
        ...messages,
        createAdvisorMessage('assistant', message, true),
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateGeometry = async (customText?: string) => {
    const query = (customText ?? geoPrompt).trim();
    if (!query || geoLoading) return;

    const chatHistory = geometryMessages.slice(-8).map(({ role, text }) => ({
      role,
      text,
    }));
    const currentCode = geoResult?.code;
    const currentLanguage = geoResult?.format;
    setGeometryMessages((messages) => [
      ...messages,
      createAdvisorMessage('user', query),
    ]);
    setGeoPrompt('');
    setGeoLoading(true);
    setGeoResult(null);

    try {
      const res = await fetch('/api/ai/generate-geometry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          targetFormat: geoFormatPref,
          chatHistory,
          ...(currentCode
            ? {
                currentCode,
                currentLanguage,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo generar la geometría.');
      }

      const format: CodeEditorLanguage =
        data.format === 'javascript' ? 'javascript' : 'json';
      const code = typeof data.code === 'string' ? data.code : '';
      const evaluation = await evaluateLoopaCode(format, code);
      if (!evaluation.ok || evaluation.parts.length === 0) {
        throw new Error(
          evaluation.errors[0] || 'La geometría generada no pudo convertirse en malla válida.',
        );
      }

      setGeoResult({
        title: typeof data.title === 'string' && data.title.trim() ? data.title : evaluation.title,
        summary:
          typeof data.summary === 'string' && data.summary.trim()
            ? data.summary
            : `Geometría "${evaluation.title}" lista para convertir a escena.`,
        format,
        code,
        evaluation,
      });
      setGeometryMessages((messages) => [
        ...messages,
        createAdvisorMessage(
          'assistant',
          `${typeof data.summary === 'string' && data.summary.trim() ? data.summary.trim() : `Generé ${evaluation.title}.`} Puedes revisar la vista previa y añadirlo al proyecto.`,
        ),
      ]);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error generando geometría 3D con IA.';
      setGeometryMessages((messages) => [
        ...messages,
        createAdvisorMessage('assistant', message, true),
      ]);
    } finally {
      setGeoLoading(false);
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
              ) : tab === 'geometry' ? (
                <Box className="w-5 h-5 text-[#60a5fa]" />
              ) : (
                <Bot className="w-5 h-5 text-[#5ecd6e]" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {tab === 'academy'
                  ? 'Academia LOOPA'
                  : tab === 'geometry'
                    ? 'Chat IA 3D'
                    : 'LOOPA AI Advisor'}
              </h2>
              <p className="text-[11px] text-[#9ca3af]">
                {tab === 'academy'
                  ? 'Aprende modelado 3D paso a paso guiado sobre la interfaz real'
                  : tab === 'geometry'
                    ? 'Conversa con LOOPA para crear y ajustar modelos 3D'
                    : 'Asesor inteligente para herramientas y flujo de trabajo en LOOPA'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {/* Clean Mode Tabs */}
            <div
              role="tablist"
              aria-label="Secciones de LOOPA AI Advisor"
              className="flex flex-wrap items-center rounded-lg bg-[#111318] border border-[#282e3b] p-0.5"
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
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'geometry'}
                data-testid="advisor-tab-geometry"
                onClick={() => setTab('geometry')}
                className={`min-h-[34px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  tab === 'geometry'
                    ? 'bg-[#60a5fa] text-[#0a1019]'
                    : 'text-[#9ca3af] hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Chat IA 3D</span>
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
        ) : tab === 'geometry' ? (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-4 cad-scroll">
              <div className="rounded-lg bg-[#11151d] border border-[#273245] p-3 text-xs text-[#cbd5e1] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#60a5fa] shrink-0" />
                  <span>
                    Describe en lenguaje natural cualquier modelo u objeto 3D. Se generará en formato LOOPA Code listo para convertirse en malla editable.
                  </span>
                </div>
                <select
                  aria-label="Formato de generación"
                  value={geoFormatPref}
                  onChange={(e) =>
                    setGeoFormatPref(e.target.value as 'auto' | CodeEditorLanguage)
                  }
                  className="h-8 px-2.5 rounded-lg bg-[#0d1016] border border-[#2d3748] text-[11px] text-white outline-none"
                >
                  <option value="auto">Formato automático</option>
                  <option value="json">Estructura JSON 3D</option>
                  <option value="javascript">Código procedural JS</option>
                </select>
              </div>

              {geometryMessages.length === 0 && !geoLoading && (
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-[#9ca3af] flex items-center gap-1">
                    <Lightbulb className="w-3.5 h-3.5 text-[#fbbf24]" />
                    <span>Empieza una conversación sobre el modelo que necesitas:</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {quickGeometryPrompts.map((qp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setGeoPrompt(qp);
                          void handleGenerateGeometry(qp);
                        }}
                        className="text-left p-2.5 rounded-lg bg-[#1b202a] hover:bg-[#232a38] border border-[#2b3342] text-xs text-[#e4e6eb] transition-colors leading-snug"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3" aria-live="polite">
                {geometryMessages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                        message.role === 'user'
                          ? 'bg-blue-500/15 text-blue-50'
                          : message.isError
                            ? 'border border-rose-400/30 bg-rose-950/30 text-rose-100'
                            : 'border border-[#2e3a4e] bg-[#12161f] text-[#e4e6eb]'
                      }`}
                      data-testid={`geometry-chat-${message.role}`}
                    >
                      {message.role === 'assistant' && (
                        <span className="mb-1 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-blue-300">
                          <Sparkles className="h-3 w-3" />
                          LOOPA IA
                        </span>
                      )}
                      {message.text}
                    </div>
                  </div>
                ))}
                {geoLoading && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 rounded-xl border border-blue-400/20 bg-blue-400/5 px-3 py-2.5 text-xs text-blue-100">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      LOOPA está pensando y modelando…
                    </div>
                  </div>
                )}
                <div ref={geometryMessagesEndRef} />
              </div>

              {geoResult && (
                <div
                  data-testid="advisor-geometry-result"
                  className="rounded-xl bg-[#12161f] border border-[#2e3a4e] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#5ecd6e]" />
                        <span>{geoResult.title}</span>
                        <span className="px-2 py-0.5 rounded bg-[#1b2638] text-[10px] font-mono text-[#93c5fd] uppercase">
                          {geoResult.format}
                        </span>
                      </div>
                      <p className="text-xs text-[#cbd5e1]">{geoResult.summary}</p>
                    </div>
                    <div className="text-[11px] font-mono text-[#9ca3af] flex items-center gap-3">
                      <span>{geoResult.evaluation.stats.partCount} parte(s)</span>
                      <span>{geoResult.evaluation.stats.vertexCount} vértices</span>
                      <span>{geoResult.evaluation.stats.faceCount} caras</span>
                    </div>
                  </div>

                  <pre className="max-h-52 overflow-auto rounded-lg bg-[#0b0e14] border border-[#232b3a] p-3 font-mono text-[11px] text-[#cbd5e1] cad-scroll">
                    {geoResult.code}
                  </pre>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {onOpenInLoopaCode && (
                      <button
                        type="button"
                        data-testid="advisor-open-in-code-btn"
                        onClick={() => {
                          onOpenInLoopaCode(geoResult.format, geoResult.code);
                          onClose();
                        }}
                        className="h-9 px-3.5 rounded-lg bg-[#1d2534] hover:bg-[#273247] border border-[#384660] text-xs font-semibold text-[#93c5fd] flex items-center gap-1.5 transition-colors"
                      >
                        <Code2 className="w-4 h-4" />
                        <span>Abrir y previsualizar en LOOPA Code</span>
                      </button>
                    )}

                    {onCommitGeneratedGeometry && (
                      <button
                        type="button"
                        data-testid="advisor-commit-geometry-btn"
                        onClick={() => {
                          onCommitGeneratedGeometry(geoResult.evaluation);
                          onClose();
                        }}
                        className="h-9 px-4 rounded-lg bg-[#5ecd6e] hover:bg-[#4bc05b] text-[#0d1213] text-xs font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <Box className="w-4 h-4" />
                        <span>Convertir a geometría 3D en escena</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleGenerateGeometry();
              }}
              className="p-3 bg-[#1a1e27] border-t border-[#2e3442] flex items-center gap-2"
            >
              <input
                type="text"
                data-testid="advisor-geometry-input"
                value={geoPrompt}
                onChange={(e) => setGeoPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                aria-label="Escribe un mensaje para LOOPA IA"
                placeholder="Escribe qué quieres modelar o cambiar…"
                className="flex-1 h-9 px-3 rounded-lg bg-[#111318] border border-[#2e3442] text-xs text-white placeholder-[#6b7280] outline-none focus:border-[#60a5fa]"
              />
              <button
                type="submit"
                data-testid="advisor-geometry-submit"
                disabled={geoLoading || !geoPrompt.trim()}
                className="h-9 px-4 rounded-lg bg-[#60a5fa] hover:bg-[#3b82f6] disabled:opacity-50 text-[#09101a] font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <span>Enviar</span>
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </form>
          </>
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

              {advisorMessages.length === 0 && !loading && (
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

              <div className="space-y-3" aria-live="polite">
                {advisorMessages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                        message.role === 'user'
                          ? 'bg-emerald-500/15 text-emerald-50'
                          : message.isError
                            ? 'border border-rose-400/30 bg-rose-950/30 text-rose-100'
                            : 'border border-[#343e52] bg-[#13161d] text-[#e4e6eb]'
                      }`}
                      data-testid={`advisor-chat-${message.role}`}
                    >
                      {message.role === 'assistant' && (
                        <span className="mb-1 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300">
                          <Sparkles className="h-3 w-3" />
                          LOOPA AI
                        </span>
                      )}
                      {message.text}
                    </div>
                  </div>
                ))}
                {loading && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3 py-2.5 text-xs text-emerald-100">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      LOOPA está pensando…
                    </div>
                  </div>
                )}
                <div ref={advisorMessagesEndRef} />
              </div>

            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleAsk();
              }}
              className="p-3 bg-[#1a1e27] border-t border-[#2e3442] flex items-center gap-2"
            >
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                aria-label="Escribe un mensaje para LOOPA AI"
                placeholder="¿Qué te gustaría lograr o qué herramienta necesitas?"
                className="flex-1 h-9 px-3 rounded-lg bg-[#111318] border border-[#2e3442] text-xs text-white placeholder-[#6b7280] outline-none focus:border-[#5ecd6e]"
              />
              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="h-9 px-4 rounded-lg bg-[#5ecd6e] hover:bg-[#4bc05b] disabled:opacity-50 text-[#111317] font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <span>Enviar</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
