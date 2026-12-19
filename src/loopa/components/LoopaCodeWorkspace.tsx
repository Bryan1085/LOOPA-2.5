import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Check,
  CloudUpload,
  Code2,
  Database,
  ExternalLink,
  FileCode2,
  Eye,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Rotate3d,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  clearCodeMemory,
  loadCodeMemory,
  rememberAcceptedDesign,
  type CodeMemoryEntry,
} from '../core/code/codeMemory';
import {
  createCodeChat,
  deleteCodeChat,
  loadCodeChats,
  resetCodeChat,
  saveCodeChat,
  type CodeChat,
  type CodeChatMessage,
} from '../core/code/codeChats';
import {
  applyLocalGeometryEdit,
  createProceduralGeometryDesign,
  generateLocalGeometry,
  type LocalGeometryDesign,
} from '../core/code/localGeometryGenerator';
import { parseLoopaCodeModel } from '../core/code/codeTransfer';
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
import type {
  CodeEditorLanguage,
  CodeGeneratedPart,
} from '../core/code/codeGeometryTypes';
import type { SerializedEditableMesh } from '../core/mesh/EditableMesh';
import { EditableMesh } from '../core/mesh/EditableMesh';
import { applyObjectTransformToMesh } from '../core/mesh/operations';
import type {
  CameraProjection,
  MaterialAsset,
  SceneObjectData,
  ViewportDisplayMode,
} from '../core/project/types';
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
import { LearnedModelsModal } from './LearnedModelsModal';
import { SculptDualViewportSplit } from './SculptDualViewportSplit';
import { CustomNodePreview3D } from './CustomNodePreview3D';

const MAX_SOURCE_FILE_BYTES = 2 * 1024 * 1024;
const SUPPORTED_CODE_EXTENSIONS = new Set([
  'c',
  'cpp',
  'cs',
  'css',
  'go',
  'h',
  'html',
  'java',
  'js',
  'jsx',
  'json',
  'md',
  'php',
  'py',
  'rs',
  'sql',
  'ts',
  'tsx',
  'txt',
  'xml',
  'yaml',
  'yml',
]);

interface SourceFile {
  name: string;
  language: string;
  text: string;
}

function mergeCodeGeneratedParts(
  parts: CodeGeneratedPart[],
): SerializedEditableMesh | null {
  if (parts.length === 0) return null;

  const merged = new EditableMesh();
  for (const part of parts) {
    const transformed = applyObjectTransformToMesh(
      EditableMesh.fromJSON(part.mesh),
      part.transform,
    );
    const vertexIds = new Map<string, string>();
    for (const vertex of transformed.vertices) {
      const nextVertex = merged.addVertex(
        vertex.position[0],
        vertex.position[1],
        vertex.position[2],
      );
      vertexIds.set(vertex.id, nextVertex.id);
    }
    for (const face of transformed.faces) {
      merged.addFace(
        face.vertexIds.map((id) => vertexIds.get(id) ?? id),
        face.materialId,
      );
    }
  }
  return merged.vertices.length > 0 ? merged.toJSON() : null;
}

interface LoopaCodeWorkspaceProps {
  projectId: string;
  projectName: string;
  materials?: MaterialAsset[];
  sceneObjects?: SceneObjectData[];
  displayMode?: ViewportDisplayMode;
  xrayTransparency?: number;
  showWireframeOverlay?: boolean;
  showGrid?: boolean;
  showAxes?: boolean;
  projection?: CameraProjection;
  onSelectDisplayMode?: (mode: ViewportDisplayMode) => void;
  onChangeXrayTransparency?: (value: number) => void;
  onToggleWireframeOverlay?: () => void;
  onToggleGrid?: () => void;
  onToggleAxes?: () => void;
  onToggleProjection?: (next: CameraProjection) => void;
  onClose: () => void;
  onAddGeneratedGeometry: (
    mesh: SerializedEditableMesh,
    objectName: string,
  ) => string | null;
  onUpdateGeneratedGeometry: (
    objectId: string,
    mesh: SerializedEditableMesh,
    objectName: string,
  ) => boolean;
  onDeleteGeneratedGeometry: (objectId: string) => boolean;
}

function getLanguage(fileName: string): string {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const labels: Record<string, string> = {
    cpp: 'C++',
    cs: 'C#',
    html: 'HTML',
    java: 'Java',
    js: 'JavaScript',
    jsx: 'JavaScript JSX',
    json: 'JSON',
    md: 'Markdown',
    py: 'Python',
    rs: 'Rust',
    ts: 'TypeScript',
    tsx: 'TypeScript JSX',
    yaml: 'YAML',
    yml: 'YAML',
  };

  return labels[extension] ?? (extension ? extension.toUpperCase() : 'Texto');
}

function createMessage(
  role: CodeChatMessage['role'],
  text: string,
  isError = false,
  provider?: CodeChatMessage['provider'],
  modelLabel?: string,
): CodeChatMessage {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    createdAt: Date.now(),
    ...(isError ? { isError: true } : {}),
    ...(provider ? { provider } : {}),
    ...(modelLabel ? { modelLabel } : {}),
  };
}

function makeChatTitle(prompt: string): string {
  const title = prompt.trim().replace(/\s+/g, ' ');
  return title.length > 36 ? `${title.slice(0, 36).trimEnd()}…` : title;
}

