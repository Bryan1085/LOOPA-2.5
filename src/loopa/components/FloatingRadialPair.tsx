import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Aperture, PanelRight, PanelTop } from 'lucide-react';
import {
  DeleteActionType,
  EdgeSelectionTool,
} from '../core/mesh/advancedOperations';
import { EditSelectionMode } from '../core/mesh/operations';
import { PrimitiveOptions, PrimitiveType } from '../core/mesh/primitives';
import {
  AxisConstraint,
  CameraProjection,
  LightType,
  ObjectShadingMode,
  SaveStatus,
  SculptBrushType,
  TouchControlSettings,
  TouchModifierKey,
  TouchModifierState,
  TransformTool,
  ViewportDisplayMode,
  WorkMode,
} from '../core/project/types';
import {
  RadialActionId,
  RadialLayoutScope,
} from '../core/radial/radialActions';
import type { CameraPreset } from '../engine/ViewportEngine';
import type { EditOperatorType } from '../state/useModelerStore';
import { FloatingRadialMenu } from './FloatingRadialMenu';
import {
  ShortcutsRadialMenu,
  type PhysicalShortcutKey,
} from './ShortcutsRadialMenu';
import type { WorkspaceId } from './TopBar';
import type { UVQuickAccessState, UVWorkspaceHandle } from './UVWorkspace';
import { LOOPA_APP_ORDER, LOOPA_APPS } from '../core/ecosystem/apps';
import type { LoopaAppId } from '../core/ecosystem/types';
import { LoopaAppIcon } from './ecosystem/LoopaAppIcon';

interface FloatingRadialPairProps {
  activeWorkspace: WorkspaceId;
  interfaceFullscreen?: boolean;
  onToggleInterfaceFullscreen?: () => void;
  sculptBrush?: SculptBrushType;
  onSelectSculptBrush?: (brush: SculptBrushType) => void;
  activeAppId?: LoopaAppId | null;
  onOpenApp?: (appId: LoopaAppId) => void;
  boundsClassName?: string;
  floatingMenusEnabled: boolean;
  touchSettings: TouchControlSettings;
  onUpdateTouchSettings: (patch: Partial<TouchControlSettings>) => void;
  onUpdateRadialSlot: (
    scope: RadialLayoutScope,
    slotIndex: number,
    actionId: RadialActionId | null,
  ) => void;
  onResetRadialSlot: (scope: RadialLayoutScope, slotIndex: number) => void;
  onResetRadialLayout: (scope: RadialLayoutScope) => void;

  // Layout / Modeling State & Handlers
  workMode: WorkMode;
  editSelectionMode: EditSelectionMode;
  edgeSelectionTool?: EdgeSelectionTool;
  activeTool: TransformTool;
  activeOperatorType?: EditOperatorType | null;
  axisConstraint: AxisConstraint;
  projection: CameraProjection;
  displayMode: ViewportDisplayMode;
  xrayTransparency: number;
  showWireframeOverlay?: boolean;
  showFaceOrientation: boolean;
  showGrid: boolean;
  showAxes: boolean;
  showLiner: boolean;
  barhomeVisible: boolean;
  multiSelectTouch: boolean;
  screenShiftActive: boolean;
  effectiveModifiers: TouchModifierState;
  screenModifiers: TouchModifierState;
  hasSelectedObject: boolean;
  canEditSelected: boolean;
  hasSelectedComponents: boolean;
  hasHiddenComponents: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasUnsavedChanges: boolean;
  saveStatus: SaveStatus;
  proportionalEnabled: boolean;
  proportionalConnectedOnly: boolean;
  selectedObjectShading?: ObjectShadingMode | null;

