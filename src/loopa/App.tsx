import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudUpload, ExternalLink, Film, ImageDown, Link2, Share2, X } from 'lucide-react';
import {
  ExportFormat,
  ExportModelModal,
  ExportRequestConfig,
  ExportScope,
  IoErrorModal,
  IoProgressModal,
  PendingStlImport,
  ReferenceImageImportModal,
  StlImportModal,
} from './components/FileIoModals';
import {
  RecoveryPromptModal,
  ReturnToGalleryModal,
} from './components/GalleryModals';
import { FloatingRadialPair } from './components/FloatingRadialPair';
import {
  FloatingReferenceWindow,
  type FloatingReferenceImageItem,
} from './components/FloatingReferenceWindow';
import { handleIntegerFieldWheel } from './components/integerFieldWheel';
import { LeftToolSidebar } from './components/LeftToolSidebar';
import { LinerPanel } from './components/LinerPanel';
import { MaterialWorkspace } from './components/MaterialWorkspace';
import { MouseEmulationBar } from './components/MouseEmulationBar';
import { NewProjectModal } from './components/NewProjectModal';
import { ProjectGallery } from './components/ProjectGallery';
import { ProjectModal, ProjectModalMode } from './components/ProjectModal';
import { MaterialNodeViewport } from './components/MaterialNodeViewport';
import { MaterialWorkspaceSplit } from './components/MaterialWorkspaceSplit';
import { NodeWorkspace } from './components/NodeWorkspace';
import { NodeWorkspaceSplit } from './components/NodeWorkspaceSplit';
import { CodeWorkspace } from './components/CodeWorkspace';
import { CodeWorkspaceSplit } from './components/CodeWorkspaceSplit';
import type {
  NodeEditorCanvasHandle,
  NodeEditorInteractionMode,
} from './components/NodeEditorCanvas';
import { SculptDualViewportSplit } from './components/SculptDualViewportSplit';
import { SculptQuickSlidersBar } from './components/SculptQuickSlidersBar';
import { SettingsModal, SettingsTabId } from './components/SettingsModal';
import { TimelapseModal } from './components/TimelapseModal';
import { SceneStatsInfo, TopBar, WorkspaceId } from './components/TopBar';
import { LoopaCodeWorkspace } from './components/LoopaCodeWorkspace';
import { LearnedModelsModal } from './components/LearnedModelsModal';
import { TutorialFloatingHud } from './components/academy/TutorialFloatingHud';
import { TutorialSpotlightOverlay } from './components/academy/TutorialSpotlightOverlay';
import { subscribeAcademyActions } from './core/academy/actionBus';
import {
  clearActiveTutorialSession,
  loadAcademyProgress,
  markTutorialCompleted,
  saveAcademyProgress,
  saveTutorialBookmark,
} from './core/academy/progressStorage';
import { ACADEMY_TUTORIALS, getTutorialById } from './core/academy/tutorials';
import type {
  AcademyActionEvent,
  AcademyProgressState,
  TutorialMistakeFeedback,
  TutorialStepBaseline,
  TutorialValidationContext,
} from './core/academy/types';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LoopaEcosystemLanding } from './components/LoopaEcosystemLanding';
import { ProjectEcosystemLauncherModal } from './components/ProjectEcosystemLauncherModal';
import {
  UVQuickAccessState,
  UVWorkspace,
  UVWorkspaceHandle,
} from './components/UVWorkspace';
import { Viewport3D, Viewport3DHandle } from './components/Viewport3D';
import { WorkspaceQuickControls } from './components/WorkspaceQuickControls';
import { EditableMesh } from './core/mesh/EditableMesh';
import {
  LoadedImageReferencePayload,
  loadReferenceImageFile,
} from './core/io/imageReference';
import {
  MAX_IMPORT_FILE_BYTES,
  stripFileExtension,
  triggerFileDownload,
} from './core/io/meshUtils';
import { buildImportedModelProjectData } from './core/io/modelThumbnail';
import { exportObjectsToObj } from './core/io/objExport';
import { parseObjContent } from './core/io/objImport';
import { exportObjectsToStl } from './core/io/stlExport';
import { inspectStlBuffer, parseStlBuffer } from './core/io/stlImport';
import { exportObjectsToGlb } from './core/io/glbExport';
import { parseGlbBuffer } from './core/io/glbImport';
import {
  dataUrlToPngBlob,
  renderObjectsSceneTransparentPng,
  renderProjectSceneTransparentPng,
} from './core/io/pngExport';
import { evaluateObjectsForExport } from './core/modifiers/evaluateModifiers';
import {
  SidebarModuleId,
  ToolbarLayoutPreferences,
  getNextLeftToolbarDisplayMode,
  loadProjectFromAnyStorage,
  loadToolbarLayoutPreferences,
  resetModuleOrganizationInPrefs,
  saveToolbarLayoutPreferences,
  updateProjectThumbnailOnlyAsync,
} from './core/project/storage';
import {
  MaterialAsset,
  ObjectTransform,
  ObjectTransformChange,
  ProjectData,
  ProjectSummary,
  ProjectTemplateId,
  ReferenceImageOrientation,
  SceneObjectData,
  TouchModifierState,
  ViewportDisplayMode,
  WorkMode,
} from './core/project/types';
import type {
  CodeEditorLanguage,
  CodeEvaluationResult,
} from './core/code/codeGeometryTypes';
import { getDefaultTemplateForLanguage } from './core/code/codeTemplates';
import { loadCodeChats } from './core/code/codeChats';
import type { LocalGeometryDesign } from './core/code/localGeometryGenerator';
import {
  deleteLearnedModel,
  fetchLearnedModels,
  fetchPublicLearnedModels,
  uploadLearnedModel,
  type LearnedModelRecord,
  type UploadLearnedModelInput,
} from './core/firebase/learnedModelsService';
import { useFirebaseAuth } from './core/firebase/useFirebaseAuth';
import { getAppDocumentTitle } from './config/brand';
import { DEMO_MODE } from './config/demo';
import { EMPTY_MODIFIER_STATE } from './engine/TouchGestureManager';
import { useModelerStore } from './state/useModelerStore';
import { LOOPA_APPS, PROJECT_DOMAIN_LABELS } from './core/ecosystem/apps';
import {
  computeProjectSignature,
  createEmptyEcosystemMeta,
  finalizeAppSession,
  findStaleUvObjects,
  type ProjectSignature,
  type SessionResult,
} from './core/ecosystem/signatures';
import type { LoopaAppId } from './core/ecosystem/types';
import { ShareWithEcosystemModal } from './components/ecosystem/ShareWithEcosystemModal';
import {
  isManuallyEditableMeshObject,
  isProceduralObject,
  PROCEDURAL_PROTECTED_NOTICE,
} from './core/project/hierarchy';
import { useCompanionBridge } from './companion/useCompanionBridge';
import type { CompanionRemoteToolHandlers } from './companion/useCompanionBridge';
import type {
  CompanionShortcutKey,
  CompanionShortcutModifiers,
} from './companion/protocol';
import { ConnectedDevicesModal } from './components/ConnectedDevicesModal';
import { ProjectSyncModal } from './components/ProjectSyncModal';
import {
  acquireProjectSyncLease,
  connectProjectSync,
  fetchProjectSyncStatus,
  loadProjectSyncCredentials,
  ProjectSyncConnection,
  ProjectSyncConnectionStatus,
  ProjectSyncCredentials,
  releaseProjectSyncLease,
  saveProjectSyncCredentials,
} from './cloud-sync/client';
import type { ProjectSyncLease } from './cloud-sync/protocol';

