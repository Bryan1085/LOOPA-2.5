import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clipboard,
  CloudUpload,
  Code2,
  Database,
  Download,
  ImagePlus,
  LoaderCircle,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  applyLocalGeometryEdit,
  createProceduralGeometryDesign,
  generateLocalGeometry,
  type LocalGeometryDesign,
} from '../core/code/localGeometryGenerator';
import { serializeLoopaCodeModel } from '../core/code/codeTransfer';
import {
  AI_PROVIDERS_CATALOG,
  type AiProviderId,
  type CodeApiProviderStatus,
} from '../core/code/aiProvidersCatalog';
import {
  fetchCodeGenerationStatus,
  generateLoopaCodeOnline,
} from '../core/code/codeGenerationClient';
import { evaluateLoopaCode } from '../core/code/codeSandbox';
import { LOOPA_CODE_TEMPLATES } from '../core/code/codeTemplates';
import {
  deleteLearnedModel,
  fetchLearnedModels,
  fetchPublicLearnedModels,
  findStrongLearnedMatch,
  getLearnedModelsRevision,
  incrementLearnedModelUsage,
  reconstructDesignFromLearnedModelAsync,
  selectRelevantLearnedExamples,
  uploadLearnedModel,
  type LearnedModelRecord,
  type UploadLearnedModelInput,
} from '../core/firebase/learnedModelsService';
import { useFirebaseAuth } from '../core/firebase/useFirebaseAuth';
import type { ViewportDisplayMode } from '../core/project/types';
import { CustomNodePreview3D } from './CustomNodePreview3D';
import { LearnedModelsModal } from './LearnedModelsModal';

const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_REFERENCE_IMAGE_COUNT = 4;
const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
  modelLabel?: string;
}

interface ReferenceImage {
  id: string;
  file: File;
  name: string;
  url: string;
}

interface CodeApiStatus {
  available: boolean;
  supportsImages: boolean;
  activeDefault?: { provider: AiProviderId; model: string } | null;
  providers?: CodeApiProviderStatus[];
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer la imagen de referencia.'));
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen de referencia.'));
    reader.readAsDataURL(file);
  });
}

