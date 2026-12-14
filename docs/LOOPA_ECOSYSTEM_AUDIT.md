# Auditoría técnica — LOOPA Ecosystem Fase 1

Fecha: 2026-12-11
Repositorio: LOOPA-2.5
Alcance: auditoría de solo lectura. No se modificaron funcionalidades.

## 1. Resumen ejecutivo

LOOPA-2.5 ya contiene varias piezas necesarias para un ecosistema:

- un formato de proyecto compartido;
- una aplicación única con vistas para Modeler, Sculpt, UVs, Materials y Nodes;
- persistencia local con IndexedDB, localStorage, respaldos y recuperación;
- detección de cambios por firmas;
- un motor Three.js con edición, escultura, BVH, LOD y control de recursos;
- sincronización de proyectos entre dispositivos y Companion.

La principal conclusión es que **LOOPA Core todavía no es el sistema central autoritativo**. Actualmente funciona como una referencia de proyecto más un bus de eventos mínimo. Las aplicaciones reales siguen usando `useModelerStore`, el mismo estado React y el mismo `ProjectData`.

La Fase 2 debe convertir el proyecto compartido en una fuente única de verdad con comandos, dominios, revisiones y conflictos. Antes de eso, no conviene construir nuevas aplicaciones independientes sobre la arquitectura actual.

## 2. Arquitectura actual

### 2.1 Entrada y aplicaciones

- [src/App.tsx](../src/App.tsx) selecciona `LoopaApp` o `CompanionApp`.
- [src/loopa/App.tsx](../src/loopa/App.tsx) contiene las vistas de Modeler, Sculpt, UVs, Materials, Nodes y galería.
- Modeler, Sculpt, UVs, Materials y Nodes son vistas de una sola aplicación React; no son procesos ni módulos ejecutables independientes.
- El cambio de aplicación se realiza con `activeView`, `workMode` y `modelingAppId`.

### 2.2 Estado central

- [src/loopa/state/useModelerStore.ts](../src/loopa/state/useModelerStore.ts) concentra:
  - proyecto activo;
  - escenas y objetos;
  - selección;
  - historial undo/redo;
  - materiales;
  - modificaciones;
  - persistencia;
  - configuración;
  - operadores de edición;
  - nodos y escultura.
- El archivo supera las 9.000 líneas, por lo que presenta alto acoplamiento y riesgo de regresiones.

### 2.3 Motor 3D

- [src/loopa/engine/ViewportEngine.ts](../src/loopa/engine/ViewportEngine.ts) contiene renderizado Three.js, interacción, selección, gizmos, geometría visual, BVH, escultura y LOD.
- [src/loopa/core/mesh/EditableMesh.ts](../src/loopa/core/mesh/EditableMesh.ts) representa la geometría editable.
- [src/loopa/core/mesh/resourceManager.ts](../src/loopa/core/mesh/resourceManager.ts) estima recursos y calcula presupuestos adaptativos.
- [src/loopa/core/mesh/progressiveRunner.ts](../src/loopa/core/mesh/progressiveRunner.ts) ofrece cancelación, progreso y bloqueo por objeto.

### 2.4 Proyecto compartido

- [src/loopa/core/project/types.ts](../src/loopa/core/project/types.ts) define `ProjectData`, escenas, objetos, materiales y metadatos ecosystem.
- [src/loopa/core/project/hierarchy.ts](../src/loopa/core/project/hierarchy.ts) normaliza jerarquía, materiales e instancias.
- [src/loopa/core/project/storage.ts](../src/loopa/core/project/storage.ts) usa IndexedDB principal y localStorage como espejo.
- [src/loopa/core/ecosystem/signatures.ts](../src/loopa/core/ecosystem/signatures.ts) detecta cambios por dominios y registra sesiones.

### 2.5 Core actual

- [src/loopa/core/coreSession.ts](../src/loopa/core/coreSession.ts) mantiene una referencia al proyecto activo y emite eventos.
- [src/loopa/core/adapters/modelerCoreAdapter.ts](../src/loopa/core/adapters/modelerCoreAdapter.ts) solo copia el proyecto y registra un listener que imprime logs.
- [src/loopa/core/loopaCoreTypes.ts](../src/loopa/core/loopaCoreTypes.ts) declara el contrato público de Core.
- La sesión ecosystem real está implementada en `App.tsx`, no en Core.

## 3. Hallazgos prioritarios

### P0 — críticos

#### P0-1. LOOPA Core no es todavía el sistema compartido real

Evidencia:

- `coreSession.ts` guarda una referencia directa al proyecto.
- `useModelerStore.ts` llama a `ModelerCoreAdapter.syncProject` y `verifyLoopaCoreSession`.
- `ModelerCoreAdapter.initialize` solo registra un listener de logs.
- `ModelerCoreAdapter.syncProject` solo copia la referencia al proyecto.
- `App.tsx` implementa la sesión ecosystem, firmas y cambios de aplicación.

Impacto:

- Core no coordina aplicaciones.
- No existe una fuente autoritativa de estado.
- Las aplicaciones futuras no pueden depender de Core para comandos, validación o eventos.
- El sistema actual puede divergir cuando varios consumidores modifiquen el mismo proyecto.

