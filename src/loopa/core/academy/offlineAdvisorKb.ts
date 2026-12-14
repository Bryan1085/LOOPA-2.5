import type { SceneObjectData, WorkMode } from '../project/types';
import type { TutorialDefinition, TutorialStep } from './types';

interface OfflineToolEntry {
  title: string;
  whatItIs: string;
  whenToUse: string;
  tip: string;
}

const OFFLINE_TOOL_TOPICS: Record<string, OfflineToolEntry> = {
  primitive: {
    title: 'Agregar objeto (Primitivas 3D)',
    whatItIs:
      'Las primitivas son figuras base (cubo, esfera, cilindro, cono, toroide, plano) desde las que nace casi cualquier modelo 3D.',
    whenToUse:
      'Al iniciar un proyecto nuevo o añadir una pieza separada (por ejemplo, las patas de una mesa o el asa de una taza).',
    tip: 'En la barra izquierda busca el módulo "Herramientas adic." en Modo Objeto y pulsa "+ Agregar objeto".',
  },
  subdivision: {
    title: 'Modificador Subdivision Surface',
    whatItIs:
      'Divide cada cara en 4 caras más pequeñas y suaviza las esquinas usando el algoritmo Catmull-Clark sin destruir tu malla original.',
    whenToUse:
      'Para redondear donas, jarrones, tazas, pétalos o cualquier forma orgánica manteniendo pocos polígonos base.',
    tip: 'Con Nivel 1 o 2 obtienes una silueta muy suave manteniendo el visor fluido en tablet o navegador.',
  },
  solidify: {
    title: 'Modificador Solidify',
    whatItIs:
      'Añade grosor físico real a una superficie delgada, creando pared interior y exterior automática.',
    whenToUse:
      'Ideal para pantallas de lámpara, bordes de tazas, macetas o recipientes huecos.',
    tip: 'Ajusta "Thickness (Grosor)" entre 0.04 y 0.15 para un espesor realista.',
  },
  bevel: {
    title: 'Modificador Bevel (Biselar)',
    whatItIs:
      'Recorta y suaviza las aristas afiladas creando un chaflán o borde redondeado que captura mejor la luz.',
    whenToUse:
      'En muebles, tablas de mesa, bancos, sillas, botellas y objetos cotidianos: nada en el mundo real tiene filos infinitamente rectos.',
    tip: 'Usa 2 o 3 segmentos con un Amount pequeño (0.03 – 0.08) para un acabado limpio.',
  },
  mirror: {
    title: 'Modificador Mirror (Simetría)',
    whatItIs:
      'Refleja automáticamente la geometría respecto al centro del objeto en los ejes X, Y o Z.',
    whenToUse:
      'Para modelar la mitad de una silla, banco o mesa y que el lado opuesto quede idéntico al instante.',
    tip: 'Activa X para simetría izquierda/derecha o Y para adelante/atrás.',
  },
  shade_smooth: {
    title: 'Shade Smooth (Sombreado Suave)',
    whatItIs:
      'Interpola cómo rebota la luz entre caras vecinas para ocultar los planos poligonales sin añadir más geometría.',
    whenToUse:
      'Después de redondear un objeto curvo (dona, taza, botella, jarrón, lámpara).',
    tip: 'Abre el panel LINER a la derecha, toca el botón de tres puntos (⋮) junto al objeto y elige "Shade Smooth".',
  },
  work_mode: {
    title: 'Modo Objeto vs Modo Edición',
    whatItIs:
      'Modo Objeto mueve, rota o escala piezas completas. Modo Edición te deja entrar dentro de la malla para editar vértices, aristas y caras.',
    whenToUse:
      'Usa Modo Objeto para colocar piezas en su lugar y Modo Edición para darles forma (extruir, insertar, cortar bucles).',
    tip: 'El selector está arriba a la izquierda, justo al lado del botón de barra de herramientas.',
  },
  component_mode: {
    title: 'Vértices, Aristas y Caras',
    whatItIs:
      'En Modo Edición puedes elegir qué tocar: puntos (Vértices), líneas (Aristas) o superficies planas (Caras).',
    whenToUse:
      'Usa Caras para Extruir o Insertar; usa Aristas para Loop Cut o Biselar; usa Vértices para ajustar siluetas puntuales.',
    tip: 'En LOOPA aparece una barra rápida de selección Vért. / Aris. / Cara cuando entras en Modo Edición.',
  },
  inset: {
    title: 'Insertar Caras (Inset)',
    whatItIs:
      'Crea una cara más pequeña centrada dentro de la cara seleccionada, dejando un borde o aro uniforme alrededor.',
    whenToUse:
      'Es el primer paso clásico para ahuecar una taza, maceta o jarrón manteniendo el grosor del borde.',
    tip: 'Después de pulsar Insertar, ajusta "Grosor" en la barra inferior y pulsa Confirmar.',
  },
  extrude: {
    title: 'Extruir (Extrude)',
    whatItIs:
      'Empuja o hunde caras/aristas hacia afuera o hacia adentro generando nueva geometría conectada.',
    whenToUse:
      'Para sacar el hueco interior de una maceta/taza (distancia negativa), alargar cuellos de botella o sacar respaldos.',
    tip: 'Si quieres hundir hacia adentro, usa una Distancia negativa (por ejemplo -0.8) y pulsa Confirmar.',
  },
  loop_cut: {
    title: 'Corte de Bucle (Loop Cut)',
    whatItIs:
      'Corta un anillo continuo alrededor de toda la malla para añadir nuevas divisiones donde cambiar el ancho o la silueta.',
    whenToUse:
      'Para estrechar el cuello de una botella, dar cintura a un jarrón o reforzar esquinas.',
    tip: 'Activa "Corte bucle", toca una arista cuadrangular en el visor 3D, elige el número de cortes y pulsa Confirmar.',
  },
  transform: {
    title: 'Mover, Rotar y Escalar',
    whatItIs:
      'Transformaciones básicas para cambiar la posición, inclinación o tamaño de un objeto o de una selección en Modo Edición.',
    whenToUse:
      'Para aplanar un cubo en tablero, estirar un cilindro en poste o colocar piezas sobre otras.',
    tip: 'También puedes escribir medidas exactas de Posición, Rotación o Escala en la parte inferior del panel LINER.',
  },
  duplicate: {
    title: 'Duplicar Objeto',
    whatItIs:
      'Crea una copia exacta de la pieza seleccionada conservando forma y tamaño.',
    whenToUse:
      'Para repetir patas de mesa, sillas, pétalos de flor o listones sin volver a modelarlos.',
    tip: 'Pulsa "Duplicar" en "Herramientas adic." y luego mueve o rota la copia con el gizmo.',
  },
  light: {
    title: 'Luz de punto (Point Light)',
    whatItIs:
      'Emite iluminación omnidireccional en 360 grados desde un punto en la escena 3D.',
    whenToUse:
      'Dentro o debajo de una pantalla de lámpara, o para iluminar detalles en Material Preview.',
    tip: 'En "Agregar objeto" baja hasta la sección Luces y toca "Luz de punto". Luego puedes editar su color e intensidad en LINER.',
  },
  material: {
    title: 'Materiales PBR y Material Preview',
    whatItIs:
      'Los materiales definen color base, brillo (rugosidad) y aspecto metálico. Para verlos en el visor 3D debes activar "Material Preview".',
    whenToUse:
      'Al terminar la forma 3D para darle vida: cerámica, madera, terracota, glaseado o metal.',
    tip: 'Abre "Suite -> LOOPA Materials" arriba para crear o ajustar materiales, y cambia la esfera de sombreado del visor a Material Preview.',
  },
  nodes: {
    title: 'LOOPA Nodes y simulación procedural',
    whatItIs:
      'LOOPA Nodes conecta operaciones geométricas, instancias y simulaciones mediante nodos.',
    whenToUse:
      'Para crear pasto, globos, partículas, distribuciones y efectos que deben recalcularse automáticamente.',
    tip: 'Abre LOOPA Nodes, usa "+ Agregar nodo" y prueba la demo de partículas para aprender Simulation Zone y Particle Motion.',
  },
  uv: {
    title: 'Desplegado UV',
    whatItIs:
      'Las UVs convierten la superficie 3D en coordenadas 2D para aplicar materiales y texturas sin deformación excesiva.',
    whenToUse:
      'Antes de aplicar una textura detallada o cuando el material necesita alinearse con la geometría.',
    tip: 'Despliega las islas, usa Pack y activa el checker para detectar distorsiones antes de sincronizar al visor 3D.',
  },
  sculpt: {
    title: 'Escultura digital',
    whatItIs:
      'Los pinceles de Sculpt añaden, suavizan, arrastran o pellizcan la superficie directamente.',
    whenToUse:
      'Para crear formas orgánicas simples, rocas, piezas redondeadas y siluetas naturales.',
    tip: 'Empieza con Clay para añadir volumen, ajusta el radio y termina con Smooth para limpiar la forma.',
  },
};

