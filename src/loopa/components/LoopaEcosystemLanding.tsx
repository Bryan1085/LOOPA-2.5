/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  Check,
  Copy,
  Cpu,
  Edit2,
  FolderOpen,
  Globe,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LoopaSymbol } from './BrandLogo';
import { LoopaAppBadge, APP_ACCENT } from './ecosystem/LoopaAppIcon';
import { LOOPA_APP_ORDER, LOOPA_APPS } from '../core/ecosystem/apps';
import type { LoopaAppId } from '../core/ecosystem/types';
import { ProjectSummary, ProjectFolder, ProjectRecoveryRecord } from '../core/project/types';

export type GalleryThumbnailSize = 'xs' | 'sm' | 'md' | 'lg';
export type GalleryThumbnailShape = 'free' | 'rounded' | 'circle' | 'portrait' | 'landscape';
export type GallerySpacing = 'tight' | 'normal' | 'wide';
export type GalleryCanvasTheme = 'default' | 'slate' | 'studio' | 'light';

export interface GalleryCustomization {
  thumbnailSize: GalleryThumbnailSize;
  thumbnailShape: GalleryThumbnailShape;
  spacing: GallerySpacing;
  canvasTheme: GalleryCanvasTheme;
  showName: boolean;
  dropShadow: boolean;
}

export const GALLERY_CUSTOMIZATION_KEY = 'loopa_gallery_customization_v1';

export const DEFAULT_GALLERY_CUSTOMIZATION: GalleryCustomization = {
  thumbnailSize: 'sm',
  thumbnailShape: 'free',
  spacing: 'normal',
  canvasTheme: 'default',
  showName: true,
  dropShadow: true,
};

function loadGalleryCustomization(): GalleryCustomization {
  try {
    const raw = localStorage.getItem(GALLERY_CUSTOMIZATION_KEY);
    if (!raw) return DEFAULT_GALLERY_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<GalleryCustomization>;
    return {
      thumbnailSize:
        parsed.thumbnailSize === 'xs' ||
        parsed.thumbnailSize === 'sm' ||
        parsed.thumbnailSize === 'md' ||
        parsed.thumbnailSize === 'lg'
          ? parsed.thumbnailSize
          : DEFAULT_GALLERY_CUSTOMIZATION.thumbnailSize,
      thumbnailShape:
        parsed.thumbnailShape === 'free' ||
        parsed.thumbnailShape === 'rounded' ||
        parsed.thumbnailShape === 'circle' ||
        parsed.thumbnailShape === 'portrait' ||
        parsed.thumbnailShape === 'landscape'
          ? parsed.thumbnailShape
          : DEFAULT_GALLERY_CUSTOMIZATION.thumbnailShape,
      spacing:
        parsed.spacing === 'tight' ||
        parsed.spacing === 'normal' ||
        parsed.spacing === 'wide'
          ? parsed.spacing
          : DEFAULT_GALLERY_CUSTOMIZATION.spacing,
      canvasTheme:
        parsed.canvasTheme === 'default' ||
        parsed.canvasTheme === 'slate' ||
        parsed.canvasTheme === 'studio' ||
        parsed.canvasTheme === 'light'
          ? parsed.canvasTheme
          : DEFAULT_GALLERY_CUSTOMIZATION.canvasTheme,
      showName:
        typeof parsed.showName === 'boolean'
          ? parsed.showName
          : DEFAULT_GALLERY_CUSTOMIZATION.showName,
      dropShadow:
        typeof parsed.dropShadow === 'boolean'
          ? parsed.dropShadow
          : DEFAULT_GALLERY_CUSTOMIZATION.dropShadow,
    };
  } catch {
    return DEFAULT_GALLERY_CUSTOMIZATION;
  }
}