#### P0-2. Persistencia sin transacción ni resolución de conflictos

Evidencia:

- `storage.ts` escribe IndexedDB y localStorage mediante operaciones independientes.
- La escritura actualiza `updatedAt` con `Date.now()`.
- La carga elige el registro con mayor `updatedAt`.
- No hay compare-and-set, token de revisión, bloqueo cross-tab o merge.

Impacto:

- Un cierre entre escrituras puede dejar dos almacenes distintos.
- Dos pestañas pueden sobrescribir datos sin detectar conflicto.
- `updatedAt` no es una versión fiable ante relojes o escrituras simultáneas.

### P1 — altos

#### P1-1. Contrato de Core incompleto e inconsistente

- `loopaCoreTypes.ts` declara `CoreAppId` sin `nodes`.
- `ecosystem/apps.ts` sí registra `nodes`.
- La interfaz `ILoopaCoreService` no incluye métodos adicionales que sí existen en `coreSession`.
- `CoreEventMap` declara `project:saved`, pero el servicio nunca lo emite.

Impacto:

- Los consumidores tipados no representan la implementación.
- Las aplicaciones no tienen un contrato estable para añadir nuevas funciones.

#### P1-2. Los dominios solo producen advertencias

- `ecosystem/apps.ts` define dominios permitidos.
- `ecosystem/signatures.ts` calcula cambios y violaciones.
- `App.tsx` muestra una advertencia al cambiar de aplicación.
- No existe bloqueo, rollback ni rechazo de comandos fuera de dominio.

Impacto:

- Cualquier aplicación puede modificar cualquier campo del mismo `ProjectData`.
- Las reglas de dominio no son una frontera arquitectónica.

#### P1-3. Las firmas omiten aristas y metadatos

- La firma de topología registra vértices y caras.
- Las aristas solo aportan `isSeam` a la firma UV.
- La firma de estructura no registra `objectType`, `visible`, `locked` u otros metadatos.

Impacto:

- Cambios de conectividad de aristas pueden quedar invisibles.
- Cambios de visibilidad, bloqueo o tipo no generan una sesión modificada.

#### P1-4. La normalización acepta geometría inválida

- `hierarchy.ts` valida principalmente IDs y estructura básica.
- `normalizeProjectHierarchy` puede conservar objetos sin `mesh` válido.
- El fallo aparece después, al ejecutar `EditableMesh.fromJSON` o `ViewportEngine`.

Impacto:

- Un proyecto corrupto puede pasar la normalización y fallar durante el uso.
- El formato persistido no tiene validación estricta de schema.

#### P1-5. Una revisión global reconstruye todos los objetos

- `useModelerStore` mantiene un único `meshRevision`.
- `ViewportEngine.syncScene` compara esa revisión para cada visual.
- Una operación sobre un objeto puede reconstruir geometría de todos los objetos.

Impacto:

- El coste escala con el número de objetos.
- Se generan picos de CPU y GC.
- No existe dirty-set por objeto.

#### P1-6. Las operaciones pesadas no usan una política uniforme

- `progressiveRunner` usa `setTimeout(0)` y no Workers.
- Los locks y estimadores se usan principalmente en multires y voxel.
- Operaciones avanzadas siguen siendo síncronas en el hilo principal.

Impacto:

- Operaciones densas pueden bloquear la interfaz.
- La cancelación y el progreso no están disponibles de forma uniforme.

### P2 — medios

#### P2-1. Hash de firma de 32 bits

`ecosystem/signatures.ts` usa FNV de 32 bits. Es compacto, pero tiene riesgo de colisiones.

#### P2-2. Modelo de objetos no discriminado

`SceneObjectData` exige `mesh` para cámaras, luces, vacíos e imágenes. Esto fuerza datos artificiales.

#### P2-3. Jerarquía sin detección de ciclos

La normalización evita auto-referencia, pero no detecta ciclos `A -> B -> A`.

#### P2-4. Purga de caché incompleta

`resourceManager.registerGeometryCachePurgeHook` registra hooks, pero la purga actual solo limpia una caché limitada y el hook de ViewportEngine.

#### P2-5. Store y motor siguen siendo monolitos

- `useModelerStore.ts` supera las 9.000 líneas.
- `ViewportEngine.ts` supera las 7.400 líneas.
- Los cambios pequeños requieren conocer varios subsistemas acoplados.

#### P2-6. Verificación Core produce eventos falsos

`verifyLoopaCoreSession` llama `setActiveProject`, que emite `project:loaded`. El efecto de proyecto puede producir eventos “loaded” repetidos por cambios normales.

## 4. Capacidades existentes

- Proyecto compartido con escenas, colecciones, objetos, materiales y metadatos ecosystem.
- Registro de cinco apps y dominios permitidos.
- Detección de cambios por firma e historial de sesiones.
- Detección de UVs obsoletas tras cambios topológicos.
- Undo/redo e historial de cambios en el editor.
- IndexedDB, localStorage, respaldos, recuperación y thumbnails.
- Normalización y migración de jerarquía, materiales e instancias.
- Cancelación, progreso y bloqueo por objeto para multires y voxel.
- LOD multires y estimación adaptativa de recursos.
- Motor Three.js con interacción, edición, escultura, BVH y disposición de recursos.
- Sincronización de proyecto entre dispositivos y Companion con WebSocket y HTTP.
- Modo offline para asesoría y herramientas principales.