  onAddPrimitive: (type: PrimitiveType, options?: PrimitiveOptions) => void;
  onAddLight?: (type: LightType) => void;
  onSelectTool: (tool: TransformTool) => void;
  onGQuickTapMove: () => void;
  onChangeAxisConstraint: (axis: AxisConstraint) => void;
  onDuplicateObject: () => void;
  onApplyObjectTransform: () => void;
  onCenterObjectOrigin: () => void;
  onSeparateSelectedGeometry: () => void;
  onDeleteObject: () => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onFocusSelected: () => void;
  onToggleProjection: () => void;
  onToggleWorkMode: (mode: WorkMode) => void;
  onChangeEditSelectionMode: (mode: EditSelectionMode) => void;
  onChangeEdgeSelectionTool: (tool: EdgeSelectionTool) => void;
  onSelectEdgeTopology: (kind: 'loop' | 'ring') => void;
  onToggleXray: () => void;
  onSelectDisplayMode: (mode: ViewportDisplayMode) => void;
  onChangeXrayTransparency: (value: number) => void;
  onToggleWireframeOverlay?: () => void;
  onToggleFaceOrientation: () => void;
  onToggleGrid: () => void;
  onToggleAxes: () => void;
  onToggleLiner: () => void;
  onToggleBarhome: () => void;
  onToggleMultiSelectTouch: () => void;
  onToggleScreenShift: () => void;
  onHideSelected: () => void;
  onUnhideAll: () => void;
  onSetModifier: (key: TouchModifierKey, active: boolean) => void;
  onToggleModifier: (key: TouchModifierKey) => void;
  onReleaseAllModifiers: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onStartOperator: (type: EditOperatorType) => void;
  onFillSelection: () => void;
  onConnectVertexPath: () => void;
  onRecalculateOutside: () => void;
  onFlipNormals: () => void;
  onQuickDissolve: () => void;
  onExecuteContextualDelete: (action: DeleteActionType) => void;
  onMarkSeams: (isSeam: boolean) => void;
  onSelectSeams: () => void;
  onDeselectSeams: () => void;
  onToggleProportional: () => void;
  onToggleProportionalConnected: () => void;
  onCycleProportionalFalloff: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onSelectAllObjects: () => void;
  onDeselectAllObjects: () => void;
  onSelectConnected: () => void;
  onExecuteMergeVertices?: () => void;
  onTriggerKeyboardTransform?: (mode: 'move' | 'rotate' | 'scale') => void;
  onSetSelectedObjectShading: (shading: ObjectShadingMode) => void;

  // UV context
  uvQuickState?: UVQuickAccessState | null;
  uvActionsRef?: React.RefObject<UVWorkspaceHandle | null>;

  // BARHOME handlers
  demoMode?: boolean;
  onCreateProjectModal: () => void;
  onOpenProjectModal: () => void;
  onSaveProject: () => void;
  onSaveAsProjectModal: () => void;
  onImportNativeProject: () => void;
  onExportNativeProject: () => void;
  onImportExternal: () => void;
  onExportExternal: () => void;
  onImportObj: () => void;
  onImportStl: () => void;
  onImportJpg: () => void;
  onImportPng: () => void;
  onExportSelected: () => void;
  onExportScene: () => void;
  onExportObj: () => void;
  onExportStl: () => void;
  onReturnToGallery: () => void;
  onOpenSettings: () => void;
}