interface LoopaEcosystemLandingProps {
  projects: ProjectSummary[];
  folders: ProjectFolder[];
  activeProjectId: string;
  startupRecoveryList?: ProjectRecoveryRecord[];
  onOpenProject: (projectId: string) => Promise<boolean>;
  onCreateProjectModal: () => void;
  onSyncProject: () => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProjects: (ids: string[]) => Promise<boolean> | void;
  onImportModelFiles: (files: FileList, folderId: string | null) => void;
  onApplyRecoveryDraft?: (record: ProjectRecoveryRecord) => void;
  onDiscardRecoveryDraft?: (projectId: string) => void;
  onOpenModeler: () => void;
  onOpenSculpt: () => void;
  onOpenMaterials: () => void;
  onOpenUVs: () => void;
  onOpenNodes: () => void;
  onOpenCode: () => void;
  onOpenTimelapse?: (proj: ProjectSummary) => void;
  onShareProject?: (proj: ProjectSummary) => void;
  onUploadProjectToDb?: (proj: ProjectSummary) => void;
  onExportProjectPng?: (proj: ProjectSummary) => void;
  onNotify: (msg: string) => void;
}

export type GallerySortKey = 'updated' | 'created' | 'name';

const SORT_LABELS: Record<GallerySortKey, string> = {
  updated: 'Última modificación',
  created: 'Fecha de creación',
  name: 'Nombre (A–Z)',
};

const SIZE_LABELS: Record<GalleryThumbnailSize, string> = {
  xs: 'Mini',
  sm: 'Pequeño',
  md: 'Mediano',
  lg: 'Grande',
};

const SHAPE_LABELS: Record<GalleryThumbnailShape, string> = {
  free: 'Libre (sin recuadro)',
  rounded: 'Suave',
  circle: 'Circular',
  portrait: 'Vertical',
  landscape: 'Horizontal',
};

const SPACING_LABELS: Record<GallerySpacing, string> = {
  tight: 'Compacto',
  normal: 'Normal',
  wide: 'Amplio',
};

const THEME_LABELS: Record<GalleryCanvasTheme, string> = {
  default: 'Oscuro',
  slate: 'Pizarra',
  studio: 'Estudio',
  light: 'Claro',
};

const GRID_COLS_CLASS: Record<GalleryThumbnailSize, string> = {
  xs: 'grid-cols-3 min-[420px]:grid-cols-4 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-8 xl:grid-cols-9',
  sm: 'grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7',
  md: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5',
  lg: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
};

const GRID_GAP_CLASS: Record<GallerySpacing, string> = {
  tight: 'gap-3',
  normal: 'gap-5',
  wide: 'gap-8',
};

const ASPECT_CLASS: Record<GalleryThumbnailShape, string> = {
  free: 'aspect-square',
  rounded: 'aspect-square',
  circle: 'aspect-square',
  portrait: 'aspect-[3/4]',
  landscape: 'aspect-[4/3]',
};

const ACTION_TRAY_WIDTH = 96;

export function sortProjects(projects: ProjectSummary[], key: GallerySortKey): ProjectSummary[] {
  const list = [...projects];
  if (key === 'name') {
    list.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true }));
  } else if (key === 'created') {
    list.sort((a, b) => b.createdAt - a.createdAt);
  } else {
    list.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return list;
}

interface SwipeGestureState {
  source: 'pointer' | 'touch';
  projectId: string;
  startX: number;
  startY: number;
  baseOffset: number;
  currentOffset: number;
  axis: 'x' | 'y' | null;
}

