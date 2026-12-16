import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Brain,
  Cloud,
  CloudUpload,
  Database,
  Eye,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { LocalGeometryDesign } from '../core/code/localGeometryGenerator';
import type { SerializedEditableMesh } from '../core/mesh/EditableMesh';
import {
  appendTransformedMeshGeometry,
  applyObjectTransformToMesh,
} from '../core/mesh/operations';
import { EditableMesh } from '../core/mesh/EditableMesh';
import type { SceneObjectData } from '../core/project/types';
import {
  MODEL_CATEGORY_LABELS,
  reconstructDesignFromLearnedModelAsync,
  type LearnedModelCategory,
  type LearnedModelRecord,
  type LearnedModelSourceType,
  type LearnedModelVisibility,
  type UploadLearnedModelInput,
} from '../core/firebase/learnedModelsService';

export interface UploadableModelCandidate {
  key: string;
  label: string;
  sourceType: LearnedModelSourceType;
  defaultName: string;
  defaultPrompt: string;
  defaultSummary: string;
  mesh: SerializedEditableMesh;
  parts?: LocalGeometryDesign['parts'];
  proceduralLanguage?: LocalGeometryDesign['language'];
  proceduralCode?: string;
}

interface LearnedModelsModalProps {
  isOpen: boolean;
  initialTab?: 'library' | 'upload';
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  onSignIn: () => Promise<unknown>;
  onSignOut: () => Promise<void>;
  models: LearnedModelRecord[];
  isLoadingModels: boolean;
  dbError: string | null;
  onRefreshModels: () => Promise<void>;
  onUploadModel: (
    input: UploadLearnedModelInput,
  ) => Promise<{ record: LearnedModelRecord; omittedDenseMesh: boolean }>;
  onDeleteModel: (modelId: string) => Promise<void>;
  onPreviewModel?: (design: LocalGeometryDesign) => void;
  onLoadModelToChat?: (design: LocalGeometryDesign, sourcePrompt: string) => void;
  onAddModelToProject?: (mesh: SerializedEditableMesh, name: string) => void;
  currentDesign: LocalGeometryDesign | null;
  currentPromptHint?: string;
  projectNameHint?: string;
  sourcePreviewMesh?: SerializedEditableMesh | null;
  sourcePreviewName?: string | null;
  sceneObjects?: SceneObjectData[];
  onClose: () => void;
}

const CATEGORIES = Object.keys(
  MODEL_CATEGORY_LABELS,
) as LearnedModelCategory[];

