import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Brain,
  Check,
  Clipboard,
  Cloud,
  CloudUpload,
  Code2,
  Database,
  Download,
  Eraser,
  Eye,
  FileUp,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { serializeLoopaCodeModel } from '../core/code/codeTransfer';
import type { LocalGeometryDesign } from '../core/code/localGeometryGenerator';
import {
  deleteLearnedModel,
  fetchLearnedModels,
  fetchPublicLearnedModels,
  MODEL_CATEGORY_LABELS,
  reconstructDesignFromLearnedModelAsync,
  uploadLearnedModel,
  type LearnedModelCategory,
  type LearnedModelRecord,
  type LearnedModelVisibility,
} from '../core/firebase/learnedModelsService';
import { useFirebaseAuth } from '../core/firebase/useFirebaseAuth';
import {
  importUniversal3dModelFile,
  UNIVERSAL_MODEL_ACCEPT,
  type UniversalImportedModel,
} from '../core/io/universalModelImport';
import type { ViewportDisplayMode } from '../core/project/types';
import { CustomNodePreview3D } from './CustomNodePreview3D';
import { LoopaSymbol } from './BrandLogo';

const CATEGORIES = Object.keys(
  MODEL_CATEGORY_LABELS,
) as LearnedModelCategory[];

export default function CommunityModelsWebPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { authReady, user, isSigningIn, authError, signIn, signOut } =
    useFirebaseAuth();

  const [models, setModels] = useState<LearnedModelRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    LearnedModelCategory | 'all'
  >('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');

  const [rightMode, setRightMode] = useState<'inspector' | 'upload'>('inspector');
  const [selectedModel, setSelectedModel] = useState<LearnedModelRecord | null>(
    null,
  );
  const [previewDesign, setPreviewDesign] = useState<LocalGeometryDesign | null>(
    null,
  );
  const [isBuildingPreview, setIsBuildingPreview] = useState(false);
  const [displayMode, setDisplayMode] =
    useState<ViewportDisplayMode>('material');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Uploader state
  const [importedFile, setImportedFile] =
    useState<UniversalImportedModel | null>(null);
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<LearnedModelCategory>('prop');
  const [tagsText, setTagsText] = useState('');
  const [visibility, setVisibility] =
    useState<LearnedModelVisibility>('public');
  const [isUploading, setIsUploading] = useState(false);

  const loadModels = async () => {
    setIsLoading(true);
    setDbError(null);
    try {
      const records =
        authReady && user
          ? await fetchLearnedModels(user.uid)
          : await fetchPublicLearnedModels(80);
      setModels(records);
      setSelectedModel((prev) => {
        if (prev && records.some((r) => r.id === prev.id)) {
          return records.find((r) => r.id === prev.id) ?? records[0] ?? null;
        }
        return records[0] ?? null;
      });
    } catch (err) {
      setDbError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la biblioteca pública.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  useEffect(() => {
    if (!selectedModel || rightMode !== 'inspector') return;
    let active = true;
    setIsBuildingPreview(true);
    void reconstructDesignFromLearnedModelAsync(selectedModel)
      .then((design) => {
        if (!active) return;
        setPreviewDesign(design);
      })
      .finally(() => {
        if (active) setIsBuildingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [selectedModel, rightMode]);

  const filteredModels = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return models.filter((m) => {
      if (scopeFilter === 'mine' && (!user || m.ownerUid !== user.uid)) {
        return false;
      }
      if (categoryFilter !== 'all' && m.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${m.name} ${m.prompt} ${m.summary} ${m.authorName} ${m.tags.join(
        ' ',
      )} ${MODEL_CATEGORY_LABELS[m.category]}`.toLowerCase();
      return hay.includes(q);
    });
  }, [categoryFilter, models, scopeFilter, searchText, user]);

  const clearUploadForm = () => {
    setImportedFile(null);
    setName('');
    setPrompt('');
    setSummary('');
    setTagsText('');
    setCategory('prop');
    setVisibility('public');
    setActionError(null);
    setImportStatus(null);
  };

  const processModelFile = async (file: File) => {
    if (isImportingFile) return;
    setIsImportingFile(true);
    setActionError(null);
    setNotice(null);
    setImportStatus(`Importando ${file.name}...`);
    try {
      const imported = await importUniversal3dModelFile(file, {
        onProgress: (_p, label) => setImportStatus(label),
      });
      setImportedFile(imported);
      setName(imported.name);
      setPrompt(`Crea un modelo 3D de ${imported.name}`);
      setSummary(
        `Modelo .${imported.extension} (${imported.partCount} parte(s), ${imported.vertexCount} vértices, ${imported.faceCount} caras).`,
      );
      setRightMode('upload');
      setNotice(
        `Archivo ${file.name} cargado en el visor 3D. Completa el prompt para compartirlo con la IA.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar el archivo 3D seleccionado.',
      );
    } finally {
      setIsImportingFile(false);
      setImportStatus(null);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) {
      void processModelFile(file);
    }
  };

  const handleDropFile = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processModelFile(file);
    }
  };

  const handleSubmitUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!importedFile || isUploading) return;
    setIsUploading(true);
    setActionError(null);
    setNotice(null);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const result = await uploadLearnedModel({
        name,
        prompt,
        summary,
        category,
        tags,
        sourceType: 'imported',
        visibility,
        mesh: importedFile.mesh,
      });
      setModels((prev) => [result.record, ...prev]);
      setSelectedModel(result.record);
      clearUploadForm();
      setRightMode('inspector');
      setNotice(
        result.omittedDenseMesh
          ? `"${result.record.name}" publicado con perfil 3D aprendido para la IA.`
          : `"${result.record.name}" publicado en la base comunitaria de LOOPA.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo publicar el modelo en Firestore.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (modelId: string) => {
    setDeletingId(modelId);
    setActionError(null);
    try {
      await deleteLearnedModel(modelId);
      setModels((prev) => {
        const next = prev.filter((m) => m.id !== modelId);
        if (selectedModel?.id === modelId) {
          setSelectedModel(next[0] ?? null);
        }
        return next;
      });
      setNotice('Modelo eliminado de la base de datos.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo eliminar el modelo.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyJson = async () => {
    if (!previewDesign) return;
    try {
      await navigator.clipboard.writeText(serializeLoopaCodeModel(previewDesign));
      setNotice('Paquete JSON copiado para importar en LOOPA Suite.');
    } catch {
      setActionError('No se pudo copiar al portapapeles; usa Descargar JSON.');
    }
  };

  const handleDownloadJson = () => {
    if (!previewDesign) return;
    const blob = new Blob([serializeLoopaCodeModel(previewDesign)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${previewDesign.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-loopa.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice('Paquete JSON descargado.');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d12] text-slate-100">
      <header
        style={{ paddingTop: 'calc(0.75rem + 2mm + env(safe-area-inset-top, 0px))' }}
        className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-[#252a35] bg-[#11141a]/95 px-4 py-3 backdrop-blur-md sm:px-8"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500 text-slate-950">
            <LoopaSymbol className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold tracking-wide text-white">
              LOOPA MODEL HUB
            </h1>
            <p className="truncate text-[11px] text-slate-400">
              Base de datos comunitaria 3D y aprendizaje continuo
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-2" aria-label="Navegación web LOOPA">
          <a
            href="/code"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#303642] px-3 text-xs font-semibold text-slate-200 hover:bg-[#1e2430] whitespace-nowrap"
          >
            <Code2 className="h-3.5 w-3.5 text-cyan-300" />
            <span>LOOPA CODE Web</span>
          </a>
          <a
            href="/"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#303642] px-3 text-xs font-semibold text-slate-200 hover:bg-[#1e2430] whitespace-nowrap"
          >
            <span>LOOPA Suite</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#2c3342] bg-[#161b24] px-2.5 py-1.5 text-[11px]">
              <Cloud className="h-3.5 w-3.5 text-emerald-400" />
              <span className="max-w-[140px] truncate text-slate-200">
                {user.displayName || 'Creador'}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!authReady || isSigningIn}
              onClick={() => void signIn()}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[#303642] bg-[#171c26] px-3 text-xs font-semibold text-slate-100 hover:bg-[#212736] disabled:opacity-50 whitespace-nowrap"
            >
              {isSigningIn ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogIn className="h-3.5 w-3.5 text-cyan-300" />
              )}
              <span>Conectar Google</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setRightMode('upload')}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
          >
            <CloudUpload className="h-4 w-4" />
            <span>Subir modelo 3D</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1540px] flex-1 flex-col gap-5 px-4 py-5 sm:px-8">
        <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[#202632] pb-4">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Biblioteca abierta de geometría 3D para LOOPA IA
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400 sm:text-sm">
              Sube archivos OBJ, STL, FBX, DAE, GLB, GLTF o PLY y comparte prompts reales. Cada modelo público amplía lo que LOOPA CODE entiende y genera.
            </p>
          </div>
          <p className="text-xs font-medium text-slate-400 tabular-nums">
            {models.length} modelos guardados · {filteredModels.length} visibles
          </p>
        </section>

        {(authError || dbError || actionError) && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/30 bg-rose-950/35 px-4 py-2.5 text-xs text-rose-100"
          >
            {actionError || authError || dbError}
          </p>
        )}

        <div className="grid min-h-[620px] flex-1 gap-5 lg:grid-cols-[minmax(360px,1.02fr)_minmax(420px,0.98fr)]">
          {/* Left: Public catalog */}
          <section className="flex min-h-[540px] flex-col overflow-hidden rounded-2xl border border-[#252a35] bg-[#11141a]">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#252a35] bg-[#0e1117] p-3.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar jarrón, silla, edificio, personaje..."
                  aria-label="Buscar modelos en la base pública"
                  className="w-full rounded-lg border border-[#303642] bg-[#090c11] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-cyan-400/60"
                />
              </div>

              <select
                aria-label="Filtrar por categoría"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(
                    e.target.value as LearnedModelCategory | 'all',
                  )
                }
                className="rounded-lg border border-[#303642] bg-[#090c11] px-2.5 py-2 text-xs text-slate-200 outline-none"
              >
                <option value="all">Todas las categorías</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {MODEL_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>

              {user && (
                <select
                  aria-label="Filtrar autor"
                  value={scopeFilter}
                  onChange={(e) =>
                    setScopeFilter(e.target.value as 'all' | 'mine')
                  }
                  className="rounded-lg border border-[#303642] bg-[#090c11] px-2.5 py-2 text-xs text-slate-200 outline-none"
                >
                  <option value="all">Comunidad + míos</option>
                  <option value="mine">Solo mis subidas</option>
                </select>
              )}

              <button
                type="button"
                onClick={() => void loadModels()}
                disabled={isLoading}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[#303642] px-3 text-xs font-semibold text-slate-300 hover:bg-[#1e2430] disabled:opacity-50"
                title="Actualizar lista"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              {isLoading && models.length === 0 ? (
                <div className="flex h-60 items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                  <span>Cargando modelos de la comunidad...</span>
                </div>
              ) : filteredModels.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#303642] bg-[#0e1117] p-6 text-center">
                  <Database className="h-7 w-7 text-cyan-300/70" />
                  <p className="mt-3 text-xs font-semibold text-slate-200">
                    No se encontraron modelos con ese filtro
                  </p>
                  <p className="mt-1 max-w-xs text-[11px] text-slate-400">
                    Prueba otra búsqueda o sube tu propio modelo .obj, .stl, .fbx o .dae para ampliar la colección.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredModels.map((model) => {
                    const isSelected =
                      rightMode === 'inspector' && selectedModel?.id === model.id;
                    const isMine = user ? model.ownerUid === user.uid : false;
                    return (
                      <article
                        key={model.id}
                        className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                          isSelected
                            ? 'border-cyan-400/60 bg-[#171d28]'
                            : 'border-[#252a35] bg-[#141821] hover:border-[#374151]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedModel(model);
                                setRightMode('inspector');
                              }}
                              className="min-w-0 text-left"
                            >
                              <h3 className="truncate text-xs font-bold text-white hover:text-cyan-300">
                                {model.name}
                              </h3>
                              <p className="mt-0.5 truncate text-[10px] text-slate-400">
                                por {model.authorName}
                              </p>
                            </button>
                            <span
                              className="shrink-0 text-slate-400"
                              title={
                                model.visibility === 'public'
                                  ? 'Modelo público'
                                  : 'Modelo privado'
                              }
                            >
                              {model.visibility === 'public' ? (
                                <Globe className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Lock className="h-3.5 w-3.5 text-slate-400" />
                              )}
                            </span>
                          </div>

                          <p className="text-[10px] text-cyan-300 tabular-nums">
                            {MODEL_CATEGORY_LABELS[model.category]} ·{' '}
                            {model.stats.vertexCount.toLocaleString()} v. ·{' '}
                            {model.stats.faceCount.toLocaleString()} caras ·{' '}
                            {model.learnedUsageCount} usos IA
                          </p>

                          <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                            “{model.prompt}”
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#242a36] pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedModel(model);
                                setRightMode('inspector');
                              }}
                              className="flex items-center gap-1 rounded-md border border-[#303642] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Ver 3D</span>
                            </button>
                            <a
                              href={`/code?learnedModel=${encodeURIComponent(
                                model.id,
                              )}`}
                              className="flex items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>Usar en CODE</span>
                            </a>
                          </div>

                          {isMine && (
                            <button
                              type="button"
                              disabled={deletingId === model.id}
                              onClick={() => void handleDelete(model.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
                              title="Eliminar mi modelo"
                              aria-label={`Eliminar ${model.name}`}
                            >
                              {deletingId === model.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Right: 3D Inspector or Direct Uploader */}
          <section className="flex min-h-[540px] flex-col overflow-hidden rounded-2xl border border-[#252a35] bg-[#11141a]">
            <div className="flex items-center justify-between gap-2 border-b border-[#252a35] bg-[#0e1117] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRightMode('inspector')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    rightMode === 'inspector'
                      ? 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Inspector 3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightMode('upload')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    rightMode === 'upload'
                      ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Aportar archivo 3D</span>
                </button>
              </div>

              {rightMode === 'inspector' && previewDesign && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyJson()}
                    className="flex items-center gap-1 rounded-lg border border-[#303642] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-[#1e2430]"
                  >
                    <Clipboard className="h-3 w-3" />
                    <span>Copiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400"
                  >
                    <Download className="h-3 w-3" />
                    <span>JSON</span>
                  </button>
                </div>
              )}
            </div>

            {rightMode === 'inspector' ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-[340px] flex-1">
                  <CustomNodePreview3D
                    mesh={previewDesign?.mesh ?? null}
                    previewParts={previewDesign?.previewParts ?? null}
                    displayMode={displayMode}
                    onSelectDisplayMode={setDisplayMode}
                    className="h-full min-h-[340px]"
                    emptyLabel={
                      isBuildingPreview
                        ? 'Reconstruyendo geometría 3D...'
                        : 'Selecciona un modelo de la lista para inspeccionarlo en 3D.'
                    }
                  />
                </div>
                {selectedModel && (
                  <div className="border-t border-[#252a35] bg-[#0e1117] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">
                        {selectedModel.name}
                      </h3>
                      <span className="text-[11px] text-cyan-300 tabular-nums">
                        {selectedModel.stats.boundsSize
                          .map((v) => v.toFixed(2))
                          .join(' × ')}{' '}
                        m
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      {selectedModel.summary || selectedModel.prompt}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      <Brain className="mr-1 inline h-3.5 w-3.5 text-cyan-300" />
                      La IA estudia automáticamente su silueta y proporciones cuando pidas modelos similares.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={UNIVERSAL_MODEL_ACCEPT}
                  className="hidden"
                  onChange={handleFileChange}
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDropFile}
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center transition-colors ${
                    isDragOver
                      ? 'border-cyan-400 bg-cyan-500/10'
                      : 'border-[#3b4352] bg-[#0d1118]'
                  }`}
                >
                  <FileUp className="h-7 w-7 text-cyan-300" />
                  <p className="mt-2 text-xs font-bold text-white">
                    {importStatus ||
                      'Arrastra un archivo 3D o selecciónalo desde tu dispositivo'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Formatos soportados: .obj, .stl, .fbx, .dae, .glb, .gltf y .ply
                  </p>
                  <button
                    type="button"
                    disabled={isImportingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {isImportingFile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isImportingFile
                        ? 'Procesando malla...'
                        : 'Seleccionar archivo 3D'}
                    </span>
                  </button>
                </div>

                {importedFile && (
                  <>
                    <div className="h-56 overflow-hidden rounded-xl border border-[#252a35]">
                      <CustomNodePreview3D
                        mesh={importedFile.mesh}
                        previewParts={importedFile.previewParts}
                        displayMode={displayMode}
                        onSelectDisplayMode={setDisplayMode}
                        className="h-full"
                      />
                    </div>

                    {!user ? (
                      <div className="rounded-xl border border-cyan-400/25 bg-[#0e141e] p-4 text-center">
                        <p className="text-xs font-semibold text-white">
                          Inicia sesión con Google para publicar “{importedFile.name}” en la biblioteca comunitaria
                        </p>
                        <button
                          type="button"
                          disabled={!authReady || isSigningIn}
                          onClick={() => void signIn()}
                          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          <span>Conectar con Google</span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitUpload} className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="community-name"
                              className="mb-1 block text-[11px] font-semibold text-slate-300"
                            >
                              Nombre del modelo
                            </label>
                            <input
                              id="community-name"
                              type="text"
                              required
                              maxLength={120}
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              className="w-full rounded-lg border border-[#303642] bg-[#090c11] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="community-category"
                              className="mb-1 block text-[11px] font-semibold text-slate-300"
                            >
                              Categoría
                            </label>
                            <select
                              id="community-category"
                              value={category}
                              onChange={(e) =>
                                setCategory(
                                  e.target.value as LearnedModelCategory,
                                )
                              }
                              className="w-full rounded-lg border border-[#303642] bg-[#090c11] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60"
                            >
                              {CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {MODEL_CATEGORY_LABELS[cat]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="community-prompt"
                            className="mb-1 block text-[11px] font-semibold text-slate-300"
                          >
                            Prompt de entrenamiento (cómo lo pediría otro usuario)
                          </label>
                          <textarea
                            id="community-prompt"
                            required
                            maxLength={4000}
                            rows={2}
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            className="w-full rounded-lg border border-[#303642] bg-[#090c11] p-2.5 text-xs text-white outline-none focus:border-cyan-400/60"
                          />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="community-tags"
                              className="mb-1 block text-[11px] font-semibold text-slate-300"
                            >
                              Etiquetas (separadas por coma)
                            </label>
                            <input
                              id="community-tags"
                              type="text"
                              value={tagsText}
                              onChange={(e) => setTagsText(e.target.value)}
                              placeholder="jarron, vidrio, decoracion"
                              className="w-full rounded-lg border border-[#303642] bg-[#090c11] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60"
                            />
                          </div>
                          <div>
                            <span className="mb-1 block text-[11px] font-semibold text-slate-300">
                              Visibilidad
                            </span>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setVisibility('public')}
                                className={`flex items-center justify-center gap-1 rounded-lg border py-2 text-xs font-semibold ${
                                  visibility === 'public'
                                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                                    : 'border-[#303642] bg-[#090c11] text-slate-400'
                                }`}
                              >
                                <Globe className="h-3.5 w-3.5" />
                                <span>Público</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setVisibility('private')}
                                className={`flex items-center justify-center gap-1 rounded-lg border py-2 text-xs font-semibold ${
                                  visibility === 'private'
                                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                                    : 'border-[#303642] bg-[#090c11] text-slate-400'
                                }`}
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>Privado</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={clearUploadForm}
                            className="flex items-center gap-1.5 rounded-lg border border-[#303642] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1e2430]"
                          >
                            <Eraser className="h-3.5 w-3.5" />
                            <span>Limpiar campos</span>
                          </button>
                          <button
                            type="submit"
                            disabled={
                              isUploading || !name.trim() || !prompt.trim()
                            }
                            className="flex items-center gap-1.5 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
                          >
                            {isUploading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CloudUpload className="h-4 w-4" />
                            )}
                            <span>
                              {isUploading
                                ? 'Publicando...'
                                : 'Publicar en la biblioteca'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {notice && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-400/30 bg-[#10201a] px-3.5 py-2 text-xs text-emerald-100 shadow-xl"
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-1 hover:bg-white/10"
            aria-label="Cerrar notificación"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