export default function App() {
  const store = useModelerStore();

  const [activeView, setActiveView] = useState<'gallery' | WorkspaceId>(
    DEMO_MODE ? 'layout' : 'gallery',
  );
  const [modelingAppId, setModelingAppId] = useState<'modeler' | 'sculpt'>(
    'modeler',
  );
  const [showReturnGuardModal, setShowReturnGuardModal] = useState(false);
  const [exitingToGallery, setExitingToGallery] = useState(false);

  const [toolbarPrefs, setToolbarPrefs] = useState<ToolbarLayoutPreferences>(
    () => loadToolbarLayoutPreferences(),
  );
  const [interfaceFullscreen, setInterfaceFullscreen] = useState(false);
  const [referenceWindowOpen, setReferenceWindowOpen] = useState(false);
  const [referenceImages, setReferenceImages] = useState<
    FloatingReferenceImageItem[]
  >([]);
  const [activeReferenceImageId, setActiveReferenceImageId] = useState<
    string | null
  >(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(
    null,
  );

  const handleToggleReferenceWindow = useCallback(() => {
    setReferenceWindowOpen((open) => !open);
  }, []);

  const handleAddReferenceImages = useCallback(
    (items: FloatingReferenceImageItem[]) => {
      if (items.length === 0) return;
      const next = items[0];
      setReferenceImages([next]);
      setActiveReferenceImageId(next.id);
    },
    [],
  );

  const handleRemoveReferenceImage = useCallback((id: string) => {
    setReferenceImages((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setActiveReferenceImageId((currentId) => {
        if (currentId !== id) return currentId;
        return next[0]?.id ?? null;
      });
      return next;
    });
  }, []);

  const LIVE_MODEL_CAPTURE_ID = 'ref_live_model_capture';

  const captureLiveModelReferenceItem = useCallback(
    (
      existingLiveItem?: FloatingReferenceImageItem | null,
    ): FloatingReferenceImageItem | null => {
      const preservedCameraState =
        existingLiveItem?.sourceKind === 'live_model_capture'
          ? (existingLiveItem.capturedCameraState ?? null)
          : null;

      const initialCameraState =
        preservedCameraState ?? viewportRef.current?.getCameraState() ?? null;

      let pngDataUrl =
        viewportRef.current?.captureTransparentPng(
          null,
          512,
          initialCameraState,
        ) ?? null;

      if (!pngDataUrl) {
        pngDataUrl =
          store.renderedObjects.length > 0
            ? renderObjectsSceneTransparentPng(
                store.renderedObjects,
                store.materials,
                {
                  width: 512,
                  height: 512,
                  padding: 20,
                },
              )
            : renderProjectSceneTransparentPng(store.project, {
                width: 512,
                height: 512,
                padding: 20,
              });
      }

      if (!pngDataUrl) return null;

      const sceneLabel = store.project.name || 'escena';
      const safeSlug =
        sceneLabel
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/gi, '-')
          .replace(/^-+|-+$/g, '') || 'escena';

      return {
        id: LIVE_MODEL_CAPTURE_ID,
        name: `${sceneLabel} (PNG)`,
        fileName: `${safeSlug}.png`,
        mimeType: 'image/png',
        imageDataUrl: pngDataUrl,
        naturalWidth: 512,
        naturalHeight: 512,
        sourceKind: 'live_model_capture',
        capturedCameraState: initialCameraState,
      };
    },
    [store.materials, store.project, store.renderedObjects],
  );

  const handleCaptureReferenceModelThumbnail = useCallback(() => {
    const captured = captureLiveModelReferenceItem(null);
    if (!captured) {
      store.showToast('No hay ningún modelo 3D visible para capturar en PNG.');
      return;
    }
    handleAddReferenceImages([captured]);
  }, [captureLiveModelReferenceItem, handleAddReferenceImages, store]);

  const liveReferenceRefreshTimerRef = useRef<number | null>(null);
  const captureLiveModelRef = useRef(captureLiveModelReferenceItem);
  captureLiveModelRef.current = captureLiveModelReferenceItem;
  const isLiveModelReferenceActiveRef = useRef(false);
  const activeReferenceImageRef = useRef<FloatingReferenceImageItem | null>(null);
  activeReferenceImageRef.current =
    referenceImages.find((img) => img.id === activeReferenceImageId) ??
    referenceImages[0] ??
    null;

  const scheduleLiveReferenceModelRefresh = useCallback((delayMs = 80) => {
    if (!isLiveModelReferenceActiveRef.current) return;
    if (liveReferenceRefreshTimerRef.current !== null) return;
    liveReferenceRefreshTimerRef.current = window.setTimeout(() => {
      liveReferenceRefreshTimerRef.current = null;
      if (!isLiveModelReferenceActiveRef.current) return;
      const currentLive = activeReferenceImageRef.current;
      if (!currentLive || currentLive.sourceKind !== 'live_model_capture') {
        return;
      }
      const nextItem = captureLiveModelRef.current(currentLive);
      if (!nextItem) return;
      setReferenceImages((prev) => {
        const current = prev[0];
        if (!current || current.sourceKind !== 'live_model_capture') {
          return prev;
        }
        if (
          current.imageDataUrl === nextItem.imageDataUrl &&
          current.name === nextItem.name
        ) {
          return prev;
        }
        return [nextItem];
      });
    }, delayMs);
  }, []);

  useEffect(() => {
    return () => {
      if (liveReferenceRefreshTimerRef.current !== null) {
        window.clearTimeout(liveReferenceRefreshTimerRef.current);
      }
    };
  }, []);

  const updateToolbarPrefs = useCallback(
    (
      updater: (prev: ToolbarLayoutPreferences) => ToolbarLayoutPreferences,
    ) => {
      setToolbarPrefs((prev) => {
        const next = updater(prev);
        saveToolbarLayoutPreferences(next);
        return next;
      });
    },
    [],
  );

  const handleToggleBarhome = useCallback(() => {
    if (interfaceFullscreen) {
      setInterfaceFullscreen(false);
      updateToolbarPrefs((prev) => ({
        ...prev,
        barhomeVisible: true,
        leftToolbarMode:
          prev.leftToolbarMode === 'hidden' ? 'expanded' : prev.leftToolbarMode,
      }));
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
      return;
    }

    const shouldEnterFullscreen = toolbarPrefs.barhomeVisible;
    if (shouldEnterFullscreen) {
      setInterfaceFullscreen(true);
      updateToolbarPrefs((prev) => ({
        ...prev,
        barhomeVisible: false,
        leftToolbarMode: 'hidden',
        linerVisible: false,
      }));
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen().catch(() => undefined);
      }
      return;
    }

    updateToolbarPrefs((prev) => ({
      ...prev,
      barhomeVisible: !prev.barhomeVisible,
      linerVisible: prev.barhomeVisible ? false : prev.linerVisible,
      leftToolbarMode:
        prev.barhomeVisible ? 'hidden' : prev.leftToolbarMode === 'hidden'
          ? 'expanded'
          : prev.leftToolbarMode,
    }));
  }, [interfaceFullscreen, toolbarPrefs.barhomeVisible, updateToolbarPrefs]);

  const handleToggleInterfaceFullscreen = useCallback(async () => {
    const nextFullscreen = !interfaceFullscreen;
    setInterfaceFullscreen(nextFullscreen);
    updateToolbarPrefs((prev) => ({
      ...prev,
      barhomeVisible: !nextFullscreen,
      leftToolbarMode: nextFullscreen
        ? 'hidden'
        : prev.leftToolbarMode === 'hidden'
          ? 'expanded'
          : prev.leftToolbarMode,
      linerVisible: nextFullscreen ? false : prev.linerVisible,
    }));

    try {
      if (nextFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (!nextFullscreen && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Interface-clean mode remains available even when the browser blocks fullscreen.
    }
  }, [interfaceFullscreen, updateToolbarPrefs]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (document.fullscreenElement) return;
      setInterfaceFullscreen(false);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleLeftToolbar = useCallback(() => {
    updateToolbarPrefs((prev) => ({
      ...prev,
      leftToolbarMode: getNextLeftToolbarDisplayMode(prev.leftToolbarMode),
    }));
  }, [updateToolbarPrefs]);

  const handleToggleLiner = useCallback(() => {
    updateToolbarPrefs((prev) => ({
      ...prev,
      linerVisible: !prev.linerVisible,
    }));
  }, [updateToolbarPrefs]);

  const handleToggleModuleExpanded = useCallback(
    (moduleId: SidebarModuleId) => {
      updateToolbarPrefs((prev) => ({
        ...prev,
        expandedModules: {
          ...prev.expandedModules,
          [moduleId]: !prev.expandedModules[moduleId],
        },
      }));
    },
    [updateToolbarPrefs],
  );

  const handleReorderModules = useCallback(
    (nextOrder: SidebarModuleId[]) => {
      updateToolbarPrefs((prev) => ({
        ...prev,
        moduleOrder: nextOrder,
      }));
    },
    [updateToolbarPrefs],
  );

  const handleResetModuleLayout = useCallback(() => {
    updateToolbarPrefs((prev) => resetModuleOrganizationInPrefs(prev));
    store.showToast('Organización de módulos restablecida');
  }, [store, updateToolbarPrefs]);
  const [projectModalMode, setProjectModalMode] =
    useState<ProjectModalMode | null>(null);
  const [settingsModalTab, setSettingsModalTab] =
    useState<SettingsTabId | null>(null);
  const [codeWorkspaceOpen, setCodeWorkspaceOpen] = useState(false);
  const firebaseAuth = useFirebaseAuth();
  const [galleryDbModalOpen, setGalleryDbModalOpen] = useState(false);
  const [galleryDbLoadingModels, setGalleryDbLoadingModels] = useState(false);
  const [galleryDbError, setGalleryDbError] = useState<string | null>(null);
  const [galleryDbModels, setGalleryDbModels] = useState<LearnedModelRecord[]>([]);
  const [galleryUploadTarget, setGalleryUploadTarget] = useState<{
    projectName: string;
    sceneObjects: SceneObjectData[];
    codeDesign: LocalGeometryDesign | null;
    promptHint?: string;
  } | null>(null);
  const [academyProgress, setAcademyProgress] = useState<AcademyProgressState>(() =>
    loadAcademyProgress(),
  );
  const [activeTutorialId, setActiveTutorialId] = useState<string | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [tutorialPaused, setTutorialPaused] = useState(false);
  const [tutorialCompletedScreen, setTutorialCompletedScreen] = useState(false);
  const [stepEvents, setStepEvents] = useState<AcademyActionEvent[]>([]);
  const [mistakeFeedback, setMistakeFeedback] =
    useState<TutorialMistakeFeedback | null>(null);
  const [stepBaseline, setStepBaseline] = useState<TutorialStepBaseline>({
    objectCount: 0,
    selectedObjectId: null,
    selectedModifierCount: 0,
    selectedMeshVertexCount: 0,
    selectedMeshFaceCount: 0,
    materialCount: 0,
    activeMaterialColor: null,
    selectedTransformSignature: null,
  });
  const [connectedDevicesOpen, setConnectedDevicesOpen] = useState(false);
  const [projectSyncMode, setProjectSyncMode] = useState<'host' | 'join' | null>(null);
  const [syncHostProjectOverride, setSyncHostProjectOverride] =
    useState<ProjectData | null>(null);
  const [shareProjectTarget, setShareProjectTarget] =
    useState<ProjectSummary | null>(null);
  const [syncCredentials, setSyncCredentials] =
    useState<ProjectSyncCredentials | null>(null);
  const [syncLease, setSyncLease] = useState<ProjectSyncLease | null>(null);
  const [syncStatus, setSyncStatus] =
    useState<ProjectSyncConnectionStatus>('disconnected');
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncConnectionRef = useRef<ProjectSyncConnection | null>(null);
  const syncRevisionRef = useRef(0);
  const syncSaveInFlightRef = useRef(false);
  const syncPendingProjectRef = useRef<ProjectData | null>(null);
  const syncSentProjectRef = useRef<ProjectData | null>(null);
  const [timelapseTarget, setTimelapseTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [effectiveModifiers, setEffectiveModifiers] =
    useState<TouchModifierState>(EMPTY_MODIFIER_STATE);
  const [materialNodeEffectiveMods, setMaterialNodeEffectiveMods] =
    useState<TouchModifierState>(EMPTY_MODIFIER_STATE);
  const [nodeEffectiveMods, setNodeEffectiveMods] =
    useState<TouchModifierState>(EMPTY_MODIFIER_STATE);
  const [nodeInteractionMode, setNodeInteractionMode] =
    useState<NodeEditorInteractionMode>('select');
  const [nodeSelectionCount, setNodeSelectionCount] = useState(0);
  const [sculptSecondViewportVisible, setSculptSecondViewportVisible] =
    useState(true);
  const [codeLanguage, setCodeLanguage] = useState<CodeEditorLanguage>('json');
  const [codeSource, setCodeSource] = useState<string>(
    () => getDefaultTemplateForLanguage('json').code,
  );
  const [codeEvaluation, setCodeEvaluation] =
    useState<CodeEvaluationResult | null>(null);
  const [codePreviewVisible, setCodePreviewVisible] = useState(true);
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const secondaryViewportRef = useRef<Viewport3DHandle | null>(null);
  const nodeWorkspaceRef = useRef<NodeEditorCanvasHandle | null>(null);
  const uvWorkspaceRef = useRef<UVWorkspaceHandle | null>(null);
  const preUvWorkModeRef = useRef<WorkMode | null>(null);
  const [uvQuickState, setUvQuickState] = useState<UVQuickAccessState | null>(
    null,
  );
  const [liveTransformOverride, setLiveTransformOverride] = useState<{
    id: string;
    transform: ObjectTransform;
  } | null>(null);
  const [linerTab, setLinerTab] = useState<'hierarchy' | 'modifiers'>(
    'hierarchy',
  );
  const [dismissedNgonKey, setDismissedNgonKey] = useState<string | null>(null);
  const [launcherProject, setLauncherProject] = useState<ProjectSummary | null>(null);

  // Import/Export workflow states & modals
  const [pendingStl, setPendingStl] = useState<PendingStlImport | null>(null);
  const [pendingRefImage, setPendingRefImage] =
    useState<LoadedImageReferencePayload | null>(null);
  const [exportModalConfig, setExportModalConfig] = useState<{
    format: ExportFormat;
    scope: ExportScope;
  } | null>(null);
  const [ioProgress, setIoProgress] = useState<{
    title: string;
    label: string;
    progress: number;
  } | null>(null);
  const [ioError, setIoError] = useState<{
    title: string;
    message: string;
  } | null>(null);

  // Hidden file inputs mounted synchronously for iPad Safari compatibility
  const objInputRef = useRef<HTMLInputElement | null>(null);
  const stlInputRef = useRef<HTMLInputElement | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const externalImportInputRef = useRef<HTMLInputElement | null>(null);
  const jpgInputRef = useRef<HTMLInputElement | null>(null);
  const pngInputRef = useRef<HTMLInputElement | null>(null);
  const nativeProjectInputRef = useRef<HTMLInputElement | null>(null);
  const lastGKeyTimeRef = useRef<number>(0);
  const numericTransformRef = useRef<{
    mode: 'move' | 'rotate' | 'scale';
    axis: 'x' | 'y' | 'z' | null;
    value: string;
  } | null>(null);

  // Only the 3D viewport of Modeler/Sculpt/Materials can produce a thumbnail.
  // In other views it is hidden and would render a blank image, so keep the
  // project's existing thumbnail instead.
  const activeViewRef = useRef(activeView);
  activeViewRef.current = activeView;
  const captureVisibleThumbnail = useCallback((): string | null => {
    const view = activeViewRef.current;
    if (view !== 'layout' && view !== 'materials' && view !== 'nodes' && view !== 'code') return null;
    return viewportRef.current?.captureThumbnail() ?? null;
  }, []);

  useEffect(() => {
    store.registerThumbnailProvider(captureVisibleThumbnail);
    return () => store.registerThumbnailProvider(null);
  }, [captureVisibleThumbnail, store.registerThumbnailProvider]);

  useEffect(() => {
    store.registerCameraStateProvider(
      () => viewportRef.current?.getCameraState() ?? null,
    );
    return () => store.registerCameraStateProvider(null);
  }, [store.registerCameraStateProvider]);

  useEffect(() => {
    store.setModelerActive(activeView !== 'gallery');
  }, [activeView, store.setModelerActive]);

  const modelerDisplayModeBeforeMaterialsRef =
    useRef<ViewportDisplayMode | null>(null);
  const storeDisplayModeRef = useRef(store.settings.displayMode);
  storeDisplayModeRef.current = store.settings.displayMode;
  const setDisplayModeRef = useRef(store.setDisplayMode);
  setDisplayModeRef.current = store.setDisplayMode;
  const prevActiveViewForDisplayRef = useRef(activeView);

  useEffect(() => {
    const prev = prevActiveViewForDisplayRef.current;
    prevActiveViewForDisplayRef.current = activeView;
    if (activeView === 'materials' && prev !== 'materials') {
      if (modelerDisplayModeBeforeMaterialsRef.current === null) {
        modelerDisplayModeBeforeMaterialsRef.current =
          storeDisplayModeRef.current;
      }
      if (storeDisplayModeRef.current !== 'material') {
        setDisplayModeRef.current('material');
      }
    } else if (prev === 'materials' && activeView !== 'materials') {
      const savedMode = modelerDisplayModeBeforeMaterialsRef.current;
      modelerDisplayModeBeforeMaterialsRef.current = null;
      if (savedMode && storeDisplayModeRef.current !== savedMode) {
        setDisplayModeRef.current(savedMode);
      }
    }
  }, [activeView]);

  useEffect(() => {
    document.title = getAppDocumentTitle();
  }, []);

  useEffect(() => {
    document.addEventListener('wheel', handleIntegerFieldWheel, {
      capture: true,
      passive: false,
    });
    return () =>
      document.removeEventListener('wheel', handleIntegerFieldWheel, true);
  }, []);

  // Prompt confirmation before closing browser tab if there are unsaved changes in active modeler session
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeView !== 'gallery' && store.hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [activeView, store.hasUnsavedChanges]);

  const liveSyncPendingRef = useRef<{ id: string; transform: ObjectTransform } | null>(
    null,
  );
  const liveSyncRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!store.simulationPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const elapsedSec = (now - lastTs) / 1000;
      if (elapsedSec >= 1 / 60) {
        lastTs = now;
        store.stepProceduralSimulation(Math.min(0.04, elapsedSec));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [store.simulationPlaying, store.stepProceduralSimulation]);

  useEffect(() => {
    return () => {
      if (liveSyncRafRef.current !== null) {
        window.cancelAnimationFrame(liveSyncRafRef.current);
      }
    };
  }, []);

  const handleLiveObjectTransform = useCallback(
    (id: string, transform: ObjectTransform) => {
      setLiveTransformOverride({ id, transform });
      liveSyncPendingRef.current = { id, transform };
      scheduleLiveReferenceModelRefresh(110);
      if (liveSyncRafRef.current === null) {
        liveSyncRafRef.current = window.requestAnimationFrame(() => {
          liveSyncRafRef.current = null;
          const pending = liveSyncPendingRef.current;
          liveSyncPendingRef.current = null;
          if (pending) {
            store.syncLiveObjectTransformToProcedural(pending.id, pending.transform);
          }
        });
      }
    },
    [scheduleLiveReferenceModelRefresh, store],
  );

  const handleCommitObjectTransform = useCallback(
    (id: string, before: ObjectTransform, after: ObjectTransform) => {
      liveSyncPendingRef.current = null;
      setLiveTransformOverride(null);
      store.commitObjectTransformFromGizmo(id, before, after);
    },
    [store],
  );

  const handleCommitObjectTransforms = useCallback(
    (changes: ObjectTransformChange[]) => {
      liveSyncPendingRef.current = null;
      setLiveTransformOverride(null);
      store.commitObjectTransformsFromGizmo(changes);
    },
    [store],
  );

  /* ==========================================================================
   * File Import Handlers (OBJ, STL, JPG, PNG)
   * ======================================================================== */
  const handleObjFilesSelected = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const files = Array.from(fileList);
      const objFile = files.find((f) => f.name.toLowerCase().endsWith('.obj'));
      const mtlFile = files.find((f) => f.name.toLowerCase().endsWith('.mtl'));

      if (!objFile) {
        setIoError({
          title: 'Archivo no compatible',
          message:
            'Selecciona un archivo con extensión .obj (opcionalmente acompañado de su archivo .mtl).',
        });
        return;
      }

      if (objFile.size === 0) {
        setIoError({
          title: 'Archivo OBJ vacío',
          message: `El archivo "${objFile.name}" no contiene datos.`,
        });
        return;
      }

      if (objFile.size > MAX_IMPORT_FILE_BYTES) {
        setIoError({
          title: 'Archivo demasiado grande',
          message: `El archivo "${objFile.name}" supera el límite seguro de ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
        });
        return;
      }

      try {
        setIoProgress({
          title: 'Importando modelo OBJ',
          label: `Leyendo "${objFile.name}"...`,
          progress: 0.05,
        });
        const objText = await objFile.text();
        const mtlText = mtlFile ? await mtlFile.text() : undefined;

        const result = await parseObjContent(objText, objFile.name, {
          mtlText,
          onProgress: (progress, label) => {
            setIoProgress({
              title: 'Importando modelo OBJ',
              label,
              progress,
            });
          },
        });

        store.importObjParts(result);
        setIoProgress(null);

        if (result.warnings.length > 0) {
          store.showToast(result.warnings[0]);
        }
      } catch (err) {
        setIoProgress(null);
        setIoError({
          title: 'Error al importar OBJ',
          message:
            err instanceof Error
              ? err.message
              : 'El archivo OBJ está dañado o no pudo procesarse.',
        });
      }
    },
    [store],
  );

  const handleStlFileSelected = useCallback(async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    if (!file.name.toLowerCase().endsWith('.stl')) {
      setIoError({
        title: 'Archivo no compatible',
        message: 'Selecciona un archivo 3D con extensión .stl.',
      });
      return;
    }

    if (file.size === 0) {
      setIoError({
        title: 'Archivo STL vacío',
        message: `El archivo "${file.name}" está vacío.`,
      });
      return;
    }

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setIoError({
        title: 'Archivo demasiado grande',
        message: `El archivo "${file.name}" supera el límite seguro de ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const inspection = inspectStlBuffer(buffer);
      setPendingStl({
        fileName: file.name,
        fileSizeBytes: file.size,
        buffer,
        inspection,
      });
    } catch (err) {
      setIoError({
        title: 'Error al leer STL',
        message:
          err instanceof Error
            ? err.message
            : 'El archivo STL está dañado o no es compatible.',
      });
    }
  }, []);

  const handleGlbFileSelected = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const file = fileList[0];
      if (!file.name.toLowerCase().endsWith('.glb')) {
        setIoError({
          title: 'Archivo no compatible',
          message: 'Selecciona un archivo 3D con extensión .glb.',
        });
        return;
      }
      if (file.size === 0) {
        setIoError({ title: 'Archivo GLB vacío', message: `El archivo "${file.name}" está vacío.` });
        return;
      }
      if (file.size > MAX_IMPORT_FILE_BYTES) {
        setIoError({
          title: 'Archivo demasiado grande',
          message: `El archivo "${file.name}" supera el límite seguro de ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
        });
        return;
      }
      try {
        setIoProgress({
          title: 'Importando modelo GLB',
          label: `Leyendo "${file.name}"...`,
          progress: 0.05,
        });
        const result = await parseGlbBuffer(await file.arrayBuffer(), file.name, {
          onProgress: (progress, label) => {
            setIoProgress({
              title: 'Importando modelo GLB',
              label,
              progress,
            });
          },
        });
        store.importObjParts(result);
        setIoProgress(null);
      } catch (err) {
        setIoProgress(null);
        setIoError({
          title: 'Error al importar GLB',
          message:
            err instanceof Error
              ? err.message
              : 'El archivo GLB está dañado o no pudo procesarse.',
        });
      }
    },
    [store],
  );

  const handleConfirmStlImport = useCallback(
    async (scale: number) => {
      if (!pendingStl) return;
      const target = pendingStl;
      setPendingStl(null);
      try {
        setIoProgress({
          title: 'Importando modelo STL',
          label: `Procesando "${target.fileName}"...`,
          progress: 0.08,
        });
        const result = await parseStlBuffer(target.buffer, target.fileName, {
          scale,
          onProgress: (progress, label) => {
            setIoProgress({
              title: 'Importando modelo STL',
              label,
              progress,
            });
          },
        });
        if (target.isGalleryImport) {
          const modelProject = buildImportedModelProjectData({
            projectName: result.name,
            folderId: target.targetGalleryFolderId ?? null,
            stlResult: result,
          });
          const res = await store.importModelAsNewProject(modelProject);
          setIoProgress(null);
          if (!res.ok) {
            setIoError({
              title: 'Error al guardar proyecto STL',
              message:
                res.error ??
                'No se pudo crear el proyecto en la galería.',
            });
            return;
          }
          if (result.warnings.length > 0) {
            store.showToast(result.warnings[0]);
          }
        } else {
          store.importStlResult(result);
          setIoProgress(null);
          if (result.warnings.length > 0) {
            store.showToast(result.warnings[0]);
          }
        }
      } catch (err) {
        setIoProgress(null);
        setIoError({
          title: 'Error al importar STL',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo procesar la geometría STL.',
        });
      }
    },
    [pendingStl, store],
  );

  const handleGalleryModelFilesSelected = useCallback(
    async (fileList: FileList, targetFolderId: string | null) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const objFile = files.find((f) => f.name.toLowerCase().endsWith('.obj'));
      const mtlFile = files.find((f) => f.name.toLowerCase().endsWith('.mtl'));
      const stlFile = files.find((f) => f.name.toLowerCase().endsWith('.stl'));
      const glbFile = files.find((f) => f.name.toLowerCase().endsWith('.glb'));

      if (glbFile) {
        if (glbFile.size === 0) {
          setIoError({
            title: 'Archivo GLB vacío',
            message: `El archivo "${glbFile.name}" está vacío.`,
          });
          return;
        }
        if (glbFile.size > MAX_IMPORT_FILE_BYTES) {
          setIoError({
            title: 'Archivo demasiado grande',
            message: `El archivo "${glbFile.name}" supera el límite seguro de ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
          });
          return;
        }
        try {
          setIoProgress({
            title: 'Importando modelo GLB a galería',
            label: `Leyendo "${glbFile.name}"...`,
            progress: 0.05,
          });
          const result = await parseGlbBuffer(await glbFile.arrayBuffer(), glbFile.name);
          const modelProject = buildImportedModelProjectData({
            projectName: stripFileExtension(glbFile.name),
            folderId: targetFolderId,
            objParts: result.parts,
          });
          const res = await store.importModelAsNewProject(modelProject);
          setIoProgress(null);
          if (!res.ok) {
            setIoError({
              title: 'Error al guardar modelo GLB',
              message: res.error ?? 'No se pudo crear el proyecto en la galería.',
            });
            return;
          }
        } catch (err) {
          setIoProgress(null);
          setIoError({
            title: 'Error al importar GLB',
            message: err instanceof Error ? err.message : 'No se pudo procesar el archivo GLB.',
          });
        }
        return;
      }

      if (objFile) {
        if (objFile.size === 0) {
          setIoError({
            title: 'Archivo OBJ vacío',
            message: `El archivo "${objFile.name}" no contiene datos.`,
          });
          return;
        }
        if (objFile.size > MAX_IMPORT_FILE_BYTES) {
          setIoError({
            title: 'Archivo demasiado grande',
            message: `El archivo "${objFile.name}" supera el límite seguro de ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
          });
          return;
        }
        try {
          setIoProgress({
            title: 'Importando modelo OBJ a galería',
            label: `Leyendo "${objFile.name}"...`,
            progress: 0.05,
          });
          const objText = await objFile.text();
          const mtlText = mtlFile ? await mtlFile.text() : undefined;
          const result = await parseObjContent(objText, objFile.name, {
            mtlText,
            onProgress: (progress, label) => {
              setIoProgress({
                title: 'Importando modelo OBJ a galería',
                label,
                progress,
              });
            },
          });
          const modelProject = buildImportedModelProjectData({
            projectName: stripFileExtension(objFile.name),
            folderId: targetFolderId,
            objParts: result.parts,
          });
          const res = await store.importModelAsNewProject(modelProject);
          setIoProgress(null);
          if (!res.ok) {
            setIoError({
              title: 'Error al guardar modelo OBJ',
              message:
                res.error ??
                'No se pudo crear el proyecto en la galería.',
            });
            return;
          }
          if (result.warnings.length > 0) {
            store.showToast(result.warnings[0]);
          }
        } catch (err) {
          setIoProgress(null);
          setIoError({
            title: 'Error al importar OBJ',
            message:
              err instanceof Error
                ? err.message
                : 'El archivo OBJ está dañado o no pudo procesarse.',
          });
        }
        return;
      }

      if (stlFile) {
        if (stlFile.size === 0) {
          setIoError({
            title: 'Archivo STL vacío',
            message: `El archivo "${stlFile.name}" está vacío.`,
          });
          return;
        }
        if (stlFile.size > MAX_IMPORT_FILE_BYTES) {
          setIoError({
            title: 'Archivo demasiado grande',
            message: `El archivo "${stlFile.name}" supera el límite seguro de ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB.`,
          });
          return;
        }
        try {
          const buffer = await stlFile.arrayBuffer();
          const inspection = inspectStlBuffer(buffer);
          setPendingStl({
            fileName: stlFile.name,
            fileSizeBytes: stlFile.size,
            buffer,
            inspection,
            targetGalleryFolderId: targetFolderId,
            isGalleryImport: true,
          });
        } catch (err) {
          setIoError({
            title: 'Error al leer STL',
            message:
              err instanceof Error
                ? err.message
                : 'El archivo STL está dañado o no es compatible.',
          });
        }
        return;
      }

      setIoError({
        title: 'Formato no compatible',
        message:
          'Selecciona un modelo .obj (opcionalmente con .mtl), .stl o .glb.',
      });
    },
    [store],
  );

  const handleImageFileSelected = useCallback(
    async (fileList: FileList | null, expectedFormat: 'jpg' | 'png') => {
      if (!fileList || fileList.length === 0) return;
      const file = fileList[0];
      try {
        const payload = await loadReferenceImageFile(file, expectedFormat);
        setPendingRefImage(payload);
      } catch (err) {
        setIoError({
          title: 'Imagen de referencia no compatible',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la imagen seleccionada.',
        });
      }
    },
    [],
  );

  const handleExternalImportSelected = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const file = fileList[0];
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.obj')) {
        await handleObjFilesSelected(fileList);
      } else if (lowerName.endsWith('.stl')) {
        await handleStlFileSelected(fileList);
      } else if (lowerName.endsWith('.glb')) {
        await handleGlbFileSelected(fileList);
      } else if (lowerName.endsWith('.png')) {
        await handleImageFileSelected(fileList, 'png');
      } else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
        await handleImageFileSelected(fileList, 'jpg');
      } else if (lowerName.endsWith('.json')) {
        try {
          const text = await file.text();
          const res = store.importModelSpec(text);
          if (!res.ok) {
            setIoError({
              title: 'Ficha técnica no compatible',
              message: res.error ?? 'No se pudo crear el modelo desde la ficha.',
            });
          }
        } catch {
          setIoError({
            title: 'Ficha técnica no compatible',
            message: 'No se pudo leer el archivo JSON seleccionado.',
          });
        }
      } else {
        setIoError({
          title: 'Formato no compatible',
          message: 'Selecciona OBJ, STL, GLB, JSON, PNG, JPG o JPEG.',
        });
      }
    },
    [
      handleGlbFileSelected,
      handleImageFileSelected,
      handleObjFilesSelected,
      handleStlFileSelected,
      store,
    ],
  );

  const handleConfirmReferenceImage = useCallback(
    (orientation: ReferenceImageOrientation) => {
      if (!pendingRefImage) return;
      store.addReferenceImage(pendingRefImage, orientation);
      setPendingRefImage(null);
    },
    [pendingRefImage, store],
  );

  /* ==========================================================================
   * Export Handlers (OBJ / STL)
   * ======================================================================== */
  const openExportModal = useCallback(
    (format: ExportFormat, scope: ExportScope) => {
      if (DEMO_MODE) {
        store.showToast('La exportación no está disponible en la demo');
        return;
      }
      if (scope === 'selected' && !store.selectedObjectId) {
        store.showToast('Selecciona un objeto o exporta la escena completa');
        return;
      }
      setExportModalConfig({ format, scope });
    },
    [store],
  );

  const handleExecuteExport = useCallback(
    async (config: ExportRequestConfig) => {
      const sceneObjects = store.activeScene.objects;
      let targets: SceneObjectData[] = [];
      if (config.scope === 'selected') {
        const sel = sceneObjects.find((o) => o.id === store.selectedObjectId);
        if (sel) targets = [sel];
      } else if (config.scope === 'multiple') {
        const idSet = new Set(config.selectedIds);
        targets = sceneObjects.filter((o) => idSet.has(o.id));
      } else {
        targets = sceneObjects;
      }

      const evaluatedTargets = evaluateObjectsForExport(targets, sceneObjects);
      const baseFilename =
        config.scope === 'selected' && targets.length === 1
          ? stripFileExtension(targets[0].name)
          : stripFileExtension(store.project.name || 'escena');

      setExportModalConfig(null);

      try {
        if (config.format === 'obj') {
          setIoProgress({
            title: 'Exportando modelo OBJ',
            label: 'Preparando geometría...',
            progress: 0.1,
          });
          const result = await exportObjectsToObj(evaluatedTargets, {
            applyTransform: config.applyTransform,
            exportScale: config.exportScale,
            materials: store.materials,
            onProgress: (progress, label) => {
              setIoProgress({
                title: 'Exportando modelo OBJ',
                label,
                progress,
              });
            },
          });
          triggerFileDownload(
            result.objText,
            `${baseFilename}.obj`,
            'text/plain;charset=utf-8',
          );
          setIoProgress(null);
          const skippedMsg =
            result.skippedObjects.length > 0
              ? ` (${result.skippedObjects.length} omitido(s))`
              : '';
          store.showToast(
            `OBJ exportado: ${result.exportedCount} objeto(s)${skippedMsg}`,
          );
        } else if (config.format === 'stl') {
          setIoProgress({
            title: 'Exportando modelo STL',
            label: 'Verificando y triangulando mallas...',
            progress: 0.1,
          });
          const result = await exportObjectsToStl(evaluatedTargets, {
            binary: config.stlBinary,
            applyTransform: config.applyTransform,
            exportScale: config.exportScale,
            onProgress: (progress, label) => {
              setIoProgress({
                title: 'Exportando modelo STL',
                label,
                progress,
              });
            },
          });
          triggerFileDownload(
            result.data,
            `${baseFilename}.stl`,
            config.stlBinary
              ? 'application/octet-stream'
              : 'model/stl;charset=utf-8',
          );
          setIoProgress(null);
          const skippedMsg =
            result.validation.skippedObjects.length > 0
              ? ` · ${result.validation.skippedObjects.length} omitido(s)`
              : '';
          store.showToast(
            `STL exportado (${result.totalTriangles.toLocaleString()} triángulos)${skippedMsg}`,
          );
        } else if (config.format === 'png') {
          setIoProgress({
            title: 'Generando imagen PNG sin fondo',
            label: 'Renderizando escena 3D...',
            progress: 0.35,
          });
          const targetIdSet =
            config.scope === 'scene'
              ? null
              : new Set(targets.map((target) => target.id));
          const liveCapture =
            activeView !== 'gallery'
              ? viewportRef.current?.captureTransparentPng(targetIdSet)
              : null;
          const pngDataUrl =
            liveCapture ??
            renderObjectsSceneTransparentPng(evaluatedTargets, store.materials);
          if (!pngDataUrl) {
            throw new Error(
              'No se pudo renderizar la escena 3D sin fondo (verifica que haya geometría visible).',
            );
          }
          triggerFileDownload(
            dataUrlToPngBlob(pngDataUrl),
            `${baseFilename}.png`,
            'image/png',
          );
          setIoProgress(null);
          store.showToast('Imagen PNG sin fondo exportada');
        } else {
          setIoProgress({
            title: 'Exportando modelo GLB',
            label: 'Preparando geometría...',
            progress: 0.1,
          });
          const result = await exportObjectsToGlb(evaluatedTargets, {
            applyTransform: config.applyTransform,
            exportScale: config.exportScale,
            materials: store.materials,
            onProgress: (progress, label) => {
              setIoProgress({
                title: 'Exportando modelo GLB',
                label,
                progress,
              });
            },
          });
          triggerFileDownload(
            result.data,
            `${baseFilename}.glb`,
            'model/gltf-binary',
          );
          setIoProgress(null);
          const skippedMsg =
            result.skippedObjects.length > 0
              ? ` (${result.skippedObjects.length} omitido(s))`
              : '';
          store.showToast(
            `GLB exportado: ${result.exportedCount} objeto(s)${skippedMsg}`,
          );
        }
      } catch (err) {
        setIoProgress(null);
        setIoError({
          title: `Error al exportar ${config.format.toUpperCase()}`,
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo completar la exportación.',
        });
      }
    },
    [activeView, store],
  );

  const enterModelerWithResetCamera = useCallback(() => {
    setActiveView('layout');
    window.requestAnimationFrame(() => {
      viewportRef.current?.resetCamera();
    });
  }, []);

  // ── LOOPA Core: which ecosystem app is active and what each session changed ──
  const lastAppIdRef = useRef<LoopaAppId>('modeler');
  const activeAppId: LoopaAppId | null = (() => {
    if (activeView === 'gallery') return null;
    if (activeView === 'uv_editing') return 'uvs';
    if (activeView === 'materials') return 'materials';
    if (activeView === 'nodes') return 'nodes';
    if (activeView === 'code') return 'code';
    if (activeView === 'layout') {
      return store.workMode === 'sculpt' ? 'sculpt' : modelingAppId;
    }
    return lastAppIdRef.current;
  })();

  const isReferenceWindowSupportedApp =
    activeView !== 'gallery' &&
    activeView !== 'timelapse' &&
    activeView !== 'code' &&
    (activeAppId === 'modeler' ||
      activeAppId === 'sculpt' ||
      activeAppId === 'materials');

  const isLiveModelReferenceActive =
    isReferenceWindowSupportedApp &&
    referenceWindowOpen &&
    (referenceImages.find((img) => img.id === activeReferenceImageId) ??
      referenceImages[0])?.sourceKind === 'live_model_capture';

  isLiveModelReferenceActiveRef.current = isLiveModelReferenceActive;

  useEffect(() => {
    if (!isLiveModelReferenceActive) {
      if (liveReferenceRefreshTimerRef.current !== null) {
        window.clearTimeout(liveReferenceRefreshTimerRef.current);
        liveReferenceRefreshTimerRef.current = null;
      }
      return;
    }
    scheduleLiveReferenceModelRefresh(70);
  }, [
    isLiveModelReferenceActive,
    scheduleLiveReferenceModelRefresh,
    store.renderedObjects,
    store.meshRevision,
    store.materials,
    store.settings.displayMode,
    store.settings.xrayTransparency,
    store.settings.showWireframeOverlay,
    store.settings.showFaceOrientation,
    store.operatorSession,
  ]);

  /* ==========================================================================
   * Academia LOOPA — Interactive Tutorial Runner
   * ======================================================================== */
  const captureStepBaseline = useCallback((): TutorialStepBaseline => {
    const sel = store.selectedObject;
    const mat =
      sel?.materialId
        ? store.materials.find((m) => m.id === sel.materialId) ?? store.materials[0] ?? null
        : store.materials[0] ?? null;
    return {
      objectCount: store.renderedObjects.length,
      selectedObjectId: sel?.id ?? null,
      selectedModifierCount: sel?.modifiers?.length ?? 0,
      selectedMeshVertexCount: sel?.mesh.vertices.length ?? 0,
      selectedMeshFaceCount: sel?.mesh.faces.length ?? 0,
      materialCount: store.materials.length,
      activeMaterialColor: mat?.baseColor ?? null,
      selectedTransformSignature: sel ? JSON.stringify(sel.transform) : null,
    };
  }, [store.materials, store.renderedObjects.length, store.selectedObject]);

  const activeTutorial = useMemo(
    () => (activeTutorialId ? getTutorialById(activeTutorialId) ?? null : null),
    [activeTutorialId],
  );

  const currentTutorialStep = useMemo(() => {
    if (!activeTutorial) return null;
    return activeTutorial.steps[activeStepIndex] ?? activeTutorial.steps[0] ?? null;
  }, [activeStepIndex, activeTutorial]);

  const tutorialValidationCtx: TutorialValidationContext = useMemo(
    () => ({
      sceneObjects: store.renderedObjects,
      selectedObject: store.selectedObject,
      selectedObjectIds: store.selectedObjectIds,
      workMode: store.workMode,
      editSelectionMode: store.editSelectionMode,
      selectedComponentIds: store.selectedComponentIds,
      activeTool: store.activeTool,
      activeOperatorType: store.operatorSession?.config.type ?? null,
      displayMode: store.settings.displayMode,
      materials: store.materials,
      activeAppId,
      activeView,
      linerOpen: toolbarPrefs.linerVisible,
      linerTab,
      proportionalEnabled: store.settings.proportionalEditing.enabled,
      lastEvent: stepEvents.length > 0 ? stepEvents[stepEvents.length - 1] : null,
      stepEvents,
      baseline: stepBaseline,
    }),
    [
      activeAppId,
      activeView,
      linerTab,
      stepBaseline,
      stepEvents,
      store.activeTool,
      store.editSelectionMode,
      store.materials,
      store.operatorSession?.config.type,
      store.renderedObjects,
      store.selectedComponentIds,
      store.selectedObject,
      store.selectedObjectIds,
      store.settings.displayMode,
      store.settings.proportionalEditing.enabled,
      store.workMode,
      toolbarPrefs.linerVisible,
    ],
  );

  const tutorialStepCompleted = useMemo(() => {
    if (!currentTutorialStep || tutorialCompletedScreen) return false;
    return currentTutorialStep.isCompleted(tutorialValidationCtx);
  }, [currentTutorialStep, tutorialCompletedScreen, tutorialValidationCtx]);

  useEffect(() => {
    if (tutorialStepCompleted && mistakeFeedback) {
      setMistakeFeedback(null);
    }
  }, [mistakeFeedback, tutorialStepCompleted]);

  const validationCtxRef = useRef(tutorialValidationCtx);
  validationCtxRef.current = tutorialValidationCtx;

  useEffect(() => {
    if (!activeTutorial || !currentTutorialStep || tutorialPaused || tutorialCompletedScreen) {
      return;
    }
    return subscribeAcademyActions((event) => {
      setStepEvents((prev) => {
        const nextEvents = [...prev.slice(-40), event];
        const nextCtx: TutorialValidationContext = {
          ...validationCtxRef.current,
          lastEvent: event,
          stepEvents: nextEvents,
        };
        if (!currentTutorialStep.isCompleted(nextCtx)) {
          const mistake = currentTutorialStep.detectMistake?.(event, nextCtx) ?? null;
          if (mistake) {
            setMistakeFeedback(mistake);
          }
        }
        return nextEvents;
      });
    });
  }, [activeTutorial, currentTutorialStep, tutorialCompletedScreen, tutorialPaused]);

  const handleStartTutorial = useCallback(
    (tutorialId: string, stepIndex = 0) => {
      const tutorial = getTutorialById(tutorialId);
      if (!tutorial) return;
      const clampedStep = Math.max(0, Math.min(tutorial.steps.length - 1, stepIndex));
      if (activeView === 'gallery') {
        setActiveView('layout');
      }
      updateToolbarPrefs((prev) => ({
        ...prev,
        barhomeVisible: true,
        leftToolbarMode: 'expanded',
      }));
      setActiveTutorialId(tutorialId);
      setActiveStepIndex(clampedStep);
      setTutorialPaused(false);
      setTutorialCompletedScreen(false);
      setStepEvents([]);
      setMistakeFeedback(null);
      setStepBaseline(captureStepBaseline());

      const nextProgress = saveTutorialBookmark(
        {
          ...academyProgress,
          activeSession: {
            tutorialId,
            stepIndex: clampedStep,
            paused: false,
            startedAt: Date.now(),
          },
        },
        tutorialId,
        clampedStep,
      );
      setAcademyProgress(nextProgress);
      saveAcademyProgress(nextProgress);
    },
    [academyProgress, activeView, captureStepBaseline, updateToolbarPrefs],
  );

  const handleNextTutorialStep = useCallback(() => {
    if (!activeTutorial) return;
    if (activeStepIndex >= activeTutorial.steps.length - 1) return;
    const nextIdx = activeStepIndex + 1;
    setActiveStepIndex(nextIdx);
    setTutorialPaused(false);
    setStepEvents([]);
    setMistakeFeedback(null);
    setStepBaseline(captureStepBaseline());

    const nextProgress = saveTutorialBookmark(
      {
        ...academyProgress,
        activeSession: {
          tutorialId: activeTutorial.id,
          stepIndex: nextIdx,
          paused: false,
          startedAt: academyProgress.activeSession?.startedAt ?? Date.now(),
        },
      },
      activeTutorial.id,
      nextIdx,
    );
    setAcademyProgress(nextProgress);
    saveAcademyProgress(nextProgress);
  }, [academyProgress, activeStepIndex, activeTutorial, captureStepBaseline]);

  const handlePrevTutorialStep = useCallback(() => {
    if (!activeTutorial || activeStepIndex <= 0) return;
    const prevIdx = activeStepIndex - 1;
    setActiveStepIndex(prevIdx);
    setTutorialPaused(false);
    setStepEvents([]);
    setMistakeFeedback(null);
    setStepBaseline(captureStepBaseline());

    const nextProgress = saveTutorialBookmark(
      {
        ...academyProgress,
        activeSession: {
          tutorialId: activeTutorial.id,
          stepIndex: prevIdx,
          paused: false,
          startedAt: academyProgress.activeSession?.startedAt ?? Date.now(),
        },
      },
      activeTutorial.id,
      prevIdx,
    );
    setAcademyProgress(nextProgress);
    saveAcademyProgress(nextProgress);
  }, [academyProgress, activeStepIndex, activeTutorial, captureStepBaseline]);

  const handleRepeatTutorialStep = useCallback(() => {
    setStepEvents([]);
    setMistakeFeedback(null);
    setTutorialPaused(false);
    setStepBaseline(captureStepBaseline());
  }, [captureStepBaseline]);

  const handleToggleTutorialPause = useCallback(() => {
    setTutorialPaused((prev) => {
      const nextPaused = !prev;
      if (activeTutorial) {
        const nextProgress: AcademyProgressState = {
          ...academyProgress,
          activeSession: {
            tutorialId: activeTutorial.id,
            stepIndex: activeStepIndex,
            paused: nextPaused,
            startedAt: academyProgress.activeSession?.startedAt ?? Date.now(),
          },
        };
        setAcademyProgress(nextProgress);
        saveAcademyProgress(nextProgress);
      }
      return nextPaused;
    });
  }, [academyProgress, activeStepIndex, activeTutorial]);

  const handleFinishTutorial = useCallback(() => {
    if (!activeTutorial) return;
    const nextProgress = markTutorialCompleted(academyProgress, activeTutorial.id);
    setAcademyProgress(nextProgress);
    setTutorialCompletedScreen(true);
    setTutorialPaused(false);
    setMistakeFeedback(null);
  }, [academyProgress, activeTutorial]);

  const handleExitTutorial = useCallback(() => {
    const nextProgress = clearActiveTutorialSession(academyProgress);
    setAcademyProgress(nextProgress);
    setActiveTutorialId(null);
    setActiveStepIndex(0);
    setTutorialPaused(false);
    setTutorialCompletedScreen(false);
    setStepEvents([]);
    setMistakeFeedback(null);
  }, [academyProgress]);

  const nextRecommendedTutorial = useMemo(() => {
    if (!activeTutorial) return null;
    const idx = ACADEMY_TUTORIALS.findIndex((t) => t.id === activeTutorial.id);
    if (idx < 0 || idx + 1 >= ACADEMY_TUTORIALS.length) return null;
    return ACADEMY_TUTORIALS[idx + 1];
  }, [activeTutorial]);
  if (activeAppId) lastAppIdRef.current = activeAppId;

  const projectRef = useRef(store.project);
  projectRef.current = store.project;
  const sessionRef = useRef<{
    appId: LoopaAppId;
    projectId: string;
    baseline: ProjectSignature;
  } | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  const companionRemoteToolHandlers = useMemo<CompanionRemoteToolHandlers>(
    () => ({
      uvQuickState,
      nodeInteractionMode,
      selectedNodeCount: nodeSelectionCount,
      selectedMaterialId,
      applyUvAction: (action) => {
        const workspace = uvWorkspaceRef.current;
        if (!workspace) return false;
        switch (action.type) {
          case 'set_selection_mode':
            workspace.setSelectionMode(action.mode);
            break;
          case 'set_uv_submode':
            workspace.setUvSubMode(action.mode);
            break;
          case 'set_transform_tool':
            workspace.setTransformTool(action.tool);
            break;
          case 'toggle_multi_select':
            workspace.toggleMultiSelect();
            break;
          case 'toggle_keep_connected':
            workspace.toggleKeepConnected();
            break;
          case 'toggle_box_select':
            workspace.toggleBoxSelect();
            break;
          case 'select_all':
            workspace.selectAll();
            break;
          case 'deselect_all':
            workspace.deselectAll();
            break;
          case 'invert_selection':
            workspace.invertSelection();
            break;
          case 'toggle_checker':
            workspace.toggleChecker();
            break;
          case 'fit_01':
            workspace.fit01();
            break;
          case 'frame_all':
            workspace.frameAll();
            break;
          case 'reset_view':
            workspace.resetView();
            break;
          case 'zoom_in':
            workspace.zoomIn();
            break;
          case 'zoom_out':
            workspace.zoomOut();
            break;
          case 'reset_3d_view':
            workspace.reset3DView();
            break;
          case 'weld_selected':
            workspace.weldSelected();
            break;
          case 'sync_from_3d':
            workspace.syncFrom3D();
            break;
          case 'sync_to_3d':
            workspace.syncTo3D();
            break;
          case 'unwrap':
            workspace.unwrap(action.projection);
            break;
          case 'pack':
            workspace.pack();
            break;
        }
        return true;
      },
      setNodeInteractionMode: (mode) => {
        setNodeInteractionMode(mode);
        nodeWorkspaceRef.current?.setInteractionMode(mode);
      },
      runNodeWorkspaceAction: (action) => {
        const workspace = nodeWorkspaceRef.current;
        if (!workspace) return false;
        switch (action) {
          case 'add':
            workspace.openAddNodePopup();
            break;
          case 'organize':
            workspace.organizeNodes();
            break;
          case 'center':
            workspace.centerGraph();
            break;
          case 'fit':
            workspace.fitGraph();
            break;
          case 'duplicate':
            workspace.duplicateSelection();
            break;
          case 'delete':
            workspace.removeSelectedNodes();
            break;
        }
        return true;
      },
      selectMaterial: setSelectedMaterialId,
      triggerShortcut: (
        key: CompanionShortcutKey,
        modifiers: CompanionShortcutModifiers,
      ) => {
        const ctrlHeld = modifiers.ctrl;
        const shiftHeld = modifiers.shift;
        const altHeld = modifiers.alt;

        if (
          activeView === 'layout' &&
          ctrlHeld &&
          !shiftHeld &&
          !altHeld &&
          key === 'r'
        ) {
          numericTransformRef.current = null;
          if (store.workMode === 'edit' && !store.operatorSession) {
            store.startEditOperator('loop_cut');
            return { ok: true, message: 'Atajo Ctrl+R: Loop Cut iniciado' };
          }
          store.showToast('Ctrl+R para Loop Cut solo en Modo Edición');
          return { ok: false, error: 'Ctrl+R para Loop Cut solo en Modo Edición' };
        }

        if (
          ctrlHeld &&
          !altHeld &&
          !shiftHeld &&
          key === 'i' &&
          activeView === 'layout'
        ) {
          store.invertSelection();
          return { ok: true, message: 'Selección invertida' };
        }

        if (ctrlHeld && !altHeld && !shiftHeld && activeView === 'layout') {
          if (key === 'b') {
            numericTransformRef.current = null;
            if (store.workMode === 'edit' && !store.operatorSession) {
              store.startEditOperator('bevel');
              return { ok: true, message: 'Atajo Ctrl+B: Biselar iniciado' };
            }
            store.showToast('Ctrl+B para biselar solo en Modo Edición');
            return { ok: false, error: 'Ctrl+B para biselar solo en Modo Edición' };
          }
          if (key === 'j') {
            numericTransformRef.current = null;
            if (store.workMode === 'object') {
              store.joinSelectedObjects();
              return { ok: true, message: 'Objetos unidos' };
            }
            store.showToast('Ctrl+J para unir objetos solo en Modo Objeto');
            return { ok: false, error: 'Ctrl+J para unir objetos solo en Modo Objeto' };
          }
        }

        if (
          ctrlHeld &&
          !shiftHeld &&
          !altHeld &&
          key === 'a' &&
          (activeView === 'layout' || activeView === 'materials')
        ) {
          store.applyObjectTransform();
          return { ok: true, message: 'Transformación aplicada' };
        }

        if (shiftHeld && !ctrlHeld && !altHeld && key === 'a') {
          if (activeView === 'layout') {
            viewportRef.current?.openAddPrimitiveMenu();
            return { ok: true, message: 'Menú de primitivas abierto' };
          }
          if (activeView === 'materials') {
            store.createMaterial();
            return { ok: true, message: 'Material creado' };
          }
          if (activeView === 'nodes') {
            nodeWorkspaceRef.current?.openAddNodePopup();
            return { ok: true, message: 'Añadir nodo abierto' };
          }
        }

        if (ctrlHeld && key === 's') {
          void store.saveProject();
          return { ok: true, message: 'Proyecto guardado' };
        }

        if (key === '1' || key === '2' || key === '3') {
          if (
            !ctrlHeld &&
            !shiftHeld &&
            !altHeld &&
            activeView === 'layout' &&
            store.workMode === 'edit'
          ) {
            const editMode =
              key === '1' ? 'vertex' : key === '2' ? 'edge' : 'face';
            store.changeEditSelectionMode(editMode);
            return { ok: true, message: `Modo ${editMode} activado` };
          }
          if (
            !shiftHeld &&
            !altHeld &&
            (activeView === 'layout' ||
              activeView === 'materials' ||
              activeView === 'nodes')
          ) {
            const preset =
              key === '1'
                ? ctrlHeld
                  ? 'left'
                  : 'right'
                : key === '2'
                  ? ctrlHeld
                    ? 'bottom'
                    : 'top'
                  : ctrlHeld
                    ? 'front'
                    : 'back';
            viewportRef.current?.setCameraPreset(preset, true);
            return { ok: true, message: `Vista ${preset}` };
          }
        }

        if (activeView !== 'layout' && activeView !== 'materials') {
          return { ok: true, message: `Atajo ${key.toUpperCase()} ejecutado` };
        }

        switch (key) {
          case 'g': {
            if (store.workMode === 'sculpt' || ctrlHeld || altHeld) break;
            numericTransformRef.current = {
              mode: 'move',
              axis: null,
              value: '',
            };
            const now = performance.now();
            const isSecondG =
              store.modalTransform?.mode === 'move' ||
              now - lastGKeyTimeRef.current <= 450;
            lastGKeyTimeRef.current = now;
            if (
              isSecondG &&
              store.workMode === 'edit' &&
              (store.editSelectionMode === 'vertex' ||
                store.editSelectionMode === 'edge')
            ) {
              if (store.modalTransform?.source === 'keyboard') {
                viewportRef.current?.cancelKeyboardTransform();
                store.cancelModalTransform();
              }
              store.triggerGHoldSlide();
              return { ok: true, message: 'Deslizar activado (GG)' };
            }
            store.triggerKeyboardTransform('move');
            viewportRef.current?.startKeyboardTransform('move');
            return { ok: true, message: 'Mover activado (G)' };
          }
          case 'r':
            if (store.workMode === 'sculpt' || ctrlHeld || altHeld || shiftHeld) {
              break;
            }
            numericTransformRef.current = {
              mode: 'rotate',
              axis: null,
              value: '',
            };
            store.triggerKeyboardTransform('rotate');
            viewportRef.current?.startKeyboardTransform('rotate');
            return { ok: true, message: 'Rotar activado (R)' };
          case 's':
            if (store.workMode === 'sculpt' || ctrlHeld || altHeld || shiftHeld) {
              break;
            }
            numericTransformRef.current = {
              mode: 'scale',
              axis: null,
              value: '',
            };
            store.triggerKeyboardTransform('scale');
            viewportRef.current?.startKeyboardTransform('scale');
            return { ok: true, message: 'Escalar activado (S)' };
          case 'e':
            if (!ctrlHeld && !altHeld && store.workMode === 'edit' && !store.operatorSession) {
              store.startEditOperator('extrude');
              return { ok: true, message: 'Extruir iniciado (E)' };
            }
            break;
          case 'i':
            if (!ctrlHeld && !altHeld && store.workMode === 'edit' && !store.operatorSession) {
              store.startEditOperator('inset');
              return { ok: true, message: 'Inset iniciado (I)' };
            }
            break;
          case 'b':
            if (
              !ctrlHeld &&
              !altHeld &&
              !shiftHeld &&
              store.workMode === 'edit' &&
              !store.operatorSession
            ) {
              store.startEditOperator('bevel');
              return { ok: true, message: 'Biselar iniciado (B)' };
            }
            break;
          case 'j':
            if (
              store.workMode === 'edit' &&
              !store.operatorSession &&
              !ctrlHeld &&
              !altHeld
            ) {
              store.executeConnectVertexPath();
              return { ok: true, message: 'Vértices conectados (J)' };
            }
            break;
          case 'l':
            if (
              store.workMode === 'edit' &&
              !store.operatorSession &&
              !ctrlHeld &&
              !altHeld &&
              !shiftHeld
            ) {
              store.selectConnectedEditComponents(
                viewportRef.current?.getHoveredComponentId() ?? undefined,
              );
              return { ok: true, message: 'Conectados seleccionados (L)' };
            }
            break;
          case 'd':
            if (store.workMode === 'edit') {
              store.duplicateSelectedEditComponents();
              return { ok: true, message: 'Selección duplicada (D)' };
            }
            store.duplicateSelectedObject();
            return { ok: true, message: 'Objeto duplicado (D)' };
          case 'h':
            if (store.workMode === 'edit') {
              if (store.selectedComponentIds.size > 0) store.hideSelectedEditComponents();
              else store.unhideAllEditComponents();
            } else if (store.workMode === 'object') {
              if (store.selectedObjectIds.size > 0) store.hideSelectedObjects();
              else store.unhideAllObjects();
            }
            return { ok: true, message: 'Visibilidad cambiada (H)' };
          case 'a':
            if (ctrlHeld || store.operatorSession) break;
            if (altHeld) {
              if (store.workMode === 'edit') {
                store.deselectAllEditComponents();
              } else if (store.workMode === 'object') {
                store.deselectAllSceneObjects();
              }
              return { ok: true, message: 'Deseleccionado (Alt+A)' };
            }
            if (!shiftHeld) {
              if (store.workMode === 'edit') {
                store.selectAllEditComponents();
              } else if (store.workMode === 'object') {
                store.selectAllSceneObjects();
              }
              return { ok: true, message: 'Todo seleccionado (A)' };
            }
            break;
          case 'x':
            if (!ctrlHeld && !altHeld && !shiftHeld) {
              if (store.operatorSession?.config.type === 'extrude') {
                const params = store.operatorSession.config.params;
                store.updateOperatorConfig({
                  type: 'extrude',
                  params: {
                    ...params,
                    axis: params.axis === 'x' ? 'normal' : 'x',
                  },
                });
                return { ok: true, message: 'Eje X alternado en Extruir' };
              }
              if (store.modalTransform || store.operatorSession) {
                store.setAxisConstraint(
                  store.axisConstraint === 'x' ? 'free' : 'x',
                );
                return { ok: true, message: 'Restricción en eje X alternada' };
              }
              if (store.workMode === 'edit') {
                store.deleteSelectedEditComponents();
                return { ok: true, message: 'Elementos eliminados (X)' };
              }
              if (store.workMode === 'object') {
                store.deleteSelectedObjects();
                return { ok: true, message: 'Objetos eliminados (X)' };
              }
            }
            break;
        }

        return { ok: true, message: `Atajo ${key.toUpperCase()} ejecutado` };
      },
    }),
    [activeView, nodeInteractionMode, nodeSelectionCount, selectedMaterialId, store, uvQuickState],
  );
  const companionBridge = useCompanionBridge(
    store,
    activeAppId,
    companionRemoteToolHandlers,
  );

  useEffect(() => {
    try {
      const credentials = loadProjectSyncCredentials(store.project.id);
      setSyncCredentials(credentials);
      setSyncLease(null);
      setSyncStatus('disconnected');
      syncRevisionRef.current = credentials?.revision ?? 0;
      syncSaveInFlightRef.current = false;
      syncPendingProjectRef.current = null;
    } catch (error) {
      setSyncCredentials(null);
      setSyncError(
        error instanceof Error
          ? error.message
          : 'No se pudieron leer las credenciales de sincronización.',
      );
    }
  }, [store.project.id]);

  useEffect(() => {
    const credentials = syncCredentials;
    if (!credentials || credentials.localProjectId !== store.project.id) {
      syncConnectionRef.current = null;
      setSyncLease(null);
      setSyncStatus('disconnected');
      return;
    }

    const persistRevision = (revision: number) => {
      syncRevisionRef.current = revision;
      try {
        saveProjectSyncCredentials({ ...credentials, revision });
      } catch (error) {
        setSyncError(
          error instanceof Error
            ? error.message
            : 'No se pudo guardar la revisión sincronizada.',
        );
      }
    };

    const connection = connectProjectSync(
      credentials,
      (message) => {
        if (message.type === 'authenticated') {
          setSyncError(null);
          setSyncLease(message.lease);
          const knownRevision = syncRevisionRef.current;
          persistRevision(message.snapshot.revision);
          if (message.snapshot.revision > knownRevision) {
            void store
              .applySyncedProject(message.snapshot.project, credentials.localProjectId)
              .catch((error) => {
                const text =
                  error instanceof Error
                    ? error.message
                    : 'No se pudo aplicar el proyecto remoto.';
                setSyncError(text);
                store.showToast(text);
              });
          }
          return;
        }
        if (message.type === 'lease') {
          setSyncLease(message.lease);
          return;
        }
        if (message.type === 'error') {
          syncSaveInFlightRef.current = false;
          setSyncError(message.message);
          return;
        }
        if (message.type !== 'snapshot') return;

        const knownRevision = syncRevisionRef.current;
        persistRevision(message.snapshot.revision);
        if (message.originDeviceId === credentials.deviceId) {
          syncSaveInFlightRef.current = false;
          const pendingProject = syncPendingProjectRef.current;
          syncPendingProjectRef.current = null;
          if (pendingProject && pendingProject !== syncSentProjectRef.current) {
            const sent = connection.sendSnapshot(message.snapshot.revision, pendingProject);
            if (sent) {
              syncSaveInFlightRef.current = true;
              syncSentProjectRef.current = pendingProject;
            } else {
              syncPendingProjectRef.current = pendingProject;
            }
          }
          return;
        }

        syncSaveInFlightRef.current = false;
        syncPendingProjectRef.current = null;
        if (message.snapshot.revision <= knownRevision) return;
        void store
          .applySyncedProject(message.snapshot.project, credentials.localProjectId)
          .catch((error) => {
            const text =
              error instanceof Error
                ? error.message
                : 'No se pudo aplicar el proyecto remoto.';
            setSyncError(text);
            store.showToast(text);
          });
      },
      setSyncStatus,
      setSyncError,
    );
    syncConnectionRef.current = connection;
    return () => {
      connection.close();
      if (syncConnectionRef.current === connection) {
        syncConnectionRef.current = null;
      }
      syncSaveInFlightRef.current = false;
      syncPendingProjectRef.current = null;
    };
  }, [store.applySyncedProject, store.project.id, store.showToast, syncCredentials]);

  useEffect(() => {
    if (
      !syncCredentials ||
      syncStatus !== 'connected' ||
      syncLease?.deviceId !== syncCredentials.deviceId
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void acquireProjectSyncLease(syncCredentials)
        .then(setSyncLease)
        .catch((error) => {
          setSyncLease(null);
          setSyncError(
            error instanceof Error
              ? error.message
              : 'Se perdió el permiso de edición compartida.',
          );
        });
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [syncCredentials, syncLease?.deviceId, syncStatus]);

  useEffect(() => {
    if (!syncCredentials || syncCredentials.localProjectId !== store.project.id) return;
    const timer = window.setInterval(() => {
      void fetchProjectSyncStatus(syncCredentials)
        .then((status) => {
          setSyncLease(status.lease);
          if (status.snapshot.revision <= syncRevisionRef.current) return;
          syncRevisionRef.current = status.snapshot.revision;
          void store
            .applySyncedProject(status.snapshot.project, syncCredentials.localProjectId)
            .catch((error) => {
              const message =
                error instanceof Error
                  ? error.message
                  : 'No se pudo aplicar el proyecto remoto.';
              setSyncError(message);
              store.showToast(message);
            });
        })
        .catch((error) => {
          setSyncError(
            error instanceof Error
              ? error.message
              : 'No se pudo consultar la sesión de sincronización.',
          );
        });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [store.applySyncedProject, store.project.id, store.showToast, syncCredentials]);

  useEffect(() => {
    const isReadOnly =
      syncCredentials?.localProjectId === store.project.id &&
      activeView !== 'gallery' &&
      (syncStatus !== 'connected' ||
        syncLease?.deviceId !== syncCredentials.deviceId);
    if (!isReadOnly) return;
    const preventEditorShortcuts = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', preventEditorShortcuts, true);
    return () => window.removeEventListener('keydown', preventEditorShortcuts, true);
  }, [
    activeView,
    store.project.id,
    syncCredentials,
    syncLease?.deviceId,
    syncStatus,
  ]);

  useEffect(() => {
    if (
      !syncCredentials ||
      syncCredentials.localProjectId !== store.project.id ||
      syncStatus !== 'connected' ||
      syncLease?.deviceId !== syncCredentials.deviceId ||
      !store.hasUnsavedChanges
    ) {
      return;
    }
    if (syncSaveInFlightRef.current) {
      syncPendingProjectRef.current = store.project;
      return;
    }
    const connection = syncConnectionRef.current;
    if (!connection) return;
    const snapshot = store.project;
    const timer = window.setTimeout(() => {
      if (syncConnectionRef.current !== connection) return;
      const sent = connection.sendSnapshot(syncRevisionRef.current, snapshot);
      if (sent) {
        syncSaveInFlightRef.current = true;
        syncSentProjectRef.current = snapshot;
        if (syncError) setSyncError(null);
      } else {
        setSyncError('El cambio queda guardado localmente y se enviará al reconectar.');
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [
    store.hasUnsavedChanges,
    store.project,
    syncCredentials,
    syncLease?.deviceId,
    syncStatus,
    syncError,
  ]);

  const handleOpenConnectedDevices = useCallback(() => {
    setConnectedDevicesOpen(true);
    void companionBridge.startOrRefreshPairing();
  }, [companionBridge]);

  /** Record what the current app session changed and start a fresh baseline. */
  const commitEcosystemSession = useCallback((): SessionResult | null => {
    const session = sessionRef.current;
    const proj = projectRef.current;
    if (!session || session.projectId !== proj.id) return null;
    const result = finalizeAppSession(proj, session.appId, session.baseline);
    sessionRef.current = { ...session, baseline: computeProjectSignature(proj) };
    const appName = LOOPA_APPS[session.appId].name;
    if (result.violations.length > 0) {
      const labels = result.violations.map((d) => PROJECT_DOMAIN_LABELS[d]).join(', ');
      store.showToast(
        `Aviso de LOOPA Core: ${appName} modificó ${labels}, un área que pertenece a otra aplicación.`,
      );
    } else if (result.changed.includes('topology') && result.staleUvObjects.length > 0) {
      const names = result.staleUvObjects.map((o) => o.name).slice(0, 3).join(', ');
      store.showToast(
        `La geometría de ${names} cambió después de editar sus UVs. Las UVs podrían necesitar actualización.`,
      );
    }
    return result;
  }, [store.showToast]);

  useEffect(() => {
    const session = sessionRef.current;
    const projectId = store.project.id;
    if (session && session.appId === activeAppId && session.projectId === projectId) return;
    let meta = projectRef.current.ecosystem;
    if (session && session.projectId === projectId) {
      const result = commitEcosystemSession();
      if (result) meta = result.meta;
    }
    if (activeAppId || meta !== projectRef.current.ecosystem) {
      const base = meta ?? createEmptyEcosystemMeta();
      store.setEcosystemMeta(
        activeAppId ? { ...base, lastAppId: activeAppId, lastAppAt: Date.now() } : base,
      );
    }
    sessionRef.current = activeAppId
      ? {
          appId: activeAppId,
          projectId,
          baseline: computeProjectSignature(projectRef.current),
        }
      : null;
    if (activeAppId === 'uvs') {
      const stale = findStaleUvObjects(projectRef.current, projectRef.current.ecosystem);
      if (stale.length > 0) {
        store.showToast(
          `Revisa las UVs de ${stale.map((o) => o.name).slice(0, 3).join(', ')}: su geometría cambió desde la última edición UV.`,
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAppId, store.project.id]);

  const handleChangeWorkspace = useCallback(
    (nextWorkspace: WorkspaceId) => {
      if (nextWorkspace === 'uv_editing') {
        if (activeView !== 'uv_editing') {
          preUvWorkModeRef.current = store.workMode === 'edit' ? 'edit' : 'object';
        }
        store.enterAppWorkMode('uvs');
      } else {
        if (
          activeView === 'uv_editing' &&
          (nextWorkspace === 'layout' ||
            nextWorkspace === 'materials' ||
            nextWorkspace === 'nodes' ||
            nextWorkspace === 'code') &&
          preUvWorkModeRef.current === 'object' &&
          store.workMode === 'edit'
        ) {
          store.toggleWorkMode('object');
        }
        preUvWorkModeRef.current = null;
        if (nextWorkspace === 'timelapse') {
          void store.refreshTimelapseMeta(store.project.id);
        }
        if (nextWorkspace === 'nodes') {
          store.ensureProceduralObjectInScene();
        }
      }
      setActiveView(nextWorkspace);
    },
    [activeView, store],
  );

  /** Open the active project in one of the LOOPA apps. */
  const handleLaunchAppFromEcosystem = useCallback(
    (appId: LoopaAppId) => {
      setLauncherProject(null);
      if (appId === 'sculpt') {
        preUvWorkModeRef.current = null;
        if (store.enterAppWorkMode('sculpt')) {
          setModelingAppId('sculpt');
          enterModelerWithResetCamera();
        }
        return;
      }
      setModelingAppId('modeler');
      if (appId === 'uvs') {
        handleChangeWorkspace('uv_editing');
        return;
      }
      store.enterAppWorkMode('modeler');
      if (appId === 'modeler') {
        if (activeView === 'uv_editing' && preUvWorkModeRef.current === 'object') {
          store.toggleWorkMode('object');
        }
        preUvWorkModeRef.current = null;
        enterModelerWithResetCamera();
      } else if (appId === 'materials') {
        handleChangeWorkspace('materials');
      } else if (appId === 'nodes') {
        const comingFromGallery = activeView === 'gallery';
        handleChangeWorkspace('nodes');
        if (comingFromGallery) {
          window.requestAnimationFrame(() => {
            viewportRef.current?.resetCamera();
          });
        }
      } else if (appId === 'code') {
        const comingFromGallery = activeView === 'gallery';
        setCodePreviewVisible(true);
        handleChangeWorkspace('code');
        if (comingFromGallery) {
          window.requestAnimationFrame(() => {
            viewportRef.current?.resetCamera();
          });
        }
      }
    },
    [activeView, enterModelerWithResetCamera, handleChangeWorkspace, store],
  );

  /** "Compartir con LOOPA Ecosystem": save, then open the same project in another app. */
  const handleShareWithEcosystem = useCallback(
    async (target: LoopaAppId): Promise<boolean> => {
      const result = commitEcosystemSession();
      const meta =
        result?.meta ?? store.project.ecosystem ?? createEmptyEcosystemMeta();
      const thumb = captureVisibleThumbnail() ?? undefined;
      const saved = await store.saveProjectWithEcosystem(
        { ...meta, lastAppId: target, lastAppAt: Date.now() },
        thumb,
      );
      if (!saved) return false;
      setShowShareModal(false);
      handleLaunchAppFromEcosystem(target);
      store.showToast(`"${store.project.name}" abierto en ${LOOPA_APPS[target].name}`);
      return true;
    },
    [captureVisibleThumbnail, commitEcosystemSession, handleLaunchAppFromEcosystem, store],
  );

  const handleSharedWorkModeChange = useCallback(
    (mode: WorkMode) => {
      if (activeView === 'layout' && activeAppId === 'sculpt') {
        setModelingAppId('sculpt');
      }
      store.toggleWorkMode(mode);
    },
    [activeAppId, activeView, store],
  );

  const handleOpenProjectFromGallery = useCallback(
    async (projectId: string): Promise<boolean> => {
      const opened = await store.openProject(projectId);
      if (opened) {
        const projSummary = store.savedProjects.find((p) => p.id === projectId) ?? {
          id: store.project.id,
          name: store.project.name,
          createdAt: store.project.createdAt,
          updatedAt: store.project.updatedAt,
          objectCount: store.renderedObjects.length,
          folderId: store.project.folderId ?? null,
        };
        setLauncherProject(projSummary);
      }
      return opened;
    },
    [store],
  );

  const handleCreateProjectFromGallery = useCallback(
    async (
      name: string,
      templateId: ProjectTemplateId,
      folderId: string | null,
    ) => {
      const created = await store.createProject(name, templateId, folderId);
      if (created) {
        const projSummary = {
          id: store.project.id,
          name: store.project.name,
          createdAt: store.project.createdAt,
          updatedAt: store.project.updatedAt,
          objectCount: store.renderedObjects.length,
          folderId: store.project.folderId ?? null,
        };
        setLauncherProject(projSummary);
      }
      return created;
    },
    [store],
  );

  const refreshGalleryCloudModels = useCallback(async () => {
    setGalleryDbLoadingModels(true);
    setGalleryDbError(null);
    try {
      const list = firebaseAuth.user
        ? await fetchLearnedModels(firebaseAuth.user.uid)
        : await fetchPublicLearnedModels(50);
      setGalleryDbModels(list);
    } catch (err) {
      setGalleryDbError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los modelos desde la base de datos.',
      );
    } finally {
      setGalleryDbLoadingModels(false);
    }
  }, [firebaseAuth.user]);

  useEffect(() => {
    if (!galleryDbModalOpen) return;
    void refreshGalleryCloudModels();
  }, [firebaseAuth.user, galleryDbModalOpen, refreshGalleryCloudModels]);

  const handleOpenUploadProjectToDb = useCallback(
    async (proj: ProjectSummary) => {
      try {
        const projectData =
          proj.id === store.project.id
            ? store.project
            : await loadProjectFromAnyStorage(proj.id);

        if (!projectData) {
          store.showToast('No se pudo cargar el proyecto para subirlo a la base de datos.');
          return;
        }

        const activeScene =
          projectData.scenes.find((s) => s.id === projectData.activeSceneId) ??
          projectData.scenes[0];
        const rawObjects = activeScene?.objects ?? [];
        const resolvedObjects = evaluateObjectsForExport(rawObjects, rawObjects)
          .filter(
            (obj) =>
              obj.objectType === 'mesh' &&
              obj.mesh.vertices.length > 0 &&
              obj.mesh.faces.length > 0,
          );

        let codeDesign: LocalGeometryDesign | null = null;
        let promptHint: string | undefined;
        try {
          const chats = loadCodeChats(projectData.id).filter(
            (chat) =>
              chat.design &&
              !chat.design.id.startsWith('christmas_') &&
              !/escena navideñ/i.test(chat.design.name),
          );
          const chatWithDesign =
            chats.find((chat) => chat.design && chat.linkedObjectId) ??
            chats.find((chat) => Boolean(chat.design));
          if (chatWithDesign?.design) {
            codeDesign = chatWithDesign.design;
            const lastUserMsg = [...chatWithDesign.messages]
              .reverse()
              .find((m) => m.role === 'user');
            promptHint = lastUserMsg?.text || chatWithDesign.design.name;
          }
        } catch {
          // Ignore malformed local code chats; scene objects still upload cleanly.
        }

        if (resolvedObjects.length === 0 && !codeDesign) {
          store.showToast('Este proyecto no contiene modelos 3D para subir a la base de datos.');
          return;
        }

        setGalleryUploadTarget({
          projectName: projectData.name,
          sceneObjects: resolvedObjects,
          codeDesign,
          promptHint,
        });
        setGalleryDbModalOpen(true);
      } catch {
        store.showToast('No se pudo preparar el modelo del proyecto para subirlo.');
      }
    },
    [store],
  );

  const handleExportProjectPngFromGallery = useCallback(
    async (proj: ProjectSummary) => {
      try {
        const projectData =
          proj.id === store.project.id
            ? store.project
            : await loadProjectFromAnyStorage(proj.id);

        if (!projectData) {
          store.showToast('No se pudo cargar el proyecto para generar la imagen PNG.');
          return;
        }

        const pngDataUrl = renderProjectSceneTransparentPng(projectData);
        if (!pngDataUrl) {
          store.showToast(
            'Este proyecto no tiene geometría 3D visible para exportar en PNG.',
          );
          return;
        }

        const safeName = stripFileExtension(projectData.name || 'escena_3d');
        triggerFileDownload(
          dataUrlToPngBlob(pngDataUrl),
          `${safeName}.png`,
          'image/png',
        );
        store.showToast(`PNG sin fondo exportado: "${safeName}.png"`);
      } catch {
        store.showToast('No se pudo generar la imagen PNG del proyecto.');
      }
    },
    [store],
  );

  const handleShareProjectViaSync = useCallback(
    async (proj: ProjectSummary) => {
      try {
        const projectData =
          proj.id === store.project.id
            ? store.project
            : await loadProjectFromAnyStorage(proj.id);
        if (!projectData) {
          store.showToast('No se pudo cargar el proyecto para compartir.');
          return;
        }
        setSyncHostProjectOverride(projectData);
        setProjectSyncMode('host');
      } catch {
        store.showToast('No se pudo preparar la sincronización del proyecto.');
      }
    },
    [store],
  );

  // Upgrade legacy framed/dark-box thumbnails to transparent 3D scene PNGs once per project
  const thumbMigrationRunningRef = useRef(false);
  useEffect(() => {
    if (DEMO_MODE || activeView !== 'gallery') return;
    if (thumbMigrationRunningRef.current || store.savedProjects.length === 0) return;

    const TRACKER_KEY = 'loopa_clean_png_thumbs_v2';
    let upgradedIds: Record<string, true> = {};
    try {
      const raw = localStorage.getItem(TRACKER_KEY);
      if (raw) upgradedIds = JSON.parse(raw) as Record<string, true>;
    } catch {
      upgradedIds = {};
    }

    const candidates = store.savedProjects.filter(
      (p) =>
        !upgradedIds[p.id] ||
        (p.thumbnailDataUrl && !p.thumbnailDataUrl.startsWith('data:image/png')),
    );
    if (candidates.length === 0) return;

    let cancelled = false;
    thumbMigrationRunningRef.current = true;

    void (async () => {
      let updatedAny = false;
      try {
        for (const summary of candidates) {
          if (cancelled) break;
          const projectData =
            summary.id === store.project.id
              ? store.project
              : await loadProjectFromAnyStorage(summary.id);
          if (cancelled) break;
          if (!projectData) {
            upgradedIds[summary.id] = true;
            continue;
          }
          const png = renderProjectSceneTransparentPng(projectData, {
            width: 512,
            height: 512,
            padding: 18,
          });
          if (png) {
            await updateProjectThumbnailOnlyAsync(summary.id, png);
            updatedAny = true;
          }
          upgradedIds[summary.id] = true;
        }
        try {
          localStorage.setItem(TRACKER_KEY, JSON.stringify(upgradedIds));
        } catch {
          // Ignore storage quota errors cleanly
        }
        if (!cancelled && updatedAny) {
          await store.refreshGalleryData();
        }
      } finally {
        thumbMigrationRunningRef.current = false;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeView, store.savedProjects, store.project, store]);

  const handleGalleryUploadModel = useCallback(
    async (input: UploadLearnedModelInput) => {
      const result = await uploadLearnedModel(input);
      setGalleryDbModels((prev) => [result.record, ...prev]);
      store.showToast(`"${result.record.name}" subido a la base de datos.`);
      return result;
    },
    [store],
  );

  const handleGalleryDeleteModel = useCallback(
    async (modelId: string) => {
      await deleteLearnedModel(modelId);
      setGalleryDbModels((prev) => prev.filter((m) => m.id !== modelId));
      store.showToast('Modelo eliminado de la base de datos.');
    },
    [store],
  );

  const handleReturnToGallery = useCallback(async () => {
    if (DEMO_MODE) {
      store.showToast('La galería no está disponible en la demo');
      return;
    }
    if (exitingToGallery) return;
    const session = commitEcosystemSession();
    const meta =
      session?.meta ?? store.project.ecosystem ?? createEmptyEcosystemMeta();
    if (store.hasUnsavedChanges) {
      if (store.settings.autosaveEnabled) {
        setExitingToGallery(true);
        const savedOk = await store.saveProjectWithEcosystem(meta);
        setExitingToGallery(false);
        if (savedOk) {
          setActiveView('gallery');
          return;
        }
      }
      store.setEcosystemMeta(meta);
      setShowReturnGuardModal(true);
      return;
    }

    const thumb = captureVisibleThumbnail();
    await store.saveProjectWithEcosystem(meta, thumb ?? undefined);
    setActiveView('gallery');
  }, [captureVisibleThumbnail, commitEcosystemSession, exitingToGallery, store]);

  const handleExportNativeFromModeler = useCallback(async () => {
    if (DEMO_MODE) {
      store.showToast('La exportación no está disponible en la demo');
      return;
    }
    const res = await store.exportNativeProject();
    if (!res) return;
    triggerFileDownload(
      res.content,
      res.filename,
      'application/json;charset=utf-8',
    );
    store.showToast(`Proyecto exportado: ${res.filename}`);
  }, [store]);

  const handleImportNativeFromModeler = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      try {
        const text = await fileList[0].text();
        const res = await store.importNativeProject(text);
        if (!res.ok || !res.project) {
          setIoError({
            title: 'Error al importar proyecto',
            message: res.error ?? 'No se pudo leer el archivo de proyecto.',
          });
          return;
        }
        const opened = await store.openProject(res.project.id, {
          skipRecoveryCheck: true,
        });
        if (opened) {
          enterModelerWithResetCamera();
        }
      } catch {
        setIoError({
          title: 'Error al importar proyecto',
          message: 'No se pudo leer el archivo seleccionado.',
        });
      }
    },
    [enterModelerWithResetCamera, store],
  );

  // Keyboard shortcuts for iPad Magic Keyboard / Desktop testing
  useEffect(() => {
    const onLoopCutShortcut = (e: KeyboardEvent) => {
      const ctrlHeld = e.ctrlKey || e.metaKey || store.screenModifiers.ctrl;
      const shiftHeld = e.shiftKey || store.screenModifiers.shift;
      const altHeld = e.altKey || store.screenModifiers.alt;
      if (
        activeView !== 'layout' ||
        !ctrlHeld ||
        shiftHeld ||
        altHeld ||
        e.key.toLowerCase() !== 'r'
      ) {
        return;
      }

      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.closest('input, textarea, select, [contenteditable="true"]'))
      ) {
        return;
      }

      numericTransformRef.current = null;
      if (store.workMode === 'edit' && !store.operatorSession) {
        store.startEditOperator('loop_cut');
      } else {
        store.showToast('Ctrl+R para Loop Cut solo en Modo Edición');
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView === 'gallery') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.closest('input, textarea, select, [contenteditable="true"]'))
      ) {
        return;
      }

      const shiftHeld = e.shiftKey || store.screenModifiers.shift;
      const ctrlHeld = e.ctrlKey || e.metaKey || store.screenModifiers.ctrl;
      const altHeld = e.altKey || store.screenModifiers.alt;

      if (
        ctrlHeld &&
        !altHeld &&
        !shiftHeld &&
        e.key.toLowerCase() === 'i' &&
        activeView === 'layout'
      ) {
        e.preventDefault();
        store.invertSelection();
        return;
      }

      if (ctrlHeld && !altHeld && !shiftHeld && activeView === 'layout') {
        const key = e.key.toLowerCase();
        if (key === 'b') {
          e.preventDefault();
          numericTransformRef.current = null;
          if (store.workMode === 'edit' && !store.operatorSession) {
            store.startEditOperator('bevel');
          } else {
            store.showToast('Ctrl+B para biselar solo en Modo Edición');
          }
          return;
        }
        if (key === 'j') {
          e.preventDefault();
          numericTransformRef.current = null;
          if (store.workMode === 'object') {
            store.joinSelectedObjects();
          } else {
            store.showToast('Ctrl+J para unir objetos solo en Modo Objeto');
          }
          return;
        }
      }

      const numericTransform = numericTransformRef.current;
      if (numericTransform && !['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        if (e.key === 'Escape') {
          e.preventDefault();
          numericTransformRef.current = null;
          viewportRef.current?.cancelKeyboardTransform();
          store.cancelModalTransform();
          return;
        }
        if (
          !ctrlHeld &&
          !altHeld &&
          !shiftHeld &&
          /^[xyz]$/i.test(e.key) &&
          !numericTransform.axis
        ) {
          e.preventDefault();
          numericTransform.axis = e.key.toLowerCase() as 'x' | 'y' | 'z';
          store.setAxisConstraint(numericTransform.axis);
          store.showToast(
            `${numericTransform.mode === 'move' ? 'Mover' : numericTransform.mode === 'rotate' ? 'Rotar' : 'Escalar'} ${numericTransform.axis.toUpperCase()}: escribe la cantidad y pulsa Enter`,
          );
          return;
        }
        if (
          !ctrlHeld &&
          !altHeld &&
          !shiftHeld &&
          (/^[0-9]$/.test(e.key) ||
            (e.key === '.' && !numericTransform.value.includes('.')) ||
            (e.key === '-' && numericTransform.value.length === 0))
        ) {
          e.preventDefault();
          numericTransform.value += e.key;
          return;
        }
        if (e.key === 'Backspace' && numericTransform.value.length > 0) {
          e.preventDefault();
          numericTransform.value = numericTransform.value.slice(0, -1);
          return;
        }
        if (e.key === 'Enter' && numericTransform.axis && numericTransform.value) {
          const amount = Number(numericTransform.value);
          e.preventDefault();
          numericTransformRef.current = null;
          viewportRef.current?.cancelKeyboardTransform();
          store.cancelModalTransform();
          if (Number.isFinite(amount)) {
            store.applyKeyboardTransform(
              numericTransform.mode,
              numericTransform.axis,
              amount,
            );
          } else {
            store.showToast('La cantidad introducida no es válida');
          }
          return;
        }
        if (e.key.toLowerCase() === 'g' && numericTransform.mode === 'move') {
          numericTransformRef.current = null;
        } else if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
          return;
        } else if (!/^[xyz]$/i.test(e.key)) {
          numericTransformRef.current = null;
        }
      }

      if (
        ctrlHeld &&
        !shiftHeld &&
        !altHeld &&
        e.key.toLowerCase() === 'a' &&
        (activeView === 'layout' || activeView === 'materials')
      ) {
        e.preventDefault();
        store.applyObjectTransform();
        return;
      }

      if (
        shiftHeld &&
        !ctrlHeld &&
        !altHeld &&
        e.key.toLowerCase() === 'a'
      ) {
        if (activeView === 'layout') {
          e.preventDefault();
          viewportRef.current?.openAddPrimitiveMenu();
          return;
        }
        if (activeView === 'materials') {
          e.preventDefault();
          store.createMaterial();
          return;
        }
        if (activeView === 'nodes') {
          e.preventDefault();
          nodeWorkspaceRef.current?.openAddNodePopup();
          return;
        }
      }

      if (
        !shiftHeld &&
        !altHeld &&
        (activeView === 'layout' ||
          activeView === 'materials' ||
          activeView === 'nodes' ||
          activeView === 'code')
      ) {
        const cameraPreset =
          e.key === '1'
            ? ctrlHeld
              ? 'left'
              : 'right'
            : e.key === '3'
              ? ctrlHeld
                ? 'front'
                : 'back'
              : e.key === '7'
                ? ctrlHeld
                  ? 'bottom'
                  : 'top'
                : null;
        if (cameraPreset) {
          e.preventDefault();
          viewportRef.current?.setCameraPreset(cameraPreset, true);
          return;
        }
      }

      if (ctrlHeld && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void store.saveProject();
        return;
      }

      if (activeView !== 'layout' && activeView !== 'materials') {
        if (ctrlHeld && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (shiftHeld) store.redo();
          else store.undo();
        }
        return;
      }

      if (ctrlHeld && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (shiftHeld) store.redo();
        else store.undo();
        return;
      }

      if (e.key === 'Escape' && store.operatorSession) {
        e.preventDefault();
        store.cancelEditOperator();
        return;
      }
      if (
        e.key === 'Enter' &&
        store.modalTransform?.source === 'keyboard'
      ) {
        e.preventDefault();
        numericTransformRef.current = null;
        viewportRef.current?.confirmKeyboardTransform();
        return;
      }
      if (e.key === 'Escape' && store.modalTransform) {
        e.preventDefault();
        viewportRef.current?.cancelKeyboardTransform();
        store.cancelModalTransform();
        return;
      }
      if (e.key === 'Enter' && store.operatorSession) {
        e.preventDefault();
        store.confirmEditOperator();
        return;
      }

      const customShortcuts = store.settings.touch.shortcutBindings;
      const pressedKey = e.key.toLowerCase();
      if (!ctrlHeld && !altHeld && !shiftHeld && !e.repeat && customShortcuts) {
        const action = (Object.keys(customShortcuts) as Array<keyof typeof customShortcuts>)
          .find((key) => customShortcuts[key].toLowerCase() === pressedKey);
        if (action) {
          e.preventDefault();
          if (action === 'extrude') store.startEditOperator('extrude');
          if (action === 'scale') {
            numericTransformRef.current = { mode: 'scale', axis: null, value: '' };
            viewportRef.current?.startKeyboardTransform('scale');
          }
          if (action === 'rotate') {
            numericTransformRef.current = { mode: 'rotate', axis: null, value: '' };
            viewportRef.current?.startKeyboardTransform('rotate');
          }
          if (action === 'move') {
            numericTransformRef.current = { mode: 'move', axis: null, value: '' };
            viewportRef.current?.startKeyboardTransform('move');
          }
          if (action === 'inset') store.startEditOperator('inset');
          if (action === 'merge') store.startEditOperator('merge');
          if (action === 'connect') store.executeConnectVertexPath();
          if (action === 'separate') store.executeContextualDelete('delete_only_faces');
          if (action === 'select_all') {
            if (store.workMode === 'edit') store.selectAllEditComponents();
            else if (store.workMode === 'object') store.selectAllSceneObjects();
          }
          if (action === 'hide_toggle') {
            if (store.workMode === 'edit') {
              if (store.selectedComponentIds.size > 0) store.hideSelectedEditComponents();
              else store.unhideAllEditComponents();
            } else if (store.workMode === 'object') {
              if (store.selectedObjectIds.size > 0) store.hideSelectedObjects();
              else store.unhideAllObjects();
            }
          }
          if (action === 'duplicate') {
            if (store.workMode === 'edit') store.duplicateSelectedEditComponents();
            else store.duplicateSelectedObject();
          }
          return;
        }
      }

      switch (pressedKey) {
        case 'tab':
          if (!ctrlHeld && !altHeld) {
            e.preventDefault();
            store.toggleWorkMode(
              store.workMode === 'object' ? 'edit' : 'object',
            );
          }
          break;
        case 'g':
          if (store.workMode === 'sculpt') break;
          if (!ctrlHeld && !altHeld && !e.repeat) {
            numericTransformRef.current = {
              mode: 'move',
              axis: null,
              value: '',
            };
            const now = performance.now();
            const isSecondG =
              store.modalTransform?.mode === 'move' ||
              now - lastGKeyTimeRef.current <= 450;
            lastGKeyTimeRef.current = now;
            if (
              isSecondG &&
              store.workMode === 'edit' &&
              (store.editSelectionMode === 'vertex' ||
                store.editSelectionMode === 'edge')
            ) {
              if (store.modalTransform?.source === 'keyboard') {
                viewportRef.current?.cancelKeyboardTransform();
                store.cancelModalTransform();
              }
              store.triggerGHoldSlide();
            } else {
              store.triggerKeyboardTransform('move');
              viewportRef.current?.startKeyboardTransform('move');
            }
          }
          break;
        case 'r':
          if (store.workMode === 'sculpt') break;
          if (!ctrlHeld && !altHeld && !shiftHeld) {
            numericTransformRef.current = {
              mode: 'rotate',
              axis: null,
              value: '',
            };
            e.preventDefault();
            store.triggerKeyboardTransform('rotate');
            viewportRef.current?.startKeyboardTransform('rotate');
          }
          break;
        case 's':
          if (store.workMode === 'sculpt') break;
          if (!ctrlHeld && !altHeld && !shiftHeld) {
            numericTransformRef.current = {
              mode: 'scale',
              axis: null,
              value: '',
            };
            e.preventDefault();
            store.triggerKeyboardTransform('scale');
            viewportRef.current?.startKeyboardTransform('scale');
          }
          break;
        case 'q':
          if (store.workMode === 'sculpt') break;
          if (!ctrlHeld && !altHeld) store.setActiveTool('select');
          break;
        case 'e':
          if (!ctrlHeld && !altHeld && store.workMode === 'edit' && !store.operatorSession) {
            store.startEditOperator('extrude');
          }
          break;
        case 'i':
          if (!ctrlHeld && !altHeld && store.workMode === 'edit' && !store.operatorSession) {
            store.startEditOperator('inset');
          }
          break;
        case 'b':
          if (!ctrlHeld && !altHeld && !shiftHeld && store.workMode === 'edit' && !store.operatorSession) {
            store.startEditOperator('bevel');
          }
          break;
        case 'k':
          if (!ctrlHeld && !altHeld && !shiftHeld && store.workMode === 'edit' && !store.operatorSession) {
            store.startEditOperator('loop_cut');
          }
          break;
        case 'm':
          if (!ctrlHeld && !altHeld && store.workMode === 'edit' && !store.operatorSession) {
            store.executeMergeVertices();
          }
          break;
        case 'f':
          if (!ctrlHeld && !altHeld && store.workMode === 'edit' && !store.operatorSession) {
            store.executeFillSelection();
          }
          break;
        case 'j':
          if (
            store.workMode === 'edit' &&
            !store.operatorSession &&
            !ctrlHeld &&
            !altHeld
          ) {
            e.preventDefault();
            store.executeConnectVertexPath();
          }
          break;
        case 'o':
          if (
            store.workMode === 'edit' &&
            !store.operatorSession &&
            !ctrlHeld
          ) {
            e.preventDefault();
            if (altHeld) {
              store.toggleProportionalConnected();
            } else if (shiftHeld) {
              store.cycleProportionalFalloff();
            } else {
              store.toggleProportionalEditing();
            }
          }
          break;
        case '[':
          if (store.workMode === 'sculpt') {
            e.preventDefault();
            store.updateSculptSettings({
              radius: Math.max(0.05, store.sculptSettings.radius * 0.88),
            });
          } else if (
            store.workMode === 'edit' &&
            !store.operatorSession &&
            store.settings.proportionalEditing.enabled
          ) {
            e.preventDefault();
            store.setProportionalRadius(
              store.settings.proportionalEditing.radius * 0.9,
            );
          }
          break;
        case ']':
          if (store.workMode === 'sculpt') {
            e.preventDefault();
            store.updateSculptSettings({
              radius: Math.min(3, store.sculptSettings.radius * 1.12),
            });
          } else if (
            store.workMode === 'edit' &&
            !store.operatorSession &&
            store.settings.proportionalEditing.enabled
          ) {
            e.preventDefault();
            store.setProportionalRadius(
              store.settings.proportionalEditing.radius * 1.1,
            );
          }
          break;
        case 'x':
          if (!ctrlHeld && !altHeld && !shiftHeld) {
            e.preventDefault();
            if (store.operatorSession?.config.type === 'extrude') {
              const params = store.operatorSession.config.params;
              store.updateOperatorConfig({
                type: 'extrude',
                params: { ...params, axis: params.axis === 'x' ? 'normal' : 'x' },
              });
            } else if (store.modalTransform || store.operatorSession) {
              store.setAxisConstraint(
                store.axisConstraint === 'x' ? 'free' : 'x',
              );
            } else if (store.workMode === 'edit') {
              store.deleteSelectedEditComponents();
            } else {
              store.deleteSelectedObjects();
            }
          }
          break;
        case 'y':
          if (store.workMode === 'sculpt') break;
          if (!ctrlHeld && !altHeld) {
            if (store.operatorSession?.config.type === 'extrude') {
              const params = store.operatorSession.config.params;
              store.updateOperatorConfig({
                type: 'extrude',
                params: { ...params, axis: params.axis === 'y' ? 'normal' : 'y' },
              });
            } else {
              store.setAxisConstraint(store.axisConstraint === 'y' ? 'free' : 'y');
            }
          }
          break;
        case 'z':
          if (store.workMode === 'sculpt') break;
          if (!ctrlHeld && !altHeld) {
            if (store.operatorSession?.config.type === 'extrude') {
              const params = store.operatorSession.config.params;
              store.updateOperatorConfig({
                type: 'extrude',
                params: { ...params, axis: params.axis === 'z' ? 'normal' : 'z' },
              });
            } else {
              store.setAxisConstraint(store.axisConstraint === 'z' ? 'free' : 'z');
            }
          }
          break;
        case 'd':
          if (
            shiftHeld &&
            !ctrlHeld &&
            !altHeld &&
            !store.operatorSession
          ) {
            e.preventDefault();
            if (store.workMode === 'edit') {
              store.duplicateSelectedEditComponents();
            } else {
              store.duplicateSelectedObject();
            }
          }
          break;
        case 'l':
          if (
            store.workMode === 'edit' &&
            !store.operatorSession &&
            !ctrlHeld &&
            !altHeld &&
            !shiftHeld
          ) {
            e.preventDefault();
            store.selectConnectedEditComponents(
              viewportRef.current?.getHoveredComponentId() ?? undefined,
            );
          }
          break;
        case 'a':
          if (ctrlHeld || store.operatorSession) break;
          if (altHeld) {
            if (store.workMode === 'edit') {
              store.deselectAllEditComponents();
            } else if (store.workMode === 'object') {
              store.deselectAllSceneObjects();
            }
          } else if (!shiftHeld) {
            e.preventDefault();
            if (store.workMode === 'edit') {
              store.selectAllEditComponents();
            } else if (store.workMode === 'object') {
              store.selectAllSceneObjects();
            }
          }
          break;
        case 'h':
        case 'KeyH':
          if (!ctrlHeld && !store.operatorSession && activeView === 'layout') {
            e.preventDefault();
            if (store.workMode === 'edit') {
              if (altHeld) store.unhideAllEditComponents();
              else if (shiftHeld) store.hideUnselectedEditComponents();
              else store.hideSelectedEditComponents();
            } else if (store.workMode === 'object') {
              if (altHeld) store.unhideAllObjects();
              else if (shiftHeld) store.hideUnselectedObjects();
              else store.hideSelectedObjects();
            } else {
              store.showToast('Ocultar objetos no está disponible en Modo Esculpir');
            }
          }
          break;
        case 'delete':
        case 'backspace':
          if (store.workMode === 'edit' && !store.operatorSession) {
            store.deleteSelectedEditComponents();
          } else if (
            (store.selectedObjectIds.size > 0 || store.selectedObjectId) &&
            !store.operatorSession
          ) {
            store.deleteSelectedObjects();
          }
          break;
      }
    };

    window.addEventListener('keydown', onLoopCutShortcut, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onLoopCutShortcut, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeView, store]);

  const canEditSelected = isManuallyEditableMeshObject(
    store.selectedObject,
    store.renderedObjects,
  ) && !store.selectedObject?.locked;

  const handleSubdivideSelectedMeshForSculpt = useCallback(() => {
    const obj = store.selectedObject;
    if (!obj || obj.objectType !== 'mesh' || obj.locked) return;
    if (isProceduralObject(obj, store.renderedObjects)) {
      store.showToast(PROCEDURAL_PROTECTED_NOTICE);
      return;
    }
    void store.addMultiresLevel(obj.id).then((res) => {
      if (!res.ok && res.requiresConfirmation && res.estimate) {
        store.showToast(res.estimate.message);
      }
    });
  }, [store]);

  const sceneStats: SceneStatsInfo = useMemo(() => {
    const topo = store.selectedObject
      ? {
          vertices: store.selectedObject.mesh.vertices.length,
          edges: store.selectedObject.mesh.edges.length,
          faces: store.selectedObject.mesh.faces.length,
        }
      : store.renderedObjects.reduce(
          (acc, obj) => {
            acc.vertices += obj.mesh.vertices.length;
            acc.edges += obj.mesh.edges.length;
            acc.faces += obj.mesh.faces.length;
            return acc;
          },
          { vertices: 0, edges: 0, faces: 0 },
        );
    return {
      objectCount: store.renderedObjects.length,
      selectedObjectCount: store.selectedObjectIds.size,
      selectedComponentCount: store.selectedComponentIds.size,
      activeObjectName: store.selectedObject?.name ?? null,
      vertices: topo.vertices,
      edges: topo.edges,
      faces: topo.faces,
      workMode: store.workMode,
      editSelectionMode: store.editSelectionMode,
    };
  }, [
    store.editSelectionMode,
    store.renderedObjects,
    store.selectedComponentIds.size,
    store.selectedObject,
    store.selectedObjectIds.size,
    store.workMode,
  ]);

  const uvTargetObject = useMemo(
    () =>
      store.selectedObject && store.selectedObject.objectType === 'mesh'
        ? store.selectedObject
        : null,
    [store.selectedObject],
  );

  const uvTargetMesh = useMemo(
    () => (uvTargetObject ? EditableMesh.fromJSON(uvTargetObject.mesh) : null),
    [uvTargetObject],
  );

  const selectedMeshSeamCount = useMemo(() => {
    if (!uvTargetObject) return 0;
    let count = 0;
    for (const edge of uvTargetObject.mesh.edges) {
      if (edge.isSeam) count++;
    }
    return count;
  }, [uvTargetObject, store.meshRevision]);

  const uvTargetMaterialAsset = useMemo(() => {
    if (!uvTargetObject?.materialId) return null;
    return (
      store.materials.find((m) => m.id === uvTargetObject.materialId) ?? null
    );
  }, [store.materials, uvTargetObject?.materialId]);

  const activeNgonSubdivAlert = useMemo(() => {
    if (
      activeView !== 'layout' ||
      !toolbarPrefs.linerVisible ||
      linerTab !== 'modifiers' ||
      !store.selectedObject
    ) {
      return null;
    }
    const mods = store.selectedObject.modifiers ?? [];
    for (const mod of mods) {
      if (
        mod.type === 'subdivision' &&
        mod.enabled &&
        mod.showInViewport !== false
      ) {
        const diag = store.selectedModifierDiagnostics.diagnostics[mod.id];
        if (
          diag?.code === 'ngons_detected' &&
          diag.ngonFaceIds &&
          diag.ngonFaceIds.length > 0
        ) {
          const key = `${store.selectedObject.id}::${mod.id}`;
          return {
            key,
            objectId: store.selectedObject.id,
            faceIds: diag.ngonFaceIds,
            dismissed: dismissedNgonKey === key,
          };
        }
      }
    }
    return null;
  }, [
    activeView,
    dismissedNgonKey,
    linerTab,
    store.selectedModifierDiagnostics.diagnostics,
    store.selectedObject,
    toolbarPrefs.linerVisible,
  ]);

  useEffect(() => {
    if (!activeNgonSubdivAlert && dismissedNgonKey !== null) {
      setDismissedNgonKey(null);
    }
  }, [activeNgonSubdivAlert, dismissedNgonKey]);

  const isViewportVisible =
    activeView === 'layout' ||
    activeView === 'materials' ||
    activeView === 'nodes' ||
    activeView === 'code';

  const codePreviewBundle = useMemo(() => {
    if (
      activeView !== 'code' ||
      !codePreviewVisible ||
      !codeEvaluation ||
      !codeEvaluation.ok ||
      codeEvaluation.parts.length === 0
    ) {
      return {
        objects: store.renderedObjects,
        materials: store.materials,
        revisionOffset: 0,
      };
    }

    const extraMaterials: MaterialAsset[] = [];
    const matMap = new Map<string, MaterialAsset>();
    const defaultMat = store.materials[0];
    const previewObjects: SceneObjectData[] = codeEvaluation.parts.map(
      (part, index) => {
        const baseColor = (part.color ?? '#60a5fa').toLowerCase();
        const roughness = part.roughness ?? 0.45;
        const metallic = part.metalness ?? 0.1;
        const matKey = `${baseColor}|${roughness}|${metallic}`;
        let previewMat = matMap.get(matKey);
        if (!previewMat) {
          previewMat = {
            id: `__code_preview_mat_${matMap.size + 1}`,
            name: `Preview ${baseColor}`,
            baseColor,
            roughness,
            metallic,
          };
          matMap.set(matKey, previewMat);
          extraMaterials.push(previewMat);
        }

        return {
          id: `__code_preview_obj_${index}_${part.id}`,
          name: `[Vista previa] ${part.name}`,
          objectType: 'mesh',
          primitiveType: 'custom',
          collectionId: store.activeCollectionId,
          visible: true,
          locked: true,
          transform: part.transform,
          mesh: part.mesh,
          materialId: previewMat?.id ?? defaultMat.id,
          material: {
            color: baseColor,
            roughness,
            metalness: metallic,
          },
          shading: part.shading ?? 'flat',
          modifiers: [],
        };
      },
    );

    return {
      objects: [...store.renderedObjects, ...previewObjects],
      materials: [...store.materials, ...extraMaterials],
      revisionOffset: codeEvaluation.stats.vertexCount + codeEvaluation.parts.length,
    };
  }, [
    activeView,
    codeEvaluation,
    codePreviewVisible,
    store.activeCollectionId,
    store.materials,
    store.renderedObjects,
  ]);

  const combinedEffectiveModifiers = useMemo<TouchModifierState>(
    () =>
      activeView === 'materials'
        ? {
            shift: materialNodeEffectiveMods.shift || effectiveModifiers.shift,
            ctrl: materialNodeEffectiveMods.ctrl || effectiveModifiers.ctrl,
            alt: materialNodeEffectiveMods.alt || effectiveModifiers.alt,
          }
        : activeView === 'nodes'
          ? {
              shift: nodeEffectiveMods.shift || effectiveModifiers.shift,
              ctrl: nodeEffectiveMods.ctrl || effectiveModifiers.ctrl,
              alt: nodeEffectiveMods.alt || effectiveModifiers.alt,
            }
          : effectiveModifiers,
    [
      activeView,
      effectiveModifiers,
      materialNodeEffectiveMods,
      nodeEffectiveMods,
    ],
  );

  const radialBoundsClass = useMemo(() => {
    if (activeView === 'layout' || activeView === 'nodes') {
      const leftClass =
        toolbarPrefs.leftToolbarMode === 'expanded'
          ? 'left-[218px] sm:left-[234px]'
          : toolbarPrefs.leftToolbarMode === 'compact'
            ? 'left-[68px]'
            : 'left-0';
      const rightClass = toolbarPrefs.linerVisible
        ? 'right-[min(272px,78vw)] sm:right-72'
        : 'right-0';
      return `${leftClass} ${rightClass}`;
    }
    if (activeView === 'materials') {
      const leftClass =
        toolbarPrefs.leftToolbarMode === 'hidden' ? 'left-0' : 'left-80';
      const rightClass = toolbarPrefs.linerVisible
        ? 'right-[min(272px,78vw)] sm:right-72'
        : 'right-0';
      return `${leftClass} ${rightClass}`;
    }
    if (activeView === 'uv_editing') {
      const leftClass = toolbarPrefs.leftToolbarMode === 'hidden'
        ? 'left-0 right-0'
        : 'left-0 md:left-64';
      const rightClass = toolbarPrefs.linerVisible
        ? 'right-[min(272px,78vw)] sm:right-72'
        : 'right-0';
      return `${leftClass} ${rightClass}`;
    }
    return 'left-0 right-0';
  }, [activeView, toolbarPrefs.leftToolbarMode, toolbarPrefs.linerVisible]);

  const renderLinerPanel = (isOpen: boolean) => (
    <LinerPanel
      isOpen={isOpen}
      scenes={store.scenes}
      activeSceneId={store.activeSceneId}
      activeCollectionId={store.activeCollectionId}
      objects={store.renderedObjects}
      selectedObjectId={store.selectedObjectId}
      selectedObjectIds={store.selectedObjectIds}
      workMode={store.workMode}
      editSelectionMode={store.editSelectionMode}
      selectedComponentIds={store.selectedComponentIds}
      liveTransformOverride={liveTransformOverride}
      onSelectObjectInScene={store.selectObjectInScene}
      onRenameObject={store.renameObject}
      onDuplicateObject={store.duplicateObjectById}
      onToggleVisibility={store.toggleObjectVisibility}
      onToggleLock={store.toggleObjectLock}
      onDeleteObject={store.deleteObject}
      onUpdateObjectTransform={store.updateObjectTransform}
      onUpdateEditCentroidAxis={store.updateSelectedVerticesPosition}
      onCreateScene={() => store.createScene()}
      onSwitchScene={store.switchScene}
      onRenameScene={store.renameScene}
      onDeleteScene={store.deleteScene}
      onCreateCollection={store.createCollection}
      onSelectCollection={store.selectCollection}
      onRenameCollection={store.renameCollection}
      onToggleCollectionExpanded={store.toggleCollectionExpanded}
      onDeleteCollection={store.deleteCollection}
      onMoveObjectToCollection={store.moveObjectToCollection}
      onUpdateReferenceImageProps={store.updateReferenceImageProps}
      onUpdateLightProps={store.updateLightProps}
      modifierDiagnostics={store.selectedModifierDiagnostics.diagnostics}
      evaluatedVertexCount={store.selectedModifierDiagnostics.evaluatedVertexCount}
      evaluatedFaceCount={store.selectedModifierDiagnostics.evaluatedFaceCount}
      hasActiveModifiers={store.selectedModifierDiagnostics.hasActiveModifiers}
      onAddModifier={store.addModifier}
      onUpdateModifier={store.updateModifier}
      onReorderModifier={store.reorderModifier}
      onRemoveModifier={store.removeModifier}
      onApplyModifier={store.applyModifier}
      onSetMeshBevelWeight={store.setMeshBevelWeight}
      onRecalculateNormalsOutside={store.recalculateObjectNormalsOutside}
      onFlipNormals={store.flipObjectNormals}
      onSetObjectShading={store.setObjectShading}
      onTabChange={setLinerTab}
      ngonHighlightActive={Boolean(
        activeNgonSubdivAlert && !activeNgonSubdivAlert.dismissed,
      )}
      ngonHighlightDismissed={Boolean(activeNgonSubdivAlert?.dismissed)}
      onDismissNgonHighlight={(modId) => {
        if (store.selectedObject) {
          setDismissedNgonKey(`${store.selectedObject.id}::${modId}`);
        }
      }}
      onRestoreNgonHighlight={() => setDismissedNgonKey(null)}
      activeGeometryTask={store.activeGeometryTask}
      onCancelGeometryTask={store.cancelActiveGeometryTask}
      onAddMultiresLevel={store.addMultiresLevel}
      onSetMultiresLevel={store.setMultiresLevel}
      onSetMultiresViewportLevel={store.setMultiresViewportLevel}
      onToggleMultiresAutoLod={store.toggleMultiresAutoLod}
      onSetMultiresMode={store.setMultiresMode}
      onDeleteMultiresHigherLevels={store.deleteMultiresHigherLevels}
      onApplyMultires={store.applyMultires}
      onApplyProceduralNodesModifier={store.applyProceduralNodesModifier}
      onOpenObjectInNodes={(objectId) => {
        store.selectObject(objectId);
        handleChangeWorkspace('nodes');
      }}
      onClose={() =>
        updateToolbarPrefs((prev) => ({
          ...prev,
          linerVisible: false,
        }))
      }
    />
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-[#18191c] text-[#e4e6eb] overflow-hidden select-none">
      {/* Hidden Safari iPad-compatible file pickers (invoked synchronously inside menu clicks) */}
      <input
        ref={externalImportInputRef}
        type="file"
        accept=".obj,.mtl,.stl,.glb,.json,.png,.jpg,.jpeg,application/json,image/png,image/jpeg"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleExternalImportSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={objInputRef}
        type="file"
        accept=".obj,.mtl"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleObjFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={stlInputRef}
        type="file"
        accept=".stl"
        className="hidden"
        onChange={(e) => {
          void handleStlFileSelected(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={jpgInputRef}
        type="file"
        accept=".jpg,.jpeg,image/jpeg"
        className="hidden"
        onChange={(e) => {
          void handleImageFileSelected(e.target.files, 'jpg');
          e.target.value = '';
        }}
      />
      <input
        ref={pngInputRef}
        type="file"
        accept=".png,image/png"
        className="hidden"
        onChange={(e) => {
          void handleImageFileSelected(e.target.files, 'png');
          e.target.value = '';
        }}
      />
      <input
        ref={nativeProjectInputRef}
        type="file"
        accept=".forma3d,.json,.forma3d.json,application/json"
        className="hidden"
        onChange={(e) => {
          void handleImportNativeFromModeler(e.target.files);
          e.target.value = '';
        }}
      />

      {/* A. BARHOME — Barra superior independiente con logo permanente de LOOPA */}
      {activeView !== 'gallery' && (
        <TopBar
          demoMode={DEMO_MODE}
          barhomeVisible={toolbarPrefs.barhomeVisible}
          onToggleBarhome={handleToggleBarhome}
          projectName={store.project.name}
          activeAppId={activeAppId ?? undefined}
          hasUnsavedChanges={store.hasUnsavedChanges}
          saveStatus={store.saveStatus}
          lastSaveError={store.lastSaveError}
          hasSelectedObject={Boolean(store.selectedObject)}
          displayMode={store.settings.displayMode}
          xrayTransparency={store.settings.xrayTransparency}
          showWireframeOverlay={Boolean(store.settings.showWireframeOverlay)}
          showFaceOrientation={Boolean(store.settings.showFaceOrientation)}
          showGrid={store.settings.showGrid}
          showAxes={store.settings.showAxes}
          projection={store.projection}
          showLiner={toolbarPrefs.linerVisible}
          sceneStats={sceneStats}
          onReturnToGallery={() => {
            void handleReturnToGallery();
          }}
          onCreateProjectModal={() => setProjectModalMode('create')}
          onOpenProjectModal={() => setProjectModalMode('open')}
          onSaveProject={() => {
            void store.saveProject();
          }}
          onSaveAsProjectModal={() => setProjectModalMode('save_as')}
          onImportNativeProject={() => nativeProjectInputRef.current?.click()}
          onExportNativeProject={() => {
            void handleExportNativeFromModeler();
          }}
          onImportExternal={() => externalImportInputRef.current?.click()}
          onExportExternal={() =>
            openExportModal('obj', store.selectedObjectId ? 'selected' : 'scene')
          }
          onOpenSettingsModal={() => setSettingsModalTab('touch')}
          onImportObj={() => objInputRef.current?.click()}
          onImportStl={() => stlInputRef.current?.click()}
          onImportJpg={() => jpgInputRef.current?.click()}
          onImportPng={() => pngInputRef.current?.click()}
          onExportSelected={() => openExportModal('obj', 'selected')}
          onExportScene={() => openExportModal('obj', 'scene')}
          onExportObj={() =>
            openExportModal('obj', store.selectedObjectId ? 'selected' : 'scene')
          }
          onExportStl={() =>
            openExportModal('stl', store.selectedObjectId ? 'selected' : 'scene')
          }
          onSelectDisplayMode={store.setDisplayMode}
          onChangeXrayTransparency={store.setXrayTransparency}
          onToggleWireframeOverlay={store.toggleWireframeOverlay}
          onToggleFaceOrientation={store.toggleFaceOrientation}
          onToggleGrid={() =>
            store.updateSettings({ showGrid: !store.settings.showGrid })
          }
          onToggleAxes={() =>
            store.updateSettings({ showAxes: !store.settings.showAxes })
          }
          onChangeProjection={store.setProjection}
          onSelectCameraPreset={(preset) =>
            viewportRef.current?.setCameraPreset(preset)
          }
          onFocusSelected={() => viewportRef.current?.focusSelected()}
          onToggleLiner={handleToggleLiner}
          onOpenApp={(appId) => {
            void handleShareWithEcosystem(appId);
          }}
          connectedCompanionCount={companionBridge.connectedDevicesCount}
          onSyncProject={() => setProjectSyncMode('host')}
          onOpenConnectedDevices={handleOpenConnectedDevices}
          referenceWindowOpen={isReferenceWindowSupportedApp && referenceWindowOpen}
          onToggleReferenceWindow={
            isReferenceWindowSupportedApp ? handleToggleReferenceWindow : undefined
          }
          pwaInstallButton={<PWAInstallButton />}
        />
      )}

      {activeView !== 'gallery' &&
        activeView !== 'timelapse' &&
        activeView !== 'code' &&
        activeAppId && (
          <WorkspaceQuickControls
            activeAppId={activeAppId}
            toolbarMode={toolbarPrefs.leftToolbarMode}
            barhomeVisible={toolbarPrefs.barhomeVisible}
            fullscreen={interfaceFullscreen}
            toolbarControlsId={
              activeAppId === 'uvs'
                ? 'uv-workspace-toolbar'
                : activeAppId === 'materials'
                  ? 'material-workspace-panel'
                  : 'loopa-left-toolbar'
            }
            workMode={store.workMode}
            canEdit={canEditSelected}
            editSelectionMode={store.editSelectionMode}
            onChangeEditSelectionMode={store.changeEditSelectionMode}
            onToggleToolbar={handleToggleLeftToolbar}
            onToggleWorkMode={handleSharedWorkModeChange}
            referenceWindowOpen={isReferenceWindowSupportedApp && referenceWindowOpen}
            onToggleReferenceWindow={
              isReferenceWindowSupportedApp ? handleToggleReferenceWindow : undefined
            }
          />
        )}

      {/* Contenedor principal de espacios de trabajo y par de menús radiales flotantes */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Espacios de Trabajo: Editor de UVs / Timelapse */}
        {activeView === 'uv_editing' && (
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            <UVWorkspace
              ref={uvWorkspaceRef}
              toolbarVisible={toolbarPrefs.leftToolbarMode !== 'hidden'}
              workMode={store.workMode}
              objectId={uvTargetObject?.id ?? null}
              objectName={uvTargetObject?.name ?? null}
              objectTransform={uvTargetObject?.transform}
              materialAsset={uvTargetMaterialAsset}
              materials={store.materials}
              materialBackgroundMode={store.settings.materialBackgroundMode}
              materialBackgroundColor={store.settings.materialBackgroundColor}
              materialEnvironmentRotation={store.settings.materialEnvironmentRotation}
              materialEnvironmentIntensity={store.settings.materialEnvironmentIntensity}
              objectPrimaryMaterialId={uvTargetObject?.materialId ?? null}
              onCreateMaterial={store.createMaterial}
              onUpdateMaterial={store.updateMaterial}
              onAssignMaterialToObjects={store.assignMaterialToObjects}
              onAssignMaterialToFaces={store.assignMaterialToFaces}
              onSelectFacesByMaterial={store.selectFacesByMaterial}
              shading={uvTargetObject?.shading}
              mesh={uvTargetMesh}
              meshRevision={store.meshRevision}
              selection3DMode={store.editSelectionMode}
              selected3DComponentIds={store.selectedComponentIds}
              onSync3DSelection={store.setEditSelectionFromUV}
              onCommitMesh={(beforeMesh, afterMesh) => {
                if (uvTargetObject) {
                  store.commitMeshEditFromGizmo(
                    uvTargetObject.id,
                    beforeMesh,
                    afterMesh,
                  );
                }
              }}
              onUndo={() => store.undo()}
              onRedo={() => store.redo()}
              onReturnToModeler={() => {
                void handleShareWithEcosystem('modeler');
              }}
              onQuickStateChange={setUvQuickState}
              emulatedMouseButton={store.emulatedMouseButton}
            />
            {toolbarPrefs.linerVisible && (
              <div className="absolute inset-y-0 right-0 z-30 pointer-events-none">
                {renderLinerPanel(true)}
              </div>
            )}
          </div>
        )}

      {activeView === 'timelapse' && (
        <TimelapseModal
          demoMode={DEMO_MODE}
          variant="workspace"
          reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
          projectId={store.project.id}
          projectName={store.project.name}
          isActiveProject={true}
          autoRecordEnabled={store.settings.timelapseAutoRecord}
          initialIncludeCamera={store.settings.timelapseIncludeCameraInPlayback}
          initialDisplayMode={store.settings.displayMode}
          xrayTransparency={store.settings.xrayTransparency}
          onChangeIncludeCamera={(include) =>
            store.updateSettings({ timelapseIncludeCameraInPlayback: include })
          }
          onToggleRecordingPaused={store.toggleTimelapseRecordingPaused}
          onDeleteTimelapseHistory={async (id) => {
            await store.clearProjectTimelapseById(id);
            store.showToast('Historial de Timelapse eliminado');
          }}
          onNotify={store.showToast}
          onClose={() => handleChangeWorkspace('layout')}
        />
      )}

      {/* Visor 3D Persistente compartido por Layout, Materiales y LOOPA Nodes */}
      <div
        className={`flex-1 min-h-0 flex overflow-hidden ${
          isViewportVisible ? '' : 'hidden'
        }`}
      >
        {(activeView === 'layout' || activeView === 'nodes') && (
          <LeftToolSidebar
            activeAppId={activeAppId ?? 'modeler'}
            nodeTools={
              activeView === 'nodes'
                ? {
                    interactionMode: nodeInteractionMode,
                    hasSelectedNodes: nodeSelectionCount > 0,
                    onSetInteractionMode: (mode) => {
                      setNodeInteractionMode(mode);
                      nodeWorkspaceRef.current?.setInteractionMode(mode);
                    },
                    onOrganizeNodes: () =>
                      nodeWorkspaceRef.current?.organizeNodes(),
                    onCenterGraph: () =>
                      nodeWorkspaceRef.current?.centerGraph(),
                    onFitGraph: () => nodeWorkspaceRef.current?.fitGraph(),
                    onDuplicateNodes: () =>
                      nodeWorkspaceRef.current?.duplicateSelection(),
                    onDeleteNodes: () =>
                      nodeWorkspaceRef.current?.removeSelectedNodes(),
                    onOpenAddNode: () =>
                      nodeWorkspaceRef.current?.openAddNodePopup(),
                  }
                : undefined
            }
            displayMode={toolbarPrefs.leftToolbarMode}
            barhomeVisible={toolbarPrefs.barhomeVisible}
            showFloatingComponentModeBar={false}
            moduleOrder={toolbarPrefs.moduleOrder}
            expandedModules={toolbarPrefs.expandedModules}
            onToggleModuleExpanded={handleToggleModuleExpanded}
            onReorderModules={handleReorderModules}
            onResetModuleLayout={handleResetModuleLayout}
            workMode={store.workMode}
            editSelectionMode={store.editSelectionMode}
            vertexSelectionTool={store.vertexSelectionTool}
            edgeSelectionTool={store.edgeSelectionTool}
            faceSelectionTool={store.faceSelectionTool}
            activeTool={store.activeTool}
            moveSubMode={store.moveSubMode}
            axisConstraint={store.axisConstraint}
            activeOperatorType={store.operatorSession?.config.type ?? null}
            modalTransformMode={store.modalTransform?.mode ?? null}
            canEditSelected={canEditSelected}
            hasSelectedObject={Boolean(store.selectedObject)}
            hasSelectedComponents={store.selectedComponentIds.size > 0}
            multiSelectTouch={store.settings.multiSelectTouch}
            xrayEditMode={store.settings.displayMode === 'xray'}
            showFaceOrientation={Boolean(store.settings.showFaceOrientation)}
            showGrid={store.settings.showGrid}
            proportionalConfig={store.settings.proportionalEditing}
            proportionalModifierWarning={store.proportionalModifierWarning}
            touchSettings={store.settings.touch}
            onSelectTool={(tool) => {
              if (store.operatorSession) store.cancelEditOperator();
              store.setActiveTool(tool);
            }}
            onSelectMoveSubMode={store.setMoveSubMode}
            onChangeAxisConstraint={store.setAxisConstraint}
            onGQuickTapMove={store.triggerGQuickTapMove}
            onGHoldSlide={store.triggerGHoldSlide}
            onChangeEditSelectionMode={store.changeEditSelectionMode}
            onChangeVertexSelectionTool={store.setVertexSelectionTool}
            onChangeEdgeSelectionTool={store.setEdgeSelectionTool}
            onChangeFaceSelectionTool={store.setFaceSelectionTool}
            onToggleMultiSelectTouch={() =>
              store.updateSettings({
                multiSelectTouch: !store.settings.multiSelectTouch,
              })
            }
            onSelectAll={() => {
              if (store.workMode === 'edit') {
                store.selectAllEditComponents();
              } else {
                store.selectAllSceneObjects();
              }
            }}
            onDeselectAll={() => {
              if (store.workMode === 'edit') {
                store.deselectAllEditComponents();
              } else {
                store.deselectAllSceneObjects();
              }
            }}
            onSelectConnected={store.selectConnectedEditComponents}
            onStartOperator={(type) => {
              store.startEditOperator(type);
            }}
            onFillSelection={store.executeFillSelection}
            onConnectVertexPath={store.executeConnectVertexPath}
            onExecuteContextualDelete={store.executeContextualDelete}
            onToggleFaceOrientation={store.toggleFaceOrientation}
            onRecalculateOutside={store.executeRecalculateOutside}
            onFlipNormals={store.executeFlipNormals}
            onToggleXray={store.toggleXrayDisplayMode}
            onToggleGrid={() =>
              store.updateSettings({ showGrid: !store.settings.showGrid })
            }
            onMarkSeams={store.markSelectedSeams}
            onSelectSeams={store.selectSeams}
            onDeselectSeams={store.deselectSeams}
            seamCount={selectedMeshSeamCount}
            onToggleProportional={store.toggleProportionalEditing}
            onToggleProportionalConnected={store.toggleProportionalConnected}
            onChangeProportionalFalloff={store.setProportionalFalloff}
            onChangeProportionalRadius={store.setProportionalRadius}
            onAddPrimitive={(type, options) => store.addPrimitive(type, options)}
            onAddLight={(type) => store.addLightObject(type)}
            sculptSettings={store.sculptSettings}
            selectedMeshObject={
              store.selectedObject?.objectType === 'mesh'
                ? store.selectedObject
                : null
            }
            activeGeometryTask={store.activeGeometryTask}
            adaptiveGeometryBudgets={store.adaptiveGeometryBudgets}
            onCancelGeometryTask={store.cancelActiveGeometryTask}
            onSelectSculptBrush={store.setSculptBrush}
            onUpdateSculptSettings={store.updateSculptSettings}
            onSubdivideSelectedMeshForSculpt={handleSubdivideSelectedMeshForSculpt}
            onAddMultiresLevel={store.addMultiresLevel}
            onSetMultiresLevel={store.setMultiresLevel}
            onRunVoxelRemesh={store.runObjectVoxelRemesh}
            onDuplicateObject={store.duplicateSelectedObject}
            onDuplicateSelectedComponents={store.duplicateSelectedEditComponents}
            onApplyObjectTransform={store.applyObjectTransform}
            onCenterObjectOrigin={store.centerObjectOrigin}
            onSeparateSelectedGeometry={store.separateSelectedGeometry}
            onFocusCamera={() => viewportRef.current?.focusSelected()}
            onOpenToolSettings={() => setSettingsModalTab('tools')}
          />
        )}

        {activeView === 'materials' && (
          <MaterialWorkspace
            objects={store.renderedObjects}
            selectedObject={store.selectedObject}
            selectedObjectId={store.selectedObjectId}
            selectedObjectIds={store.selectedObjectIds}
            selectedMaterialId={selectedMaterialId}
            onSelectMaterial={setSelectedMaterialId}
            materials={store.materials}
            displayMode={store.settings.displayMode}
            workMode={store.workMode}
            editSelectionMode={store.editSelectionMode}
            selectedComponentIds={store.selectedComponentIds}
            reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
            toolbarVisible={toolbarPrefs.leftToolbarMode !== 'hidden'}
            onSelectObject={store.selectObject}
            onSetObjectShading={store.setObjectShading}
            onSetDisplayMode={store.setDisplayMode}
            onCreateMaterial={store.createMaterial}
            onRenameMaterial={store.renameMaterial}
            onPushMaterialHistory={store.pushMaterialHistorySnapshot}
            onUpdateMaterial={store.updateMaterial}
            onDuplicateMaterial={store.duplicateMaterial}
            onDeleteMaterial={store.deleteMaterial}
            getMaterialUsageSummary={store.getMaterialUsageSummary}
            onAssignMaterialToObjects={store.assignMaterialToObjects}
            onAssignMaterialToFaces={store.assignMaterialToFaces}
            onUnassignMaterialFromFaces={store.unassignMaterialFromFaces}
            onSelectFacesByMaterial={store.selectFacesByMaterial}
          />
        )}

        {/* C. Materials shares its live scene and node editor in one workspace. */}
        <MaterialWorkspaceSplit
          enabled={activeView === 'materials'}
          reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
          reserveTopLeftWrench={toolbarPrefs.leftToolbarMode === 'hidden'}
          editor={
            <MaterialNodeViewport
              selectedObject={store.selectedObject}
              materials={store.materials}
              selectedMaterialId={selectedMaterialId}
              onSelectMaterial={setSelectedMaterialId}
              onPushMaterialHistory={store.pushMaterialHistorySnapshot}
              onUpdateMaterial={store.updateMaterial}
              screenModifiers={store.screenModifiers}
              emulatedMouseButton={store.emulatedMouseButton}
              onEffectiveModifiersChange={setMaterialNodeEffectiveMods}
              onUndo={() => store.undo(true)}
              onRedo={() => store.redo(true)}
            />
          }
        >
        <NodeWorkspaceSplit
          enabled={activeView === 'nodes'}
          reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
          reserveTopLeftWrench={toolbarPrefs.leftToolbarMode === 'hidden'}
          editor={
            <NodeWorkspace
              ref={nodeWorkspaceRef}
              selectedObject={store.selectedObject}
              objects={store.renderedObjects}
              materials={store.materials}
              screenModifiers={store.screenModifiers}
              emulatedMouseButton={store.emulatedMouseButton}
              onEffectiveModifiersChange={setNodeEffectiveMods}
              interactionMode={nodeInteractionMode}
              onInteractionModeChange={setNodeInteractionMode}
              onSelectionCountChange={setNodeSelectionCount}
              onSelectObject={store.selectObject}
              onCreateProceduralObject={store.createProceduralObject}
              onUpdateObjectProceduralGraph={store.updateObjectProceduralGraph}
              onPushNodeHistory={store.pushProceduralNodeHistorySnapshot}
              simulationPlaying={store.simulationPlaying}
              simulationTime={store.simulationTime}
              simulationFrame={store.simulationFrame}
              onToggleSimulationPlay={store.toggleSimulationPlay}
              onStepSimulation={() => store.stepProceduralSimulation(1 / 60)}
              onResetSimulation={store.resetProceduralSimulation}
              onLoadExplosionDemo={store.loadExplosionDemoScene}
              onUndo={() => store.undo(true)}
              onRedo={() => store.redo(true)}
            />
          }
        >
        <CodeWorkspaceSplit
          enabled={activeView === 'code'}
          reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
          reserveTopLeftWrench={false}
          editor={
            <CodeWorkspace
              language={codeLanguage}
              code={codeSource}
              evaluation={codeEvaluation}
              onChangeLanguage={setCodeLanguage}
              onChangeCode={(nextCode) => {
                setCodeSource(nextCode);
                setCodePreviewVisible(true);
              }}
              onEvaluationChange={setCodeEvaluation}
              onCommitGeometry={(result) => {
                store.commitCodeGeneratedObjects(result.parts, result.title);
                setCodePreviewVisible(false);
              }}
              onClearPreview={() => {
                setCodePreviewVisible(false);
                store.showToast('Vista previa temporal oculta');
              }}
              onNotify={store.showToast}
            />
          }
        >
        <SculptDualViewportSplit
          enabled={activeView === 'layout' && store.workMode === 'sculpt'}
          secondVisible={sculptSecondViewportVisible}
          onSecondVisibleChange={setSculptSecondViewportVisible}
          reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
          reserveTopLeftWrench={toolbarPrefs.leftToolbarMode === 'hidden'}
          secondary={
            <Viewport3D
              ref={secondaryViewportRef}
              initialCameraPosition={[-5.6, -6.2, 3.6]}
              viewportProfile="modeler"
              viewportLabel="Visor 2"
              reserveTopLeftCorner={false}
              reserveTopLeftWrench={false}
              allowModifierComboMenus={false}
              objects={store.renderedObjects}
              materials={store.materials}
              selectedObject={store.selectedObject}
              selectedObjectId={store.selectedObjectId}
              selectedObjectIds={store.selectedObjectIds}
              workMode={store.workMode}
              editSelectionMode={store.editSelectionMode}
              edgeSelectionTool={store.edgeSelectionTool}
              selectedComponentIds={store.selectedComponentIds}
              activeTool={store.activeTool}
              axisConstraint={store.axisConstraint}
              projection={store.projection}
              cameraRotationLocked={store.cameraRotationLocked}
              settings={store.settings}
              onUpdateSettings={store.updateSettings}
              meshRevision={store.meshRevision}
              toastMessage={null}
              screenShiftActive={store.screenShiftActive}
              screenModifiers={store.screenModifiers}
              operatorSession={store.operatorSession}
              operatorMergedCount={store.operatorMergedCount}
              operatorError={store.operatorError}
              operatorStatusMessage={store.operatorStatusMessage}
              operatorEffectiveMode={store.operatorEffectiveMode}
              loopCutPreviewSegments={store.loopCutPreviewSegments}
              loopCutRingEdgeIds={store.loopCutRingEdgeIds}
              loopCutFaceIds={store.loopCutFaceIds}
              loopCutIsClosed={store.loopCutIsClosed}
              loopCutError={store.loopCutError}
              canUndo={store.canUndo}
              canRedo={store.canRedo}
              onSelectObject={store.selectObject}
              onBoxSelectObjects={store.selectObjectsFromBox}
              onSelectComponent={store.selectComponentFromViewport}
              onSelectConnectedComponent={store.selectConnectedEditComponents}
              onBoxSelectComponents={store.selectComponentsFromBox}
              onPickLoopCutEdge={store.pickLoopCutEdge}
              onTwoFingerUndo={() => store.undo(true)}
              onThreeFingerRedo={() => store.redo(true)}
              onUndo={() => store.undo()}
              onRedo={() => store.redo()}
              onLiveObjectTransform={handleLiveObjectTransform}
              onCommitObjectTransform={handleCommitObjectTransform}
              onCommitObjectTransforms={handleCommitObjectTransforms}
              onCommitMeshEdit={store.commitMeshEditFromGizmo}
              sculptSettings={store.sculptSettings}
              onLiveSculptStroke={(id, nextMesh) => {
                viewportRef.current?.syncLiveMeshPreview(id, nextMesh);
                scheduleLiveReferenceModelRefresh(110);
              }}
              onCommitSculptStroke={store.commitSculptStroke}
              onUpdateOperatorConfig={store.updateOperatorConfig}
              onConfirmOperator={store.confirmEditOperator}
              onCancelOperator={store.cancelEditOperator}
              onChangeAxisConstraint={store.setAxisConstraint}
              onToggleProjection={store.setProjection}
              onToggleXray={store.toggleXrayDisplayMode}
              onSelectDisplayMode={store.setDisplayMode}
              onToggleWireframeOverlay={store.toggleWireframeOverlay}
              onToggleFaceOrientation={store.toggleFaceOrientation}
              onToggleGrid={() =>
                store.updateSettings({ showGrid: !store.settings.showGrid })
              }
              onToggleMultiSelectTouch={() =>
                store.updateSettings({
                  multiSelectTouch: !store.settings.multiSelectTouch,
                })
              }
              onToggleScreenShift={store.toggleScreenShift}
              onReleaseScreenModifiers={store.releaseScreenModifiers}
              onUpdateTouchSettings={store.updateTouchSettings}
              onUpdateRadialSlot={store.updateRadialSlot}
              onResetRadialSlot={store.resetRadialSlot}
              onResetRadialLayout={store.resetRadialLayout}
              onAddPrimitive={(type, options) => store.addPrimitive(type, options)}
              onSelectTool={(tool) => {
                if (store.operatorSession) store.cancelEditOperator();
                store.setActiveTool(tool);
              }}
              onDuplicateObject={store.duplicateSelectedObject}
              onApplyObjectTransform={store.applyObjectTransform}
              onCenterObjectOrigin={store.centerObjectOrigin}
              onSeparateSelectedGeometry={store.separateSelectedGeometry}
              onHideObject={store.toggleObjectVisibility}
              onDeleteObject={store.deleteSelectedObjects}
              onToggleWorkMode={store.toggleWorkMode}
              onChangeEditSelectionMode={store.changeEditSelectionMode}
              onChangeEdgeSelectionTool={store.setEdgeSelectionTool}
              onSelectEdgeTopology={store.selectEdgeTopology}
              onSelectAll={store.selectAllEditComponents}
              onDeselectAll={store.deselectAllEditComponents}
              onMarkSeams={store.markSelectedSeams}
              onSelectSeams={store.selectSeams}
              onDeselectSeams={store.deselectSeams}
              onStartOperator={store.startEditOperator}
              onConvertNgonToQuads={store.convertSelectedNgonsToQuads}
              onSwitchMergeOperator={store.switchMergeOperator}
              onFillSelection={store.executeFillSelection}
              onConnectVertexPath={store.executeConnectVertexPath}
              onRecalculateOutside={store.executeRecalculateOutside}
              onFlipNormals={store.executeFlipNormals}
              onQuickDissolve={store.executeQuickDissolve}
              onExecuteContextualDelete={store.executeContextualDelete}
              onToggleProportional={store.toggleProportionalEditing}
              onToggleProportionalConnected={store.toggleProportionalConnected}
              onChangeProportionalRadius={store.setProportionalRadius}
              onSaveProject={() => {
                void store.saveProject();
              }}
              onOpenSettings={() => setSettingsModalTab('touch')}
              modalTransform={store.modalTransform}
              modalCancelNonce={store.modalCancelNonce}
              paused={
                !isViewportVisible ||
                Boolean(timelapseTarget) ||
                !sculptSecondViewportVisible ||
                store.workMode !== 'sculpt'
              }
              onToggleCameraRotationLock={store.toggleCameraRotationLock}
              onChangeModalClamp={store.setModalTransformClamp}
              onCancelModalTransform={() => {
                numericTransformRef.current = null;
                store.cancelModalTransform();
              }}
              onCompleteModalTransform={(committed) => {
                numericTransformRef.current = null;
                store.completeModalTransform(committed);
              }}
              highlightedNgonObjectId={
                activeNgonSubdivAlert && !activeNgonSubdivAlert.dismissed
                  ? activeNgonSubdivAlert.objectId
                  : null
              }
              highlightedNgonFaceIds={
                activeNgonSubdivAlert && !activeNgonSubdivAlert.dismissed
                  ? activeNgonSubdivAlert.faceIds
                  : []
              }
              emulatedMouseButton={store.emulatedMouseButton}
            />
          }
        >
        <Viewport3D
          ref={viewportRef}
          interfaceFullscreen={interfaceFullscreen}
          viewportProfile={activeView === 'materials' ? 'materials' : 'modeler'}
          viewportLabel={
            activeView === 'nodes'
              ? 'Mundo 3D'
              : activeView === 'code'
                ? 'Vista Previa 3D'
                : activeView === 'layout' && store.workMode === 'sculpt'
                  ? 'Visor 1'
                  : undefined
          }
          reserveTopLeftCorner={!toolbarPrefs.barhomeVisible}
          reserveTopLeftWrench={
            (activeView === 'layout' || activeView === 'nodes') &&
            toolbarPrefs.leftToolbarMode === 'hidden'
          }
          allowModifierComboMenus={
            activeView !== 'materials' && activeView !== 'nodes' && activeView !== 'code'
          }
          objects={codePreviewBundle.objects}
          materials={codePreviewBundle.materials}
          selectedObject={store.selectedObject}
          selectedObjectId={store.selectedObjectId}
          selectedObjectIds={store.selectedObjectIds}
          workMode={store.workMode}
          editSelectionMode={store.editSelectionMode}
          edgeSelectionTool={store.edgeSelectionTool}
          selectedComponentIds={store.selectedComponentIds}
          activeTool={store.activeTool}
          axisConstraint={store.axisConstraint}
          projection={store.projection}
          cameraRotationLocked={store.cameraRotationLocked}
          settings={store.settings}
          onUpdateSettings={store.updateSettings}
          meshRevision={store.meshRevision + codePreviewBundle.revisionOffset}
          toastMessage={store.toastMessage}
          screenShiftActive={store.screenShiftActive}
          screenModifiers={store.screenModifiers}
          operatorSession={store.operatorSession}
          operatorMergedCount={store.operatorMergedCount}
          operatorError={store.operatorError}
          operatorStatusMessage={store.operatorStatusMessage}
          operatorEffectiveMode={store.operatorEffectiveMode}
          loopCutPreviewSegments={store.loopCutPreviewSegments}
          loopCutRingEdgeIds={store.loopCutRingEdgeIds}
          loopCutFaceIds={store.loopCutFaceIds}
          loopCutIsClosed={store.loopCutIsClosed}
          loopCutError={store.loopCutError}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          onSelectObject={store.selectObject}
          onBoxSelectObjects={store.selectObjectsFromBox}
          onSelectComponent={store.selectComponentFromViewport}
          onSelectConnectedComponent={store.selectConnectedEditComponents}
          onBoxSelectComponents={store.selectComponentsFromBox}
          onPickLoopCutEdge={store.pickLoopCutEdge}
          onTwoFingerUndo={() => store.undo(true)}
          onThreeFingerRedo={() => store.redo(true)}
          onUndo={() => store.undo()}
          onRedo={() => store.redo()}
          onLiveObjectTransform={handleLiveObjectTransform}
          onCommitObjectTransform={handleCommitObjectTransform}
          onCommitObjectTransforms={handleCommitObjectTransforms}
          onCommitMeshEdit={store.commitMeshEditFromGizmo}
          sculptSettings={store.sculptSettings}
          onLiveSculptStroke={(id, nextMesh) => {
            if (
              activeView === 'layout' &&
              store.workMode === 'sculpt' &&
              sculptSecondViewportVisible
            ) {
              secondaryViewportRef.current?.syncLiveMeshPreview(id, nextMesh);
              scheduleLiveReferenceModelRefresh(110);
            }
          }}
          onCommitSculptStroke={store.commitSculptStroke}
          onUpdateOperatorConfig={store.updateOperatorConfig}
          onConfirmOperator={store.confirmEditOperator}
          onCancelOperator={store.cancelEditOperator}
          onChangeAxisConstraint={store.setAxisConstraint}
          onToggleProjection={store.setProjection}
          onToggleXray={store.toggleXrayDisplayMode}
          onSelectDisplayMode={store.setDisplayMode}
          onToggleWireframeOverlay={store.toggleWireframeOverlay}
          onToggleFaceOrientation={store.toggleFaceOrientation}
          onToggleGrid={() =>
            store.updateSettings({ showGrid: !store.settings.showGrid })
          }
          onToggleMultiSelectTouch={() =>
            store.updateSettings({
              multiSelectTouch: !store.settings.multiSelectTouch,
            })
          }
          onToggleScreenShift={store.toggleScreenShift}
          onReleaseScreenModifiers={store.releaseScreenModifiers}
          onEffectiveModifiersChange={setEffectiveModifiers}
          onUpdateTouchSettings={store.updateTouchSettings}
          onUpdateRadialSlot={store.updateRadialSlot}
          onResetRadialSlot={store.resetRadialSlot}
          onResetRadialLayout={store.resetRadialLayout}
          onAddPrimitive={(type, options) => store.addPrimitive(type, options)}
          onSelectTool={(tool) => {
            if (store.operatorSession) store.cancelEditOperator();
            store.setActiveTool(tool);
          }}
          onDuplicateObject={store.duplicateSelectedObject}
          onApplyObjectTransform={store.applyObjectTransform}
          onCenterObjectOrigin={store.centerObjectOrigin}
          onSeparateSelectedGeometry={store.separateSelectedGeometry}
          onHideObject={store.toggleObjectVisibility}
          onDeleteObject={store.deleteSelectedObjects}
          onToggleWorkMode={store.toggleWorkMode}
          onChangeEditSelectionMode={store.changeEditSelectionMode}
          onChangeEdgeSelectionTool={store.setEdgeSelectionTool}
          onSelectEdgeTopology={store.selectEdgeTopology}
          onSelectAll={store.selectAllEditComponents}
          onDeselectAll={store.deselectAllEditComponents}
          onMarkSeams={store.markSelectedSeams}
          onSelectSeams={store.selectSeams}
          onDeselectSeams={store.deselectSeams}
          onStartOperator={store.startEditOperator}
          onConvertNgonToQuads={store.convertSelectedNgonsToQuads}
          onSwitchMergeOperator={store.switchMergeOperator}
          onFillSelection={store.executeFillSelection}
          onConnectVertexPath={store.executeConnectVertexPath}
          onRecalculateOutside={store.executeRecalculateOutside}
          onFlipNormals={store.executeFlipNormals}
          onQuickDissolve={store.executeQuickDissolve}
          onExecuteContextualDelete={store.executeContextualDelete}
          onToggleProportional={store.toggleProportionalEditing}
          onToggleProportionalConnected={store.toggleProportionalConnected}
          onChangeProportionalRadius={store.setProportionalRadius}
          onSaveProject={() => {
            void store.saveProject();
          }}
          onOpenSettings={() => setSettingsModalTab('touch')}
          modalTransform={store.modalTransform}
          modalCancelNonce={store.modalCancelNonce}
          paused={!isViewportVisible || Boolean(timelapseTarget)}
          onToggleCameraRotationLock={store.toggleCameraRotationLock}
          onChangeModalClamp={store.setModalTransformClamp}
          onCancelModalTransform={() => {
            numericTransformRef.current = null;
            store.cancelModalTransform();
          }}
          onCompleteModalTransform={(committed) => {
            numericTransformRef.current = null;
            store.completeModalTransform(committed);
          }}
          onCameraMovementCommit={store.recordCameraMovement}
          highlightedNgonObjectId={
            activeNgonSubdivAlert && !activeNgonSubdivAlert.dismissed
              ? activeNgonSubdivAlert.objectId
              : null
          }
          highlightedNgonFaceIds={
            activeNgonSubdivAlert && !activeNgonSubdivAlert.dismissed
              ? activeNgonSubdivAlert.faceIds
              : []
          }
          emulatedMouseButton={store.emulatedMouseButton}
        />
        </SculptDualViewportSplit>
        </CodeWorkspaceSplit>
        </NodeWorkspaceSplit>
        </MaterialWorkspaceSplit>

        {/* D. LINER: Panel lateral de jerarquía y modificadores */}
        {renderLinerPanel(
          (activeView === 'layout' ||
            activeView === 'materials' ||
            activeView === 'nodes' ||
            activeView === 'code') &&
            toolbarPrefs.linerVisible,
        )}
      </div>

        {/* Menús radiales y control flotante de modificadores */}
        {activeView !== 'gallery' &&
          (store.settings.touch.floatingMenuEnabled ||
            ((activeView === 'layout' ||
              activeView === 'materials' ||
              activeView === 'nodes') &&
              store.settings.touch.modifierPanelEnabled)) &&
          !store.operatorSession && (
            <FloatingRadialPair
              demoMode={DEMO_MODE}
              activeWorkspace={activeView}
              activeAppId={activeAppId}
              onOpenApp={(appId) => {
                void handleShareWithEcosystem(appId);
              }}
              interfaceFullscreen={interfaceFullscreen}
              onToggleInterfaceFullscreen={handleToggleInterfaceFullscreen}
              sculptBrush={store.sculptSettings.brush}
              onSelectSculptBrush={store.setSculptBrush}
              boundsClassName={radialBoundsClass}
              floatingMenusEnabled={store.settings.touch.floatingMenuEnabled}
              touchSettings={store.settings.touch}
              onUpdateTouchSettings={store.updateTouchSettings}
              onUpdateRadialSlot={store.updateRadialScopeSlot}
              onResetRadialSlot={store.resetRadialScopeSlot}
              onResetRadialLayout={store.resetRadialScopeLayout}
              workMode={store.workMode}
              editSelectionMode={store.editSelectionMode}
              edgeSelectionTool={store.edgeSelectionTool}
              activeTool={store.activeTool}
              activeOperatorType={null}
              axisConstraint={store.axisConstraint}
              projection={store.projection}
              displayMode={store.settings.displayMode}
              xrayTransparency={store.settings.xrayTransparency}
              showWireframeOverlay={Boolean(store.settings.showWireframeOverlay)}
              showFaceOrientation={Boolean(store.settings.showFaceOrientation)}
              showGrid={store.settings.showGrid}
              showAxes={store.settings.showAxes}
              showLiner={toolbarPrefs.linerVisible}
              barhomeVisible={toolbarPrefs.barhomeVisible}
              multiSelectTouch={store.settings.multiSelectTouch}
              screenShiftActive={store.screenShiftActive}
              effectiveModifiers={combinedEffectiveModifiers}
              screenModifiers={store.screenModifiers}
              onSetModifier={store.setScreenModifier}
              onToggleModifier={store.toggleScreenModifier}
              onReleaseAllModifiers={store.releaseScreenModifiers}
              hasSelectedObject={Boolean(store.selectedObject)}
              canEditSelected={canEditSelected}
              hasSelectedComponents={store.selectedComponentIds.size > 0}
              canUndo={store.canUndo}
              canRedo={store.canRedo}
              hasUnsavedChanges={store.hasUnsavedChanges}
              saveStatus={store.saveStatus}
              proportionalEnabled={store.settings.proportionalEditing.enabled}
              proportionalConnectedOnly={
                store.settings.proportionalEditing.connectedOnly
              }
              selectedObjectShading={
                store.selectedObject && store.selectedObject.objectType === 'mesh'
                  ? store.selectedObject.shading
                  : null
              }
              onAddPrimitive={(type, options) => store.addPrimitive(type, options)}
              onAddLight={(type) => store.addLightObject(type)}
              onSelectTool={(tool) => {
                if (store.operatorSession) store.cancelEditOperator();
                store.setActiveTool(tool);
              }}
              onGQuickTapMove={store.triggerGQuickTapMove}
              onChangeAxisConstraint={store.setAxisConstraint}
              onDuplicateObject={store.duplicateSelectedObject}
              onApplyObjectTransform={store.applyObjectTransform}
              onCenterObjectOrigin={store.centerObjectOrigin}
              onSeparateSelectedGeometry={store.separateSelectedGeometry}
              onDeleteObject={store.deleteSelectedObjects}
              onSetCameraPreset={(preset) =>
                viewportRef.current?.setCameraPreset(preset)
              }
              onFocusSelected={() => viewportRef.current?.focusSelected()}
              onToggleProjection={() =>
                store.setProjection(
                  store.projection === 'perspective'
                    ? 'orthographic'
                    : 'perspective',
                )
              }
              onToggleWorkMode={store.toggleWorkMode}
              onChangeEditSelectionMode={store.changeEditSelectionMode}
              onChangeEdgeSelectionTool={store.setEdgeSelectionTool}
              onSelectEdgeTopology={store.selectEdgeTopology}
              onToggleXray={store.toggleXrayDisplayMode}
              onSelectDisplayMode={store.setDisplayMode}
              onChangeXrayTransparency={store.setXrayTransparency}
              onToggleWireframeOverlay={store.toggleWireframeOverlay}
              onToggleFaceOrientation={store.toggleFaceOrientation}
              onToggleGrid={() =>
                store.updateSettings({ showGrid: !store.settings.showGrid })
              }
              onToggleAxes={() =>
                store.updateSettings({ showAxes: !store.settings.showAxes })
              }
              onToggleLiner={handleToggleLiner}
              onToggleBarhome={handleToggleBarhome}
              onToggleMultiSelectTouch={() =>
                store.updateSettings({
                  multiSelectTouch: !store.settings.multiSelectTouch,
                })
              }
              onToggleScreenShift={store.toggleScreenShift}
              onHideSelected={store.hideSelectedEditComponents}
              onUnhideAll={store.unhideAllEditComponents}
              hasHiddenComponents={store.hasHiddenComponents}
              onUndo={() => store.undo()}
              onRedo={() => store.redo()}
              onStartOperator={store.startEditOperator}
              onFillSelection={store.executeFillSelection}
              onConnectVertexPath={store.executeConnectVertexPath}
              onRecalculateOutside={store.executeRecalculateOutside}
              onFlipNormals={store.executeFlipNormals}
              onQuickDissolve={store.executeQuickDissolve}
              onExecuteContextualDelete={store.executeContextualDelete}
              onMarkSeams={store.markSelectedSeams}
              onSelectSeams={store.selectSeams}
              onDeselectSeams={store.deselectSeams}
              onToggleProportional={store.toggleProportionalEditing}
              onToggleProportionalConnected={store.toggleProportionalConnected}
              onCycleProportionalFalloff={store.cycleProportionalFalloff}
              onSelectAll={store.selectAllEditComponents}
              onDeselectAll={store.deselectAllEditComponents}
              onSelectAllObjects={store.selectAllSceneObjects}
              onDeselectAllObjects={store.deselectAllSceneObjects}
              onSelectConnected={store.selectConnectedEditComponents}
              onExecuteMergeVertices={store.executeMergeVertices}
              onTriggerKeyboardTransform={(mode) => {
                if (store.workMode === 'sculpt') return;
                store.triggerKeyboardTransform(mode);
                viewportRef.current?.startKeyboardTransform(mode);
              }}
              onSetSelectedObjectShading={(shading) => {
                if (store.selectedObject) {
                  store.setObjectShading(store.selectedObject.id, shading);
                }
              }}
              uvQuickState={uvQuickState}
              uvActionsRef={uvWorkspaceRef}
              onCreateProjectModal={() => setProjectModalMode('create')}
              onOpenProjectModal={() => setProjectModalMode('open')}
              onSaveProject={() => {
                void store.saveProject();
              }}
              onSaveAsProjectModal={() => setProjectModalMode('save_as')}
              onImportNativeProject={() => nativeProjectInputRef.current?.click()}
              onExportNativeProject={() => {
                void handleExportNativeFromModeler();
              }}
              onImportExternal={() => externalImportInputRef.current?.click()}
              onExportExternal={() =>
                openExportModal('obj', store.selectedObjectId ? 'selected' : 'scene')
              }
              onImportObj={() => objInputRef.current?.click()}
              onImportStl={() => stlInputRef.current?.click()}
              onImportJpg={() => jpgInputRef.current?.click()}
              onImportPng={() => pngInputRef.current?.click()}
              onExportSelected={() => openExportModal('obj', 'selected')}
              onExportScene={() => openExportModal('obj', 'scene')}
              onExportObj={() =>
                openExportModal(
                  'obj',
                  store.selectedObjectId ? 'selected' : 'scene',
                )
              }
              onExportStl={() =>
                openExportModal(
                  'stl',
                  store.selectedObjectId ? 'selected' : 'scene',
                )
              }
              onReturnToGallery={() => {
                void handleReturnToGallery();
              }}
              onOpenSettings={() => setSettingsModalTab('touch')}
            />
          )}

        {activeView === 'layout' && store.workMode === 'sculpt' && (
          <SculptQuickSlidersBar
            radius={store.sculptSettings.radius}
            strength={store.sculptSettings.strength}
            onChangeRadius={(radius) => store.updateSculptSettings({ radius })}
            onChangeStrength={(strength) => store.updateSculptSettings({ strength })}
            boundsClassName={radialBoundsClass}
            testIdPrefix="main-sculpt-procreate"
          />
        )}

        {isReferenceWindowSupportedApp && (
          <FloatingReferenceWindow
            isOpen={referenceWindowOpen}
            images={referenceImages}
            activeImageId={activeReferenceImageId}
            onAddImages={handleAddReferenceImages}
            onSelectImage={setActiveReferenceImageId}
            onCaptureModelThumbnail={handleCaptureReferenceModelThumbnail}
            onRemoveImage={handleRemoveReferenceImage}
            onClose={() => setReferenceWindowOpen(false)}
            onNotify={store.showToast}
          />
        )}

        {activeView !== 'gallery' && activeView !== 'timelapse' && (
          <MouseEmulationBar
            activeButton={store.emulatedMouseButton}
            onToggleButton={(button) => {
              if (
                button === 'right' &&
                activeView === 'layout' &&
                store.workMode === 'edit'
              ) {
                if (store.modalTransform) {
                  viewportRef.current?.cancelKeyboardTransform();
                  store.cancelModalTransform();
                  return;
                }
                if (store.emulatedMouseButton === 'right') {
                  store.setEmulatedMouseButton(null);
                }
                viewportRef.current?.openLoopToolsMenu();
                return;
              }
              store.toggleEmulatedMouseButton(button);
            }}
            boundsClassName={radialBoundsClass}
            hasOperatorSession={Boolean(store.operatorSession)}
            hasModalTransform={Boolean(store.modalTransform)}
          />
        )}
      </div>

      {/* LOOPA Ecosystem Landing Main Screen */}
      {!DEMO_MODE && activeView === 'gallery' && (
        <LoopaEcosystemLanding
          projects={store.savedProjects}
          folders={store.folders}
          activeProjectId={store.project.id}
          onOpenProject={handleOpenProjectFromGallery}
          onCreateProjectModal={() => setProjectModalMode('create')}
          onSyncProject={() => setProjectSyncMode('join')}
          onRenameProject={(id, name) => {
            void store.renameProjectById(id, name);
          }}
          onDuplicateProject={(id) => {
            void store.duplicateProjectById(id);
          }}
          onDeleteProjects={async (ids) => {
            const ok = await store.deleteProjectsByIds(ids);
            if (ok && launcherProject && ids.includes(launcherProject.id)) {
              setLauncherProject(null);
            }
            return ok;
          }}
          onImportModelFiles={(files, targetFolderId) => {
            void handleGalleryModelFilesSelected(files, targetFolderId);
          }}
          onOpenModeler={() => handleLaunchAppFromEcosystem('modeler')}
          onOpenSculpt={() => handleLaunchAppFromEcosystem('sculpt')}
          onOpenMaterials={() => handleLaunchAppFromEcosystem('materials')}
          onOpenUVs={() => handleLaunchAppFromEcosystem('uvs')}
          onOpenNodes={() => handleLaunchAppFromEcosystem('nodes')}
          onOpenCode={() => setCodeWorkspaceOpen(true)}
          onOpenTimelapse={(proj) => {
            setTimelapseTarget({ id: proj.id, name: proj.name });
          }}
          onShareProject={(proj) => {
            setShareProjectTarget(proj);
          }}
          onUploadProjectToDb={(proj) => {
            void handleOpenUploadProjectToDb(proj);
          }}
          onExportProjectPng={(proj) => {
            void handleExportProjectPngFromGallery(proj);
          }}
          onNotify={store.showToast}
        />
      )}
      {!DEMO_MODE && codeWorkspaceOpen && (
        <LoopaCodeWorkspace
          projectId={store.project.id}
          projectName={store.project.name}
          materials={store.project.materials}
          sceneObjects={store.renderedObjects}
          displayMode={store.settings.displayMode}
          xrayTransparency={store.settings.xrayTransparency}
          showWireframeOverlay={Boolean(store.settings.showWireframeOverlay)}
          showGrid={store.settings.showGrid}
          showAxes={store.settings.showAxes}
          projection={store.projection}
          onSelectDisplayMode={store.setDisplayMode}
          onChangeXrayTransparency={store.setXrayTransparency}
          onToggleWireframeOverlay={store.toggleWireframeOverlay}
          onToggleGrid={() =>
            store.updateSettings({ showGrid: !store.settings.showGrid })
          }
          onToggleAxes={() =>
            store.updateSettings({ showAxes: !store.settings.showAxes })
          }
          onToggleProjection={store.setProjection}
          onClose={() => setCodeWorkspaceOpen(false)}
          onAddGeneratedGeometry={store.addGeneratedMesh}
          onUpdateGeneratedGeometry={store.updateGeneratedMesh}
          onDeleteGeneratedGeometry={store.deleteGeneratedMesh}
        />
      )}

      {/* Modals */}
      {projectModalMode === 'create' && (
        <NewProjectModal
          folders={store.folders}
          defaultFolderId={store.project.folderId ?? null}
          onClose={() => setProjectModalMode(null)}
          onCreate={async ({ name, templateId, folderId }) => {
            const created = await handleCreateProjectFromGallery(
              name,
              templateId,
              folderId,
            );
            if (created) setProjectModalMode(null);
          }}
        />
      )}

      {(projectModalMode === 'open' || projectModalMode === 'save_as') && (
        <ProjectModal
          initialMode={projectModalMode}
          currentProjectId={store.project.id}
          currentProjectName={store.project.name}
          savedProjects={store.savedProjects}
          onClose={() => setProjectModalMode(null)}
          onCreateProject={(name) => {
            void handleCreateProjectFromGallery(
              name,
              'cube',
              store.project.folderId ?? null,
            );
          }}
          onSaveAsProject={(name) => {
            void store.saveProjectAs(name);
          }}
          onOpenProject={(id) => {
            void handleOpenProjectFromGallery(id);
          }}
          onSaveCurrent={() => {
            void store.saveProject();
          }}
          onDeleteProject={(id) => {
            void store.removeSavedProject(id);
          }}
        />
      )}

      {showReturnGuardModal && (
        <ReturnToGalleryModal
          projectName={store.project.name}
          saving={exitingToGallery}
          onCancel={() => setShowReturnGuardModal(false)}
          onDiscardAndExit={() => {
            setShowReturnGuardModal(false);
            setActiveView(DEMO_MODE ? 'layout' : 'gallery');
          }}
          onSaveAndExit={async () => {
            setExitingToGallery(true);
            const ok = await store.saveProjectSilent();
            setExitingToGallery(false);
            if (ok) {
              setShowReturnGuardModal(false);
              setActiveView(DEMO_MODE ? 'layout' : 'gallery');
            }
          }}
        />
      )}

      {store.pendingRecovery && (
        <RecoveryPromptModal
          record={store.pendingRecovery}
          onCancel={store.dismissPendingRecovery}
          onRecover={async () => {
            if (!store.pendingRecovery) return;
            await store.applyRecoveryDraft(store.pendingRecovery);
            enterModelerWithResetCamera();
          }}
          onDiscardDraft={async () => {
            const targetId = store.pendingRecovery?.projectId;
            if (!targetId) return;
            await store.discardRecoveryDraft(targetId);
            const opened = await store.openProject(targetId, {
              skipRecoveryCheck: true,
            });
            if (opened) enterModelerWithResetCamera();
          }}
        />
      )}

      {settingsModalTab && (
        <SettingsModal
          settings={store.settings}
          onUpdateSettings={store.updateSettings}
          sceneStats={sceneStats}
          initialTab={settingsModalTab}
          timelapseProjectBytes={store.timelapseMeta?.totalEstimatedBytes ?? 0}
          timelapseTotalBytes={store.timelapseTotalBytes}
          timelapseStepCount={store.timelapseMeta?.stepCount ?? 0}
          onClearActiveTimelapse={store.clearActiveProjectTimelapse}
          onOpenTimelapse={() => {
            void store.refreshTimelapseMeta(store.project.id);
            setTimelapseTarget({
              id: store.project.id,
              name: store.project.name,
            });
          }}
          onUpdateTouchSettings={store.updateTouchSettings}
          onUpdateTouchModifier={store.updateTouchModifier}
          onUpdateRadialSlot={store.updateRadialScopeSlot}
          onResetRadialSlot={store.resetRadialScopeSlot}
          onResetRadialLayout={store.resetRadialScopeLayout}
          onResetTouchSettings={store.resetTouchSettings}
          onUpdateToolConfig={store.updateToolConfig}
          onUpdateProportionalSettings={store.updateProportionalSettings}
          onResetToolConfig={store.resetToolConfig}
          onResetAllToolConfigs={store.resetAllToolConfigs}
          adaptiveGeometryBudgets={store.adaptiveGeometryBudgets}
          onPurgeGeometryCaches={store.purgeGeometryCachesAction}
          onClose={() => setSettingsModalTab(null)}
        />
      )}

      {timelapseTarget && (
        <TimelapseModal
          demoMode={DEMO_MODE}
          projectId={timelapseTarget.id}
          projectName={timelapseTarget.name}
          isActiveProject={timelapseTarget.id === store.project.id}
          autoRecordEnabled={store.settings.timelapseAutoRecord}
          initialIncludeCamera={store.settings.timelapseIncludeCameraInPlayback}
          initialDisplayMode={store.settings.displayMode}
          xrayTransparency={store.settings.xrayTransparency}
          onChangeIncludeCamera={(include) =>
            store.updateSettings({ timelapseIncludeCameraInPlayback: include })
          }
          onToggleRecordingPaused={
            timelapseTarget.id === store.project.id
              ? store.toggleTimelapseRecordingPaused
              : undefined
          }
          onDeleteTimelapseHistory={async (id) => {
            await store.clearProjectTimelapseById(id);
            store.showToast('Historial de Timelapse eliminado');
          }}
          onNotify={store.showToast}
          onClose={() => {
            setTimelapseTarget(null);
            void store.refreshTimelapseMeta(store.project.id);
          }}
        />
      )}

      {pendingStl && (
        <StlImportModal
          pending={pendingStl}
          onCancel={() => setPendingStl(null)}
          onConfirm={(scale) => {
            void handleConfirmStlImport(scale);
          }}
        />
      )}

      {pendingRefImage && (
        <ReferenceImageImportModal
          payload={pendingRefImage}
          onCancel={() => setPendingRefImage(null)}
          onConfirm={handleConfirmReferenceImage}
        />
      )}

      {exportModalConfig && (
        <ExportModelModal
          initialFormat={exportModalConfig.format}
          initialScope={exportModalConfig.scope}
          sceneObjects={evaluateObjectsForExport(
            store.activeScene.objects,
            store.activeScene.objects,
          )}
          selectedObjectId={store.selectedObjectId}
          onCancel={() => setExportModalConfig(null)}
          onExport={(cfg) => {
            void handleExecuteExport(cfg);
          }}
        />
      )}

      {ioProgress && (
        <IoProgressModal
          title={ioProgress.title}
          label={ioProgress.label}
          progress={ioProgress.progress}
        />
      )}

      {ioError && (
        <IoErrorModal
          title={ioError.title}
          message={ioError.message}
          onClose={() => setIoError(null)}
        />
      )}

      {activeAppId && (
        <ShareWithEcosystemModal
          isOpen={showShareModal}
          currentAppId={activeAppId}
          projectName={store.project.name}
          staleUvObjectNames={
            showShareModal
              ? findStaleUvObjects(store.project, store.project.ecosystem).map((o) => o.name)
              : []
          }
          onClose={() => setShowShareModal(false)}
          onShare={handleShareWithEcosystem}
        />
      )}

      {activeTutorial && activeView !== 'gallery' && (
        <>
          <TutorialSpotlightOverlay
            active={Boolean(activeTutorial) && !tutorialCompletedScreen}
            paused={tutorialPaused}
            step={currentTutorialStep}
            validationCtx={tutorialValidationCtx}
            stepCompleted={tutorialStepCompleted}
          />
          <TutorialFloatingHud
            tutorial={activeTutorial}
            stepIndex={activeStepIndex}
            paused={tutorialPaused}
            stepCompleted={tutorialStepCompleted}
            mistakeFeedback={mistakeFeedback}
            tutorialCompletedScreen={tutorialCompletedScreen}
            nextTutorial={nextRecommendedTutorial}
            selectedObjectName={store.selectedObject?.name ?? null}
            workMode={store.workMode}
            activeAppId={activeAppId}
            onNext={handleNextTutorialStep}
            onPrev={handlePrevTutorialStep}
            onRepeatStep={handleRepeatTutorialStep}
            onTogglePause={handleToggleTutorialPause}
            onExit={handleExitTutorial}
            onFinishTutorial={handleFinishTutorial}
            onRestartTutorial={() => handleStartTutorial(activeTutorial.id, 0)}
            onStartNextTutorial={(nextId) => handleStartTutorial(nextId, 0)}
            onOpenAcademyLibrary={() => {
              setTutorialCompletedScreen(false);
              setActiveTutorialId(null);
            }}
          />
        </>
      )}

      <ProjectEcosystemLauncherModal
        project={launcherProject}
        isOpen={Boolean(launcherProject)}
        onClose={() => setLauncherProject(null)}
        onLaunchApp={handleLaunchAppFromEcosystem}
      />

      <ConnectedDevicesModal
        open={connectedDevicesOpen}
        status={companionBridge.status}
        error={companionBridge.error}
        pairing={companionBridge.pairing}
        devices={companionBridge.devices}
        isLoadingPairing={companionBridge.isLoadingPairing}
        onClose={() => setConnectedDevicesOpen(false)}
        onRefreshPairing={() => {
          void companionBridge.startOrRefreshPairing();
        }}
        onDisconnectDevice={(deviceId) => {
          void companionBridge.disconnectDevice(deviceId);
        }}
        onDisconnectAll={() => {
          void companionBridge.disconnectAllDevices();
        }}
      />

      {shareProjectTarget && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-scrim p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loopa-share-project-title"
          onClick={() => setShareProjectTarget(null)}
        >
          <div
            className="w-full max-w-sm bg-surface text-foreground border border-border rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
                  <Share2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="loopa-share-project-title" className="text-sm font-bold truncate">
                    Compartir «{shareProjectTarget.name}»
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Elige cómo compartir o exportar este proyecto.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareProjectTarget(null)}
                aria-label="Cerrar compartir"
                className="p-1.5 rounded-lg bg-accent/60 hover:bg-accent text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="share-modal-upload-web-db"
                onClick={() => {
                  const target = shareProjectTarget;
                  setShareProjectTarget(null);
                  void handleOpenUploadProjectToDb(target);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-left transition-colors"
              >
                <CloudUpload className="w-4 h-4 text-cyan-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">Compartir a BD Web (Aprendizaje IA)</div>
                  <div className="text-[11px] text-muted-foreground">Publica este modelo en la web pública para que la IA vaya aprendiendo</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = shareProjectTarget;
                  setShareProjectTarget(null);
                  void handleShareProjectViaSync(target);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-border bg-surface-raised hover:bg-accent text-left transition-colors"
              >
                <Link2 className="w-4 h-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">Sincronizar con otro dispositivo</div>
                  <div className="text-[11px] text-muted-foreground">Genera código o QR para editarlo en otro equipo</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = shareProjectTarget;
                  setShareProjectTarget(null);
                  void handleExportProjectPngFromGallery(target);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-border bg-surface-raised hover:bg-accent text-left transition-colors"
              >
                <ImageDown className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">Descargar PNG sin fondo</div>
                  <div className="text-[11px] text-muted-foreground">Solo la escena 3D limpia y transparente</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = shareProjectTarget;
                  setShareProjectTarget(null);
                  setTimelapseTarget({ id: target.id, name: target.name });
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-border bg-surface-raised hover:bg-accent text-left transition-colors"
              >
                <Film className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground">Ver Timelapse</div>
                  <div className="text-[11px] text-muted-foreground">Reproduce o comparte la creación paso a paso</div>
                </div>
              </button>
            </div>

            <div className="pt-2 border-t border-border flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted-foreground">Catálogo web de aprendizaje IA</span>
              <button
                type="button"
                onClick={() => {
                  setShowShareModal(false);
                  setGalleryDbModalOpen(true);
                }}
                data-testid="share-modal-open-web-db"
                className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200"
              >
                <span>Ver BD Web pública</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {projectSyncMode && (
        <ProjectSyncModal
          key={projectSyncMode}
          mode={projectSyncMode}
          project={syncHostProjectOverride ?? store.project}
          onClose={() => {
            setProjectSyncMode(null);
            setSyncHostProjectOverride(null);
          }}
          onSessionReady={(credentials) => {
            syncRevisionRef.current = credentials.revision ?? 0;
            setSyncCredentials(credentials);
            setSyncError(null);
          }}
          onEnsureCompanionPairing={companionBridge.startOrRefreshPairing}
        />
      )}

      {syncCredentials?.localProjectId === store.project.id &&
        activeView !== 'gallery' &&
        (syncStatus !== 'connected' ||
          syncLease?.deviceId !== syncCredentials.deviceId) && (
          <div
            className="fixed bottom-3 left-3 z-[90] flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-2 rounded-xl border border-border bg-surface/95 px-3 py-2 text-[11px] shadow-lg"
            role="status"
            aria-live="polite"
          >
            <span className="font-semibold text-muted-foreground">
              {syncStatus !== 'connected'
                ? 'Reconectando proyecto…'
                : syncLease && syncLease.expiresAt > Date.now()
                  ? `Edición en ${syncLease.deviceName}`
                  : 'Proyecto compartido'}
            </span>
            <button
              type="button"
              onClick={() => window.location.assign('/companion')}
              className="rounded-lg bg-accent px-2.5 py-1.5 font-semibold text-foreground hover:bg-accent/80"
            >
              Visor 3D y herramientas
            </button>
            {syncStatus === 'connected' && (
              <button
                type="button"
                onClick={() => {
                  const takeover = Boolean(syncLease && syncLease.expiresAt > Date.now());
                  if (
                    takeover &&
                    !window.confirm(
                      `${syncLease?.deviceName ?? 'El otro dispositivo'} dejará de editar este proyecto. ¿Quieres cambiar el control a este dispositivo?`,
                    )
                  ) {
                    return;
                  }
                  void acquireProjectSyncLease(syncCredentials, takeover)
                    .then((lease) => {
                      setSyncLease(lease);
                      setSyncError(null);
                    })
                    .catch((error) => {
                      const message =
                        error instanceof Error
                          ? error.message
                          : 'No se pudo tomar el control de edición.';
                      setSyncError(message);
                      store.showToast(message);
                    });
                }}
                className="rounded-lg border border-border px-2.5 py-1.5 font-semibold text-muted-foreground hover:bg-accent"
              >
                {syncLease && syncLease.expiresAt > Date.now()
                  ? 'Cambiar editor'
                  : 'Editar aquí'}
              </button>
            )}
            {syncError && (
              <span className="w-full text-[10px] text-destructive">{syncError}</span>
            )}
          </div>
        )}

      {syncCredentials?.localProjectId === store.project.id &&
        syncStatus === 'connected' &&
        syncLease?.deviceId === syncCredentials.deviceId && (
          <div className="fixed bottom-3 right-3 z-[90] flex items-center gap-3 rounded-xl border border-primary/30 bg-surface/95 px-3 py-2 text-[11px] shadow-lg">
            <span className="font-semibold text-primary">
              {store.hasUnsavedChanges ? 'Sincronizando cambios…' : 'Editando proyecto sincronizado'}
            </span>
            <button
              type="button"
              disabled={store.hasUnsavedChanges}
              onClick={() => {
                void releaseProjectSyncLease(syncCredentials)
                  .then(() => setSyncLease(null))
                  .catch((error) => {
                    const message =
                      error instanceof Error
                        ? error.message
                        : 'No se pudo ceder el control de edición.';
                    setSyncError(message);
                    store.showToast(message);
                  });
              }}
              className="rounded-lg bg-accent px-2 py-1 font-semibold text-foreground hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Ceder edición
            </button>
          </div>
        )}

      <LearnedModelsModal
        isOpen={galleryDbModalOpen}
        initialTab="upload"
        defaultVisibility="public"
        user={firebaseAuth.user}
        authReady={firebaseAuth.authReady}
        isSigningIn={firebaseAuth.isSigningIn}
        authError={firebaseAuth.authError}
        onSignIn={firebaseAuth.signIn}
        onSignOut={firebaseAuth.signOut}
        models={galleryDbModels}
        isLoadingModels={galleryDbLoadingModels}
        dbError={galleryDbError}
        onRefreshModels={refreshGalleryCloudModels}
        onUploadModel={handleGalleryUploadModel}
        onDeleteModel={handleGalleryDeleteModel}
        currentDesign={galleryUploadTarget?.codeDesign ?? null}
        currentPromptHint={galleryUploadTarget?.promptHint}
        projectNameHint={galleryUploadTarget?.projectName}
        sceneObjects={galleryUploadTarget?.sceneObjects ?? []}
        onClose={() => {
          setGalleryDbModalOpen(false);
          setGalleryUploadTarget(null);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