export const FloatingRadialPair: React.FC<FloatingRadialPairProps> = ({
  activeWorkspace,
  interfaceFullscreen = false,
  onToggleInterfaceFullscreen,
  sculptBrush,
  onSelectSculptBrush,
  activeAppId,
  onOpenApp,
  demoMode = false,
  boundsClassName = 'left-0 right-0',
  floatingMenusEnabled,
  touchSettings,
  onUpdateTouchSettings,
  onUpdateRadialSlot,
  onResetRadialSlot,
  onResetRadialLayout,
  workMode,
  editSelectionMode,
  edgeSelectionTool = 'single',
  activeTool,
  activeOperatorType = null,
  axisConstraint,
  projection,
  displayMode,
  xrayTransparency,
  showWireframeOverlay = false,
  showFaceOrientation,
  showGrid,
  showAxes,
  showLiner,
  barhomeVisible,
  multiSelectTouch,
  screenShiftActive,
  effectiveModifiers,
  screenModifiers,
  hasSelectedObject,
  canEditSelected,
  hasSelectedComponents,
  hasHiddenComponents,
  canUndo,
  canRedo,
  hasUnsavedChanges,
  saveStatus,
  proportionalEnabled,
  proportionalConnectedOnly,
  selectedObjectShading = null,
  onAddPrimitive,
  onAddLight,
  onSelectTool,
  onGQuickTapMove,
  onChangeAxisConstraint,
  onDuplicateObject,
  onApplyObjectTransform,
  onCenterObjectOrigin,
  onSeparateSelectedGeometry,
  onDeleteObject,
  onSetCameraPreset,
  onFocusSelected,
  onToggleProjection,
  onToggleWorkMode,
  onChangeEditSelectionMode,
  onChangeEdgeSelectionTool,
  onSelectEdgeTopology,
  onToggleXray,
  onSelectDisplayMode,
  onChangeXrayTransparency,
  onToggleWireframeOverlay,
  onToggleFaceOrientation,
  onToggleGrid,
  onToggleAxes,
  onToggleLiner,
  onToggleBarhome,
  onToggleMultiSelectTouch,
  onToggleScreenShift,
  onHideSelected,
  onUnhideAll,
  onSetModifier,
  onToggleModifier,
  onReleaseAllModifiers,
  onUndo,
  onRedo,
  onStartOperator,
  onFillSelection,
  onConnectVertexPath,
  onRecalculateOutside,
  onFlipNormals,
  onQuickDissolve,
  onExecuteContextualDelete,
  onMarkSeams,
  onSelectSeams,
  onDeselectSeams,
  onToggleProportional,
  onToggleProportionalConnected,
  onCycleProportionalFalloff,
  onSelectAll,
  onDeselectAll,
  onSelectAllObjects,
  onDeselectAllObjects,
  onSelectConnected,
  onExecuteMergeVertices,
  onTriggerKeyboardTransform,
  onSetSelectedObjectShading,
  uvQuickState = null,
  uvActionsRef,
  onCreateProjectModal,
  onOpenProjectModal,
  onSaveProject,
  onSaveAsProjectModal,
  onImportNativeProject,
  onExportNativeProject,
  onImportExternal,
  onExportExternal,
  onImportObj,
  onImportStl,
  onImportJpg,
  onImportPng,
  onExportSelected,
  onExportScene,
  onExportObj,
  onExportStl,
  onReturnToGallery,
  onOpenSettings,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const heldModifiersRef = useRef(new Set<TouchModifierKey>());
  const [activeMenu, setActiveMenu] = useState<
    'barhome' | 'tools' | 'shortcuts' | 'modifiers' | null
  >(null);
  const [suiteOpen, setSuiteOpen] = useState(false);

  const visibleModifierKeys = (
    ['shift', 'ctrl', 'alt'] as TouchModifierKey[]
  ).filter(
    (key) =>
      touchSettings.modifiers[key].enabled &&
      touchSettings.modifiers[key].showScreenButton,
  );
  const showModifierMenu =
    activeWorkspace !== 'code' &&
    touchSettings.modifierPanelEnabled &&
    visibleModifierKeys.length > 0;
  const isHoldMode = touchSettings.modifierPanelMode === 'hold';

  const releaseHeldModifier = useCallback(
    (key: TouchModifierKey) => {
      if (heldModifiersRef.current.delete(key)) {
        onSetModifier(key, false);
      }
    },
    [onSetModifier],
  );

  const releaseHeldModifiers = useCallback(() => {
    for (const key of heldModifiersRef.current) {
      onSetModifier(key, false);
    }
    heldModifiersRef.current.clear();
  }, [onSetModifier]);

  useEffect(() => {
    if (showModifierMenu && activeMenu === 'modifiers') return;
    releaseHeldModifiers();
    if (!showModifierMenu && activeMenu === 'modifiers') {
      setActiveMenu(null);
    }
  }, [activeMenu, releaseHeldModifiers, showModifierMenu]);

  useEffect(() => releaseHeldModifiers, [releaseHeldModifiers]);

  useEffect(() => {
    if (!activeMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMenu]);

  useEffect(() => {
    if (!floatingMenusEnabled && activeMenu !== 'modifiers') {
      setActiveMenu(null);
    }
  }, [activeMenu, floatingMenusEnabled]);

  const toolsScope: RadialLayoutScope =
    activeWorkspace === 'uv_editing'
      ? 'uv_editing'
      : activeWorkspace === 'materials'
        ? 'materials'
        : workMode;

  const toolsSlots =
    toolsScope === 'uv_editing'
      ? touchSettings.workspaceToolRadialLayouts.uv_editing
      : toolsScope === 'materials'
        ? touchSettings.workspaceToolRadialLayouts.materials
        : touchSettings.radialLayouts[workMode];

  const sharedProps = {
    containerRef,
    demoMode,
    activeWorkspace,
    workMode,
    editSelectionMode,
    edgeSelectionTool,
    activeTool,
    activeOperatorType,
    axisConstraint,
    projection,
    displayMode,
    xrayTransparency,
    showWireframeOverlay,
    xrayEditMode: displayMode === 'xray',
    showFaceOrientation,
    showGrid,
    showAxes,
    showLiner,
    barhomeVisible,
    multiSelectTouch,
    screenShiftActive,
    hasSelectedObject,
    canEditSelected,
    hasSelectedComponents,
    canUndo,
    canRedo,
    hasUnsavedChanges,
    saveStatus,
    selectedObjectShading,
    corner: touchSettings.floatingMenuCorner,
    size: touchSettings.floatingMenuSize,
    onUpdateRadialSlot,
    onResetRadialSlot,
    onResetRadialLayout,
    onAddPrimitive,
    onAddLight,
    onSelectTool,
    onGQuickTapMove,
    onChangeAxisConstraint,
    onDuplicateObject,
    onApplyObjectTransform,
    onCenterObjectOrigin,
    onSeparateSelectedGeometry,
    onDeleteObject,
    onSetCameraPreset,
    onFocusSelected,
    onToggleProjection,
    onToggleWorkMode,
    onChangeEditSelectionMode,
    onChangeEdgeSelectionTool,
    onSelectEdgeTopology,
    onToggleXray,
    onSelectDisplayMode,
    onChangeXrayTransparency,
    onToggleWireframeOverlay,
    onToggleFaceOrientation,
    onToggleGrid,
    onToggleAxes,
    onToggleLiner,
    onToggleBarhome,
    onToggleMultiSelectTouch,
    onToggleScreenShift,
    onUndo,
    onRedo,
    onStartOperator,
    onFillSelection,
    onConnectVertexPath,
    onRecalculateOutside,
    onFlipNormals,
    onQuickDissolve,
    onExecuteContextualDelete,
    onMarkSeams,
    onSelectSeams,
    onDeselectSeams,
    proportionalEnabled,
    proportionalConnectedOnly,
    onToggleProportional,
    onToggleProportionalConnected,
    onCycleProportionalFalloff,
    onSelectAll,
    onDeselectAll,
    onSelectAllObjects,
    onDeselectAllObjects,
    onSelectConnected,
    onExecuteMergeVertices,
    onSetSelectedObjectShading,
    uvQuickState,
    uvActionsRef,
    onCreateProjectModal,
    onOpenProjectModal,
    onSaveProject,
    onSaveAsProjectModal,
    onImportNativeProject,
    onExportNativeProject,
    onImportExternal,
    onExportExternal,
    onImportObj,
    onImportStl,
    onImportJpg,
    onImportPng,
    onExportSelected,
    onExportScene,
    onExportObj,
    onExportStl,
    onReturnToGallery,
    onOpenSettings,
  };

  return (
    <div
      ref={containerRef}
      data-testid="floating-radial-pair-overlay"
      className={`pointer-events-none absolute top-0 bottom-0 z-30 transition-[left,right] duration-200 ease-out ${boundsClassName}`}
    >
      {floatingMenusEnabled && (
        <>
          <FloatingRadialMenu
            {...sharedProps}
            menuKind="barhome"
            layoutScope="barhome"
            slots={touchSettings.barhomeRadialLayout}
            controlledIsOpen={activeMenu === 'barhome'}
            onOpenChange={(open) =>
              setActiveMenu((prev) =>
                open ? 'barhome' : prev === 'barhome' ? null : prev,
              )
            }
            stackIndex={1}
            triggerIcon={<PanelTop className="w-6 h-6" />}
            triggerTitle="Abrir menú radial BARHOME (arrastrar para reubicar)"
            triggerAriaLabel="Abrir menú radial BARHOME"
            triggerTestId="floating-radial-barhome-btn"
            wheelTestId="floating-radial-barhome-wheel"
            customizeTestId="floating-radial-barhome-customize"
            customPos={touchSettings.barhomeFloatingMenuCustomPos}
            onUpdateCustomPos={(pos) =>
              onUpdateTouchSettings({ barhomeFloatingMenuCustomPos: pos })
            }
          />

          <FloatingRadialMenu
            {...sharedProps}
            menuKind="tools"
            layoutScope={toolsScope}
            slots={toolsSlots}
            controlledIsOpen={activeMenu === 'tools'}
            onOpenChange={(open) =>
              setActiveMenu((prev) =>
                open ? 'tools' : prev === 'tools' ? null : prev,
              )
            }
            stackIndex={0}
            triggerIcon={<Aperture className="w-6 h-6" />}
            triggerTitle="Abrir menú radial de herramientas (arrastrar para reubicar)"
            triggerAriaLabel="Abrir menú radial de herramientas"
            triggerTestId="floating-radial-tools-btn"
            wheelTestId="floating-radial-tools-wheel"
            customizeTestId="floating-radial-tools-customize"
            customPos={touchSettings.floatingMenuCustomPos}
            onUpdateCustomPos={(pos) =>
              onUpdateTouchSettings({ floatingMenuCustomPos: pos })
            }
          />

          <ShortcutsRadialMenu
            containerRef={containerRef}
            activeWorkspace={activeWorkspace}
            workMode={workMode}
            hasSelectedObject={hasSelectedObject}
            hasSelectedComponents={hasSelectedComponents}
            corner={touchSettings.floatingMenuCorner}
            size={touchSettings.floatingMenuSize}
            controlledIsOpen={activeMenu === 'shortcuts'}
            onOpenChange={(open) =>
              setActiveMenu((prev) =>
                open ? 'shortcuts' : prev === 'shortcuts' ? null : prev,
              )
            }
            onTriggerShortcut={(key: PhysicalShortcutKey) => {
              switch (key) {
                case 'e':
                  onStartOperator('extrude');
                  break;
                case 's':
                  if (onTriggerKeyboardTransform) {
                    onTriggerKeyboardTransform('scale');
                  } else {
                    onSelectTool('scale');
                  }
                  break;
                case 'r':
                  if (onTriggerKeyboardTransform) {
                    onTriggerKeyboardTransform('rotate');
                  } else {
                    onSelectTool('rotate');
                  }
                  break;
                case 'g':
                  if (onTriggerKeyboardTransform) {
                    onTriggerKeyboardTransform('move');
                  } else {
                    onSelectTool('move');
                  }
                  break;
                case 'j':
                  onConnectVertexPath();
                  break;
                case 'i':
                  onStartOperator('inset');
                  break;
                case 'm':
                  onExecuteMergeVertices?.();
                  break;
                case 'l':
                  onSelectConnected?.();
                  break;
                case 'p':
                  onSeparateSelectedGeometry?.();
                  break;
                case 'a':
                  onSelectAll();
                  break;
                case 'h':
                  onHideSelected();
                  break;
                case 'd':
                  if (workMode === 'edit') {
                    onDuplicateObject();
                  } else {
                    onDuplicateObject();
                  }
                  break;
              }
            }}
            shortcutBindings={touchSettings.shortcutBindings}
            visibleModifierKeys={visibleModifierKeys}
            effectiveModifiers={effectiveModifiers}
            screenModifiers={screenModifiers}
            isHoldMode={isHoldMode}
            onSetModifier={onSetModifier}
            onToggleModifier={onToggleModifier}
            onReleaseAllModifiers={onReleaseAllModifiers}
            sculptBrush={sculptBrush}
            onSelectSculptBrush={onSelectSculptBrush}
          />

        </>
      )}
      {interfaceFullscreen && onToggleLiner && (
        <button
          type="button"
          data-testid="floating-fullscreen-liner-btn"
          onClick={onToggleLiner}
          aria-pressed={showLiner}
          aria-label={showLiner ? 'Cerrar Liner' : 'Abrir Liner'}
          title={showLiner ? 'Cerrar Liner' : 'Abrir Liner'}
          className="absolute top-3 right-[82px] z-30 pointer-events-auto flex h-9 w-9 touch-manipulation items-center justify-center rounded-lg border border-[#3b4655] bg-[#171b22]/95 text-cyan-300 shadow-lg backdrop-blur-sm transition-colors hover:border-cyan-400 hover:text-white"
        >
          <PanelRight className="h-4 w-4" />
        </button>
      )}
      {interfaceFullscreen && onOpenApp && (
        <>
          {suiteOpen && (
            <button
              type="button"
              aria-label="Cerrar menú de aplicaciones"
              onClick={() => setSuiteOpen(false)}
              className="fixed inset-0 z-35 cursor-default pointer-events-auto bg-transparent"
            />
          )}
          <button
            type="button"
            data-testid="floating-suite-radial-btn"
            onClick={() => setSuiteOpen((open) => !open)}
            aria-expanded={suiteOpen}
            aria-label="Abrir aplicaciones LOOPA"
            title="Aplicaciones LOOPA"
            className="absolute bottom-4 right-4 z-40 pointer-events-auto flex h-12 w-12 touch-manipulation items-center justify-center rounded-full border-2 border-cyan-400/55 bg-[#181a1f] text-cyan-300 shadow-xl transition-colors hover:border-cyan-300 hover:bg-[#22252d] hover:text-white"
          >
            <Aperture className="h-5 w-5" />
          </button>
          {suiteOpen && (
            <div
              data-testid="floating-suite-radial"
              onPointerDown={(event) => event.stopPropagation()}
              className="absolute bottom-[72px] right-4 z-40 pointer-events-none h-[280px] w-[280px]"
            >
              <button
                type="button"
                onClick={() => setSuiteOpen(false)}
                aria-label="Cerrar aplicaciones LOOPA"
                className="pointer-events-auto absolute left-1/2 top-1/2 z-10 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-cyan-400/60 bg-[#181a1f] text-cyan-300 shadow-xl"
              >
                <Aperture className="h-5 w-5" />
              </button>
              {LOOPA_APP_ORDER.map((appId, index) => (
                <button
                  key={appId}
                  type="button"
                  data-testid={`floating-suite-app-${appId}`}
                  style={{
                    left: 140 + Math.cos(-Math.PI / 2 + (index / LOOPA_APP_ORDER.length) * Math.PI * 2) * 96,
                    top: 140 + Math.sin(-Math.PI / 2 + (index / LOOPA_APP_ORDER.length) * Math.PI * 2) * 96,
                  }}
                  onClick={() => {
                    setSuiteOpen(false);
                    onOpenApp(appId);
                  }}
                  aria-current={activeAppId === appId ? 'page' : undefined}
                  className={`pointer-events-auto absolute z-20 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-full border shadow-xl ${
                    activeAppId === appId
                      ? 'border-cyan-400/70 bg-cyan-950/70'
                      : 'border-[#343a47] bg-[#20232b] hover:border-cyan-400/50'
                  }`}
                  title={LOOPA_APPS[appId].name}
                >
                  <LoopaAppIcon appId={appId} className="h-5 w-5" />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