export function LoopaEcosystemLanding({
  projects,
  folders,
  activeProjectId,
  startupRecoveryList = [],
  onOpenProject,
  onCreateProjectModal,
  onSyncProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProjects,
  onImportModelFiles,
  onApplyRecoveryDraft,
  onDiscardRecoveryDraft,
  onOpenModeler,
  onOpenSculpt,
  onOpenMaterials,
  onOpenUVs,
  onOpenNodes,
  onOpenCode,
  onShareProject,
  onUploadProjectToDb,
}: LoopaEcosystemLandingProps) {
  const [selectedTab, setSelectedTab] = useState<'gallery' | 'ecosystem'>('gallery');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<GallerySortKey>('updated');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [prefs, setPrefs] = useState<GalleryCustomization>(() => loadGalleryCustomization());

  const [swipedProjectId, setSwipedProjectId] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<{ projectId: string; offset: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gestureRef = useRef<SwipeGestureState | null>(null);
  const suppressNextClickProjectIdRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(GALLERY_CUSTOMIZATION_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [prefs]);

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = projects.filter((p) => {
      const matchesSearch = !q || p.name.toLowerCase().includes(q);
      const matchesFolder = selectedFolderId === null ? true : p.folderId === selectedFolderId;
      return matchesSearch && matchesFolder;
    });
    return sortProjects(filtered, sortKey);
  }, [projects, searchQuery, selectedFolderId, sortKey]);

  const openHandlers: Record<LoopaAppId, () => void> = {
    modeler: onOpenModeler,
    sculpt: onOpenSculpt,
    uvs: onOpenUVs,
    materials: onOpenMaterials,
    nodes: onOpenNodes,
    code: onOpenCode,
  };

  const commitRename = (id: string) => {
    const name = editNameValue.trim();
    if (name) onRenameProject(id, name);
    setEditingProjectId(null);
  };

  const startGesture = (
    source: 'pointer' | 'touch',
    projectId: string,
    clientX: number,
    clientY: number,
  ) => {
    if (editingProjectId === projectId) return;
    if (gestureRef.current && gestureRef.current.source === 'pointer' && source === 'touch') {
      return;
    }
    const baseOffset = swipedProjectId === projectId ? -ACTION_TRAY_WIDTH : 0;
    gestureRef.current = {
      source,
      projectId,
      startX: clientX,
      startY: clientY,
      baseOffset,
      currentOffset: baseOffset,
      axis: null,
    };
  };

  const moveGesture = (source: 'pointer' | 'touch', clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g || g.source !== source) return;
    const dx = clientX - g.startX;
    const dy = clientY - g.startY;

    if (g.axis === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        g.axis = 'y';
        return;
      }
      g.axis = 'x';
    }

    if (g.axis !== 'x') return;

    const clamped = Math.max(-ACTION_TRAY_WIDTH, Math.min(0, g.baseOffset + dx));
    g.currentOffset = clamped;
    suppressNextClickProjectIdRef.current = g.projectId;
    setActiveDrag({ projectId: g.projectId, offset: clamped });
  };

  const endGesture = (source: 'pointer' | 'touch') => {
    const g = gestureRef.current;
    if (!g || g.source !== source) return;
    gestureRef.current = null;

    if (g.axis === 'x') {
      const shouldOpen =
        g.baseOffset === 0
          ? g.currentOffset <= -ACTION_TRAY_WIDTH * 0.3
          : g.currentOffset <= -ACTION_TRAY_WIDTH * 0.7;
      setSwipedProjectId(shouldOpen ? g.projectId : null);
      window.setTimeout(() => {
        if (suppressNextClickProjectIdRef.current === g.projectId) {
          suppressNextClickProjectIdRef.current = null;
        }
      }, 120);
    }
    setActiveDrag(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || isDeleting) return;
    const targetId = pendingDelete.id;
    setIsDeleting(true);
    try {
      await onDeleteProjects([targetId]);
      if (swipedProjectId === targetId) {
        setSwipedProjectId(null);
      }
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const canvasBgClass =
    prefs.canvasTheme === 'light'
      ? 'bg-zinc-100 text-zinc-900'
      : prefs.canvasTheme === 'slate'
        ? 'bg-slate-900 text-slate-100'
        : prefs.canvasTheme === 'studio'
          ? 'bg-gradient-to-b from-zinc-900 via-zinc-950 to-black text-zinc-100'
          : 'bg-background text-foreground';

  const isLightTheme = prefs.canvasTheme === 'light';

  return (
    <div
      data-testid="gallery-root"
      data-gallery-theme={prefs.canvasTheme}
      className={`absolute inset-0 z-50 ${canvasBgClass} flex flex-col overflow-y-auto select-none transition-colors`}
      onClick={() => {
        if (swipedProjectId) setSwipedProjectId(null);
      }}
    >
      {/* Suite header */}
      <header
        style={{ paddingTop: 'calc(0.75rem + 2mm + env(safe-area-inset-top, 0px))' }}
        className="sticky top-0 z-20 bg-surface/95 text-foreground backdrop-blur-md border-b border-border px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shrink-0">
            <LoopaSymbol className="w-6 h-6 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold tracking-wider">LOOPA SUITE</h1>
            <p className="text-xs text-muted-foreground truncate">Galería de proyectos del ecosistema 3D</p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex bg-surface-raised p-1 rounded-xl border border-border" role="tablist">
            <button
              role="tab"
              aria-selected={selectedTab === 'gallery'}
              onClick={() => setSelectedTab('gallery')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                selectedTab === 'gallery' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" /> Proyectos ({projects.length})
            </button>
            <button
              role="tab"
              aria-selected={selectedTab === 'ecosystem'}
              onClick={() => setSelectedTab('ecosystem')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                selectedTab === 'ecosystem' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" /> Aplicaciones
            </button>
          </div>

          <a
            href="/library"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/20"
          >
            <Globe className="h-4 w-4" /> BD Pública Web
          </a>
          <button
            type="button"
            onClick={onSyncProject}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-surface-raised px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
          >
            <Link2 className="h-4 w-4" /> Sincronizar con otro dispositivo
          </button>
          <button
            onClick={onCreateProjectModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-colors"
          >
            <Plus className="w-4 h-4" /> Nuevo proyecto
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 flex flex-col gap-5">
        {selectedTab === 'gallery' ? (
          <>
            {/* Controls */}
            <div className="flex flex-col gap-3 bg-surface text-foreground border border-border rounded-2xl p-3 sm:p-4">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar proyectos…"
                    aria-label="Buscar proyectos"
                    className="w-full bg-background border border-border focus:border-primary rounded-xl pl-10 pr-4 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none transition-colors"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="whitespace-nowrap">Ordenar por</span>
                    <select
                      value={sortKey}
                      onChange={(e) => setSortKey(e.target.value as GallerySortKey)}
                      aria-label="Ordenar proyectos"
                      className="bg-background border border-border focus:border-primary rounded-xl px-3 py-2 text-xs text-foreground outline-none"
                    >
                      {(Object.keys(SORT_LABELS) as GallerySortKey[]).map((k) => (
                        <option key={k} value={k}>
                          {SORT_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </label>

                  {folders.length > 0 && (
                    <div className="flex items-center gap-1 bg-background border border-border rounded-xl p-1 overflow-x-auto max-w-full">
                      <button
                        onClick={() => setSelectedFolderId(null)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                          selectedFolderId === null ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Todos
                      </button>
                      {folders.map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setSelectedFolderId(f.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                            selectedFolderId === f.id ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {f.name}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    aria-expanded={customizeOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCustomizeOpen((v) => !v);
                    }}
                    data-testid="gallery-customize-toggle"
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      customizeOpen
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-surface-raised hover:bg-accent border-border text-foreground'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Personalizar
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".obj,.stl,.glb,.png,.jpg,.jpeg"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onImportModelFiles(e.target.files, selectedFolderId);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-raised hover:bg-accent border border-border text-foreground text-xs font-semibold transition-colors"
                  >
                    <Upload className="w-4 h-4" /> Importar modelo 3D
                  </button>
                </div>
              </div>

              {/* Gallery customization panel */}
              {customizeOpen && (
                <div
                  data-testid="gallery-customize-panel"
                  onClick={(e) => e.stopPropagation()}
                  className="pt-3 border-t border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
                >
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Tamaño de miniatura
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(SIZE_LABELS) as GalleryThumbnailSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, thumbnailSize: sz }))}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            prefs.thumbnailSize === sz
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {SIZE_LABELS[sz]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Forma
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(SHAPE_LABELS) as GalleryThumbnailShape[]).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, thumbnailShape: sh }))}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            prefs.thumbnailShape === sh
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {SHAPE_LABELS[sh]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Espaciado y fondo
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(SPACING_LABELS) as GallerySpacing[]).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, spacing: sp }))}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            prefs.spacing === sp
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {SPACING_LABELS[sp]}
                        </button>
                      ))}
                      {(Object.keys(THEME_LABELS) as GalleryCanvasTheme[]).map((th) => (
                        <button
                          key={th}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, canvasTheme: th }))}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            prefs.canvasTheme === th
                              ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                              : 'bg-background border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {THEME_LABELS[th]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 flex flex-col justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Visualización
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, showName: !p.showName }))}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          prefs.showName
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {prefs.showName ? 'Nombre visible' : 'Solo imagen'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrefs((p) => ({ ...p, dropShadow: !p.dropShadow }))}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          prefs.dropShadow
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Sombra 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrefs(DEFAULT_GALLERY_CUSTOMIZATION)}
                        title="Restablecer personalización"
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-accent text-muted-foreground hover:text-foreground text-xs font-medium flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Restablecer
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {startupRecoveryList.length > 0 && onApplyRecoveryDraft && onDiscardRecoveryDraft && (
              <div className="bg-warning/10 border border-warning/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-warning">Borrador de recuperación disponible</h4>
                  <p className="text-xs text-muted-foreground">Se detectó una sesión previa interrumpida que puedes recuperar.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onApplyRecoveryDraft(startupRecoveryList[0])}
                    className="px-3 py-1.5 rounded-lg bg-warning text-warning-foreground text-xs font-bold"
                  >
                    Recuperar
                  </button>
                  <button
                    onClick={() => onDiscardRecoveryDraft(startupRecoveryList[0].projectId)}
                    className="px-3 py-1.5 rounded-lg bg-accent text-foreground text-xs font-medium"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            )}

            {visibleProjects.length === 0 ? (
              <div className="bg-surface text-foreground border border-border rounded-3xl p-10 sm:p-16 text-center flex flex-col items-center justify-center gap-4 my-auto">
                <FolderOpen className="w-12 h-12 text-muted-foreground" />
                {projects.length === 0 ? (
                  <>
                    <h3 className="text-lg font-bold">Todavía no hay proyectos</h3>
                    <p className="text-xs text-muted-foreground max-w-sm">
                      Crea un proyecto nuevo o importa un archivo 3D (.obj, .stl, .glb) para empezar.
                    </p>
                    <button
                      onClick={onCreateProjectModal}
                      className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold mt-2"
                    >
                      Crear proyecto nuevo
                    </button>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-bold">Sin resultados</h3>
                    <p className="text-xs text-muted-foreground max-w-sm">
                      Ningún proyecto coincide con la búsqueda o la carpeta seleccionada.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <ul
                data-testid="gallery-project-grid"
                data-thumb-size={prefs.thumbnailSize}
                data-thumb-shape={prefs.thumbnailShape}
                className={`grid ${GRID_COLS_CLASS[prefs.thumbnailSize]} ${GRID_GAP_CLASS[prefs.spacing]}`}
                aria-label="Proyectos"
              >
                {visibleProjects.map((proj) => {
                  const isEditing = editingProjectId === proj.id;
                  const isActive = proj.id === activeProjectId;
                  const isDragging = activeDrag?.projectId === proj.id;
                  const isSwiped = swipedProjectId === proj.id;
                  const offsetPx = isDragging
                    ? activeDrag.offset
                    : isSwiped
                      ? -ACTION_TRAY_WIDTH
                      : 0;
                  const actionsVisible = isSwiped || (isDragging && activeDrag.offset < -8);

                  const isFreeShape = prefs.thumbnailShape === 'free';
                  const shapeContainerClass = isFreeShape
                    ? 'bg-transparent border-0'
                    : prefs.thumbnailShape === 'circle'
                      ? `rounded-full border ${isLightTheme ? 'bg-black/[0.04] border-black/10' : 'bg-white/[0.03] border-white/10'}`
                      : `rounded-2xl border ${isLightTheme ? 'bg-black/[0.04] border-black/10' : 'bg-white/[0.03] border-white/10'}`;

                  const handleShareClick = () => {
                    setSwipedProjectId(null);
                    if (onShareProject) {
                      onShareProject(proj);
                    } else {
                      onUploadProjectToDb?.(proj);
                    }
                  };

                  return (
                    <li
                      key={proj.id}
                      data-testid="gallery-project-card"
                      data-swiped={isSwiped ? 'true' : 'false'}
                      data-shape={prefs.thumbnailShape}
                      onClick={(e) => e.stopPropagation()}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSwipedProjectId((prev) => (prev === proj.id ? null : proj.id));
                      }}
                      onWheel={(e) => {
                        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                          if (e.deltaX > 16) {
                            setSwipedProjectId(proj.id);
                          } else if (e.deltaX < -16 && isSwiped) {
                            setSwipedProjectId(null);
                          }
                        }
                      }}
                      className="group flex flex-col items-center gap-1.5 bg-transparent border-0 p-0 touch-pan-y"
                    >
                      {/* Thumbnail area: clean 3D scene PNG (no outer box when shape is 'free') */}
                      <div
                        className={`relative w-full ${ASPECT_CLASS[prefs.thumbnailShape]} overflow-hidden ${shapeContainerClass}`}
                      >
                        {/* Revealed right-side action drawer (ONLY 4 buttons: Renombrar, Duplicar, Compartir, Eliminar) */}
                        <div
                          data-testid={`gallery-actions-${proj.id}`}
                          className={`absolute inset-y-0 right-0 w-[96px] p-1.5 grid grid-cols-2 gap-1.5 content-center transition-opacity duration-150 ${
                            actionsVisible
                              ? 'z-20 opacity-100 pointer-events-auto'
                              : 'z-0 opacity-0 pointer-events-none'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSwipedProjectId(null);
                              setEditingProjectId(proj.id);
                              setEditNameValue(proj.name);
                            }}
                            data-testid={`gallery-rename-${proj.id}`}
                            title="Renombrar"
                            aria-label={`Renombrar ${proj.name}`}
                            className="h-9 rounded-xl bg-surface/95 hover:bg-accent border border-border text-foreground flex items-center justify-center shadow-sm transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSwipedProjectId(null);
                              onDuplicateProject(proj.id);
                            }}
                            data-testid={`gallery-duplicate-${proj.id}`}
                            title="Duplicar"
                            aria-label={`Duplicar ${proj.name}`}
                            className="h-9 rounded-xl bg-surface/95 hover:bg-accent border border-border text-foreground flex items-center justify-center shadow-sm transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleShareClick();
                            }}
                            data-testid={
                              onShareProject
                                ? `gallery-share-${proj.id}`
                                : `gallery-upload-db-${proj.id}`
                            }
                            title="Compartir o subir a BD web para IA"
                            aria-label={`Compartir ${proj.name}`}
                            className="h-9 rounded-xl bg-cyan-500/20 hover:bg-cyan-500 border border-cyan-400/40 text-cyan-200 hover:text-slate-950 flex items-center justify-center shadow-sm transition-colors"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setPendingDelete(proj)}
                            data-testid={`gallery-delete-${proj.id}`}
                            title="Eliminar"
                            aria-label={`Eliminar ${proj.name}`}
                            className="h-9 rounded-xl bg-destructive/20 hover:bg-destructive border border-destructive/40 text-destructive hover:text-destructive-foreground flex items-center justify-center shadow-sm transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Sliding transparent 3D PNG layer */}
                        <div
                          data-testid={`gallery-thumb-layer-${proj.id}`}
                          onPointerDown={(e) => startGesture('pointer', proj.id, e.clientX, e.clientY)}
                          onPointerMove={(e) => moveGesture('pointer', e.clientX, e.clientY)}
                          onPointerUp={() => endGesture('pointer')}
                          onPointerCancel={() => endGesture('pointer')}
                          onTouchStart={(e) => {
                            const t = e.touches[0];
                            if (t) startGesture('touch', proj.id, t.clientX, t.clientY);
                          }}
                          onTouchMove={(e) => {
                            const t = e.touches[0];
                            if (t) moveGesture('touch', t.clientX, t.clientY);
                          }}
                          onTouchEnd={() => endGesture('touch')}
                          onTouchCancel={() => endGesture('touch')}
                          style={{
                            transform: `translate3d(${offsetPx}px, 0, 0)`,
                          }}
                          className={`relative z-10 w-full h-full bg-transparent ${
                            isDragging ? '' : 'transition-transform duration-200 ease-out'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (suppressNextClickProjectIdRef.current === proj.id) {
                                suppressNextClickProjectIdRef.current = null;
                                return;
                              }
                              if (isSwiped) {
                                setSwipedProjectId(null);
                                return;
                              }
                              void onOpenProject(proj.id);
                            }}
                            title={proj.name}
                            aria-label={`Abrir ${proj.name}`}
                            className="relative flex items-center justify-center w-full h-full bg-transparent border-0 p-1 cursor-grab active:cursor-grabbing focus:outline-none"
                          >
                            {proj.thumbnailDataUrl ? (
                              <img
                                src={proj.thumbnailDataUrl}
                                alt={`Vista previa de ${proj.name}`}
                                className={`w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.04] ${
                                  prefs.dropShadow
                                    ? '[filter:drop-shadow(0_10px_16px_rgba(0,0,0,0.45))]'
                                    : ''
                                }`}
                                draggable={false}
                              />
                            ) : (
                              <span className="w-full h-full flex items-center justify-center">
                                <Box className="w-8 h-8 text-muted-foreground opacity-60" />
                              </span>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Project name ONLY below the transparent 3D scene image */}
                      {isEditing ? (
                        <div
                          className="w-full flex items-center gap-1 px-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={editNameValue}
                            onChange={(e) => setEditNameValue(e.target.value)}
                            aria-label="Nuevo nombre del proyecto"
                            className="min-w-0 flex-1 bg-surface border border-primary rounded-lg px-2 py-1 text-xs text-foreground outline-none"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(proj.id);
                              else if (e.key === 'Escape') setEditingProjectId(null);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(proj.id)}
                            aria-label="Confirmar renombrado"
                            className="p-1.5 rounded-lg bg-primary text-primary-foreground shrink-0"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProjectId(null)}
                            aria-label="Cancelar renombrado"
                            className="p-1.5 rounded-lg bg-surface border border-border text-foreground shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : prefs.showName ? (
                        <button
                          type="button"
                          onClick={() => void onOpenProject(proj.id)}
                          className={`w-full px-1 text-center text-xs font-medium truncate transition-colors ${
                            isActive
                              ? 'text-primary font-semibold'
                              : isLightTheme
                                ? 'text-zinc-800 hover:text-zinc-950'
                                : 'text-foreground/90 hover:text-foreground'
                          }`}
                          title={proj.name}
                        >
                          {proj.name}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : (
          <div className="space-y-6">
            <div className="bg-surface text-foreground border border-border rounded-3xl p-6 sm:p-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-primary/10 border border-primary/30 text-primary text-xs font-semibold">
                <Cpu className="w-3.5 h-3.5" /> LOOPA Core
              </div>
              <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">Seis aplicaciones, un mismo proyecto</h2>
              <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
                Cada aplicación trabaja solo sobre sus datos. Usa «Compartir con LOOPA Ecosystem» para pasar el proyecto
                abierto de una a otra sin crear copias.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {LOOPA_APP_ORDER.map((id) => {
                const app = LOOPA_APPS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={openHandlers[id]}
                    className={`group text-left bg-surface text-foreground hover:bg-surface-raised border border-border ${APP_ACCENT[id].hoverBorder} rounded-2xl p-5 flex flex-col justify-between gap-6 transition-colors`}
                  >
                    <div>
                      <LoopaAppBadge appId={id} />
                      <h3 className="mt-4 text-base font-bold">{app.name}</h3>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{app.description}</p>
                    </div>
                    <span className={`pt-3 border-t border-border flex items-center justify-between text-xs font-semibold ${APP_ACCENT[id].text}`}>
                      Abrir con el proyecto activo
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-surface text-muted-foreground px-6 py-3 text-center text-xs">
        LOOPA Suite © 2026 — LOOPA Core
      </footer>

      {pendingDelete && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-scrim p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="loopa-delete-title"
          onClick={() => {
            if (!isDeleting) setPendingDelete(null);
          }}
        >
          <div
            className="w-full max-w-sm bg-surface text-foreground border border-border rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="loopa-delete-title" className="text-sm font-bold">
              ¿Eliminar «{pendingDelete.name}»?
            </h3>
            <p className="text-xs text-muted-foreground">
              El proyecto se eliminará de este dispositivo en todas las aplicaciones de LOOPA. No se puede deshacer.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDelete(null)}
                className="px-3.5 py-2 rounded-lg bg-accent text-foreground text-xs font-semibold disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="px-3.5 py-2 rounded-lg bg-destructive text-destructive-foreground text-xs font-bold disabled:opacity-50"
              >
                {isDeleting ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