## 5. Capacidades faltantes

- Core autoritativo y fuente única de verdad.
- Contrato Core completo con `nodes`.
- Aplicaciones independientes o adapters con aislamiento real.
- Enforcement de dominios.
- Eventos Core consumidos por aplicaciones.
- Resolución de conflictos y control de versiones.
- Transacción única entre IndexedDB/localStorage.
- Detección de cambios de aristas y metadatos.
- Validación estricta de schema.
- Revisión por objeto y dirty-set.
- Workers para geometría pesada.
- Protección uniforme de recursos.
- Separación del store y motor en módulos pequeños.

## 6. Estado de validación

Se ejecutaron las validaciones actuales del repositorio:

- `npm run lint`: pasó.
- `npm run build`: pasó.
- `npx vitest run`: 173 pruebas pasaron y 3 fallaron.

Fallos actuales:

1. `MaterialWorkspaceSplit.test.tsx`: espera `h-11`, el componente usa `h-10`.
2. `NodeCreatorPanel.test.tsx`: busca `open-node-creator-btn`, elemento no disponible en el render actual.
3. `sculptHighDensity.test.ts`: el benchmark BVH tardó 9489 ms frente al límite de 8000 ms.

También aparecen avisos de `HTMLCanvasElement.getContext()` en jsdom, porque falta el canvas nativo de prueba.

Estos fallos deben convertirse en una línea base conocida antes de iniciar la Fase 2.

## 7. Propuesta de Fase 2

### 7.1 Core Project Store autoritativo

Crear un store Core con:

- `getSnapshot()`;
- `dispatch(command)`;
- `subscribe()`;
- `beginAppSession(appId)`;
- `commitAppSession()`;
- revisión del proyecto;
- schema versionado;
- comandos específicos de actualización.

Ejemplos de comandos:

- `updateMesh`;
- `updateTransform`;
- `updateMaterial`;
- `updateObjectMeta`;
- `addObject`;
- `deleteObject`;
- `updateHierarchy`.

### 7.2 Adaptadores por aplicación

- Modeler, Sculpt, UVs, Materials y Nodes usan adapters separados.
- Cada adapter solo puede emitir comandos de sus dominios.
- Core rechaza cambios fuera de dominio.
- `App.tsx` deja de ser el único lugar que conoce sesiones y firmas.

### 7.3 Persistencia con conflictos

- IndexedDB debe ser el único almacenamiento autoritativo.
- localStorage queda limitado a preferencias y estado ligero.
- Cada guardado usa revisión monótona y compare-and-set.
- BroadcastChannel o lease detecta edición concurrente.
- Recuperación usa revisión, no solo `updatedAt`.

### 7.4 Schema y firmas versionadas

- Representar objetos mediante unión discriminada:
  - `MeshObject`;
  - `CameraObject`;
  - `LightObject`;
  - `EmptyObject`;
  - `ReferenceImageObject`.
- Validar mesh, aristas, caras y referencias.
- Añadir IDs de aristas y metadatos a las firmas.
- Usar un hash estable de 64/128 bits.
- Versionar `ProjectData` y mantener migraciones.

### 7.5 Rendimiento

- Añadir `meshRevisionByObjectId`.
- Añadir `dirtyObjectIds`.
- `ViewportEngine.syncScene` reconstruye solo objetos sucios.
- Mover operaciones pesadas a Workers.
- Usar `progressiveRunner` como interfaz común para:
  - multires;
  - voxel;
  - subdivisión;
  - modifiers;
  - importación.
- Aplicar estimación y bloqueo de recursos a todas las operaciones pesadas.

### 7.6 Modularización

Separar `useModelerStore` en módulos para:

- proyecto/persistencia;
- historial;
- selección;
- geometría;
- modifiers;
- materiales;
- nodes;
- settings.

## 8. Criterios de salida de la Fase 2

1. Ningún cambio llega al proyecto sin pasar por Core.
2. Los cambios fuera de dominio se rechazan.
3. Dos pestañas concurrentes producen conflicto detectable.
4. Una operación sobre un objeto reconstruye solo ese objeto.
5. Las operaciones pesadas pueden cancelarse y mostrar progreso.
6. Un proyecto corrupto se rechaza o migra sin pérdida.
7. Las pruebas cubren cambios de app, aristas, metadatos, conflictos y recuperación.

## 9. Próximo paso recomendado

Implementar primero el **Core Project Store autoritativo** y el adapter de Modeler. No iniciar nuevas aplicaciones ni agregar más herramientas hasta que:

- los comandos estén tipados;
- los dominios se apliquen;
- las revisiones estén presentes;
- el proyecto pueda persistirse de forma transaccional;
- las pruebas de integración cubran cambios de Modeler y recuperación.
