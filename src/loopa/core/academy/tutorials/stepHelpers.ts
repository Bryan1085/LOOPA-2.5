import type { PrimitiveType } from '../../mesh/primitives';
import type { ModifierType } from '../../modifiers/types';
import type {
  TutorialControlTarget,
  TutorialTargetPrerequisite,
  TutorialValidationContext,
} from '../types';

function isElementVisibleInDom(selector: string): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.querySelector(selector);
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 2 && rect.height > 2;
}

export const PREREQ_BARHOME: TutorialTargetPrerequisite = {
  selector: '[data-testid="barhome-toggle-btn"]',
  hint: 'Primero despliega la barra superior BARHOME.',
  skipWhen: () => isElementVisibleInDom('[data-testid="barhome-liner-toggle-btn"]'),
};

export const PREREQ_SIDEBAR_EXPANDED: TutorialTargetPrerequisite = {
  selector: '[data-testid="left-toolbar-toggle"]',
  hint: 'Primero pulsa el botón de herramientas para abrir la barra izquierda.',
  skipWhen: () => isElementVisibleInDom('[data-testid="left-tool-sidebar"]'),
};

export const PREREQ_MODELER_WORKSPACE: TutorialTargetPrerequisite = {
  selector: '[data-testid="topbar-suite-btn"]',
  hint: 'Abre el menú Suite para volver a LOOPA Modeler.',
  skipWhen: (ctx) => ctx.activeView === 'layout',
};

export const PREREQ_MATERIALS_WORKSPACE: TutorialTargetPrerequisite = {
  selector: '[data-testid="suite-app-materials"]',
  hint: 'Elige LOOPA Materials en el menú Suite.',
  skipWhen: (ctx) => ctx.activeView === 'materials',
};

export const PREREQ_OBJECT_MODE: TutorialTargetPrerequisite = {
  selector: '[data-testid="work-mode-switcher"]',
  hint: 'Cambia primero a Modo Objeto.',
  skipWhen: (ctx) => ctx.workMode === 'object',
};

export const PREREQ_EDIT_MODE: TutorialTargetPrerequisite = {
  selector: '[data-testid="work-mode-switcher"]',
  hint: 'Cambia primero a Modo Edición.',
  skipWhen: (ctx) => ctx.workMode === 'edit',
};

export const PREREQ_LINER_OPEN: TutorialTargetPrerequisite = {
  selector: '[data-testid="barhome-liner-toggle-btn"]',
  hint: 'Abre primero el panel lateral LINER en la esquina superior derecha.',
  skipWhen: (ctx) => ctx.linerOpen,
};

export const PREREQ_LINER_MODIFIERS_TAB: TutorialTargetPrerequisite = {
  selector: '[data-testid="liner-tab-modifiers"]',
  hint: 'Toca la pestaña "Modif." dentro del panel LINER.',
  skipWhen: (ctx) => ctx.linerOpen && ctx.linerTab === 'modifiers',
};

export const PREREQ_LINER_HIERARCHY_TAB: TutorialTargetPrerequisite = {
  selector: '[data-testid="liner-tab-hierarchy"]',
  hint: 'Toca la pestaña "Jerarquía" dentro del panel LINER.',
  skipWhen: (ctx) => ctx.linerOpen && ctx.linerTab === 'hierarchy',
};

export function targetOpenAddPrimitive(): TutorialControlTarget {
  return {
    selector: '[data-tutorial-target="add-primitive-btn"]',
    label: 'Agregar objeto',
    placement: 'right',
    prerequisites: [
      PREREQ_SIDEBAR_EXPANDED,
      PREREQ_OBJECT_MODE,
      {
        selector: '[data-testid="module-toggle-additional"]',
        hint: 'Despliega el módulo "Herramientas adic.".',
        skipWhen: () => isElementVisibleInDom('[data-tutorial-target="add-primitive-btn"]'),
      },
    ],
  };
}