export function LoopaCodeWorkspace({
  projectId,
  projectName,
  materials = [],
  sceneObjects = [],
  displayMode,
  xrayTransparency,
  showWireframeOverlay,
  showGrid,
  showAxes,
  projection,
  onSelectDisplayMode,
  onChangeXrayTransparency,
  onToggleWireframeOverlay,
  onToggleGrid,
  onToggleAxes,
  onToggleProjection,
  onClose,
  onAddGeneratedGeometry,
  onUpdateGeneratedGeometry,
  onDeleteGeneratedGeometry,
}: LoopaCodeWorkspaceProps) {
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [chats, setChats] = useState<CodeChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [importCode, setImportCode] = useState('');
  const [sourceFile, setSourceFile] = useState<SourceFile | null>(null);
  const [memory, setMemory] = useState<CodeMemoryEntry[]>([]);
  const [generated, setGenerated] = useState<LocalGeometryDesign | null>(null);
  const [sourcePreviewMesh, setSourcePreviewMesh] =
    useState<SerializedEditableMesh | null>(null);
  const [sourcePreviewParts, setSourcePreviewParts] = useState<
    CodeGeneratedPart[] | null
  >(null);
  const [sourcePreviewName, setSourcePreviewName] = useState<string | null>(
    null,
  );
  const [previewMaterialId, setPreviewMaterialId] = useState<string | null>(
    null,
  );
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isSourceRunning, setIsSourceRunning] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [codeApiAvailable, setCodeApiAvailable] = useState<boolean | null>(null);
  const [aiProviders, setAiProviders] = useState<CodeApiProviderStatus[]>([]);
  const [activeDefaultAi, setActiveDefaultAi] = useState<{
    provider: AiProviderId;
    model: string;
  } | null>(null);
  const [selectedAiChoice, setSelectedAiChoice] = useState<string>('auto');
  const [showGeneratedCode, setShowGeneratedCode] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { authReady, user, isSigningIn, authError, signIn, signOut } =
    useFirebaseAuth();
  const [cloudModels, setCloudModels] = useState<LearnedModelRecord[]>([]);
  const [isLoadingCloudModels, setIsLoadingCloudModels] = useState(false);
  const [cloudDbError, setCloudDbError] = useState<string | null>(null);
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [dbModalTab, setDbModalTab] = useState<'library' | 'upload'>('library');
  const lastCloudSyncAtRef = useRef<number>(0);
  const cloudSyncRevisionRef = useRef<number>(-1);

  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null;
  const linkedSceneObject = activeChat?.linkedObjectId
    ? sceneObjects.find((obj) => obj.id === activeChat.linkedObjectId) ?? null
    : null;
  const effectiveMaterialId =
    previewMaterialId ?? linkedSceneObject?.materialId ?? '__default__';
  const effectiveShading =
    linkedSceneObject?.objectType === 'mesh'
      ? linkedSceneObject.shading
      : 'flat';

  useEffect(() => {
    try {
      const loadedChats = loadCodeChats(projectId);
      if (loadedChats.length > 0) {
        setChats(loadedChats);
        setActiveChatId(loadedChats[0].id);
        setGenerated(loadedChats[0].design);
        setIsViewerOpen(Boolean(loadedChats[0].design));
      } else {
        const chat = createCodeChat(projectId);
        setChats([chat]);
        setActiveChatId(chat.id);
      }
      setMemory(loadCodeMemory(projectId));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'No se pudieron leer los datos locales de LOOPA CODE.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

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
    let active = true;
    const checkApi = async () => {
      try {
        const status = await fetchCodeGenerationStatus();
        if (!active) return;
        setCodeApiAvailable(status.available);
        if (Array.isArray(status.providers)) {
          setAiProviders(status.providers);
        }
        if (status.activeDefault) {
          setActiveDefaultAi(status.activeDefault);
        }
      } catch {
        if (active) setCodeApiAvailable(false);
      }
    };
    void checkApi();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const messagesEnd = messagesEndRef.current;
    if (messagesEnd && typeof messagesEnd.scrollIntoView === 'function') {
      messagesEnd.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeChat?.messages.length]);

  const persistChat = (chat: CodeChat) => {
    const updatedChat = { ...chat, updatedAt: Date.now() };
    const nextChats = saveCodeChat(projectId, updatedChat);
    setChats(nextChats);
    setActiveChatId(updatedChat.id);
    setGenerated(updatedChat.design);
  };

  const handleSourceFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!SUPPORTED_CODE_EXTENSIONS.has(extension)) {
      setError('Ese formato no está incluido en el lector de LOOPA CODE.');
      return;
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      setError('El archivo de código supera el límite de 2 MB.');
      return;
    }

    try {
      const text = await file.text();
      setSourceFile({ name: file.name, language: getLanguage(file.name), text });
      setSourcePreviewMesh(null);
      setSourcePreviewParts(null);
      setSourcePreviewName(null);
      setShowGeneratedCode(false);
      setError(null);
      setNotice(`Archivo ${file.name} abierto.`);
    } catch (fileError) {
      setError(
        fileError instanceof Error
          ? fileError.message
          : 'No se pudo leer el archivo de código.',
      );
    }
  };

  const handlePlaySourceFile = async () => {
    if (!sourceFile || isSourceRunning) return;

    const extension = sourceFile.name.split('.').pop()?.toLowerCase() ?? '';
    const language: CodeEditorLanguage | null =
      extension === 'json'
        ? 'json'
        : extension === 'js'
          ? 'javascript'
          : null;
    if (!language) {
      setError(
        'Solo se pueden reproducir archivos JSON o JavaScript de LOOPA CODE.',
      );
      return;
    }

    setIsSourceRunning(true);
    setError(null);
    setNotice(null);
    try {
      const evaluation = await evaluateLoopaCode(language, sourceFile.text);
      if (!evaluation.ok || evaluation.parts.length === 0) {
        throw new Error(
          evaluation.errors.join(' ') ||
            'El archivo no produjo geometría LOOPA CODE.',
        );
      }
      const mesh = mergeCodeGeneratedParts(evaluation.parts);
      if (!mesh) {
        throw new Error('El archivo no produjo una malla visible.');
      }
      setSourcePreviewMesh(mesh);
      setSourcePreviewParts(evaluation.parts);
      setSourcePreviewName(evaluation.title);
      setIsViewerOpen(true);
      setNotice(
        `Archivo ${sourceFile.name} reproducido: ${evaluation.stats.partCount} pieza(s).`,
      );
    } catch (playError) {
      setError(
        playError instanceof Error
          ? playError.message
          : 'No se pudo reproducir el archivo.',
      );
    } finally {
      setIsSourceRunning(false);
    }
  };

  const handleCreateChat = () => {
    try {
      const chat = createCodeChat(projectId);
      setChats(loadCodeChats(projectId));
      setActiveChatId(chat.id);
      setGenerated(null);
      setSourcePreviewMesh(null);
      setSourcePreviewParts(null);
      setSourcePreviewName(null);
      setPreviewMaterialId(null);
      setPrompt('');
      setIsViewerOpen(false);
      setError(null);
      setNotice('Nueva conversación creada. Los objetos del proyecto no se modificaron.');
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'No se pudo crear una conversación.',
      );
    }
  };

  const handleSelectChat = (chat: CodeChat) => {
    setActiveChatId(chat.id);
    setGenerated(chat.design);
    setSourcePreviewMesh(null);
    setSourcePreviewParts(null);
    setSourcePreviewName(null);
    setPreviewMaterialId(null);
    setIsViewerOpen(Boolean(chat.design));
    setError(null);
    setNotice(null);
  };

  const handleResetChat = () => {
    if (!activeChat) return;
    try {
      const nextChats = resetCodeChat(projectId, activeChat);
      const reset = nextChats.find((chat) => chat.id === activeChat.id);
      setChats(nextChats);
      setGenerated(null);
      setSourcePreviewMesh(null);
      setSourcePreviewParts(null);
      setSourcePreviewName(null);
      setPreviewMaterialId(null);
      setPrompt('');
      setIsViewerOpen(false);
      setError(null);
      setNotice('Conversación reiniciada. Los objetos del proyecto se conservaron.');
      if (!reset) throw new Error('No se pudo restablecer la conversación.');
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : 'No se pudo reiniciar la conversación.',
      );
    }
  };

  const handleDeleteChat = () => {
    if (!activeChat) return;
    try {
      const nextChats = deleteCodeChat(projectId, activeChat.id);
      if (nextChats.length === 0) {
        const newChat = createCodeChat(projectId);
        const updatedChats = loadCodeChats(projectId);
        setChats(updatedChats);
        setActiveChatId(newChat.id);
        setGenerated(null);
      } else {
        setChats(nextChats);
        setActiveChatId(nextChats[0].id);
        setGenerated(nextChats[0].design);
      }
      setPrompt('');
      setIsViewerOpen(Boolean(nextChats[0]?.design));
      setError(null);
      setNotice('Conversación eliminada. Los objetos del proyecto se conservaron.');
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'No se pudo eliminar la conversación.',
      );
    }
  };

  const handleSubmitPrompt = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const request = prompt.trim();
    if (!request || !activeChat || isGenerating) return;

    const userMessage = createMessage('user', request);
    const messages = [...activeChat.messages, userMessage];
    setIsGenerating(true);
    setPrompt('');
    setError(null);
    setNotice(null);
    persistChat({
      ...activeChat,
      title:
        activeChat.messages.length === 0
          ? makeChatTitle(request)
          : activeChat.title,
      messages,
    });

    const explicitChoice =
      selectedAiChoice !== 'auto' && selectedAiChoice.includes('::')
        ? (() => {
            const [prov, ...rest] = selectedAiChoice.split('::');
            return {
              provider: prov as AiProviderId,
              model: rest.join('::'),
            };
          })()
        : null;

    const isAdvicePrompt =
      /^(?:cómo|como|qué|que|por qué|porque|ayúdame|ayudame|explica|explicame|dime|sugiere|recomienda|cuál|cual)\b/i.test(
        request,
      ) ||
      /\b(mejor forma|modificador|workflow|flujo de trabajo|profesor|tutorial|academia)\b/i.test(
        request,
      );

    let usedOnline = false;
    let usedModelLabel: string | undefined;
    try {
      let onlineAvailable = codeApiAvailable;
      if (onlineAvailable === null) {
        try {
          const status = await fetchCodeGenerationStatus();
          onlineAvailable = status.available;
          if (Array.isArray(status.providers)) setAiProviders(status.providers);
          if (status.activeDefault) setActiveDefaultAi(status.activeDefault);
        } catch {
          onlineAvailable = false;
        }
        setCodeApiAvailable(onlineAvailable);
      }

      if (explicitChoice && aiProviders.length > 0) {
        const chosenProv = aiProviders.find((p) => p.id === explicitChoice.provider);
        if (chosenProv && !chosenProv.configured) {
          throw new Error(
            `${chosenProv.label} no está conectado aún. Agrega ${chosenProv.envVarName} en Settings > Secrets (o en .env en el servidor) para usarlo.`,
          );
        }
      }

      const catalogList: CodeApiProviderStatus[] =
        aiProviders.length > 0
          ? aiProviders
          : AI_PROVIDERS_CATALOG.map((p) => ({ ...p, configured: false }));
      const resolvedForBadge =
        explicitChoice ??
        activeDefaultAi ??
        null;
      if (onlineAvailable && resolvedForBadge) {
        const provMeta = catalogList.find((p) => p.id === resolvedForBadge.provider);
        const modMeta = provMeta?.models.find((m) => m.id === resolvedForBadge.model);
        usedModelLabel = modMeta
          ? modMeta.label
          : provMeta
            ? `${provMeta.shortLabel} (${resolvedForBadge.model})`
            : resolvedForBadge.model;
      }

      if (isAdvicePrompt) {
        if (!onlineAvailable) {
          throw new Error(
            'El chat necesita Gemini o Groq configurado para responder consejos y dudas de IA.',
          );
        }
        const response = await fetch('/api/ai/advise', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: request,
            chatHistory: activeChat.messages.slice(-8).map((message) => ({
              role: message.role,
              text: message.text,
            })),
            projectContext: {
              projectName,
              sceneObjects: sceneObjects?.map((object) => ({
                id: object.id,
                name: object.name,
                objectType: object.objectType,
              })) ?? [],
            },
          }),
        });
        const payload = (await response.json()) as { advice?: string; error?: string };
        if (!response.ok) {
          throw new Error(payload.error || 'No se pudo obtener respuesta de la IA.');
        }
        if (!payload.advice?.trim()) {
          throw new Error('La IA no devolvió una respuesta.');
        }
        persistChat({
          ...activeChat,
          title:
            activeChat.messages.length === 0
              ? makeChatTitle(request)
              : activeChat.title,
          messages: [
            ...messages,
            createMessage(
              'assistant',
              payload.advice.trim(),
              false,
              'online',
              usedModelLabel,
            ),
          ],
          design: activeChat.design,
          linkedObjectId: activeChat.linkedObjectId,
        });
        setNotice('Respuesta de IA añadida al chat unificado.');
        return;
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
          // Keep going gracefully with existing cached models without blocking generation
        }
      }

      usedOnline = onlineAvailable;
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
      let design: LocalGeometryDesign | null;
      if (onlineAvailable) {
        design = await generateLoopaCodeOnline({
          prompt: request,
          ...(explicitChoice
            ? {
                provider: explicitChoice.provider,
                model: explicitChoice.model,
              }
            : {}),
          ...(activeChat.design ? { currentModel: activeChat.design } : {}),
          ...(relevantExamples.length > 0
            ? { learnedExamples: relevantExamples }
            : {}),
        });
      } else if (!activeChat.design && isChristmasPrompt) {
        const christmasTpl = LOOPA_CODE_TEMPLATES.find(
          (t) => t.id === 'js-christmas-scene',
        );
        if (christmasTpl) {
          const evalRes = await evaluateLoopaCode('javascript', christmasTpl.code);
          if (evalRes.ok && evalRes.parts.length > 0) {
            design = createProceduralGeometryDesign({
              id: `christmas_${Date.now().toString(36)}`,
              name: evalRes.title,
              summary:
                'Escena navideña procedural generada con lathe, sweep, loft y displace (árbol, guirnalda, esferas, muñeco de nieve, regalos, bastones y cabaña).',
              language: 'javascript',
              proceduralCode: christmasTpl.code,
              previewParts: evalRes.parts,
            });
          } else {
            design = generateLocalGeometry(request);
          }
        } else {
          design = generateLocalGeometry(request);
        }
      } else if (!activeChat.design) {
        const strongMatch = findStrongLearnedMatch(activeCloudModels, request);
        const learnedDesign = strongMatch
          ? await reconstructDesignFromLearnedModelAsync(strongMatch)
          : null;
        design = learnedDesign ?? generateLocalGeometry(request);
      } else {
        design = applyLocalGeometryEdit(activeChat.design, request);
      }

      if (onlineAvailable && relevantExamples.length > 0) {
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
      if (!design && activeChat.linkedObjectId) {
        const deleted = onDeleteGeneratedGeometry(activeChat.linkedObjectId);
        if (!deleted) {
          throw new Error('No se pudo eliminar el objeto vinculado del proyecto.');
        }
      }
      if (design && activeChat.linkedObjectId) {
        const updated = onUpdateGeneratedGeometry(
          activeChat.linkedObjectId,
          design.mesh,
          design.name,
        );
        if (!updated) {
          throw new Error('No se pudo actualizar el objeto vinculado en el proyecto.');
        }
      }
      const assistantText = design
        ? design.summary
        : activeChat.linkedObjectId
          ? 'Objeto LOOPA CODE eliminado de la escena y de esta conversación.'
          : 'Geometría retirada de esta conversación; todavía no estaba añadida al proyecto.';
      persistChat({
        ...activeChat,
        title:
          activeChat.messages.length === 0
            ? makeChatTitle(request)
            : activeChat.title,
        messages: [
          ...messages,
          createMessage(
            'assistant',
            assistantText,
            false,
            onlineAvailable ? 'online' : 'local',
            usedModelLabel,
          ),
        ],
        design,
        linkedObjectId: design ? activeChat.linkedObjectId : null,
      });
      setIsViewerOpen(Boolean(design));
      setShowGeneratedCode(true);
      setNotice(
        design
          ? onlineAvailable
            ? relevantExamples.length > 0
              ? `Geometría generada con ${usedModelLabel ?? 'IA'} usando ${relevantExamples.length} modelo(s) aprendido(s) de la BD.`
              : `Geometría generada con ${usedModelLabel ?? 'IA'}. Puedes seguir pidiendo cambios.`
            : 'Geometría actualizada localmente. Puedes seguir pidiendo cambios.'
          : activeChat.linkedObjectId
            ? 'Geometría eliminada del chat y del proyecto.'
            : 'Geometría retirada del chat; no se modificó el proyecto.',
      );
    } catch (generationError) {
      const message =
        generationError instanceof Error
          ? generationError.message
          : 'No se pudo procesar la solicitud local.';
      try {
        persistChat({
          ...activeChat,
          messages: [
            ...messages,
            createMessage(
              'assistant',
              message,
              true,
              usedOnline ? 'online' : 'local',
              usedModelLabel,
            ),
          ],
        });
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? `${message} No se pudo guardar el mensaje: ${saveError.message}`
            : message,
        );
        return;
      }
      setError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAcceptGeometry = () => {
    if (!generated || !activeChat) return;
    try {
      const linkedObjectId = activeChat.linkedObjectId
        ? (onUpdateGeneratedGeometry(
            activeChat.linkedObjectId,
            generated.mesh,
            generated.name,
          )
            ? activeChat.linkedObjectId
            : null)
        : onAddGeneratedGeometry(generated.mesh, generated.name);
      if (!linkedObjectId) {
        setError('LOOPA no pudo añadir o actualizar la geometría del proyecto.');
        return;
      }
      persistChat({ ...activeChat, linkedObjectId });
      setError(null);
      setNotice('Geometría confirmada y vinculada al proyecto.');
      try {
        setMemory(
          rememberAcceptedDesign(
            projectId,
            generated,
            activeChat.messages.at(-1)?.text ?? generated.name,
            generated.summary,
          ),
        );
      } catch (memoryError) {
        setError(
          memoryError instanceof Error
            ? `La geometría se añadió, pero no se pudo guardar la memoria: ${memoryError.message}`
            : 'La geometría se añadió, pero no se pudo guardar la memoria local.',
        );
      }
    } catch (acceptError) {
      setError(
        acceptError instanceof Error
          ? acceptError.message
          : 'No se pudo añadir la geometría al proyecto.',
      );
    }
  };

  const handleClearMemory = () => {
    try {
      clearCodeMemory(projectId);
      setMemory([]);
      setNotice('Memoria local de este proyecto borrada.');
      setError(null);
    } catch (memoryError) {
      setError(
        memoryError instanceof Error
          ? memoryError.message
          : 'No se pudo borrar la memoria local.',
      );
    }
  };

  const handleUploadToDb = async (input: UploadLearnedModelInput) => {
    const result = await uploadLearnedModel(input);
    setCloudModels((prev) => [result.record, ...prev]);
    setNotice(
      `Modelo "${result.record.name}" guardado en la base de datos para aprendizaje.`,
    );
    return result;
  };

  const handleDeleteFromDb = async (modelId: string) => {
    await deleteLearnedModel(modelId);
    setCloudModels((prev) => prev.filter((m) => m.id !== modelId));
    setNotice('Modelo eliminado de la base de datos.');
  };

  const handleLoadLearnedDesign = (
    design: LocalGeometryDesign,
    sourcePrompt: string,
    openInChat: boolean,
  ) => {
    if (openInChat && activeChat) {
      persistChat({
        ...activeChat,
        design,
        messages: [
          ...activeChat.messages,
          createMessage(
            'assistant',
            `Cargué "${design.name}" desde la base de datos (referencia: "${sourcePrompt}"). Puedes pedirme modificaciones sobre este modelo.`,
          ),
        ],
      });
      setNotice(`Modelo "${design.name}" cargado en el chat y visor 3D.`);
    } else {
      setSourcePreviewMesh(design.mesh);
      setSourcePreviewParts(design.previewParts ?? null);
      setSourcePreviewName(design.name);
      setNotice(`Previsualizando "${design.name}" desde la base de datos.`);
    }
    setIsViewerOpen(true);
  };

  const handleImportCode = () => {
    if (!activeChat) return;
    try {
      const design = parseLoopaCodeModel(importCode);
      persistChat({
        ...activeChat,
        design,
        messages: [
          ...activeChat.messages,
          createMessage(
            'assistant',
            `Importé “${design.name}”. Revisa la vista previa y confirma para añadirlo al proyecto.`,
          ),
        ],
      });
      setIsViewerOpen(true);
      setImportCode('');
      setError(null);
      setNotice(`Modelo ${design.name} importado para previsualizar.`);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : 'No se pudo importar el código del modelo.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#0b0d12] text-[#e5e7eb]"
      data-testid="loopa-code-workspace"
    >
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-[#252a35] bg-[#11141a] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
            <Code2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-wide">LOOPA CODE</h1>
            <p className="truncate text-[11px] text-slate-400">
              Proyecto: {projectName} ·{' '}
              {codeApiAvailable === null
                ? 'comprobando IA'
                : codeApiAvailable
                  ? 'IA online conectada'
                  : 'modo local'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDbModalTab('library');
              setDbModalOpen(true);
            }}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              user
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                : 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
            }`}
            title="Explorar modelos guardados y entrenar a la IA"
          >
            <Database className="h-4 w-4" />
            <span className="hidden sm:inline">
              {`Base de Datos (${cloudModels.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDbModalTab('upload');
              setDbModalOpen(true);
            }}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/30 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/10"
            title="Subir modelo o archivo 3D (.obj, .stl, .fbx, .dae) a Firestore"
          >
            <CloudUpload className="h-4 w-4" />
            <span className="hidden md:inline">Subir modelo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDbModalTab('library');
              setDbModalOpen(true);
            }}
            className="flex h-9 items-center gap-2 rounded-lg border border-cyan-400/25 px-3 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/5"
            title="Abrir la BD Pública dentro de LOOPA CODE"
          >
            <ExternalLink className="h-4 w-4" />
            <span className="hidden lg:inline">BD Pública Web</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-2 rounded-lg border border-[#303642] px-3 text-xs font-semibold text-slate-200 hover:bg-[#202630]"
            aria-label="Volver a LOOPA Suite"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Volver a Suite</span>
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1 p-3 sm:p-4">
        <SculptDualViewportSplit
          enabled
          secondVisible={isViewerOpen}
          onSecondVisibleChange={setIsViewerOpen}
          secondary={
            <section className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-[#11141a]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252a35] px-3 py-2.5">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-xs font-bold">
                    <Eye className="h-4 w-4 text-cyan-300" />
                    Visor 3D ·{' '}
                    {generated?.name ?? sourcePreviewName ?? 'sin geometría'}
                  </h2>
                  <p className="mt-1 text-[10px] text-slate-500">
                    Sólido · Material Preview · X-Ray · Wireframe · Luces
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {materials.length > 0 && (generated || sourcePreviewMesh) && (
                    <select
                      aria-label="Material de vista previa"
                      value={effectiveMaterialId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPreviewMaterialId(val === '__default__' ? null : val);
                      }}
                      className="h-8 max-w-[150px] rounded-lg border border-[#303642] bg-[#0b0e14] px-2 text-[10px] text-slate-200 outline-none focus:border-cyan-400/60"
                      title="Previsualizar material del proyecto en Material Preview"
                    >
                      <option value="__default__">Material por defecto</option>
                      {materials.map((mat) => (
                        <option key={mat.id} value={mat.id}>
                          {mat.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {(generated || sourcePreviewMesh) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDbModalTab('upload');
                        setDbModalOpen(true);
                      }}
                      className="flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-2 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                      title="Guardar este modelo en Firestore para que la IA aprenda"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      <span>Subir a BD</span>
                    </button>
                  )}
                  {generated?.previewParts?.some((part) => Boolean(part.color)) &&
                    displayMode === 'solid' &&
                    onSelectDisplayMode && (
                      <button
                        type="button"
                        onClick={() => onSelectDisplayMode('material')}
                        className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-2 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20"
                        title="Activar Material Preview para ver colores y materiales PBR"
                      >
                        Ver colores PBR
                      </button>
                    )}
                  {generated && (
                    <button
                      type="button"
                      onClick={handleAcceptGeometry}
                      className="rounded-lg bg-emerald-400 px-3 py-2 text-[10px] font-bold text-slate-950 hover:bg-emerald-300"
                    >
                      {activeChat?.linkedObjectId
                        ? 'Actualizar en el proyecto'
                        : 'Añadir al proyecto'}
                    </button>
                  )}
                </div>
              </div>
              <div className="min-h-0 flex-1">
                {generated || sourcePreviewMesh ? (
                  <CustomNodePreview3D
                    mesh={generated?.mesh ?? sourcePreviewMesh}
                    previewParts={
                      generated?.previewParts ??
                      (generated ? null : sourcePreviewParts)
                    }
                    materials={materials}
                    sceneObjects={sceneObjects}
                    defaultMaterialId={effectiveMaterialId}
                    shading={effectiveShading}
                    displayMode={displayMode}
                    xrayTransparency={xrayTransparency}
                    showWireframeOverlay={showWireframeOverlay}
                    showGrid={showGrid}
                    showAxes={showAxes}
                    projection={projection}
                    onSelectDisplayMode={onSelectDisplayMode}
                    onChangeXrayTransparency={onChangeXrayTransparency}
                    onToggleWireframeOverlay={onToggleWireframeOverlay}
                    onToggleGrid={onToggleGrid}
                    onToggleAxes={onToggleAxes}
                    onToggleProjection={onToggleProjection}
                    className="h-full min-h-[260px]"
                    emptyLabel="La generación local no produjo una malla visible."
                  />
                ) : (
                  <div className="flex h-full min-h-[260px] items-center justify-center bg-[#1d1f24] p-6 text-center text-xs text-slate-400">
                    Describe una forma en el chat para verla aquí.
                  </div>
                )}
              </div>
              {generated && (
                <details className="max-h-44 shrink-0 border-t border-[#252a35]">
                  <summary className="cursor-pointer px-3 py-2 text-[10px] font-semibold text-slate-400">
                    {generated.language === 'javascript'
                      ? 'Script JavaScript procedural generado'
                      : 'Especificación JSON generada'}
                  </summary>
                  <pre className="max-h-32 overflow-auto px-3 pb-3 font-mono text-[10px] text-slate-300">
                    {generated.proceduralCode ?? generated.code}
                  </pre>
                </details>
              )}
            </section>
          }
        >
          <div className="flex h-full min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-[#252a35] bg-[#11141a]">
            <aside className="flex w-[210px] shrink-0 flex-col border-r border-[#252a35] bg-[#0e1117] sm:w-[250px]">
              <div className="border-b border-[#252a35] p-3">
                <button
                  type="button"
                  onClick={handleCreateChat}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                >
                  <Plus className="h-4 w-4" />
                  Nuevo chat
                </button>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <h2 className="text-[11px] font-bold text-slate-300">
                    Conversaciones
                  </h2>
                  <span className="text-[10px] text-slate-500">{chats.length}/12</span>
                </div>
              </div>
              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
                {chats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => handleSelectChat(chat)}
                    className={`flex w-full items-start gap-2 rounded-lg p-2.5 text-left ${
                      chat.id === activeChatId
                        ? 'bg-cyan-400/10 text-cyan-100'
                        : 'text-slate-400 hover:bg-[#1a202a] hover:text-slate-200'
                    }`}
                  >
                    <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 truncate text-[11px]">{chat.title}</span>
                  </button>
                ))}
                {!isLoading && chats.length === 0 && (
                  <p className="p-2 text-[10px] text-slate-500">
                    No hay conversaciones guardadas.
                  </p>
                )}
              </div>

              <section className="border-t border-[#252a35] p-3">
                <input
                  ref={sourceInputRef}
                  type="file"
                  accept=".c,.cpp,.cs,.css,.go,.h,.html,.java,.js,.jsx,.json,.md,.php,.py,.rs,.sql,.ts,.tsx,.txt,.xml,.yaml,.yml"
                  className="hidden"
                  onChange={(event) => void handleSourceFile(event)}
                />
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-[10px] font-bold text-slate-300">
                    <FileCode2 className="h-3.5 w-3.5 text-cyan-300" />
                    Lector de código
                  </h2>
                  <span className="text-[9px] text-slate-500">
                    JSON/JS ejecutables
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => sourceInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#3b4352] px-2 py-2 text-[10px] font-semibold text-slate-300 hover:border-cyan-400/60 hover:bg-cyan-400/5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Abrir archivo
                </button>
                {sourceFile && (
                  <div className="mt-2">
                    <p className="truncate text-[10px] text-cyan-100">
                      {sourceFile.name} · {sourceFile.language}
                    </p>
                    <div className="mt-1 flex items-start gap-2">
                      <pre className="max-h-24 min-w-0 flex-1 overflow-auto rounded bg-[#080a0e] p-2 font-mono text-[9px] text-slate-400">
                        {sourceFile.text}
                      </pre>
                      <button
                        type="button"
                        onClick={() => void handlePlaySourceFile()}
                        disabled={isSourceRunning}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-cyan-500 px-2.5 text-[10px] font-bold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Reproducir archivo"
                        title="Reproducir JSON o JavaScript de LOOPA CODE"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isSourceRunning ? 'Ejecutando' : 'Reproducir'}</span>
                      </button>
                    </div>
                  </div>
                )}
                <p className="mt-2 text-[9px] leading-relaxed text-slate-500">
                  JSON y JavaScript de LOOPA CODE se pueden reproducir. Otros
                  formatos solo se leen; nunca se envían al servidor.
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-[10px] font-semibold text-cyan-200">
                    Importar código de LOOPA CODE Web
                  </summary>
                  <textarea
                    value={importCode}
                    onChange={(event) => setImportCode(event.target.value)}
                    maxLength={12_000_000}
                    rows={5}
                    placeholder="Pega aquí el paquete JSON del modelo…"
                    className="mt-2 w-full resize-y rounded-lg border border-[#303642] bg-[#090c11] p-2 font-mono text-[9px] text-slate-200 outline-none focus:border-cyan-400/60"
                    aria-label="Código JSON para importar un modelo"
                  />
                  <button
                    type="button"
                    onClick={handleImportCode}
                    disabled={!importCode.trim() || !activeChat}
                    className="mt-1 w-full rounded-lg bg-cyan-500 px-2 py-2 text-[10px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
                  >
                    Previsualizar modelo
                  </button>
                </details>
              </section>
              <section className="border-t border-[#252a35] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-200">
                    <Brain className="h-3.5 w-3.5" />
                    Aprendizaje BD ({cloudModels.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDbModalTab('library');
                      setDbModalOpen(true);
                    }}
                    className="text-[9px] font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    {user ? 'Abrir' : 'Conectar'}
                  </button>
                </div>
                <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
                  {user
                    ? 'Gemini y Groq usan tus diseños subidos como referencia.'
                    : 'Conecta Google para subir modelos y entrenar a la IA.'}
                </p>
                {cloudModels.slice(0, 3).map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => {
                      void reconstructDesignFromLearnedModelAsync(model).then(
                        (d) => {
                          if (d) handleLoadLearnedDesign(d, model.prompt, false);
                        },
                      );
                    }}
                    className="mt-1 block w-full truncate text-left text-[9px] text-slate-400 hover:text-cyan-200"
                  >
                    • {model.name}
                  </button>
                ))}
              </section>
              <section className="border-t border-[#252a35] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold text-slate-400">
                    Memoria local ({memory.length})
                  </p>
                  <button
                    type="button"
                    onClick={handleClearMemory}
                    className="text-[9px] text-rose-300 hover:text-rose-200"
                  >
                    Borrar
                  </button>
                </div>
                <p className="mt-1 text-[9px] leading-relaxed text-slate-600">
                  Diseños aceptados guardados en este dispositivo.
                </p>
                {memory.slice(0, 3).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setPrompt(entry.prompt)}
                    className="mt-1 block w-full truncate text-left text-[9px] text-slate-500 hover:text-cyan-200"
                  >
                    {entry.nodeName}
                  </button>
                ))}
              </section>
            </aside>

            <section className="flex min-w-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252a35] px-3 py-2.5">
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold">
                    {activeChat?.title ?? 'Chat local'}
                  </h2>
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                    {codeApiAvailable
                      ? 'Conectado con Gemini, Groq y el modelo local'
                      : codeApiAvailable === false
                        ? 'Sin claves de IA en el servidor · modo local'
                        : 'Comprobando modelos de IA…'}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Modelo de IA"
                    value={selectedAiChoice}
                    onChange={(event) => setSelectedAiChoice(event.target.value)}
                    className="h-8 max-w-[230px] rounded-lg border border-[#303642] bg-[#0b0e14] px-2 text-[10px] font-medium text-slate-200 outline-none focus:border-cyan-400/60"
                    title="Elegir modelo de IA para modelado 3D (Gemini, Groq o local)"
                  >
                    <option value="auto">
                      {activeDefaultAi
                        ? `Automático · ${activeDefaultAi.model}`
                        : 'Automático · IA del servidor'}
                    </option>
                    {(aiProviders.length > 0
                      ? aiProviders
                      : AI_PROVIDERS_CATALOG.map((p) => ({
                          ...p,
                          configured: false,
                        }))
                    ).map((provider) => (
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
                  <button
                    type="button"
                    onClick={() => setIsViewerOpen(true)}
                    disabled={!generated}
                    className="rounded-lg p-2 text-slate-400 hover:bg-[#202630] hover:text-cyan-200 disabled:opacity-40"
                    aria-label="Mostrar visor 3D"
                    title="Mostrar visor 3D"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetChat}
                    disabled={!activeChat}
                    className="rounded-lg p-2 text-slate-400 hover:bg-[#202630] hover:text-amber-200 disabled:opacity-40"
                    aria-label="Reiniciar conversación"
                    title="Reiniciar conversación"
                  >
                    <Rotate3d className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteChat}
                    disabled={!activeChat}
                    className="rounded-lg p-2 text-slate-400 hover:bg-[#202630] hover:text-rose-300 disabled:opacity-40"
                    aria-label="Eliminar conversación"
                    title="Eliminar conversación; conserva los objetos del proyecto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {selectedAiChoice !== 'auto' &&
                aiProviders.length > 0 &&
                (() => {
                  const chosenId = selectedAiChoice.split('::')[0];
                  const chosen = aiProviders.find((p) => p.id === chosenId);
                  if (!chosen || chosen.configured) return null;
                  return (
                    <div className="border-b border-amber-400/20 bg-amber-500/10 px-3 py-1.5 text-[10px] text-amber-200">
                      {chosen.label} requiere configurar <strong>{chosen.envVarName}</strong> en Settings &gt; Secrets (o en .env) para activarse en el servidor.
                    </div>
                  );
                })()}

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-5">
                {isLoading ? (
                  <p className="text-xs text-slate-500">Cargando conversaciones…</p>
                ) : activeChat?.messages.length ? (
                  activeChat.messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                          message.role === 'user'
                            ? 'bg-cyan-500/15 text-cyan-50'
                            : message.isError
                              ? 'border border-rose-400/20 bg-rose-950/30 text-rose-100'
                              : 'border border-[#252a35] bg-[#171b23] text-slate-300'
                        }`}
                      >
                        {message.role === 'assistant' && (
                          <span className="mb-1 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-cyan-300">
                            <Sparkles className="h-3 w-3" />
                            {message.provider === 'online'
                              ? message.modelLabel
                                ? `LOOPA · ${message.modelLabel}`
                                : 'LOOPA IA'
                              : 'LOOPA local'}
                          </span>
                        )}
                        {message.text}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-300">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 text-sm font-bold">¿Qué diseñamos?</h3>
                    <p className="mt-2 max-w-sm text-[11px] leading-relaxed text-slate-500">
                      Describe cualquier objeto o escena 3D en lenguaje natural. La IA
                      genera scripts JavaScript procedurales y consulta los modelos
                      subidos en la base de datos.
                    </p>
                  </div>
                )}
                {isGenerating && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-400/5 px-3 py-2.5 text-xs text-cyan-100">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {codeApiAvailable === false
                        ? 'Procesando localmente…'
                        : 'Generando con IA…'}
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSubmitPrompt}
                className="border-t border-[#252a35] bg-[#0e1117] p-3 sm:p-4"
              >
                {generated && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className="truncate text-emerald-200">
                      {generated.name} · {generated.mesh.vertices.length} vértices
                    </span>
                    <button
                      type="button"
                      onClick={handleAcceptGeometry}
                      className="flex items-center gap-1 rounded-md border border-emerald-400/30 px-2 py-1 font-semibold text-emerald-200 hover:bg-emerald-400/10"
                    >
                      <Check className="h-3 w-3" />
                      {activeChat?.linkedObjectId ? 'Actualizar objeto' : 'Añadir al proyecto'}
                    </button>
                  </div>
                )}
                <label htmlFor="loopa-code-prompt" className="sr-only">
                  Escribe una solicitud de diseño
                </label>
                <div className="flex items-end gap-2 rounded-xl border border-[#303642] bg-[#090c11] p-2 focus-within:border-cyan-400/60">
                  <textarea
                    id="loopa-code-prompt"
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    maxLength={4000}
                    rows={2}
                    placeholder={
                      generated
                        ? 'Ejemplo: quita las ruedas, agrégale un techo o hazlo más grande…'
                        : 'Ejemplo: crea un perro, una mesa o una escalera de 6 peldaños…'
                    }
                    className="max-h-40 min-h-12 min-w-0 flex-1 resize-y bg-transparent p-2 text-xs leading-relaxed text-white outline-none placeholder:text-slate-600"
                    aria-label="Descripción del diseño"
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                  <button
                    type="submit"
                    disabled={
                      !prompt.trim() ||
                      isLoading ||
                      isGenerating ||
                      !activeChat
                    }
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {isGenerating ? 'Generando...' : 'Enviar'}
                    </span>
                  </button>
                </div>
                <p className="mt-1.5 text-right text-[9px] text-slate-600">
                  {prompt.length}/4000 · chats y diseños guardados solo en este dispositivo
                </p>
              </form>
            </section>
          </div>
        </SculptDualViewportSplit>
      </main>

      {(error || notice) && (
        <div
          className={`fixed bottom-4 left-1/2 z-[160] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-3 py-2 text-xs shadow-xl ${
            error
              ? 'border-rose-400/30 bg-[#241417] text-rose-100'
              : 'border-emerald-400/30 bg-[#10201a] text-emerald-100'
          }`}
          role={error ? 'alert' : 'status'}
        >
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
        onUploadModel={handleUploadToDb}
        onDeleteModel={handleDeleteFromDb}
        onPreviewModel={(design) =>
          handleLoadLearnedDesign(design, design.name, false)
        }
        onLoadModelToChat={(design, sourcePrompt) =>
          handleLoadLearnedDesign(design, sourcePrompt, true)
        }
        onAddModelToProject={(mesh, name) => {
          const addedId = onAddGeneratedGeometry(mesh, name);
          if (addedId) {
            setNotice(`"${name}" añadido al proyecto actual.`);
          } else {
            setError('No se pudo añadir el modelo al proyecto.');
          }
        }}
        currentDesign={generated}
        currentPromptHint={
          activeChat?.messages
            .filter((m) => m.role === 'user')
            .at(-1)?.text ?? ''
        }
        sourcePreviewMesh={sourcePreviewMesh}
        sourcePreviewName={sourcePreviewName}
        sceneObjects={sceneObjects}
        onClose={() => setDbModalOpen(false)}
      />
    </div>
  );
}