export function getOfflineToolHelp(topicKey?: string): OfflineToolEntry {
  if (topicKey && OFFLINE_TOOL_TOPICS[topicKey]) {
    return OFFLINE_TOOL_TOPICS[topicKey];
  }
  return OFFLINE_TOOL_TOPICS.primitive;
}

export function answerTutorialQuestionOffline(
  question: string,
  options: {
    tutorial?: TutorialDefinition | null;
    step?: TutorialStep | null;
    selectedObject?: SceneObjectData | null;
    workMode?: WorkMode;
    sceneObjects?: SceneObjectData[];
  },
): string {
  const q = question.trim().toLowerCase();
  const { tutorial, step, selectedObject, workMode } = options;

  const findTopicByQuery = (): OfflineToolEntry | null => {
    if (q.includes('subdiv') || q.includes('suaviz') && q.includes('malla')) {
      return OFFLINE_TOOL_TOPICS.subdivision;
    }
    if (q.includes('smooth') || q.includes('facet')) {
      return OFFLINE_TOOL_TOPICS.shade_smooth;
    }
    if (q.includes('solid') || q.includes('grosor') || q.includes('espesor')) {
      return OFFLINE_TOOL_TOPICS.solidify;
    }
    if (q.includes('bevel') || q.includes('bisel') || q.includes('borde')) {
      return OFFLINE_TOOL_TOPICS.bevel;
    }
    if (q.includes('mirror') || q.includes('simetr') || q.includes('espej')) {
      return OFFLINE_TOOL_TOPICS.mirror;
    }
    if (q.includes('extru') || q.includes('huec') || q.includes('profund')) {
      return OFFLINE_TOOL_TOPICS.extrude;
    }
    if (q.includes('inset') || q.includes('insert')) {
      return OFFLINE_TOOL_TOPICS.inset;
    }
    if (q.includes('loop') || q.includes('bucle') || q.includes('corte')) {
      return OFFLINE_TOOL_TOPICS.loop_cut;
    }
    if (q.includes('edici') || q.includes('objeto') || q.includes('modo')) {
      return OFFLINE_TOOL_TOPICS.work_mode;
    }
    if (q.includes('cara') || q.includes('arista') || q.includes('vértice') || q.includes('vertice')) {
      return OFFLINE_TOOL_TOPICS.component_mode;
    }
    if (q.includes('color') || q.includes('material') || q.includes('pbr') || q.includes('textur')) {
      return OFFLINE_TOOL_TOPICS.material;
    }
    if (q.includes('luz') || q.includes('ilumin')) {
      return OFFLINE_TOOL_TOPICS.light;
    }
    if (q.includes('duplic') || q.includes('copi')) {
      return OFFLINE_TOOL_TOPICS.duplicate;
    }
    if (q.includes('escal') || q.includes('mover') || q.includes('rotar')) {
      return OFFLINE_TOOL_TOPICS.transform;
    }
    if (q.includes('primitiv') || q.includes('agregar') || q.includes('toroid') || q.includes('cilindro') || q.includes('cubo')) {
      return OFFLINE_TOOL_TOPICS.primitive;
    }
    return null;
  };

  const matched = findTopicByQuery() ?? (step ? getOfflineToolHelp(step.helpTopic) : null);

  if (step && tutorial) {
    const contextLine = selectedObject
      ? `Ahora mismo tienes seleccionado "${selectedObject.name}" en modo ${workMode === 'edit' ? 'Edición' : 'Objeto'}.`
      : 'Ahora mismo no hay ningún objeto seleccionado en escena.';

    if (q.includes('por qué') || q.includes('por que') || q.includes('para qué') || q.includes('para que') || q.includes('sirve') || q.includes('no encuentro') || q.includes('dónde') || q.includes('donde')) {
      return [
        `En "${tutorial.title}" — ${step.title}:`,
        matched ? `${matched.title}: ${matched.whatItIs}` : step.explanation,
        matched ? `Cuándo usarlo: ${matched.whenToUse}` : '',
        `Consejo práctico: ${step.tip || matched?.tip || step.explanation}`,
        contextLine,
      ]
        .filter(Boolean)
        .join('\n\n');
    }

    if (matched) {
      return [
        `${matched.title}`,
        matched.whatItIs,
        `En este paso (${step.title}): ${step.explanation}`,
        `Tip: ${matched.tip}`,
        contextLine,
      ].join('\n\n');
    }

    return `${step.title}\n\n${step.explanation}\n\n${step.tip ?? ''}\n\n${contextLine}`.trim();
  }

  if (matched) {
    return `${matched.title}\n\n${matched.whatItIs}\n\nCuándo usarlo: ${matched.whenToUse}\n\nConsejo LOOPA: ${matched.tip}`;
  }

  return [
    'Guía rápida offline de LOOPA:',
    '• Para crear formas base, abre "Herramientas adic. -> Agregar objeto" en Modo Objeto.',
    '• Para modificar caras, aristas o vértices, cambia arriba a "Modo Edición".',
    '• Para suavizar o dar grosor sin destruir la malla, abre el panel derecho LINER -> pestaña "Modif.".',
    '• Si quieres aprender paso a paso con guías visuales sobre los botones reales, abre la pestaña "Academia LOOPA".',
  ].join('\n');
}