export function targetChoosePrimitive(
  primitive: PrimitiveType | 'point_light',
  label: string,
): TutorialControlTarget {
  const selector =
    primitive === 'point_light'
      ? '[data-tutorial-target="primitive-point-light"]'
      : `[data-tutorial-target="primitive-${primitive}"]`;

  return {
    selector,
    label,
    placement: 'right',
    prerequisites: [
      PREREQ_SIDEBAR_EXPANDED,
      PREREQ_OBJECT_MODE,
      {
        selector: '[data-testid="module-toggle-additional"]',
        hint: 'Despliega "Herramientas adic.".',
        skipWhen: () => isElementVisibleInDom('[data-tutorial-target="add-primitive-btn"]'),
      },
      {
        selector: '[data-tutorial-target="add-primitive-btn"]',
        hint: 'Pulsa "+ Agregar objeto" para abrir el catálogo de formas.',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetAddModifierOption(
  type: ModifierType,
  label: string,
): TutorialControlTarget {
  const selector = `[data-tutorial-target="modifier-option-${type}"]`;
  return {
    selector,
    label,
    placement: 'left',
    prerequisites: [
      PREREQ_BARHOME,
      PREREQ_LINER_OPEN,
      PREREQ_LINER_MODIFIERS_TAB,
      {
        selector: '[data-tutorial-target="add-modifier-btn"]',
        hint: 'Pulsa "+ Agregar modificador" para desplegar la lista.',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetSubdivLevel(level: 0 | 1 | 2 | 3): TutorialControlTarget {
  return {
    selector: `[data-tutorial-target="subdiv-level-${level}"]`,
    label: `Nivel ${level} de Subdivisión`,
    placement: 'left',
    prerequisites: [PREREQ_BARHOME, PREREQ_LINER_OPEN, PREREQ_LINER_MODIFIERS_TAB],
  };
}

export function targetShadeSmoothInLiner(): TutorialControlTarget {
  const selector = '[data-tutorial-target="context-shade-smooth-btn"]';
  return {
    selector,
    label: 'Shade Smooth',
    placement: 'left',
    prerequisites: [
      PREREQ_BARHOME,
      PREREQ_LINER_OPEN,
      PREREQ_LINER_HIERARCHY_TAB,
      {
        selector: '[data-tutorial-target="liner-object-menu-btn"]',
        hint: 'Toca el botón de tres puntos (⋮) junto al objeto seleccionado.',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetEnterEditMode(): TutorialControlTarget {
  return {
    selector: '[data-testid="work-mode-option-edit"]',
    label: 'Modo Edición',
    placement: 'right',
    prerequisites: [
      {
        selector: '[data-testid="work-mode-switcher"]',
        hint: 'Toca el selector "Modo Objeto" arriba a la izquierda.',
        skipWhen: () => isElementVisibleInDom('[data-testid="work-mode-option-edit"]'),
      },
    ],
  };
}

export function targetEnterObjectMode(): TutorialControlTarget {
  return {
    selector: '[data-testid="work-mode-option-object"]',
    label: 'Modo Objeto',
    placement: 'right',
    prerequisites: [
      {
        selector: '[data-testid="work-mode-switcher"]',
        hint: 'Toca el selector "Modo Edición" arriba a la izquierda.',
        skipWhen: () => isElementVisibleInDom('[data-testid="work-mode-option-object"]'),
      },
    ],
  };
}

export function targetComponentMode(
  mode: 'vertex' | 'edge' | 'face',
  label: string,
): TutorialControlTarget {
  return {
    selector: `[data-testid="component-mode-${mode}"]`,
    label,
    placement: 'right',
    prerequisites: [PREREQ_EDIT_MODE],
  };
}

export function targetSidebarOperator(
  op: 'extrude' | 'inset' | 'subdivide' | 'bevel' | 'loop_cut',
  label: string,
): TutorialControlTarget {
  const selector = `[data-testid="sidebar-op-${op}"]`;
  return {
    selector,
    label,
    placement: 'right',
    prerequisites: [
      PREREQ_SIDEBAR_EXPANDED,
      PREREQ_EDIT_MODE,
      {
        selector: '[data-testid="module-toggle-modeling"]',
        hint: 'Despliega el módulo "Modelado".',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetOperatorConfirm(): TutorialControlTarget {
  return {
    selector: '[data-tutorial-target="operator-confirm-btn"]',
    label: 'Confirmar operación',
    placement: 'top',
  };
}

export function targetSidebarTool(
  tool: 'move' | 'rotate' | 'scale',
  label: string,
): TutorialControlTarget {
  const selector = `[data-testid="sidebar-tool-${tool}"]`;
  return {
    selector,
    label,
    placement: 'right',
    prerequisites: [
      PREREQ_SIDEBAR_EXPANDED,
      {
        selector: '[data-testid="module-toggle-transform"]',
        hint: 'Despliega el módulo "Transformación".',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetDuplicateObject(): TutorialControlTarget {
  const selector = '[data-testid="sidebar-duplicate-object"]';
  return {
    selector,
    label: 'Duplicar',
    placement: 'right',
    prerequisites: [
      PREREQ_SIDEBAR_EXPANDED,
      {
        selector: '[data-testid="module-toggle-additional"]',
        hint: 'Despliega "Herramientas adic.".',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetOpenMaterialsApp(): TutorialControlTarget {
  const selector = '[data-testid="suite-app-materials"]';
  return {
    selector,
    label: 'LOOPA Materials',
    placement: 'bottom',
    prerequisites: [
      PREREQ_BARHOME,
      {
        selector: '[data-testid="topbar-suite-btn"]',
        hint: 'Pulsa "Suite" en la barra superior.',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

function targetOpenApp(
  appId: 'sculpt' | 'uvs' | 'nodes',
  label: string,
): TutorialControlTarget {
  const selector = `[data-testid="suite-app-${appId}"]`;
  return {
    selector,
    label,
    placement: 'bottom',
    prerequisites: [
      PREREQ_BARHOME,
      {
        selector: '[data-testid="topbar-suite-btn"]',
        hint: 'Pulsa "Suite" en la barra superior.',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetOpenSculptApp(): TutorialControlTarget {
  return targetOpenApp('sculpt', 'LOOPA Sculpt');
}

export function targetOpenUVsApp(): TutorialControlTarget {
  return targetOpenApp('uvs', 'LOOPA UVs');
}

export function targetOpenNodesApp(): TutorialControlTarget {
  return targetOpenApp('nodes', 'LOOPA Nodes');
}

export function targetReturnModelerApp(): TutorialControlTarget {
  const selector = '[data-testid="suite-app-modeler"]';
  return {
    selector,
    label: 'LOOPA Modeler',
    placement: 'bottom',
    prerequisites: [
      PREREQ_BARHOME,
      {
        selector: '[data-testid="topbar-suite-btn"]',
        hint: 'Pulsa "Suite" en la barra superior.',
        skipWhen: () => isElementVisibleInDom(selector),
      },
    ],
  };
}

export function targetMaterialPreviewDisplay(): TutorialControlTarget {
  return {
    selector: '[data-tutorial-target="display-mode-material"]',
    label: 'Vista Material Preview',
    placement: 'top',
  };
}

export function hasAddedPrimitiveSinceStart(
  ctx: TutorialValidationContext,
  primitive: PrimitiveType,
): boolean {
  return ctx.stepEvents.some(
    (ev) => ev.type === 'primitive_added' && ev.primitiveType === primitive,
  );
}

export function hasConfirmedOperatorSinceStart(
  ctx: TutorialValidationContext,
  operatorType: string,
): boolean {
  return ctx.stepEvents.some(
    (ev) => ev.type === 'edit_operator_confirmed' && ev.operatorType === operatorType,
  );
}

export function hasModifierOfType(
  ctx: TutorialValidationContext,
  modifierType: ModifierType,
): boolean {
  return Boolean(
    ctx.selectedObject?.modifiers?.some((m) => m.type === modifierType),
  );
}

export function hasTransformChangedSinceBaseline(
  ctx: TutorialValidationContext,
): boolean {
  if (!ctx.selectedObject) return false;
  const sig = JSON.stringify(ctx.selectedObject.transform);
  return (
    sig !== ctx.baseline.selectedTransformSignature ||
    ctx.stepEvents.some((e) => e.type === 'object_transformed')
  );
}
