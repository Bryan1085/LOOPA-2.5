import { PRIMITIVE_LABELS } from '../../mesh/primitives';
import type { TutorialDefinition } from '../types';
import {
  hasAddedPrimitiveSinceStart,
  hasModifierOfType,
  PREREQ_BARHOME,
  PREREQ_LINER_MODIFIERS_TAB,
  PREREQ_LINER_OPEN,
  targetAddModifierOption,
  targetChoosePrimitive,
  targetMaterialPreviewDisplay,
  targetOpenAddPrimitive,
  targetOpenMaterialsApp,
  targetShadeSmoothInLiner,
  targetSubdivLevel,
} from './stepHelpers';

export const DONUT_TUTORIAL: TutorialDefinition = {
  id: 'donut',
  order: 1,
  title: 'Crear una dona',
  difficulty: 'principiante',
  estimatedMinutes: 7,
  description:
    'Aprende desde cero a crear una figura base en anillo, suavizarla de forma no destructiva y darle color de glaseado.',
  objectSummary: 'Toroide suavizado con acabado brillante tipo glaseado',
  skillsLearned: [
    'Agregar primitivas 3D',
    'Modificador Subdivision Surface',
    'Sombreado Shade Smooth',
    'Materiales y Material Preview',
  ],
  illustrationId: 'donut',
  steps: [
    {
      id: 'donut-open-primitives',
      title: 'Abre el menú de objetos',
      explanation:
        'Todo proyecto 3D comienza eligiendo una forma base. Pulsa "Agregar objeto" en la barra izquierda para ver las primitivas.',
      tip: 'Si la barra lateral está oculta, toca primero el icono de llave inglesa arriba a la izquierda.',
      diagramId: 'primitive_add',
      helpTopic: 'primitive',
      target: targetOpenAddPrimitive(),
      isCompleted: (ctx) =>
        ctx.stepEvents.some(
          (e) =>
            (e.type === 'primitive_menu_toggled' && e.open) ||
            e.type === 'primitive_added',
        ),
    },
    {
      id: 'donut-add-torus',
      title: 'Añade un Toroide',
      explanation:
        'El Toroide es un anillo 3D perfecto como base para nuestra dona. Tócalo en la lista para colocarlo en la escena.',
      tip: 'Cada objeto nuevo aparece en el centro de la cuadrícula y queda seleccionado automáticamente.',
      diagramId: 'primitive_add',
      helpTopic: 'primitive',
      target: targetChoosePrimitive('torus', 'Toroide'),
      isCompleted: (ctx) =>
        hasAddedPrimitiveSinceStart(ctx, 'torus') ||
        ctx.selectedObject?.primitiveType === 'torus',
      detectMistake: (ev) => {
        if (ev.type === 'primitive_added' && ev.primitiveType !== 'torus') {
          return {
            message: `Agregaste un "${PRIMITIVE_LABELS[ev.primitiveType]}". Para la dona necesitamos un "Toroide" (anillo 3D).`,
          };
        }
        return null;
      },
    },
    {
      id: 'donut-open-liner-modifiers',
      title: 'Abre la pestaña Modificadores',
      explanation:
        'Por ahora la dona se ve un poco poligonal. Abre la pestaña "Modif." dentro del panel derecho LINER para suavizarla sin dañar la malla.',
      tip: 'Los modificadores se pueden ajustar o apagar en cualquier momento sin perder la forma original.',
      diagramId: 'modifier_subdiv',
      helpTopic: 'subdivision',
      target: {
        selector: '[data-testid="liner-tab-modifiers"]',
        label: 'Pestaña Modif. en LINER',
        placement: 'left',
        prerequisites: [PREREQ_BARHOME, PREREQ_LINER_OPEN],
      },
      isCompleted: (ctx) => ctx.linerOpen && ctx.linerTab === 'modifiers',
    },
    {
      id: 'donut-add-subdivision',
      title: 'Agrega Subdivision Surface',
      explanation:
        'Pulsa "+ Agregar modificador" y elige "Subdivision Surface" para redondear la silueta de la dona.',
      tip: 'Subdivision divide cada cara en caras más suaves manteniendo la ligereza del modelo.',
      diagramId: 'modifier_subdiv',
      helpTopic: 'subdivision',
      target: targetAddModifierOption('subdivision', 'Subdivision Surface'),
      isCompleted: (ctx) =>
        ctx.stepEvents.some(
          (e) => e.type === 'modifier_added' && e.modifierType === 'subdivision',
        ) || hasModifierOfType(ctx, 'subdivision'),
      detectMistake: (ev) => {
        if (ev.type === 'modifier_added' && ev.modifierType !== 'subdivision') {
          return {
            message:
              'Ese es otro modificador. En este paso elige "Subdivision Surface" para suavizar la forma curva.',
          };
        }
        return null;
      },
    },
    {
      id: 'donut-set-subdiv-2',
      title: 'Sube la subdivisión a Nivel 2',
      explanation:
        'En la tarjeta de Subdivision que acaba de aparecer, toca el botón "2" para que el contorno de la dona quede bien redondo.',
      tip: 'Nivel 2 ofrece el mejor equilibrio entre suavidad y rendimiento.',
      helpTopic: 'subdivision',
      target: targetSubdivLevel(2),
      isCompleted: (ctx) =>
        Boolean(
          ctx.selectedObject?.modifiers?.some(
            (m) =>
              m.type === 'subdivision' &&
              Number((m.params as { levels?: number }).levels) >= 2,
          ),
        ),
    },
    {
      id: 'donut-shade-smooth',
      title: 'Activa Shade Smooth',
      explanation:
        'Ahora quitemos las facetas planas: abre la pestaña Jerarquía de LINER, pulsa los tres puntos (⋮) de tu Toroide y elige "Shade Smooth".',
      tip: 'Shade Smooth hace que la luz fluya de forma continua sobre la superficie.',
      diagramId: 'shade_smooth',
      helpTopic: 'shade_smooth',
      target: targetShadeSmoothInLiner(),
      isCompleted: (ctx) =>
        ctx.selectedObject?.shading === 'smooth' ||
        ctx.stepEvents.some(
          (e) => e.type === 'object_shading_changed' && e.shading === 'smooth',
        ),
    },
    {
      id: 'donut-material-preview',
      title: 'Activa la vista de Material',
      explanation:
        'En la barra inferior del visor 3D, toca el cuarto icono (Material Preview) para poder ver el color y brillo reales.',
      tip: 'En modo Sólido todos los objetos se ven grises; Material Preview muestra los materiales PBR.',
      diagramId: 'material_color',
      helpTopic: 'material',
      target: targetMaterialPreviewDisplay(),
      isCompleted: (ctx) => ctx.displayMode === 'material',
    },
    {
      id: 'donut-open-materials',
      title: 'Abre LOOPA Materials',
      explanation:
        'Ve al menú "Suite" arriba y abre "LOOPA Materials" para darle color de glaseado rosa o chocolate a tu dona.',
      tip: 'Puedes volver a LOOPA Modeler cuando quieras desde el mismo menú Suite.',
      helpTopic: 'material',
      target: targetOpenMaterialsApp(),
      isCompleted: (ctx) => ctx.activeView === 'materials',
    },
    {
      id: 'donut-color-material',
      title: 'Dale color y brillo a tu dona',
      explanation:
        'Toca el selector "Color base" en el panel de materiales para elegir un tono cálido o de glaseado rosa, y ajusta la Rugosidad si quieres más brillo.',
      tip: 'Una rugosidad baja (0.20 – 0.35) da un aspecto brillante de glaseado dulce.',
      diagramId: 'material_color',
      helpTopic: 'material',
      allowManualAdvance: true,
      target: {
        selector: '[data-testid="active-material-color-input"]',
        label: 'Color base del material',
        placement: 'right',
        prerequisites: [
          {
            selector: '[data-testid="left-toolbar-toggle"]',
            hint: 'Muestra el panel de materiales pulsando la llave inglesa.',
            skipWhen: () => {
              const el = document.querySelector('[data-testid="active-material-color-input"]');
              return Boolean(el && el.getBoundingClientRect().width > 2);
            },
          },
        ],
      },
      isCompleted: (ctx) =>
        ctx.stepEvents.some(
          (e) =>
            e.type === 'material_updated' ||
            e.type === 'material_created' ||
            e.type === 'material_assigned',
        ),
    },
  ],
};
