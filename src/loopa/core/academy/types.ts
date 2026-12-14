import type { PrimitiveType } from '../mesh/primitives';
import type { ModifierType } from '../modifiers/types';
import type {
  LightType,
  MaterialAsset,
  ObjectShadingMode,
  SceneObjectData,
  TransformTool,
  ViewportDisplayMode,
  WorkMode,
} from '../project/types';
import type { EditSelectionMode } from '../mesh/operations';
import type { EditOperatorType } from '../../state/useModelerStore';

export type TutorialDifficulty = 'principiante' | 'basico';

export type TutorialIllustrationId =
  | 'donut'
  | 'coffee_mug'
  | 'bottle'
  | 'simple_table'
  | 'flower_pot'
  | 'flower'
  | 'chair'
  | 'lamp'
  | 'vase'
  | 'small_bench'
  | 'nodes_particles'
  | 'materials_pbr'
  | 'uvs_unwrap'
  | 'sculpt_shapes';

export type StepDiagramId =
  | 'primitive_add'
  | 'modifier_subdiv'
  | 'shade_smooth'
  | 'edit_mode_faces'
  | 'extrude_inset'
  | 'loop_cut'
  | 'duplicate_arrange'
  | 'mirror_symmetry'
  | 'material_color';

export type AcademyActionEvent =
  | { type: 'primitive_menu_toggled'; open: boolean }
  | { type: 'primitive_added'; primitiveType: PrimitiveType; objectId?: string; workMode: WorkMode }
  | { type: 'light_added'; lightType: LightType; objectId: string }
  | { type: 'object_selected'; objectId: string | null }
  | { type: 'object_duplicated'; objectId: string; sourceId: string }
  | { type: 'work_mode_changed'; workMode: WorkMode }
  | { type: 'edit_selection_mode_changed'; mode: EditSelectionMode }
  | { type: 'component_selected'; mode: EditSelectionMode; count: number }
  | { type: 'tool_selected'; tool: TransformTool }
  | { type: 'object_transformed'; objectId: string; source: 'panel' | 'gizmo' | 'modal' }
  | { type: 'mesh_edited'; objectId: string; source: 'gizmo' | 'modal' }
  | { type: 'edit_operator_started'; operatorType: EditOperatorType }
  | { type: 'edit_operator_confirmed'; operatorType: EditOperatorType; objectId: string }
  | { type: 'modifier_added'; objectId: string; modifierType: ModifierType }
  | { type: 'modifier_updated'; objectId: string; modifierType: ModifierType; params?: Record<string, unknown> }
  | { type: 'modifier_applied'; objectId: string; modifierType?: ModifierType }
  | { type: 'object_shading_changed'; objectId: string; shading: ObjectShadingMode }
  | { type: 'display_mode_changed'; displayMode: ViewportDisplayMode }
  | { type: 'liner_toggled'; open: boolean }
  | { type: 'liner_tab_changed'; tab: 'hierarchy' | 'modifiers' }
  | { type: 'workspace_changed'; workspace: string; appId: string | null }
  | { type: 'material_created'; materialId: string }
  | { type: 'material_updated'; materialId: string; patchKeys: string[] }
  | { type: 'material_assigned'; materialId: string; scope: 'object' | 'faces' }
  | { type: 'proportional_toggled'; enabled: boolean }
  | { type: 'camera_focused' };

export interface TutorialTargetPrerequisite {
  /** Selector to click/open when the primary control isn't currently mounted or visible */
  selector: string;
  /** Short friendly hint shown if the prerequisite control is what's currently visible */
  hint: string;
  /** Optional condition check against live state; if true, prerequisite is skipped */
  skipWhen?: (ctx: TutorialValidationContext) => boolean;
}

export interface TutorialControlTarget {
  /** Primary CSS selector (prefers data-tutorial-target or data-testid) */
  selector: string;
  /** Friendly human label of the highlighted UI control */
  label: string;
  /** Ordered prerequisites (outermost first: e.g. toolbar -> module -> panel -> tab -> menu) */
  prerequisites?: TutorialTargetPrerequisite[];
  /** Preferred callout placement relative to highlighted element */
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'auto';
}

export interface TutorialStepBaseline {
  objectCount: number;
  selectedObjectId: string | null;
  selectedModifierCount: number;
  selectedMeshVertexCount: number;
  selectedMeshFaceCount: number;
  materialCount: number;
  activeMaterialColor: string | null;
  selectedTransformSignature: string | null;
}

export interface TutorialValidationContext {
  sceneObjects: SceneObjectData[];
  selectedObject: SceneObjectData | null;
  selectedObjectIds: Set<string>;
  workMode: WorkMode;
  editSelectionMode: EditSelectionMode;
  selectedComponentIds: Set<string>;
  activeTool: TransformTool;
  activeOperatorType: EditOperatorType | null;
  displayMode: ViewportDisplayMode;
  materials: MaterialAsset[];
  activeAppId: string | null;
  activeView: string;
  linerOpen: boolean;
  linerTab: 'hierarchy' | 'modifiers';
  proportionalEnabled: boolean;
  lastEvent: AcademyActionEvent | null;
  stepEvents: AcademyActionEvent[];
  baseline: TutorialStepBaseline;
}

export interface TutorialMistakeFeedback {
  message: string;
}

export interface TutorialStep {
  id: string;
  title: string;
  explanation: string;
  tip?: string;
  /** Optional visual reference diagram id for beginners */
  diagramId?: StepDiagramId;
  /** Visual spotlight target in real LOOPA UI */
  target?: TutorialControlTarget;
  /** Allow manual confirmation via Siguiente even before/without strict action check */
  allowManualAdvance?: boolean;
  /** Suggested tool topic key for offline advisor Q&A */
  helpTopic: string;
  /** Live verification against real scene state & actions */
  isCompleted: (ctx: TutorialValidationContext) => boolean;
  /** Optional gentle hint when user performs a different/wrong action */
  detectMistake?: (
    event: AcademyActionEvent,
    ctx: TutorialValidationContext,
  ) => TutorialMistakeFeedback | null;
}

export interface TutorialDefinition {
  id: string;
  order: number;
  title: string;
  difficulty: TutorialDifficulty;
  estimatedMinutes: number;
  description: string;
  objectSummary: string;
  skillsLearned: string[];
  illustrationId: TutorialIllustrationId;
  steps: TutorialStep[];
}

export type AcademyLevelId =
  | 'explorador'
  | 'principiante'
  | 'constructor'
  | 'modelador';

export interface AcademyUserLevel {
  id: AcademyLevelId;
  label: string;
  description: string;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
}

export interface AcademyProgressState {
  completedTutorialIds: string[];
  /** Last step reached per tutorial (allows "Continuar") */
  tutorialStepBookmarks: Record<string, number>;
  activeSession: {
    tutorialId: string;
    stepIndex: number;
    paused: boolean;
    startedAt: number;
  } | null;
}
