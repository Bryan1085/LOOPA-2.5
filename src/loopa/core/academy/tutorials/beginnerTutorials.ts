import { PRIMITIVE_LABELS } from '../../mesh/primitives';
import type { TutorialDefinition } from '../types';
import {
  hasAddedPrimitiveSinceStart,
  hasConfirmedOperatorSinceStart,
  hasModifierOfType,
  hasTransformChangedSinceBaseline,
  PREREQ_BARHOME,
  PREREQ_LINER_HIERARCHY_TAB,
  PREREQ_LINER_MODIFIERS_TAB,
  PREREQ_LINER_OPEN,
  targetAddModifierOption,
  targetChoosePrimitive,
  targetComponentMode,
  targetDuplicateObject,
  targetEnterEditMode,
  targetEnterObjectMode,
  targetMaterialPreviewDisplay,
  targetOpenMaterialsApp,
  targetOperatorConfirm,
  targetShadeSmoothInLiner,
  targetSidebarOperator,
  targetSidebarTool,
  targetSubdivLevel,
} from './stepHelpers';

export const BEGINNER_TUTORIALS: TutorialDefinition[] = [
  {
    id: 'coffee_mug',
    order: 2,
    title: 'Crear una taza de café',
    difficulty: 'principiante',
    estimatedMinutes: 10,
    description:
      'Construye una taza hueca usando Insertar Caras y Extruir, añádele un asa con Toroide y aplica acabado cerámico.',
    objectSummary: 'Cilindro ahuecado + asa en anillo suavizados con Subdivision',
    skillsLearned: [
      'Modo Edición y selección de caras',
      'Insertar Caras (Inset) y Extruir negativo',
      'Combinar dos primitivas para formar objetos',
    ],
    illustrationId: 'coffee_mug',
    steps: [
      {
        id: 'mug-add-cylinder',
        title: 'Crea el cuerpo con un Cilindro',
        explanation:
          'Abre "+ Agregar objeto" en la barra izquierda y elige "Cilindro" para formar el vaso principal de la taza.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cylinder', 'Cilindro'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cylinder') ||
          ctx.selectedObject?.primitiveType === 'cylinder',
        detectMistake: (ev) =>
          ev.type === 'primitive_added' && ev.primitiveType !== 'cylinder'
            ? {
                message: `Agregaste "${PRIMITIVE_LABELS[ev.primitiveType]}". Para el cuerpo de la taza elige "Cilindro".`,
              }
            : null,
      },
      {
        id: 'mug-enter-edit',
        title: 'Entra en Modo Edición',
        explanation:
          'Para ahuecar la parte superior debemos editar las caras del cilindro. Cambia arriba a "Modo Edición".',
        diagramId: 'edit_mode_faces',
        helpTopic: 'work_mode',
        target: targetEnterEditMode(),
        isCompleted: (ctx) => ctx.workMode === 'edit',
      },
      {
        id: 'mug-face-mode',
        title: 'Activa selección de Caras',
        explanation:
          'En la barra superior izquierda de componentes, pulsa el icono de "Caras" para seleccionar la tapa superior en el visor 3D.',
        diagramId: 'edit_mode_faces',
        helpTopic: 'component_mode',
        target: targetComponentMode('face', 'Caras'),
        isCompleted: (ctx) =>
          ctx.workMode === 'edit' && ctx.editSelectionMode === 'face',
      },
      {
        id: 'mug-select-top-face',
        title: 'Toca la tapa superior en el visor 3D',
        explanation:
          'Gira un poco la cámara si hace falta y toca la cara circular superior del cilindro para seleccionarla.',
        tip: 'Puedes arrastrar con un dedo/ratón en el fondo del visor para orbitar y ver bien la parte de arriba.',
        diagramId: 'edit_mode_faces',
        helpTopic: 'component_mode',
        allowManualAdvance: true,
        isCompleted: (ctx) =>
          ctx.workMode === 'edit' &&
          ctx.editSelectionMode === 'face' &&
          ctx.selectedComponentIds.size > 0,
      },
      {
        id: 'mug-inset-rim',
        title: 'Crea el borde con Insertar Caras',
        explanation:
          'Pulsa "Insertar" (Inset) en Modelado, ajusta el grosor del borde (~0.14) y toca Confirmar en la barra inferior.',
        diagramId: 'extrude_inset',
        helpTopic: 'inset',
        target: targetSidebarOperator('inset', 'Insertar Caras'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'inset'),
      },
      {
        id: 'mug-extrude-inside',
        title: 'Hunde el interior con Extruir',
        explanation:
          'Con la cara interior seleccionada, pulsa "Extruir", desliza la Distancia hacia un valor negativo (por ejemplo -1.30) y pulsa Confirmar.',
        tip: 'Un valor negativo empuja la tapa hacia abajo creando el hueco donde irá el café.',
        diagramId: 'extrude_inset',
        helpTopic: 'extrude',
        target: targetSidebarOperator('extrude', 'Extruir'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'extrude'),
      },
      {
        id: 'mug-add-bevel',
        title: 'Suaviza los bordes con Bevel',
        explanation:
          'Vuelve a Modo Objeto si lo prefieres o abre LINER -> Modif., añade un modificador "Bevel" para redondear el labio de la taza.',
        helpTopic: 'bevel',
        target: targetAddModifierOption('bevel', 'Bevel (Biselar)'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'bevel'),
      },
      {
        id: 'mug-object-mode-handle',
        title: 'Vuelve a Modo Objeto para crear el asa',
        explanation:
          'Cambia arriba a "Modo Objeto" para poder agregar una segunda pieza separada que será el asa.',
        helpTopic: 'work_mode',
        target: targetEnterObjectMode(),
        isCompleted: (ctx) => ctx.workMode === 'object',
      },
      {
        id: 'mug-add-torus-handle',
        title: 'Agrega un Toroide para el asa',
        explanation:
          'Abre "+ Agregar objeto" y añade un "Toroide". Luego usa Rotar (90° en X), Escalar y Mover en el panel o gizmo para encajarlo a un lado de la taza.',
        diagramId: 'duplicate_arrange',
        helpTopic: 'primitive',
        allowManualAdvance: true,
        target: targetChoosePrimitive('torus', 'Toroide (asa)'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'torus') &&
          ctx.sceneObjects.some((o) => o.primitiveType === 'torus'),
      },
      {
        id: 'mug-shade-and-color',
        title: 'Suavizado y color cerámico',
        explanation:
          'Activa "Shade Smooth" en LINER sobre el cilindro y cambia la vista a "Material Preview" para ver tu taza lista.',
        diagramId: 'shade_smooth',
        helpTopic: 'shade_smooth',
        allowManualAdvance: true,
        target: targetMaterialPreviewDisplay(),
        isCompleted: (ctx) => ctx.displayMode === 'material',
      },
    ],
  },

  {
    id: 'bottle',
    order: 3,
    title: 'Crear una botella',
    difficulty: 'principiante',
    estimatedMinutes: 9,
    description:
      'Modela una botella clásica partiendo de un cilindro, usando Loop Cut para definir los hombros y escalando el cuello.',
    objectSummary: 'Silueta con hombros curvos, cuello estrecho y tapón',
    skillsLearned: [
      'Cortes de bucle (Loop Cut)',
      'Escalar anillos y caras en Modo Edición',
      'Subdivision Surface + Shade Smooth',
    ],
    illustrationId: 'bottle',
    steps: [
      {
        id: 'bottle-add-cylinder',
        title: 'Agrega un Cilindro base',
        explanation:
          'Abre "+ Agregar objeto" y crea un "Cilindro". Será el cuerpo principal de la botella.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cylinder', 'Cilindro'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cylinder') ||
          ctx.selectedObject?.primitiveType === 'cylinder',
      },
      {
        id: 'bottle-edit-mode',
        title: 'Pasa a Modo Edición',
        explanation:
          'Cambia arriba a "Modo Edición" para dividir el cilindro y estrechar el cuello de la botella.',
        helpTopic: 'work_mode',
        target: targetEnterEditMode(),
        isCompleted: (ctx) => ctx.workMode === 'edit',
      },
      {
        id: 'bottle-loop-cut',
        title: 'Añade un Corte de Bucle (Loop Cut)',
        explanation:
          'Pulsa "Corte bucle" en Modelado, toca una arista vertical del cilindro en el visor 3D, sube el corte hacia arriba y pulsa Confirmar.',
        tip: 'Este anillo marcará dónde termina el cuerpo ancho y empiezan los hombros de la botella.',
        diagramId: 'loop_cut',
        helpTopic: 'loop_cut',
        target: targetSidebarOperator('loop_cut', 'Corte de Bucle'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'loop_cut'),
      },
      {
        id: 'bottle-extrude-neck',
        title: 'Saca el cuello hacia arriba',
        explanation:
          'Cambia a selección de Caras, toca la tapa superior, pulsa "Extruir" con una distancia positiva (~0.45) y confirma.',
        diagramId: 'extrude_inset',
        helpTopic: 'extrude',
        allowManualAdvance: true,
        target: targetSidebarOperator('extrude', 'Extruir'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'extrude'),
      },
      {
        id: 'bottle-scale-neck',
        title: 'Estrecha el cuello con Escalar',
        explanation:
          'Activa la herramienta "Escalar" y encoge hacia adentro la cara superior que acabas de extruir para darle forma de cuello.',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetSidebarTool('scale', 'Escalar'),
        isCompleted: (ctx) =>
          ctx.activeTool === 'scale' &&
          ctx.stepEvents.some((e) => e.type === 'mesh_edited'),
      },
      {
        id: 'bottle-subdiv',
        title: 'Suaviza la silueta con Subdivision',
        explanation:
          'Abre LINER -> Modif. y añade "Subdivision Surface" (nivel 1 o 2) para suavizar la transición entre cuerpo y cuello.',
        diagramId: 'modifier_subdiv',
        helpTopic: 'subdivision',
        target: targetAddModifierOption('subdivision', 'Subdivision Surface'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'subdivision'),
      },
      {
        id: 'bottle-smooth',
        title: 'Activa Shade Smooth',
        explanation:
          'En LINER -> Jerarquía abre el menú (⋮) del cilindro y pulsa "Shade Smooth" para lograr un brillo uniforme de vidrio o plástico.',
        diagramId: 'shade_smooth',
        helpTopic: 'shade_smooth',
        target: targetShadeSmoothInLiner(),
        isCompleted: (ctx) => ctx.selectedObject?.shading === 'smooth',
      },
      {
        id: 'bottle-material',
        title: 'Aplica color en Materials',
        explanation:
          'Abre "Suite -> LOOPA Materials", ajusta un azul cristalino o verde botella y activa Material Preview para admirar el resultado.',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetOpenMaterialsApp(),
        isCompleted: (ctx) => ctx.activeView === 'materials',
      },
    ],
  },

  {
    id: 'simple_table',
    order: 4,
    title: 'Crear una mesa sencilla',
    difficulty: 'principiante',
    estimatedMinutes: 8,
    description:
      'Aprende a construir por piezas: aplana un cubo para el tablero, añade patas cilíndricas y duplícalas con simetría.',
    objectSummary: 'Tablero plano + 4 patas alineadas',
    skillsLearned: [
      'Escalar proporciones exactas en Ejes',
      'Combinar objetos múltiples en escena',
      'Duplicar y posicionar copias',
    ],
    illustrationId: 'simple_table',
    steps: [
      {
        id: 'table-add-top',
        title: 'Agrega un Cubo para el tablero',
        explanation:
          'Si aún no tienes un Cubo seleccionado o quieres empezar limpio, añade un "Cubo" desde "+ Agregar objeto".',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cube', 'Cubo'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cube') ||
          ctx.selectedObject?.primitiveType === 'cube',
      },
      {
        id: 'table-scale-top',
        title: 'Aplana y ensancha el tablero',
        explanation:
          'Activa "Escalar" o usa la fila Escala en LINER para hacerlo ancho en X/Y (~2.2) y delgado en altura Z (~0.12).',
        tip: 'En LINER -> Jerarquía encontrarás campos numéricos exactos para X, Y y Z debajo del árbol de objetos.',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: {
          selector: '[data-tutorial-target="liner-scale-z"]',
          label: 'Escala Z en LINER',
          placement: 'left',
          prerequisites: [PREREQ_BARHOME, PREREQ_LINER_OPEN, PREREQ_LINER_HIERARCHY_TAB],
        },
        isCompleted: (ctx) =>
          hasTransformChangedSinceBaseline(ctx) &&
          (ctx.selectedObject?.transform.scale[2] ?? 1) <= 0.45,
      },
      {
        id: 'table-add-leg',
        title: 'Agrega un Cilindro para la primera pata',
        explanation:
          'Abre "+ Agregar objeto" y crea un "Cilindro". Será la primera pata de la mesa.',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cylinder', 'Cilindro (pata)'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cylinder') ||
          ctx.sceneObjects.some((o) => o.primitiveType === 'cylinder'),
      },
      {
        id: 'table-shape-leg',
        title: 'Haz la pata delgada y colócala en una esquina',
        explanation:
          'Usa "Escalar" para afinar la pata (X/Y ~0.12) y luego "Mover" para ubicarla debajo de una esquina del tablero.',
        tip: 'Puedes usar la vista Superior desde BARHOME -> Viewport -> Vistas 3D para alinear las esquinas con precisión.',
        diagramId: 'duplicate_arrange',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetSidebarTool('move', 'Mover'),
        isCompleted: (ctx) =>
          ctx.stepEvents.some((e) => e.type === 'object_transformed') &&
          hasTransformChangedSinceBaseline(ctx),
      },
      {
        id: 'table-duplicate-legs',
        title: 'Duplica las patas restantes',
        explanation:
          'Con la pata seleccionada, pulsa "Duplicar" en Herramientas adic. y mueve cada copia a las otras esquinas de la mesa.',
        diagramId: 'duplicate_arrange',
        helpTopic: 'duplicate',
        allowManualAdvance: true,
        target: targetDuplicateObject(),
        isCompleted: (ctx) =>
          ctx.stepEvents.some((e) => e.type === 'object_duplicated') &&
          ctx.sceneObjects.length >= 4,
      },
      {
        id: 'table-bevel-or-material',
        title: 'Aplica acabado madera en Materials',
        explanation:
          'Opcionalmente añade Bevel al tablero para suavizar esquinas y abre "Material Preview" o "LOOPA Materials" para darle un tono madera cálido.',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetMaterialPreviewDisplay(),
        isCompleted: (ctx) => ctx.displayMode === 'material',
      },
    ],
  },

  {
    id: 'flower_pot',
    order: 5,
    title: 'Crear una maceta',
    difficulty: 'principiante',
    estimatedMinutes: 9,
    description:
      'Crea una maceta de terracota con borde ancho: extruye el aro superior, inserta la boca y hunde el interior.',
    objectSummary: 'Cilindro ahuecado con borde superior resaltado',
    skillsLearned: [
      'Combinar Extrude e Inset en secuencia',
      'Controlar proporciones de boca y base',
      'Acabado mate tipo terracota',
    ],
    illustrationId: 'flower_pot',
    steps: [
      {
        id: 'pot-add-cylinder',
        title: 'Crea un Cilindro para la maceta',
        explanation:
          'Abre "+ Agregar objeto" y elige "Cilindro". A partir de él moldearemos las paredes y el borde.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cylinder', 'Cilindro'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cylinder') ||
          ctx.selectedObject?.primitiveType === 'cylinder',
      },
      {
        id: 'pot-enter-edit',
        title: 'Entra en Modo Edición (Caras)',
        explanation:
          'Cambia arriba a "Modo Edición" y elige el modo de selección de Caras.',
        diagramId: 'edit_mode_faces',
        helpTopic: 'work_mode',
        target: targetEnterEditMode(),
        isCompleted: (ctx) => ctx.workMode === 'edit',
      },
      {
        id: 'pot-select-top',
        title: 'Selecciona la cara superior',
        explanation:
          'Cambia al selector de Caras si aún estás en Vértices y toca la tapa superior del cilindro en el visor.',
        helpTopic: 'component_mode',
        allowManualAdvance: true,
        target: targetComponentMode('face', 'Caras'),
        isCompleted: (ctx) =>
          ctx.workMode === 'edit' &&
          ctx.editSelectionMode === 'face' &&
          ctx.selectedComponentIds.size > 0,
      },
      {
        id: 'pot-inset-mouth',
        title: 'Marca el borde con Insertar Caras',
        explanation:
          'Pulsa "Insertar" (Inset) con un grosor moderado (~0.15) para definir la pared de la maceta y confirma.',
        diagramId: 'extrude_inset',
        helpTopic: 'inset',
        target: targetSidebarOperator('inset', 'Insertar'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'inset'),
      },
      {
        id: 'pot-extrude-hollow',
        title: 'Extruir hacia abajo el interior',
        explanation:
          'Pulsa "Extruir" y arrastra la Distancia en negativo (ej. -1.2) para cavar el interior donde irá la tierra. Pulsa Confirmar.',
        diagramId: 'extrude_inset',
        helpTopic: 'extrude',
        target: targetSidebarOperator('extrude', 'Extruir'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'extrude'),
      },
      {
        id: 'pot-add-bevel',
        title: 'Redondea los filos con Bevel',
        explanation:
          'Abre LINER -> Modif. y añade el modificador "Bevel" para darle bordes suaves de cerámica o barro.',
        helpTopic: 'bevel',
        target: targetAddModifierOption('bevel', 'Bevel'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'bevel'),
      },
      {
        id: 'pot-material-terracota',
        title: 'Asigna color terracota',
        explanation:
          'Activa Material Preview y abre "LOOPA Materials" para darle un color naranja arcilla con rugosidad alta (~0.75).',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetOpenMaterialsApp(),
        isCompleted: (ctx) => ctx.activeView === 'materials',
      },
    ],
  },
];
