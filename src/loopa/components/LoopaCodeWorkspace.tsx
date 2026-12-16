import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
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
  generateLocalGeometry,
  type LocalGeometryDesign,
} from '../core/code/localGeometryGenerator';
import { parseLoopaCodeModel } from '../core/code/codeTransfer';
import { generateLoopaCodeOnline } from '../core/code/codeGenerationClient';
import { evaluateLoopaCode } from '../core/code/codeSandbox';
import type {
  CodeEditorLanguage,
  CodeGeneratedPart,
} from '../core/code/codeGeometryTypes';
import type { SerializedEditableMesh } from '../core/mesh/EditableMesh';
import { EditableMesh } from '../core/mesh/EditableMesh';
import { applyObjectTransformToMesh } from '../core/mesh/operations';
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
): CodeChatMessage {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    createdAt: Date.now(),
    ...(isError ? { isError: true } : {}),
    ...(provider ? { provider } : {}),
  };
}

function makeChatTitle(prompt: string): string {
  const title = prompt.trim().replace(/\s+/g, ' ');
  return title.length > 36 ? `${title.slice(0, 36).trimEnd()}…` : title;
}

export function LoopaCodeWorkspace({
  projectId,
  projectName,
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
  const [sourcePreviewName, setSourcePreviewName] = useState<string | null>(
    null,
  );
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [isSourceRunning, setIsSourceRunning] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [codeApiAvailable, setCodeApiAvailable] = useState<boolean | null>(null);
  const [showGeneratedCode, setShowGeneratedCode] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null;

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

  useEffect(() => {
    let active = true;
    const checkApi = async () => {
      try {
        const response = await fetch('/api/code/status');
        if (!response.ok) throw new Error('AI status unavailable');
        const status: unknown = await response.json();
        if (
          !status ||
          typeof status !== 'object' ||
          !('available' in status) ||
          typeof status.available !== 'boolean'
        ) {
          throw new Error('Invalid AI status');
        }
        if (active) setCodeApiAvailable(status.available);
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

    let usedOnline = false;
    try {
      let onlineAvailable = codeApiAvailable;
      if (onlineAvailable === null) {
        try {
          const statusResponse = await fetch('/api/code/status');
          if (!statusResponse.ok) throw new Error('AI status unavailable');
          const status: unknown = await statusResponse.json();
          onlineAvailable =
            status !== null &&
            typeof status === 'object' &&
            'available' in status &&
            typeof status.available === 'boolean' &&
            status.available;
        } catch {
          onlineAvailable = false;
        }
        setCodeApiAvailable(onlineAvailable);
      }

      usedOnline = onlineAvailable;
      const design = onlineAvailable
        ? await generateLoopaCodeOnline({
            prompt: request,
            ...(activeChat.design
              ? { currentModel: activeChat.design }
              : {}),
          })
        : activeChat.design
          ? applyLocalGeometryEdit(activeChat.design, request)
          : generateLocalGeometry(request);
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
            ? 'Geometría generada con IA. Puedes seguir pidiendo cambios.'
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
          <a
            href="/code"
            target="_blank"
            rel="noreferrer"
            className="flex h-9 items-center gap-2 rounded-lg border border-cyan-400/25 px-3 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/5"
          >
            <ExternalLink className="h-4 w-4" />
            <span className="hidden sm:inline">LOOPA CODE Web</span>
          </a>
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
                    Arrastra para orbitar · rueda para acercar
                  </p>
                </div>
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
              <div className="min-h-0 flex-1">
                {generated || sourcePreviewMesh ? (
                  <CustomNodePreview3D
                    mesh={generated?.mesh ?? sourcePreviewMesh}
                    className="h-full min-h-[260px]"
                    emptyLabel="La generación local no produjo una malla visible."
                  />
                ) : (
                  <div className="flex h-full min-h-[260px] items-center justify-center p-6 text-center text-xs text-slate-500">
                    Describe una forma en el chat para verla aquí.
                  </div>
                )}
              </div>
              {generated && (
                <details className="max-h-44 shrink-0 border-t border-[#252a35]">
                  <summary className="cursor-pointer px-3 py-2 text-[10px] font-semibold text-slate-400">
                    Especificación JSON generada
                  </summary>
                  <pre className="max-h-32 overflow-auto px-3 pb-3 font-mono text-[10px] text-slate-300">
                    {generated.code}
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
                  <p className="text-[10px] font-semibold text-slate-400">
                    Memoria ({memory.length})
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
              <div className="flex items-center justify-between gap-2 border-b border-[#252a35] px-3 py-2.5">
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold">
                    {activeChat?.title ?? 'Chat local'}
                  </h2>
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                    {codeApiAvailable
                      ? 'Conectado con Gemini IA en el servidor'
                      : codeApiAvailable === false
                        ? 'Sin GEMINI_API_KEY en el servidor · modo local'
                        : 'Comprobando conexión con Gemini…'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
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
                              ? 'LOOPA IA'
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
                      Describe un objeto sencillo. Después puedes pedir que agregue o
                      quite partes, o cambiar su tamaño.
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
    </div>
  );
}
