import type { TutorialDefinition } from '../types';
import {
  hasAddedPrimitiveSinceStart,
  hasConfirmedOperatorSinceStart,
  hasModifierOfType,
  hasTransformChangedSinceBaseline,
  PREREQ_BARHOME,
  PREREQ_LINER_MODIFIERS_TAB,
  PREREQ_LINER_OPEN,
  targetAddModifierOption,
  targetChoosePrimitive,
  targetDuplicateObject,
  targetEnterEditMode,
  targetEnterObjectMode,
  targetMaterialPreviewDisplay,
  targetOpenMaterialsApp,
  targetShadeSmoothInLiner,
  targetSidebarOperator,
  targetSidebarTool,
} from './stepHelpers';

export const BASIC_TUTORIALS: TutorialDefinition[] = [
  {
    id: 'flower',
    order: 6,
    title: 'Crear una flor',
    difficulty: 'basico',
    estimatedMinutes: 10,
    description:
      'Combina varias primitivas orgánicas: centro de esfera aplanada, pétalos suavizados duplicados en círculo y tallo.',
    objectSummary: 'Centro + pétalos radiales + tallo cilíndrico',
    skillsLearned: [
      'Aplanar y moldear esferas',
      'Duplicar y rotar piezas radialmente',
      'Combinar materiales de colores distintos',
    ],
    illustrationId: 'flower',
    steps: [
      {
        id: 'flower-center-sphere',
        title: 'Crea el centro con una Esfera UV',
        explanation:
          'Abre "+ Agregar objeto" y añade una "Esfera UV" para formar el botón central de la flor.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('uv_sphere', 'Esfera UV'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'uv_sphere') ||
          ctx.selectedObject?.primitiveType === 'uv_sphere',
      },
      {
        id: 'flower-flatten-center',
        title: 'Aplana el centro de la flor',
        explanation:
          'Usa "Escalar" para achicar la altura Z (~0.45) y dejar el centro como un disco suave.',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetSidebarTool('scale', 'Escalar'),
        isCompleted: (ctx) =>
          ctx.activeTool === 'scale' && hasTransformChangedSinceBaseline(ctx),
      },
      {
        id: 'flower-add-petal',
        title: 'Agrega una pieza para el primer pétalo',
        explanation:
          'En Modo Objeto, agrega un "Cubo" o una nueva "Esfera UV", escálalo como un óvalo alargado y colócalo tocando el borde del centro.',
        helpTopic: 'primitive',
        allowManualAdvance: true,
        target: targetChoosePrimitive('cube', 'Cubo (pétalo)'),
        isCompleted: (ctx) =>
          ctx.sceneObjects.length >= 2 &&
          hasAddedPrimitiveSinceStart(ctx, 'cube'),
      },
      {
        id: 'flower-smooth-petal',
        title: 'Redondea el pétalo con Subdivision',
        explanation:
          'Abre LINER -> Modif. y añade "Subdivision Surface" al pétalo para darle una curvatura orgánica natural.',
        diagramId: 'modifier_subdiv',
        helpTopic: 'subdivision',
        target: targetAddModifierOption('subdivision', 'Subdivision Surface'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'subdivision'),
      },
      {
        id: 'flower-duplicate-petals',
        title: 'Duplica y rota los pétalos',
        explanation:
          'Pulsa "Duplicar" varias veces y gira cada pétalo con "Rotar" alrededor del centro hasta completar la corola.',
        diagramId: 'duplicate_arrange',
        helpTopic: 'duplicate',
        allowManualAdvance: true,
        target: targetDuplicateObject(),
        isCompleted: (ctx) =>
          ctx.stepEvents.some((e) => e.type === 'object_duplicated') &&
          ctx.sceneObjects.length >= 4,
      },
      {
        id: 'flower-add-stem',
        title: 'Añade el tallo con un Cilindro',
        explanation:
          'Agrega un "Cilindro", hazlo largo y fino con Escalar y colócalo debajo del centro.',
        helpTopic: 'primitive',
        allowManualAdvance: true,
        target: targetChoosePrimitive('cylinder', 'Cilindro (tallo)'),
        isCompleted: (ctx) => hasAddedPrimitiveSinceStart(ctx, 'cylinder'),
      },
      {
        id: 'flower-colors',
        title: 'Colorea centro, pétalos y tallo',
        explanation:
          'Activa Material Preview y abre LOOPA Materials para crear colores amarillo, rosa/rojo y verde.',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetOpenMaterialsApp(),
        isCompleted: (ctx) => ctx.activeView === 'materials',
      },
    ],
  },

  {
    id: 'chair',
    order: 7,
    title: 'Crear una silla',
    difficulty: 'basico',
    estimatedMinutes: 11,
    description:
      'Construye una silla completa: asiento, cuatro patas alineadas, respaldo vertical y biselado realista.',
    objectSummary: 'Asiento + respaldo + patas con biselado uniforme',
    skillsLearned: [
      'Modelado arquitectónico por bloques',
      'Duplicación precisa de patas y postes',
      'Modificador Bevel para muebles reales',
    ],
    illustrationId: 'chair',
    steps: [
      {
        id: 'chair-seat',
        title: 'Crea el asiento con un Cubo',
        explanation:
          'Agrega un "Cubo" y aplánalo en Z (~0.15) usando Escalar para formar el asiento de la silla.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cube', 'Cubo (asiento)'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cube') ||
          ctx.selectedObject?.primitiveType === 'cube',
      },
      {
        id: 'chair-bevel-seat',
        title: 'Bisela los bordes del asiento',
        explanation:
          'Añade el modificador "Bevel" en LINER -> Modif. para que las esquinas del asiento no parezcan filosas.',
        helpTopic: 'bevel',
        target: targetAddModifierOption('bevel', 'Bevel'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'bevel'),
      },
      {
        id: 'chair-first-leg',
        title: 'Agrega un Cubo o Cilindro para una pata',
        explanation:
          'Añade un "Cubo", hazlo estrecho en X/Y (~0.12) y colócalo debajo de una esquina del asiento.',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetSidebarTool('scale', 'Escalar'),
        isCompleted: (ctx) =>
          ctx.sceneObjects.length >= 2 && hasTransformChangedSinceBaseline(ctx),
      },
      {
        id: 'chair-duplicate-legs',
        title: 'Duplica las otras 3 patas',
        explanation:
          'Usa "Duplicar" tres veces y ubica cada pata con "Mover" en las cuatro esquinas inferiores.',
        diagramId: 'duplicate_arrange',
        helpTopic: 'duplicate',
        allowManualAdvance: true,
        target: targetDuplicateObject(),
        isCompleted: (ctx) =>
          ctx.stepEvents.some((e) => e.type === 'object_duplicated') &&
          ctx.sceneObjects.length >= 4,
      },
      {
        id: 'chair-backrest',
        title: 'Construye el respaldo',
        explanation:
          'Agrega un "Cubo" nuevo, estíralo verticalmente y apóyalo en el borde trasero del asiento.',
        helpTopic: 'primitive',
        allowManualAdvance: true,
        target: targetChoosePrimitive('cube', 'Cubo (respaldo)'),
        isCompleted: (ctx) => hasAddedPrimitiveSinceStart(ctx, 'cube'),
      },
      {
        id: 'chair-finish-material',
        title: 'Aplica acabado en Material Preview',
        explanation:
          'Activa Material Preview y asigna tonos de madera o tapizado desde LOOPA Materials.',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetMaterialPreviewDisplay(),
        isCompleted: (ctx) => ctx.displayMode === 'material',
      },
    ],
  },

  {
    id: 'lamp',
    order: 8,
    title: 'Crear una lámpara',
    difficulty: 'basico',
    estimatedMinutes: 10,
    description:
      'Arma una lámpara de mesa o pie combinando base, mástil, pantalla con grosor Solidify y una Luz de punto real.',
    objectSummary: 'Base + mástil + pantalla hueca con Solidify + Luz de punto',
    skillsLearned: [
      'Modificador Solidify para pantallas delgadas',
      'Combinar Conos y Cilindros alineados',
      'Agregar luces reales a la escena',
    ],
    illustrationId: 'lamp',
    steps: [
      {
        id: 'lamp-base',
        title: 'Crea la base con un Cilindro',
        explanation:
          'Añade un "Cilindro" y aplánalo en altura Z (~0.14) para formar el pie pesado de la lámpara.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cylinder', 'Cilindro (base)'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cylinder') ||
          ctx.selectedObject?.primitiveType === 'cylinder',
      },
      {
        id: 'lamp-pole',
        title: 'Añade el mástil vertical',
        explanation:
          'Agrega otro "Cilindro", hazlo muy delgado (X/Y ~0.12) y estíralo en altura Z para que suba desde el centro de la base.',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetChoosePrimitive('cylinder', 'Cilindro (mástil)'),
        isCompleted: (ctx) =>
          ctx.sceneObjects.filter((o) => o.primitiveType === 'cylinder').length >= 2,
      },
      {
        id: 'lamp-shade-cone',
        title: 'Crea la pantalla con un Cono',
        explanation:
          'Agrega un "Cono" y muévelo hasta la parte superior del mástil para formar la pantalla.',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cone', 'Cono (pantalla)'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cone') ||
          ctx.selectedObject?.primitiveType === 'cone',
      },
      {
        id: 'lamp-solidify',
        title: 'Da grosor a la pantalla con Solidify',
        explanation:
          'Con el Cono seleccionado, abre LINER -> Modif. y añade el modificador "Solidify" para darle espesor de tela.',
        helpTopic: 'solidify',
        target: targetAddModifierOption('solidify', 'Solidify'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'solidify'),
      },
      {
        id: 'lamp-add-light',
        title: 'Coloca una Luz de punto real',
        explanation:
          'Abre "+ Agregar objeto", baja hasta la sección Luces y toca "Luz de punto". Luego muévela justo debajo de la pantalla.',
        helpTopic: 'light',
        target: targetChoosePrimitive('point_light', 'Luz de punto'),
        isCompleted: (ctx) =>
          ctx.stepEvents.some((e) => e.type === 'light_added') ||
          ctx.sceneObjects.some((o) => o.objectType === 'light'),
      },
      {
        id: 'lamp-preview',
        title: 'Prueba la iluminación en Material Preview',
        explanation:
          'Activa "Material Preview" en el visor para ver el brillo sobre la base y la pantalla iluminada.',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetMaterialPreviewDisplay(),
        isCompleted: (ctx) => ctx.displayMode === 'material',
      },
    ],
  },

  {
    id: 'vase',
    order: 9,
    title: 'Crear un jarrón',
    difficulty: 'basico',
    estimatedMinutes: 11,
    description:
      'Esculpe un jarrón elegante mediante Loop Cuts para dar cintura curva, Inset + Extrude para la boca y Subdivision.',
    objectSummary: 'Silueta torneada con cintura curva y abertura hueca',
    skillsLearned: [
      'Múltiples Loop Cuts para perfil curvo',
      'Edición proporcional o escalado de anillos',
      'Suavizado cerámico con Subdivision + Smooth',
    ],
    illustrationId: 'vase',
    steps: [
      {
        id: 'vase-add-cylinder',
        title: 'Inicia con un Cilindro',
        explanation:
          'Agrega un "Cilindro" desde "+ Agregar objeto". Será el bloque base que tornearemos.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cylinder', 'Cilindro'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cylinder') ||
          ctx.selectedObject?.primitiveType === 'cylinder',
      },
      {
        id: 'vase-edit-mode',
        title: 'Entra en Modo Edición',
        explanation:
          'Cambia arriba a "Modo Edición" para añadir divisiones horizontales y dar forma curva al jarrón.',
        helpTopic: 'work_mode',
        target: targetEnterEditMode(),
        isCompleted: (ctx) => ctx.workMode === 'edit',
      },
      {
        id: 'vase-loop-cuts',
        title: 'Divide la altura con Corte de Bucle',
        explanation:
          'Pulsa "Corte bucle" (Loop Cut), toca una arista lateral del cilindro, sube "Cortes" a 2 o 3 y confirma.',
        diagramId: 'loop_cut',
        helpTopic: 'loop_cut',
        target: targetSidebarOperator('loop_cut', 'Corte de Bucle'),
        isCompleted: (ctx) => hasConfirmedOperatorSinceStart(ctx, 'loop_cut'),
      },
      {
        id: 'vase-shape-profile',
        title: 'Ensancha la panza con Escalar',
        explanation:
          'Con uno de los anillos centrales seleccionados, usa "Escalar" para abrir la curva del jarrón hacia afuera y estrechar el cuello superior.',
        tip: 'Si activas "Edición prop." en la barra izquierda puedes deformar varios anillos suavemente a la vez.',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetSidebarTool('scale', 'Escalar'),
        isCompleted: (ctx) =>
          ctx.activeTool === 'scale' &&
          ctx.stepEvents.some((e) => e.type === 'mesh_edited'),
      },
      {
        id: 'vase-open-top',
        title: 'Abre la boca con Inset y Extruir',
        explanation:
          'Cambia a selección de Caras, selecciona la tapa superior, aplica "Insertar" y luego "Extruir" hacia abajo (valor negativo) para ahuecarlo.',
        diagramId: 'extrude_inset',
        helpTopic: 'extrude',
        allowManualAdvance: true,
        target: targetSidebarOperator('inset', 'Insertar'),
        isCompleted: (ctx) =>
          hasConfirmedOperatorSinceStart(ctx, 'inset') ||
          hasConfirmedOperatorSinceStart(ctx, 'extrude'),
      },
      {
        id: 'vase-subdiv',
        title: 'Añade Subdivision Surface y Smooth',
        explanation:
          'Abre LINER -> Modif. y añade "Subdivision Surface". Después activa "Shade Smooth" en Jerarquía (⋮).',
        diagramId: 'modifier_subdiv',
        helpTopic: 'subdivision',
        target: targetAddModifierOption('subdivision', 'Subdivision Surface'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'subdivision'),
      },
      {
        id: 'vase-shade-smooth',
        title: 'Activa Shade Smooth',
        explanation:
          'Desde LINER -> Jerarquía -> menú (⋮), selecciona "Shade Smooth" para un acabado fino de porcelana.',
        diagramId: 'shade_smooth',
        helpTopic: 'shade_smooth',
        allowManualAdvance: true,
        target: targetShadeSmoothInLiner(),
        isCompleted: (ctx) => ctx.selectedObject?.shading === 'smooth',
      },
    ],
  },

  {
    id: 'small_bench',
    order: 10,
    title: 'Crear un pequeño banco',
    difficulty: 'basico',
    estimatedMinutes: 9,
    description:
      'Diseña un banco de madera usando simetría con Mirror y biselado Bevel para lograr patas gemelas perfectas.',
    objectSummary: 'Tablón alargado con patas simétricas (Mirror) y Bevel',
    skillsLearned: [
      'Simetría en tiempo real con Mirror',
      'Proporciones de mobiliario en X/Y/Z',
      'Acabado biselado profesional',
    ],
    illustrationId: 'small_bench',
    steps: [
      {
        id: 'bench-add-plank',
        title: 'Crea el tablón con un Cubo',
        explanation:
          'Agrega un "Cubo" desde "+ Agregar objeto" para hacer el asiento alargado del banco.',
        diagramId: 'primitive_add',
        helpTopic: 'primitive',
        target: targetChoosePrimitive('cube', 'Cubo (tablón)'),
        isCompleted: (ctx) =>
          hasAddedPrimitiveSinceStart(ctx, 'cube') ||
          ctx.selectedObject?.primitiveType === 'cube',
      },
      {
        id: 'bench-scale-plank',
        title: 'Alarga y aplana el asiento',
        explanation:
          'Usa "Escalar" para hacerlo largo en X (~2.4), estrecho en Y (~0.8) y delgado en Z (~0.14).',
        helpTopic: 'transform',
        allowManualAdvance: true,
        target: targetSidebarTool('scale', 'Escalar'),
        isCompleted: (ctx) => hasTransformChangedSinceBaseline(ctx),
      },
      {
        id: 'bench-bevel-plank',
        title: 'Suaviza los cantos con Bevel',
        explanation:
          'Abre LINER -> Modif. y añade el modificador "Bevel" al tablón para lograr bordes cómodos y redondeados.',
        helpTopic: 'bevel',
        target: targetAddModifierOption('bevel', 'Bevel'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'bevel'),
      },
      {
        id: 'bench-add-leg',
        title: 'Crea una pata lateral',
        explanation:
          'En Modo Objeto añade otro "Cubo", hazlo plano de lado como soporte y muévelo hacia el extremo izquierdo (-X) debajo del tablón.',
        helpTopic: 'primitive',
        allowManualAdvance: true,
        target: targetChoosePrimitive('cube', 'Cubo (pata)'),
        isCompleted: (ctx) =>
          ctx.sceneObjects.length >= 2 &&
          hasAddedPrimitiveSinceStart(ctx, 'cube'),
      },
      {
        id: 'bench-mirror-leg',
        title: 'Refleja la pata con Mirror',
        explanation:
          'Con la pata seleccionada (o su geometría desplazada en Modo Edición), añade el modificador "Mirror" para duplicarla automáticamente al lado opuesto.',
        tip: 'Si mueves los vértices de la pata en Modo Edición hacia -X, Mirror en eje X creará la pata derecha exactamente simétrica respecto al centro.',
        diagramId: 'mirror_symmetry',
        helpTopic: 'mirror',
        target: targetAddModifierOption('mirror', 'Mirror (Simetría)'),
        isCompleted: (ctx) => hasModifierOfType(ctx, 'mirror'),
      },
      {
        id: 'bench-preview',
        title: 'Material madera y vista final',
        explanation:
          'Activa Material Preview y dale color de madera natural desde LOOPA Materials para terminar tu banco.',
        diagramId: 'material_color',
        helpTopic: 'material',
        allowManualAdvance: true,
        target: targetMaterialPreviewDisplay(),
        isCompleted: (ctx) => ctx.displayMode === 'material',
      },
    ],
  },
];