function messageId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function LoopaCodeWebPage() {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const imageUrlsRef = useRef(new Set<string>());
  const [prompt, setPrompt] = useState('');
  const [design, setDesign] = useState<LocalGeometryDesign | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [referenceImages, setReferenceImages] = useState<ReferenceImage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [codeApiStatus, setCodeApiStatus] = useState<CodeApiStatus>({
    available: false,
    supportsImages: false,
    activeDefault: null,
    providers: [],
  });
  const [selectedAiChoice, setSelectedAiChoice] = useState<string>('auto');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { authReady, user, isSigningIn, authError, signIn, signOut } =
    useFirebaseAuth();
  const [cloudModels, setCloudModels] = useState<LearnedModelRecord[]>([]);
  const [isLoadingCloudModels, setIsLoadingCloudModels] = useState(false);
  const [cloudDbError, setCloudDbError] = useState<string | null>(null);
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [dbModalTab, setDbModalTab] = useState<'library' | 'upload'>('library');
  const lastCloudSyncAtRef = useRef<number>(0);
  const cloudSyncRevisionRef = useRef<number>(-1);
  const [viewerDisplayMode, setViewerDisplayMode] =
    useState<ViewportDisplayMode>('material');

  useEffect(
    () => () => {
      for (const url of imageUrlsRef.current) URL.revokeObjectURL(url);
      imageUrlsRef.current.clear();
    },
    [],
  );

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') {
      setCodeApiStatus({
        available: false,
        supportsImages: false,
        activeDefault: null,
        providers: [],
      });
      return () => {
        active = false;
      };
    }
    void fetchCodeGenerationStatus()
      .then((status) => {
        if (!active) return;
        setCodeApiStatus({
          available: status.available,
          supportsImages: status.supportsImages,
          activeDefault: status.activeDefault ?? null,
          providers: status.providers ?? [],
        });
      })
      .catch(() => {
        if (active) {
          setCodeApiStatus({
            available: false,
            supportsImages: false,
            activeDefault: null,
            providers: [],
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshCloudModels = async () => {
    setIsLoadingCloudModels(true);
    setCloudDbError(null);
    try {
      const records =
        authReady && user
          ? await fetchLearnedModels(user.uid)
          : await fetchPublicLearnedModels(50);
      setCloudModels(records);
      lastCloudSyncAtRef.current = Date.now();
      cloudSyncRevisionRef.current = getLearnedModelsRevision();
    } catch (loadErr) {
      setCloudDbError(
        loadErr instanceof Error
          ? loadErr.message
          : 'No se pudo cargar la base de datos de modelos.',
      );
    } finally {
      setIsLoadingCloudModels(false);
    }
  };

  useEffect(() => {
    void refreshCloudModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  useEffect(() => {
    if (typeof window === 'undefined' || cloudModels.length === 0 || design) return;
    const targetId = new URLSearchParams(window.location.search).get('learnedModel');
    if (!targetId) return;
    const target = cloudModels.find((m) => m.id === targetId);
    if (!target) return;
    void reconstructDesignFromLearnedModelAsync(target).then((next) => {
      if (!next) return;
      setDesign(next);
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: 'assistant',
          text: `Cargué "${next.name}" desde la biblioteca pública (referencia: "${target.prompt}"). Puedes pedirme ajustes o descargarlo para LOOPA.`,
        },
      ]);
      setNotice(`Modelo "${next.name}" cargado desde /library.`);
    });
  }, [cloudModels, design]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (files.length === 0) return;
    if (referenceImages.length + files.length > MAX_REFERENCE_IMAGE_COUNT) {
      setError(`Adjunta hasta ${MAX_REFERENCE_IMAGE_COUNT} imágenes.`);
      return;
    }
    const unsupported = files.find((file) => !SUPPORTED_IMAGE_TYPES.has(file.type));
    if (unsupported) {
      setError('Usa imágenes JPG, PNG o WebP.');
      return;
    }
    if (files.some((file) => file.size > MAX_IMAGE_BYTES)) {
      setError('Cada imagen debe pesar 1 MB o menos.');
      return;
    }
    const totalBytes =
      files.reduce((total, file) => total + file.size, 0) +
      referenceImages.reduce((total, image) => total + image.file.size, 0);
    if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
      setError('El total de imágenes no puede superar 4 MB.');
      return;
    }

    const newImages = files.map((file) => {
      const url = URL.createObjectURL(file);
      imageUrlsRef.current.add(url);
      return {
        id: messageId(),
        file,
        name: file.name,
        url,
      };
    });
    setReferenceImages((current) => [...current, ...newImages]);
    setError(null);
    setNotice(
      codeApiStatus.available && codeApiStatus.supportsImages
        ? `${newImages.length} imagen(es) lista(s). Se enviarán al proveedor configurado solo al enviar la solicitud.`
        : `${newImages.length} imagen(es) listas como referencia visual. El generador actual no las analiza ni las sube.`,
    );
  };

  const handleRemoveImage = (image: ReferenceImage) => {
    URL.revokeObjectURL(image.url);
    imageUrlsRef.current.delete(image.url);
    setReferenceImages((current) =>
      current.filter((item) => item.id !== image.id),
    );
  };

  const providersCatalog: CodeApiProviderStatus[] =
    codeApiStatus.providers && codeApiStatus.providers.length > 0
      ? codeApiStatus.providers
      : AI_PROVIDERS_CATALOG.map((p) => ({ ...p, configured: false }));

  const parsedAiChoice =
    selectedAiChoice !== 'auto' && selectedAiChoice.includes('::')
      ? (() => {
          const [prov, ...rest] = selectedAiChoice.split('::');
          return {
            provider: prov as AiProviderId,
            model: rest.join('::'),
          };
        })()
      : null;

  const selectedProviderMeta = parsedAiChoice
    ? providersCatalog.find((p) => p.id === parsedAiChoice.provider) ?? null
    : codeApiStatus.activeDefault
      ? providersCatalog.find((p) => p.id === codeApiStatus.activeDefault?.provider) ?? null
      : null;

  const selectedModelMeta =
    selectedProviderMeta && (parsedAiChoice || codeApiStatus.activeDefault)
      ? selectedProviderMeta.models.find(
          (m) =>
            m.id ===
            (parsedAiChoice?.model ?? codeApiStatus.activeDefault?.model),
        ) ?? null
      : null;

  const activeSupportsImages =
    selectedModelMeta?.supportsImages ?? codeApiStatus.supportsImages;

  const handleSend = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const request = prompt.trim();
    if (!request || isSending) return;

    setIsSending(true);
    setPrompt('');
    setError(null);
    setNotice(null);
    setMessages((current) => [
      ...current,
      { id: messageId(), role: 'user', text: request },
    ]);

    try {
      if (
        parsedAiChoice &&
        selectedProviderMeta &&
        codeApiStatus.providers &&
        codeApiStatus.providers.length > 0 &&
        !selectedProviderMeta.configured
      ) {
        throw new Error(
          `${selectedProviderMeta.label} no está conectado aún. Agrega ${selectedProviderMeta.envVarName} en Settings > Secrets (o en .env en el servidor).`,
        );
      }
      if (
        referenceImages.length > 0 &&
        codeApiStatus.available &&
        !activeSupportsImages
      ) {
        throw new Error('El modelo de IA seleccionado no admite imágenes de referencia.');
      }
      let activeCloudModels = cloudModels;
      const currentRevision = getLearnedModelsRevision();
      const cloudCacheStale =
        activeCloudModels.length === 0 ||
        currentRevision !== cloudSyncRevisionRef.current ||
        Date.now() - lastCloudSyncAtRef.current > 30_000;
      if (cloudCacheStale) {
        try {
          const refreshed =
            authReady && user
              ? await fetchLearnedModels(user.uid)
              : await fetchPublicLearnedModels(50);
          activeCloudModels = refreshed;
          setCloudModels(refreshed);
          lastCloudSyncAtRef.current = Date.now();
          cloudSyncRevisionRef.current = currentRevision;
        } catch {
          // Keep going gracefully with cached models without blocking generation
        }
      }

      const relevantExamples =
        activeCloudModels.length > 0
          ? selectRelevantLearnedExamples(activeCloudModels, request, 6)
          : [];
      const isChristmasPrompt =
        /\b(navidad|navidena|navideno|christmas|xmas)\b/i.test(
          request
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, ''),
        );
      let nextDesign: LocalGeometryDesign | null;
      if (codeApiStatus.available) {
        nextDesign = await generateLoopaCodeOnline({
          prompt: request,
          ...(parsedAiChoice
            ? {
                provider: parsedAiChoice.provider,
                model: parsedAiChoice.model,
              }
            : {}),
          ...(design ? { currentModel: design } : {}),
          ...(relevantExamples.length > 0
            ? { learnedExamples: relevantExamples }
            : {}),
          ...(referenceImages.length > 0 && activeSupportsImages
            ? {
                referenceImages: await Promise.all(
                  referenceImages.map(async (image) => ({
                    name: image.name,
                    mimeType: image.file.type,
                    dataUrl: await readFileAsDataUrl(image.file),
                  })),
                ),
              }
            : {}),
        });
      } else if (!design && isChristmasPrompt) {
        const christmasTpl = LOOPA_CODE_TEMPLATES.find(
          (t) => t.id === 'js-christmas-scene',
        );
        if (christmasTpl) {
          const evalRes = await evaluateLoopaCode('javascript', christmasTpl.code);
          nextDesign =
            evalRes.ok && evalRes.parts.length > 0
              ? createProceduralGeometryDesign({
                  id: `christmas_${Date.now().toString(36)}`,
                  name: evalRes.title,
                  summary:
                    'Escena navideña procedural generada con lathe, sweep, loft, mirror y displace.',
                  language: 'javascript',
                  proceduralCode: christmasTpl.code,
                  previewParts: evalRes.parts,
                })
              : generateLocalGeometry(request);
        } else {
          nextDesign = generateLocalGeometry(request);
        }
      } else if (!design) {
        const strongMatch = findStrongLearnedMatch(activeCloudModels, request);
        const learnedDesign = strongMatch
          ? await reconstructDesignFromLearnedModelAsync(strongMatch)
          : null;
        nextDesign = learnedDesign ?? generateLocalGeometry(request);
      } else {
        nextDesign = applyLocalGeometryEdit(design, request);
      }
      if (codeApiStatus.available && relevantExamples.length > 0) {
        const usedIds = relevantExamples
          .map((ex) => ex.id)
          .filter((id): id is string => Boolean(id));
        if (usedIds.length > 0) {
          void incrementLearnedModelUsage(usedIds)
            .then(() => {
              setCloudModels((prev) =>
                prev.map((m) =>
                  usedIds.includes(m.id)
                    ? { ...m, learnedUsageCount: m.learnedUsageCount + 1 }
                    : m,
                ),
              );
            })
            .catch(() => {});
        }
      }
      const usedModelBadge = codeApiStatus.available
        ? selectedModelMeta?.label ?? selectedProviderMeta?.shortLabel ?? 'IA'
        : 'Local';
      setDesign(nextDesign);
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: 'assistant',
          modelLabel: usedModelBadge,
          text: nextDesign
            ? nextDesign.summary
            : 'Diseño retirado de esta conversación.',
        },
      ]);
      setNotice(
        nextDesign
          ? relevantExamples.length > 0
            ? `Vista previa lista (${usedModelBadge}) usando ${relevantExamples.length} modelo(s) aprendido(s) de la BD.`
            : `Vista previa lista (${usedModelBadge}). Puedes seguir editándola o exportar el paquete para LOOPA.`
          : 'El diseño se quitó de esta conversación.',
      );
    } catch (generationError) {
      const message =
        generationError instanceof Error
          ? generationError.message
          : 'No se pudo procesar la solicitud.';
      setMessages((current) => [
        ...current,
        { id: messageId(), role: 'assistant', text: message, error: true },
      ]);
      setError(message);
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyModel = async () => {
    if (!design) return;
    try {
      await navigator.clipboard.writeText(serializeLoopaCodeModel(design));
      setNotice(
        'Código copiado. Abre LOOPA Suite, ve a LOOPA CODE y usa “Importar código”.',
      );
      setError(null);
    } catch {
      setError(
        'El navegador no permitió copiar. Usa “Descargar JSON” o selecciona el código manualmente.',
      );
    }
  };

  const handleDownloadModel = () => {
    if (!design) return;
    const blob = new Blob([serializeLoopaCodeModel(design)], {
      type: 'application/json',
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${design.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-loopa-code.json`;
    link.click();
    URL.revokeObjectURL(objectUrl);
    setNotice('Paquete JSON descargado.');
    setError(null);
  };

  return (
    <div className="loopa-code-web-page flex min-h-screen flex-col bg-[#0b0d12] text-slate-100">
      <header
        style={{ paddingTop: 'calc(0.75rem + 2mm + env(safe-area-inset-top, 0px))' }}
        className="flex min-h-16 items-center justify-between border-b border-[#252a35] bg-[#11141a] px-4 py-3 sm:px-8"
      >
        <a href="/code" className="flex items-center gap-3" aria-label="LOOPA CODE Web">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
            <Code2 className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-bold tracking-wide">LOOPA CODE</span>
            <span className="block text-[10px] text-slate-500">Web · beta local</span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          <a
            href="/library"
            className="flex items-center gap-1.5 rounded-lg border border-cyan-400/30 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/10 whitespace-nowrap"
          >
            BD Pública Web
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={() => {
              setDbModalTab('library');
              setDbModalOpen(true);
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap ${
              user
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                : 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>{`Base de Datos (${cloudModels.length})`}</span>
          </button>
          <a
            href="/"
            className="flex items-center gap-2 rounded-lg border border-[#303642] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#202630] whitespace-nowrap"
          >
            Abrir LOOPA Suite
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col px-3 py-4 sm:px-6 sm:py-6">
        <section className="mb-5">
          <p className="text-[11px] font-medium text-slate-400">
            Generador local activo ·{' '}
            {codeApiStatus.available ? 'IA online conectada' : 'IA online no configurada'} ·{' '}
            <span className="tabular-nums">{cloudModels.length}</span> modelos aprendidos
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Convierte ideas en modelos para LOOPA
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
            Describe una forma, revisa su vista previa 3D y lleva el modelo a LOOPA
            Suite copiando su código o descargando un paquete JSON.
          </p>
        </section>

        <div className="grid min-h-[620px] flex-1 gap-4 lg:grid-cols-[minmax(320px,0.82fr)_minmax(420px,1.18fr)]">
          <section className="flex min-h-[500px] flex-col overflow-hidden rounded-2xl border border-[#252a35] bg-[#11141a]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252a35] px-4 py-3">
              <div>
                <h2 className="text-sm font-bold">Chat de diseño</h2>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Elige Tripo AI (3D directo), Gemini, ChatGPT, Claude, DeepSeek, Groq o Grok.
                </p>
              </div>
              <select
                aria-label="Modelo de IA"
                value={selectedAiChoice}
                onChange={(event) => setSelectedAiChoice(event.target.value)}
                className="h-9 max-w-[230px] rounded-lg border border-[#303642] bg-[#0b0e14] px-2.5 text-[11px] font-medium text-slate-200 outline-none focus:border-cyan-400/60"
                title="Elegir modelo de IA para modelado 3D"
              >
                <option value="auto">
                  {codeApiStatus.activeDefault
                    ? `Automático · ${codeApiStatus.activeDefault.model}`
                    : 'Automático · IA del servidor'}
                </option>
                {providersCatalog.map((provider) => (
                  <optgroup
                    key={provider.id}
                    label={`${provider.label} ${
                      provider.configured
                        ? '(conectado)'
                        : `(falta ${provider.envVarName})`
                    }`}
                  >
                    {provider.models.map((modelOption) => (
                      <option
                        key={`${provider.id}::${modelOption.id}`}
                        value={`${provider.id}::${modelOption.id}`}
                      >
                        {modelOption.label}
                        {provider.configured ? '' : ' · sin clave'}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {parsedAiChoice &&
              selectedProviderMeta &&
              codeApiStatus.providers &&
              codeApiStatus.providers.length > 0 &&
              !selectedProviderMeta.configured && (
                <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-2 text-[11px] text-amber-200">
                  {selectedProviderMeta.label} requiere configurar{' '}
                  <strong>{selectedProviderMeta.envVarName}</strong> en Settings &gt; Secrets (o en .env) para usarse en el servidor.
                </div>
              )}

            <div
              className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
              aria-live="polite"
            >
              {messages.length === 0 ? (
                <div className="flex h-full min-h-60 flex-col items-center justify-center text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-300">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-sm font-bold">¿Qué quieres modelar?</h3>
                  <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
                    Describe cualquier modelo o pieza 3D. La IA aprende de los diseños y archivos subidos a la base de datos pública.
                  </p>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                        message.role === 'user'
                          ? 'bg-cyan-500/15 text-cyan-50'
                          : message.error
                            ? 'border border-rose-400/20 bg-rose-950/30 text-rose-100'
                            : 'border border-[#252a35] bg-[#171b23] text-slate-300'
                      }`}
                    >
                      {message.role === 'assistant' && message.modelLabel && (
                        <span className="mb-1 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-cyan-300">
                          <Sparkles className="h-3 w-3" />
                          {message.modelLabel}
                        </span>
                      )}
                      {message.text}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="border-t border-[#252a35] bg-[#0e1117] p-3"
            >
              {referenceImages.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2 rounded-lg border border-[#303642] bg-[#171b23] p-2">
                  {referenceImages.map((image) => (
                    <div
                      key={image.id}
                      className="flex min-w-0 items-center gap-2 rounded-lg bg-[#0e1117] p-1.5"
                    >
                      <img
                        src={image.url}
                        alt={`Referencia seleccionada: ${image.name}`}
                        className="h-12 w-12 rounded object-cover"
                      />
                      <div className="max-w-32 min-w-0">
                        <p className="truncate text-[10px] font-semibold text-slate-200">
                          {image.name}
                        </p>
                        <p className="text-[9px] text-amber-200">
                          {codeApiStatus.available && activeSupportsImages
                            ? 'Se enviará al proveedor.'
                            : 'Solo local; no se envía.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(image)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10"
                        aria-label={`Quitar imagen ${image.name}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleImageChange}
              />
              <label htmlFor="loopa-code-web-prompt" className="sr-only">
                Describe el modelo 3D
              </label>
              <div className="flex items-end gap-2 rounded-xl border border-[#303642] bg-[#090c11] p-2 focus-within:border-cyan-400/60">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-[#202630] hover:text-cyan-200"
                  aria-label="Adjuntar imágenes de referencia"
                  title={
                    activeSupportsImages
                      ? 'Adjuntar imágenes de referencia'
                      : 'Adjuntar imágenes (el modelo seleccionado solo usa texto)'
                  }
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <textarea
                  id="loopa-code-web-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={2}
                  maxLength={4000}
                  placeholder={
                    design
                      ? codeApiStatus.available
                        ? 'Pide un cambio para el modelo…'
                        : 'Pide un cambio local para el modelo…'
                      : 'Describe un modelo sencillo…'
                  }
                  className="max-h-36 min-h-12 min-w-0 flex-1 resize-y bg-transparent p-2 text-xs leading-relaxed outline-none placeholder:text-slate-600"
                />
                <button
                  type="submit"
                  disabled={!prompt.trim() || isSending}
                  className="flex h-10 shrink-0 items-center justify-center rounded-lg bg-cyan-500 px-3 text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Enviar solicitud"
                >
                  {isSending ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-right text-[9px] text-slate-600">
                {codeApiStatus.available
                  ? 'Solicitud enviada al proveedor configurado en el servidor'
                  : 'Modo local: solo recetas compatibles · sin llamadas externas'}
              </p>
            </form>
          </section>

          <section className="flex min-h-[500px] flex-col overflow-hidden rounded-2xl border border-[#252a35] bg-[#11141a]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252a35] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">
                  {design ? `Vista previa · ${design.name}` : 'Vista previa 3D'}
                </h2>
                <p className="mt-1 text-[10px] text-slate-500">
                  {design
                    ? `${design.mesh.vertices.length} vértices · ${design.mesh.faces.length} caras`
                    : 'El modelo aparecerá aquí cuando envíes una descripción.'}
                </p>
              </div>
              {design && (
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDbModalTab('upload');
                      setDbModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    Subir a BD
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyModel()}
                    className="flex items-center gap-1.5 rounded-lg border border-[#3b4352] px-3 py-2 text-[10px] font-semibold text-slate-200 hover:bg-[#202630]"
                  >
                    <Clipboard className="h-3.5 w-3.5" />
                    Copiar código
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadModel}
                    className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-[10px] font-bold text-slate-950 hover:bg-cyan-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar JSON
                  </button>
                </div>
              )}
            </div>

            <div className="min-h-[320px] flex-1">
              <CustomNodePreview3D
                mesh={design?.mesh ?? null}
                previewParts={design?.previewParts ?? null}
                displayMode={
                  design?.previewParts?.some((part) => Boolean(part.color))
                    ? viewerDisplayMode
                    : undefined
                }
                onSelectDisplayMode={setViewerDisplayMode}
                className="h-full min-h-[320px]"
                emptyLabel="Describe una forma compatible para generar la vista previa."
              />
            </div>

            {design && (
              <details className="max-h-64 shrink-0 border-t border-[#252a35]">
                <summary className="cursor-pointer px-4 py-2.5 text-[10px] font-semibold text-slate-400">
                  Ver paquete JSON transferible
                </summary>
                <textarea
                  readOnly
                  value={serializeLoopaCodeModel(design)}
                  className="h-40 w-full resize-y border-t border-[#252a35] bg-[#090c11] p-3 font-mono text-[10px] text-slate-300 outline-none"
                  aria-label="Código JSON del modelo"
                />
              </details>
            )}
          </section>
        </div>

        <section className="mt-4 grid gap-3 rounded-xl border border-[#252a35] bg-[#11141a] p-4 text-[11px] leading-relaxed text-slate-400 sm:grid-cols-3">
          <p>
            <strong className="text-slate-200">Para llevarlo a LOOPA:</strong>{' '}
            copia el paquete, abre LOOPA Suite &gt; LOOPA CODE &gt; Importar código.
          </p>
          <p>
            <strong className="text-slate-200">Privacidad:</strong> no hay cuentas ni
            enlaces guardados.{' '}
            {codeApiStatus.available && codeApiStatus.supportsImages
              ? 'Las imágenes se envían al proveedor configurado al generar.'
              : 'Las imágenes se mantienen en el navegador y no se envían.'}
          </p>
          <p>
            <strong className="text-slate-200">IA online:</strong>{' '}
            {codeApiStatus.available
              ? codeApiStatus.supportsImages
                ? 'el proveedor acepta texto e imágenes.'
                : 'el proveedor acepta texto; imágenes no disponibles.'
              : 'falta configurar un proveedor en el servidor.'}
          </p>
        </section>
      </main>

      {(error || notice) && (
        <div
          className={`fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-3 py-2 text-xs shadow-xl ${
            error
              ? 'border-rose-400/30 bg-[#241417] text-rose-100'
              : 'border-emerald-400/30 bg-[#10201a] text-emerald-100'
          }`}
          role={error ? 'alert' : 'status'}
        >
          {notice && !error && <Check className="h-3.5 w-3.5 shrink-0" />}
          <span>{error || notice}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
            }}
            className="rounded p-1 hover:bg-white/10"
            aria-label="Cerrar mensaje"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <LearnedModelsModal
        isOpen={dbModalOpen}
        initialTab={dbModalTab}
        user={user}
        authReady={authReady}
        isSigningIn={isSigningIn}
        authError={authError}
        onSignIn={signIn}
        onSignOut={signOut}
        models={cloudModels}
        isLoadingModels={isLoadingCloudModels}
        dbError={cloudDbError}
        onRefreshModels={refreshCloudModels}
        onUploadModel={async (input: UploadLearnedModelInput) => {
          const res = await uploadLearnedModel(input);
          setCloudModels((prev) => [res.record, ...prev]);
          setNotice(
            `Modelo "${res.record.name}" guardado en la base de datos para aprendizaje.`,
          );
          return res;
        }}
        onDeleteModel={async (modelId: string) => {
          await deleteLearnedModel(modelId);
          setCloudModels((prev) => prev.filter((m) => m.id !== modelId));
          setNotice('Modelo eliminado de la base de datos.');
        }}
        onPreviewModel={(nextDesign) => {
          setDesign(nextDesign);
          setNotice(`Previsualizando "${nextDesign.name}" desde la base de datos.`);
        }}
        onLoadModelToChat={(nextDesign, sourcePrompt) => {
          setDesign(nextDesign);
          setMessages((current) => [
            ...current,
            {
              id: messageId(),
              role: 'assistant',
              text: `Cargué "${nextDesign.name}" de la base de datos (referencia: "${sourcePrompt}"). Pide cambios para seguir editándolo.`,
            },
          ]);
        }}
        currentDesign={design}
        currentPromptHint={
          messages.filter((m) => m.role === 'user').at(-1)?.text ?? ''
        }
        onClose={() => setDbModalOpen(false)}
      />
    </div>
  );
}