export const LearnedModelsModal: React.FC<LearnedModelsModalProps> = ({
  isOpen,
  initialTab = 'library',
  user,
  authReady,
  isSigningIn,
  authError,
  onSignIn,
  onSignOut,
  models,
  isLoadingModels,
  dbError,
  onRefreshModels,
  onUploadModel,
  onDeleteModel,
  onPreviewModel,
  onLoadModelToChat,
  onAddModelToProject,
  currentDesign,
  currentPromptHint,
  projectNameHint,
  sourcePreviewMesh,
  sourcePreviewName,
  sceneObjects = [],
  onClose,
}) => {
  const candidates = useMemo<UploadableModelCandidate[]>(() => {
    const list: UploadableModelCandidate[] = [];
    if (currentDesign) {
      list.push({
        key: 'loopa_code_design',
        label: `Modelo actual LOOPA CODE: ${currentDesign.name}`,
        sourceType: 'loopa_code',
        defaultName: currentDesign.name,
        defaultPrompt: currentPromptHint?.trim() || currentDesign.name,
        defaultSummary: currentDesign.summary,
        mesh: currentDesign.mesh,
        parts: currentDesign.parts,
        proceduralLanguage: currentDesign.language,
        proceduralCode: currentDesign.proceduralCode,
      });
    } else if (sourcePreviewMesh) {
      list.push({
        key: 'loopa_code_file',
        label: `Archivo ejecutado: ${sourcePreviewName ?? 'Modelo'}`,
        sourceType: 'imported',
        defaultName: sourcePreviewName ?? 'Modelo LOOPA CODE',
        defaultPrompt: sourcePreviewName ?? 'Modelo procedural personalizado',
        defaultSummary: 'Modelo ejecutado desde archivo JSON/JS en LOOPA CODE.',
        mesh: sourcePreviewMesh,
      });
    }

    const validMeshObjects = sceneObjects.filter(
      (obj) =>
        obj.objectType === 'mesh' &&
        obj.mesh.vertices.length > 0 &&
        obj.mesh.faces.length > 0,
    );

    if (validMeshObjects.length >= 2) {
      const combinedMesh = new EditableMesh();
      const identityTransform = {
        position: [0, 0, 0] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
      };
      for (const obj of validMeshObjects) {
        appendTransformedMeshGeometry(
          combinedMesh,
          EditableMesh.fromJSON(obj.mesh),
          obj.transform,
          identityTransform,
        );
      }
      combinedMesh.rebuildIndices();
      const combinedSerialized = combinedMesh.toJSON();
      const partNames = validMeshObjects
        .map((obj) => obj.name)
        .slice(0, 6)
        .join(', ');
      const projectLabel = projectNameHint?.trim() || 'Proyecto 3D';
      list.push({
        key: 'project_combined',
        label: `Proyecto completo: ${projectLabel} (${validMeshObjects.length} objetos · ${combinedSerialized.vertices.length} v.)`,
        sourceType: 'scene_object',
        defaultName: projectLabel,
        defaultPrompt: `Crea un modelo 3D de ${projectLabel} (${partNames})`,
        defaultSummary: `Modelo completo "${projectLabel}" con ${validMeshObjects.length} objetos (${partNames}), ${combinedSerialized.vertices.length} vértices y ${combinedSerialized.faces.length} caras.`,
        mesh: combinedSerialized,
      });
    }

    for (const obj of validMeshObjects) {
      const worldMesh = applyObjectTransformToMesh(
        EditableMesh.fromJSON(obj.mesh),
        obj.transform,
      ).toJSON();
      list.push({
        key: `scene_${obj.id}`,
        label: `Escena del proyecto: ${obj.name} (${obj.mesh.vertices.length} v.)`,
        sourceType: 'scene_object',
        defaultName: obj.name,
        defaultPrompt: `Crea un modelo 3D de ${obj.name}`,
        defaultSummary: `Modelo "${obj.name}" creado en LOOPA Studio con ${obj.mesh.vertices.length} vértices y ${obj.mesh.faces.length} caras.`,
        mesh: worldMesh,
      });
    }
    return list;
  }, [
    currentDesign,
    currentPromptHint,
    projectNameHint,
    sceneObjects,
    sourcePreviewMesh,
    sourcePreviewName,
  ]);

  const [activeTab, setActiveTab] = useState<'library' | 'upload'>(initialTab);
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string>('');
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<LearnedModelCategory>('prop');
  const [tagsText, setTagsText] = useState('');
  const [visibility, setVisibility] =
    useState<LearnedModelVisibility>('private');
  const [isUploading, setIsUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const [searchText, setSearchText] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine' | 'public'>(
    'all',
  );
  const [categoryFilter, setCategoryFilter] = useState<
    LearnedModelCategory | 'all'
  >('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const selectedCandidate = useMemo(
    () =>
      candidates.find((c) => c.key === selectedCandidateKey) ??
      candidates[0] ??
      null,
    [candidates, selectedCandidateKey],
  );

  const syncFormFromCandidate = (candidate: UploadableModelCandidate | null) => {
    if (!candidate) return;
    setSelectedCandidateKey(candidate.key);
    setName(candidate.defaultName);
    setPrompt(candidate.defaultPrompt);
    setSummary(candidate.defaultSummary);
    setLocalError(null);
  };

  React.useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setLocalError(null);
    setLocalSuccess(null);
    if (candidates.length > 0) {
      const target =
        candidates.find((c) => c.key === selectedCandidateKey) ?? candidates[0];
      syncFormFromCandidate(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, projectNameHint]);

  const filteredModels = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return models.filter((m) => {
      if (scopeFilter === 'mine' && m.ownerUid !== user?.uid) return false;
      if (scopeFilter === 'public' && m.visibility !== 'public') return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${m.name} ${m.prompt} ${m.summary} ${m.tags.join(' ')} ${
        MODEL_CATEGORY_LABELS[m.category]
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [categoryFilter, models, scopeFilter, searchText, user?.uid]);

  if (!isOpen) return null;

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate || isUploading) return;
    setLocalError(null);
    setLocalSuccess(null);
    setIsUploading(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const result = await onUploadModel({
        name,
        prompt,
        summary,
        category,
        tags,
        sourceType: selectedCandidate.sourceType,
        visibility,
        parts: selectedCandidate.parts,
        proceduralLanguage: selectedCandidate.proceduralLanguage,
        proceduralCode: selectedCandidate.proceduralCode,
        mesh: selectedCandidate.mesh,
      });
      setLocalSuccess(
        result.omittedDenseMesh
          ? `Modelo "${result.record.name}" guardado para aprendizaje IA (la malla era muy densa, se guardó su estructura y dimensiones).`
          : `Modelo "${result.record.name}" subido a la base de datos. La IA aprenderá de él en futuras creaciones.`,
      );
      setActiveTab('library');
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'No se pudo subir el modelo a la base de datos.',
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadAction = async (
    model: LearnedModelRecord,
    target: 'preview' | 'chat' | 'project',
  ) => {
    const design = await reconstructDesignFromLearnedModelAsync(model);
    if (!design) {
      setLocalError(
        'Este modelo se guardó solo con metadatos de aprendizaje y no tiene malla descargable.',
      );
      return;
    }
    if (target === 'preview' && onPreviewModel) {
      onPreviewModel(design);
      onClose();
    } else if (target === 'chat' && onLoadModelToChat) {
      onLoadModelToChat(design, model.prompt);
      onClose();
    } else if (target === 'project' && onAddModelToProject) {
      onAddModelToProject(design.mesh, design.name);
      setLocalSuccess(`"${design.name}" añadido al proyecto actual.`);
    }
  };

  const handleDelete = async (modelId: string) => {
    setDeletingId(modelId);
    setLocalError(null);
    try {
      await onDeleteModel(modelId);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No se pudo eliminar el modelo.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Base de datos de modelos y aprendizaje IA"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2a3140] bg-[#11141a] text-[#e5e7eb] shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252a35] bg-[#0e1117] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Base de Datos y Aprendizaje IA
              </h2>
              <p className="text-[11px] text-slate-400">
                Sube tus modelos 3D a Firestore para reutilizarlos y entrenar a LOOPA IA
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2 rounded-lg border border-[#2c3342] bg-[#161b24] px-2.5 py-1.5 text-[11px]">
                <Cloud className="h-3.5 w-3.5 text-emerald-400" />
                <span className="max-w-[140px] truncate text-slate-200">
                  {user.displayName || 'Cuenta conectada'}
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="ml-1 rounded p-1 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                  title="Cerrar sesión de Google"
                  aria-label="Cerrar sesión"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!authReady || isSigningIn}
                onClick={() => void onSignIn()}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                {isSigningIn ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" />
                )}
                <span>Conectar con Google</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2f3644] p-2 text-slate-400 hover:bg-[#1e2430] hover:text-white"
              aria-label="Cerrar base de datos"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {(authError || dbError || localError || localSuccess) && (
          <div className="border-b border-[#252a35] px-4 py-2 sm:px-6">
            {(authError || dbError || localError) && (
              <p className="rounded-lg border border-rose-400/30 bg-rose-950/35 px-3 py-2 text-xs text-rose-100">
                {localError || authError || dbError}
              </p>
            )}
            {localSuccess && (
              <p className="mt-1 rounded-lg border border-emerald-400/30 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-100">
                {localSuccess}
              </p>
            )}
          </div>
        )}

        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
              <Brain className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-bold text-white">
              Conecta tu biblioteca en la nube
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
              Inicia sesión con Google para guardar tus modelos creados en LOOPA CODE o en el modelador 3D. Cada modelo guardado enseña a la IA tus proporciones, piezas y estilo para futuras generaciones.
            </p>
            <button
              type="button"
              disabled={!authReady || isSigningIn}
              onClick={() => void onSignIn()}
              className="mt-5 flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {isSigningIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>Iniciar sesión con Google</span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-[#252a35] bg-[#141820] px-4 py-2 sm:px-6">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('library')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'library'
                      ? 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/40'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Brain className="h-3.5 w-3.5" />
                  <span>Biblioteca aprendida ({models.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'upload'
                      ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/40'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Subir modelo a BD</span>
                </button>
              </div>

              {activeTab === 'library' && (
                <button
                  type="button"
                  disabled={isLoadingModels}
                  onClick={() => void onRefreshModels()}
                  className="flex items-center gap-1.5 rounded-lg border border-[#303642] px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-[#1e2430] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingModels ? 'animate-spin' : ''}`}
                  />
                  <span>Actualizar</span>
                </button>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              {activeTab === 'upload' ? (
                candidates.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#303642] bg-[#0e1117] p-8 text-center">
                    <p className="text-xs font-semibold text-slate-200">
                      Aún no hay geometría disponible para subir
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Crea primero un modelo en el chat de LOOPA CODE, ejecuta un archivo JSON/JS o añade un objeto en tu proyecto 3D.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitUpload} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold text-slate-300">
                        Origen del modelo a subir
                      </label>
                      <select
                        value={selectedCandidate?.key ?? ''}
                        onChange={(e) => {
                          const found =
                            candidates.find((c) => c.key === e.target.value) ??
                            null;
                          syncFormFromCandidate(found);
                        }}
                        className="w-full rounded-lg border border-[#303642] bg-[#090c11] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60"
                      >
                        {candidates.map((cand) => (
                          <option key={cand.key} value={cand.key}>
                            {cand.label}
                          </option>
                        ))}
                      </select>
                      {selectedCandidate && (
                        <p className="mt-1.5 text-[10px] text-slate-400">
                          {selectedCandidate.mesh.vertices.length} vértices ·{' '}
                          {selectedCandidate.mesh.faces.length} caras ·{' '}
                          {selectedCandidate.parts?.length ?? 0} parte(s) procedurales
                        </p>
                      )}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="db-model-name"
                          className="mb-1.5 block text-[11px] font-semibold text-slate-300"
                        >
                          Nombre del modelo
                        </label>
                        <input
                          id="db-model-name"
                          type="text"
                          required
                          maxLength={120}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ej. Silla ergonómica de madera"
                          className="w-full rounded-lg border border-[#303642] bg-[#090c11] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="db-model-category"
                          className="mb-1.5 block text-[11px] font-semibold text-slate-300"
                        >
                          Categoría
                        </label>
                        <select
                          id="db-model-category"
                          value={category}
                          onChange={(e) =>
                            setCategory(e.target.value as LearnedModelCategory)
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
                        htmlFor="db-model-prompt"
                        className="mb-1.5 block text-[11px] font-semibold text-slate-300"
                      >
                        Prompt / Descripción de aprendizaje (cómo pedirías este modelo a la IA)
                      </label>
                      <textarea
                        id="db-model-prompt"
                        required
                        maxLength={4000}
                        rows={3}
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Ej. Crea una mesa baja moderna con tablero ovalado y 4 patas inclinadas..."
                        className="w-full resize-y rounded-lg border border-[#303642] bg-[#090c11] p-2.5 text-xs text-white outline-none focus:border-cyan-400/60"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="db-model-summary"
                        className="mb-1.5 block text-[11px] font-semibold text-slate-300"
                      >
                        Notas de estructura o proporciones (opcional)
                      </label>
                      <textarea
                        id="db-model-summary"
                        maxLength={1000}
                        rows={2}
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                        placeholder="Explica qué piezas o proporciones debe recordar la IA..."
                        className="w-full resize-y rounded-lg border border-[#303642] bg-[#090c11] p-2.5 text-xs text-white outline-none focus:border-cyan-400/60"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="db-model-tags"
                          className="mb-1.5 block text-[11px] font-semibold text-slate-300"
                        >
                          Etiquetas (separadas por coma)
                        </label>
                        <input
                          id="db-model-tags"
                          type="text"
                          value={tagsText}
                          onChange={(e) => setTagsText(e.target.value)}
                          placeholder="madera, moderno, sala"
                          className="w-full rounded-lg border border-[#303642] bg-[#090c11] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60"
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[11px] font-semibold text-slate-300">
                          Visibilidad
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setVisibility('private')}
                            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                              visibility === 'private'
                                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                                : 'border-[#303642] bg-[#090c11] text-slate-400'
                            }`}
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>Privado</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setVisibility('public')}
                            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                              visibility === 'public'
                                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                                : 'border-[#303642] bg-[#090c11] text-slate-400'
                            }`}
                          >
                            <Globe className="h-3.5 w-3.5" />
                            <span>Público</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('library')}
                        className="rounded-lg border border-[#303642] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1c222d]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isUploading || !name.trim() || !prompt.trim()}
                        className="flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
                      >
                        {isUploading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CloudUpload className="h-4 w-4" />
                        )}
                        <span>
                          {isUploading
                            ? 'Subiendo modelo...'
                            : 'Subir a base de datos'}
                        </span>
                      </button>
                    </div>
                  </form>
                )
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Buscar modelos por nombre, prompt o etiqueta..."
                        className="w-full rounded-lg border border-[#303642] bg-[#090c11] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-cyan-400/60"
                      />
                    </div>
                    <select
                      aria-label="Filtrar alcance"
                      value={scopeFilter}
                      onChange={(e) =>
                        setScopeFilter(
                          e.target.value as 'all' | 'mine' | 'public',
                        )
                      }
                      className="rounded-lg border border-[#303642] bg-[#090c11] px-2.5 py-2 text-xs text-slate-200 outline-none"
                    >
                      <option value="all">Todos</option>
                      <option value="mine">Mis modelos</option>
                      <option value="public">Públicos</option>
                    </select>
                    <select
                      aria-label="Filtrar categoría"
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
                  </div>

                  {isLoadingModels && models.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                      <span>Cargando modelos de Firestore...</span>
                    </div>
                  ) : filteredModels.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#303642] bg-[#0e1117] p-8 text-center">
                      <Sparkles className="mx-auto h-7 w-7 text-cyan-300/70" />
                      <p className="mt-3 text-xs font-semibold text-slate-200">
                        No hay modelos en esta vista todavía
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Sube tu primer modelo para guardarlo en Firestore y que la IA empiece a aprender de tus diseños.
                      </p>
                      {candidates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('upload')}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300"
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          <span>Subir modelo ahora</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {filteredModels.map((model) => {
                        const isMine = model.ownerUid === user.uid;
                        const hasMeshOrParts = Boolean(
                          model.meshData ||
                            model.parts.length > 0 ||
                            model.proceduralCode,
                        );
                        return (
                          <article
                            key={model.id}
                            className="flex flex-col justify-between gap-3 rounded-xl border border-[#252a35] bg-[#161a23] p-3.5"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="truncate text-xs font-bold text-white">
                                  {model.name}
                                </h3>
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    model.visibility === 'public'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-slate-700/60 text-slate-300'
                                  }`}
                                >
                                  {model.visibility === 'public' ? (
                                    <Globe className="h-2.5 w-2.5" />
                                  ) : (
                                    <Lock className="h-2.5 w-2.5" />
                                  )}
                                  {model.visibility === 'public'
                                    ? 'Público'
                                    : 'Privado'}
                                </span>
                              </div>

                              <p className="text-[10px] text-cyan-300">
                                {MODEL_CATEGORY_LABELS[model.category]} ·{' '}
                                {model.stats.vertexCount} v. ·{' '}
                                {model.stats.faceCount} caras ·{' '}
                                {model.proceduralLanguage === 'javascript'
                                  ? 'Script JS · '
                                  : model.proceduralLanguage === 'json'
                                    ? 'JSON 3D · '
                                    : `${model.parts.length} partes · `}
                                {model.learnedUsageCount} aprendizaje(s) IA
                              </p>

                              <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                                “{model.prompt}”
                              </p>

                              {model.tags.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {model.tags.slice(0, 5).map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded bg-[#0d1017] px-1.5 py-0.5 text-[9px] text-slate-400"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#242a36] pt-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {hasMeshOrParts && onPreviewModel && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleLoadAction(model, 'preview')
                                    }
                                    className="flex items-center gap-1 rounded-md border border-[#303642] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
                                  >
                                    <Eye className="h-3 w-3" />
                                    <span>Visor 3D</span>
                                  </button>
                                )}
                                {hasMeshOrParts && onLoadModelToChat && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleLoadAction(model, 'chat')
                                    }
                                    className="flex items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                                  >
                                    <Sparkles className="h-3 w-3" />
                                    <span>Editar con IA</span>
                                  </button>
                                )}
                                {hasMeshOrParts && onAddModelToProject && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleLoadAction(model, 'project')
                                    }
                                    className="flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Al proyecto</span>
                                  </button>
                                )}
                              </div>

                              {isMine && (
                                <button
                                  type="button"
                                  disabled={deletingId === model.id}
                                  onClick={() => void handleDelete(model.id)}
                                  className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
                                  title="Eliminar modelo de la base de datos"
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
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
