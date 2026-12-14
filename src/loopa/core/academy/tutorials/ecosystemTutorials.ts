import type { TutorialDefinition } from '../types';
import {
  targetOpenNodesApp,
  targetOpenSculptApp,
  targetOpenUVsApp,
} from './stepHelpers';

const manualStep = (isCompleted: () => boolean = () => false) => ({
  allowManualAdvance: true,
  isCompleted,
});

export const ECOSYSTEM_TUTORIALS: TutorialDefinition[] = [
  {
    id: 'nodes_particle_physics',
    order: 11,
    title: 'Simular partículas en LOOPA Nodes',
    difficulty: 'basico',
    estimatedMinutes: 12,
    description:
      'Aprende a activar la simulación procedural, cargar una escena de partículas y ajustar gravedad, velocidad y amortiguación.',
    objectSummary: 'Simulation Zone + Particle Motion + partículas instanciadas',
    skillsLearned: [
      'Abrir LOOPA Nodes',
      'Crear y conectar nodos de simulación',
      'Reproducir partículas y ajustar física básica',
    ],
    illustrationId: 'nodes_particles',
    steps: [
      {
        id: 'nodes-open',
        title: 'Abre LOOPA Nodes',
        explanation:
          'Desde Suite, abre LOOPA Nodes. Este espacio comparte la misma escena y permite construir simulaciones sin exportar el proyecto.',
        helpTopic: 'nodes',
        target: targetOpenNodesApp(),
        isCompleted: (ctx) => ctx.activeView === 'nodes',
      },
      {
        id: 'nodes-add-node',
        title: 'Añade el primer nodo',
        explanation:
          'Pulsa "+ Agregar nodo". Para una simulación de partículas puedes empezar con Simulation Zone y Particle Motion.',
        helpTopic: 'nodes',
        target: {
          selector: '[data-testid="node-toolbar-add-btn"]',
          label: 'Agregar nodo',
          placement: 'bottom',
        },
        ...manualStep(),
      },
      {
        id: 'nodes-load-explosion',
        title: 'Carga la demo de partículas',
        explanation:
          'Pulsa "Demo Explosión" para cargar una escena funcional con proximidad, partículas y movimiento. Después podrás adaptar el mismo flujo para pasto, globos o efectos.',
        helpTopic: 'nodes',
        target: {
          selector: '[data-testid="node-toolbar-demo-explosion"]',
          label: 'Demo Explosión',
          placement: 'bottom',
        },
        ...manualStep(),
      },
      {
        id: 'nodes-play-particles',
        title: 'Reproduce la simulación',
        explanation:
          'Usa el botón de reproducir del HUD de simulación. Observa cómo las partículas conservan velocidad y reaccionan a la gravedad.',
        helpTopic: 'nodes',
        target: {
          selector: '[data-testid="simulation-play-toggle"]',
          label: 'Reproducir simulación',
          placement: 'top',
        },
        ...manualStep(),
      },
      {
        id: 'nodes-adjust-physics',
        title: 'Ajusta gravedad y amortiguación',
        explanation:
          'En el HUD de Particle Motion modifica Gravity Z, Damping y Particle Speed. Reduce la gravedad para globos o aumenta el amortiguamiento para partículas pesadas.',
        helpTopic: 'nodes',
        target: {
          selector: '[data-testid="procedural-simulation-hud"]',
          label: 'Controles de física procedural',
          placement: 'top',
        },
        ...manualStep(),
      },
    ],
  },
  {
    id: 'materials_pbr_recipes',
    order: 12,
    title: 'Crear materiales PBR prácticos',
    difficulty: 'basico',
    estimatedMinutes: 10,
    description:
      'Crea materiales con color, rugosidad y metalicidad para practicar recetas de herrumbre, lava, vidrio y arena.',
    objectSummary: 'Material PBR editable y asignable',
    skillsLearned: [
      'Crear materiales',
      'Combinar color, rugosidad y metalicidad',
      'Asignar el material a objetos o caras',
    ],
    illustrationId: 'materials_pbr',
    steps: [
      {
        id: 'materials-open',
        title: 'Abre LOOPA Materials',
        explanation:
          'Desde Suite, entra en LOOPA Materials. Los materiales se guardan en el proyecto compartido.',
        helpTopic: 'material',
        target: {
          selector: '[data-testid="suite-app-materials"]',
          label: 'LOOPA Materials',
          placement: 'bottom',
          prerequisites: [
            {
              selector: '[data-testid="topbar-suite-btn"]',
              hint: 'Pulsa "Suite" en la barra superior.',
              skipWhen: () =>
                typeof document !== 'undefined' &&
                Boolean(document.querySelector('[data-testid="suite-app-materials"]')),
            },
          ],
        },
        isCompleted: (ctx) => ctx.activeView === 'materials',
      },
      {
        id: 'materials-create',
        title: 'Crea un material',
        explanation:
          'Pulsa "+ NUEVO". Usa una receta distinta para cada práctica: herrumbre, lava, vidrio o arena.',
        helpTopic: 'material',
        target: {
          selector: '[data-testid="open-create-material-btn"]',
          label: 'Nuevo material',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'materials-color',
        title: 'Define el color base',
        explanation:
          'Elige el color base. Para lava usa rojo/naranja; para vidrio usa azul claro; para arena usa ocre; para herrumbre usa marrón rojizo.',
        helpTopic: 'material',
        target: {
          selector: '[data-testid="active-material-color-input"]',
          label: 'Color base',
          placement: 'left',
        },
        ...manualStep(),
      },
      {
        id: 'materials-pbr',
        title: 'Ajusta rugosidad y metalicidad',
        explanation:
          'Sube metalicidad para herrumbre y baja rugosidad para vidrio. Lava necesita brillo irregular; arena requiere rugosidad alta.',
        helpTopic: 'material',
        target: {
          selector: '[data-testid="active-material-roughness-slider"]',
          label: 'Rugosidad PBR',
          placement: 'left',
        },
        ...manualStep(),
      },
      {
        id: 'materials-assign',
        title: 'Asigna el material',
        explanation:
          'Selecciona el objeto o las caras y pulsa "Asignar material". Comprueba el resultado con el visor de Material Preview.',
        helpTopic: 'material',
        target: {
          selector: '[data-testid="assign-material-faces-btn"]',
          label: 'Asignar material',
          placement: 'top',
        },
        ...manualStep(),
      },
    ],
  },
  {
    id: 'uvs_unwrap_workflow',
    order: 13,
    title: 'Desplegar UVs para materiales',
    difficulty: 'basico',
    estimatedMinutes: 9,
    description:
      'Aprende a seleccionar islas, desplegar UVs, empaquetarlas y comprobar el resultado con el visor 3D sincronizado.',
    objectSummary: 'Islas UV organizadas y listas para texturas',
    skillsLearned: [
      'Abrir LOOPA UVs',
      'Desplegar y empaquetar UVs',
      'Comprobar el mapa con el checker',
    ],
    illustrationId: 'uvs_unwrap',
    steps: [
      {
        id: 'uvs-open',
        title: 'Abre LOOPA UVs',
        explanation:
          'Desde Suite, entra en LOOPA UVs. El objeto seleccionado se mantiene compartido con el proyecto.',
        helpTopic: 'uv',
        target: targetOpenUVsApp(),
        isCompleted: (ctx) => ctx.activeView === 'uv_editing',
      },
      {
        id: 'uvs-unwrap',
        title: 'Despliega las UVs',
        explanation:
          'Selecciona una isla o toda la malla y pulsa "Unwrap". El objetivo es separar superficies sin deformaciones grandes.',
        helpTopic: 'uv',
        target: {
          selector: '[data-testid="uv-unwrap-btn"]',
          label: 'Unwrap UV',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'uvs-pack',
        title: 'Empaqueta las islas',
        explanation:
          'Pulsa "Pack" para organizar las islas dentro del cuadrante 0–1 y aprovechar mejor la textura.',
        helpTopic: 'uv',
        target: {
          selector: '[data-testid="uv-pack-btn"]',
          label: 'Pack UV',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'uvs-checker',
        title: 'Comprueba distorsión',
        explanation:
          'Activa el checker. Cuadrados iguales indican una escala UV consistente; deformaciones grandes señalan áreas que deben ajustarse.',
        helpTopic: 'uv',
        target: {
          selector: '[data-testid="uv-checker-toggle"]',
          label: 'Checker UV',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'uvs-sync',
        title: 'Sincroniza con el visor 3D',
        explanation:
          'Usa "Sync to 3D" para enviar la selección UV al visor y comprobar cómo se aplica el material sobre la geometría.',
        helpTopic: 'uv',
        target: {
          selector: '[data-testid="uv-sync-to-3d"]',
          label: 'Sincronizar UVs al 3D',
          placement: 'right',
        },
        ...manualStep(),
      },
    ],
  },
  {
    id: 'sculpt_simple_forms',
    order: 14,
    title: 'Crear formas simples con Sculpt',
    difficulty: 'basico',
    estimatedMinutes: 8,
    description:
      'Practica pinceles, radio y suavizado para crear formas simples como una esfera orgánica, una roca o una pieza redondeada.',
    objectSummary: 'Forma orgánica creada con pinceles',
    skillsLearned: [
      'Elegir pinceles de escultura',
      'Controlar radio y fuerza',
      'Suavizar una forma simple',
    ],
    illustrationId: 'sculpt_shapes',
    steps: [
      {
        id: 'sculpt-open',
        title: 'Abre LOOPA Sculpt',
        explanation:
          'Desde Suite, abre LOOPA Sculpt. El objeto seleccionado se conserva y puede escupirse directamente.',
        helpTopic: 'sculpt',
        target: targetOpenSculptApp(),
        isCompleted: (ctx) => ctx.activeAppId === 'sculpt',
      },
      {
        id: 'sculpt-clay',
        title: 'Elige el pincel Clay',
        explanation:
          'Selecciona Clay para añadir volumen de forma suave. Haz trazos cortos sobre la superficie.',
        helpTopic: 'sculpt',
        target: {
          selector: '[data-testid="sculpt-brush-clay"]',
          label: 'Pincel Clay',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'sculpt-radius',
        title: 'Controla el radio',
        explanation:
          'Ajusta el radio para cambiar el área afectada. Usa radios pequeños para detalles y grandes para siluetas.',
        helpTopic: 'sculpt',
        target: {
          selector: '[data-testid="sculpt-radius-slider"]',
          label: 'Radio del pincel',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'sculpt-smooth',
        title: 'Suaviza la forma',
        explanation:
          'Selecciona Smooth y pásalo sobre zonas irregulares. Repite Clay y Smooth hasta obtener una forma simple limpia.',
        helpTopic: 'sculpt',
        target: {
          selector: '[data-testid="sculpt-brush-smooth"]',
          label: 'Pincel Smooth',
          placement: 'right',
        },
        ...manualStep(),
      },
      {
        id: 'sculpt-second-viewport',
        title: 'Comprueba desde otro visor',
        explanation:
          'Usa el segundo visor 3D para revisar la silueta desde otra cámara mientras sigues esculpiendo.',
        helpTopic: 'sculpt',
        target: {
          selector: '[data-testid="sculpt-toggle-second-viewport"]',
          label: 'Segundo visor 3D',
          placement: 'top',
        },
        ...manualStep(),
      },
    ],
  },
];
