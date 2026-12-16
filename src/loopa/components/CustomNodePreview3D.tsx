import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Axis3d, Box, Grid, RotateCcw } from 'lucide-react';
import type { CodeGeneratedPart } from '../core/code/codeGeometryTypes';
import {
  evaluateMaterialNodeGraph,
  type EvaluatedMaterialSurface,
} from '../core/materials/nodeGraph';
import {
  EditableMesh,
  type SerializedEditableMesh,
} from '../core/mesh/EditableMesh';
import { applyObjectTransformToMesh } from '../core/mesh/operations';
import { buildSculptRenderBinding } from '../core/mesh/sculptAcceleration';
import type {
  CameraProjection,
  LightData,
  MaterialAsset,
  ObjectShadingMode,
  SceneObjectData,
  ViewportDisplayMode,
} from '../core/project/types';
import { ViewportDisplaySelector } from './ViewportDisplaySelector';

interface CustomNodePreview3DProps {
  mesh: SerializedEditableMesh | null;
  previewParts?: CodeGeneratedPart[] | null;
  materials?: MaterialAsset[];
  sceneObjects?: SceneObjectData[];
  defaultMaterialId?: string;
  shading?: ObjectShadingMode;
  displayMode?: ViewportDisplayMode;
  xrayTransparency?: number;
  showWireframeOverlay?: boolean;
  showGrid?: boolean;
  showAxes?: boolean;
  projection?: CameraProjection;
  onSelectDisplayMode?: (mode: ViewportDisplayMode) => void;
  onChangeXrayTransparency?: (value: number) => void;
  onToggleWireframeOverlay?: () => void;
  onToggleGrid?: () => void;
  onToggleAxes?: () => void;
  onToggleProjection?: (next: CameraProjection) => void;
  showViewportControls?: boolean;
  emptyLabel?: string;
  className?: string;
}

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createAxesGroup(): THREE.Group {
  const group = new THREE.Group();
  const makeAxis = (dir: THREE.Vector3, colorHex: number) => {
    const pts = [
      dir.clone().multiplyScalar(-16),
      dir.clone().multiplyScalar(16),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  };
  group.add(makeAxis(new THREE.Vector3(1, 0, 0), 0xef4444));
  group.add(makeAxis(new THREE.Vector3(0, 1, 0), 0x5ecd6e));
  group.add(makeAxis(new THREE.Vector3(0, 0, 1), 0x3b82f6));
  return group;
}

function buildBufferGeometryFromEditable(
  editable: EditableMesh,
  shading: ObjectShadingMode,
  defaultMaterialId: string,
): {
  geometry: THREE.BufferGeometry;
  materialIds: string[];
  edgePositions: Float32Array;
} {
  const triData = buildSculptRenderBinding(
    editable,
    shading,
    defaultMaterialId,
    false,
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(triData.positions, 3),
  );
  geometry.setAttribute(
    'normal',
    new THREE.BufferAttribute(triData.normals, 3),
  );

  if (triData.uvs) {
    geometry.setAttribute('uv', new THREE.BufferAttribute(triData.uvs, 2));
    geometry.setAttribute('uv2', new THREE.BufferAttribute(triData.uvs, 2));
  } else if (triData.positions.length > 0) {
    const vertCount = triData.positions.length / 3;
    const boxUvs = new Float32Array(vertCount * 2);
    for (let i = 0; i < vertCount; i += 1) {
      const px = triData.positions[i * 3];
      const py = triData.positions[i * 3 + 1];
      const pz = triData.positions[i * 3 + 2];
      const nx = Math.abs(triData.normals[i * 3]);
      const ny = Math.abs(triData.normals[i * 3 + 1]);
      const nz = Math.abs(triData.normals[i * 3 + 2]);
      if (nz >= nx && nz >= ny) {
        boxUvs[i * 2] = px * 0.5 + 0.5;
        boxUvs[i * 2 + 1] = py * 0.5 + 0.5;
      } else if (nx >= ny) {
        boxUvs[i * 2] = py * 0.5 + 0.5;
        boxUvs[i * 2 + 1] = pz * 0.5 + 0.5;
      } else {
        boxUvs[i * 2] = px * 0.5 + 0.5;
        boxUvs[i * 2 + 1] = pz * 0.5 + 0.5;
      }
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(boxUvs, 2));
    geometry.setAttribute('uv2', new THREE.BufferAttribute(boxUvs, 2));
  }

  geometry.clearGroups();
  for (const grp of triData.materialGroups) {
    if (grp.count > 0) {
      geometry.addGroup(grp.start, grp.count, grp.materialIndex);
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    materialIds: triData.materialIds,
    edgePositions: triData.edgePositions,
  };
}

function buildLightGizmo(lightCfg: LightData): THREE.Group {
  const group = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12),
    new THREE.MeshBasicMaterial({
      color: lightCfg.color || '#fff3d6',
      transparent: true,
      opacity: lightCfg.enabled ? 0.95 : 0.4,
    }),
  );
  group.add(orb);

  const ringPts: THREE.Vector3[] = [];
  const segs = 24;
  const r = 0.28;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    ringPts.push(
      new THREE.Vector3(Math.cos(a0) * r, Math.sin(a0) * r, 0),
      new THREE.Vector3(Math.cos(a1) * r, Math.sin(a1) * r, 0),
      new THREE.Vector3(Math.cos(a0) * r, 0, Math.sin(a0) * r),
      new THREE.Vector3(Math.cos(a1) * r, 0, Math.sin(a1) * r),
      new THREE.Vector3(0, Math.cos(a0) * r, Math.sin(a0) * r),
      new THREE.Vector3(0, Math.cos(a1) * r, Math.sin(a1) * r),
    );
  }
  const wire = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({
      color: lightCfg.enabled ? 0xfbbf24 : 0x646b7a,
      transparent: true,
      opacity: 0.72,
    }),
  );
  group.add(wire);
  return group;
}

export const CustomNodePreview3D: React.FC<CustomNodePreview3DProps> = ({
  mesh,
  previewParts = null,
  materials = [],
  sceneObjects = [],
  defaultMaterialId = '__default__',
  shading = 'flat',
  displayMode: controlledDisplayMode,
  xrayTransparency: controlledXrayTransparency,
  showWireframeOverlay: controlledWireframeOverlay,
  showGrid: controlledShowGrid,
  showAxes: controlledShowAxes,
  projection: controlledProjection,
  onSelectDisplayMode,
  onChangeXrayTransparency,
  onToggleWireframeOverlay,
  onToggleGrid,
  onToggleAxes,
  onToggleProjection,
  showViewportControls = true,
  emptyLabel = 'Ejecuta una prueba para previsualizar la geometría 3D generada.',
  className,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const [localDisplayMode, setLocalDisplayMode] =
    useState<ViewportDisplayMode>('solid');
  const [localXrayTransparency, setLocalXrayTransparency] = useState(50);
  const [localWireframeOverlay, setLocalWireframeOverlay] = useState(false);
  const [localShowGrid, setLocalShowGrid] = useState(true);
  const [localShowAxes, setLocalShowAxes] = useState(true);
  const [localProjection, setLocalProjection] =
    useState<CameraProjection>('perspective');

  const displayMode = controlledDisplayMode ?? localDisplayMode;
  const xrayTransparency =
    controlledXrayTransparency ?? localXrayTransparency;
  const showWireframeOverlay =
    controlledWireframeOverlay ?? localWireframeOverlay;
  const showGrid = controlledShowGrid ?? localShowGrid;
  const showAxes = controlledShowAxes ?? localShowAxes;
  const projection = controlledProjection ?? localProjection;

  const handleSelectDisplayMode = (next: ViewportDisplayMode) => {
    setLocalDisplayMode(next);
    onSelectDisplayMode?.(next);
  };
  const handleChangeXray = (value: number) => {
    setLocalXrayTransparency(value);
    onChangeXrayTransparency?.(value);
  };
  const handleToggleWireframeOverlay = () => {
    setLocalWireframeOverlay((prev) => !prev);
    onToggleWireframeOverlay?.();
  };
  const handleToggleGrid = () => {
    setLocalShowGrid((prev) => !prev);
    onToggleGrid?.();
  };
  const handleToggleAxes = () => {
    setLocalShowAxes((prev) => !prev);
    onToggleAxes?.();
  };
  const handleToggleProjection = () => {
    const next: CameraProjection =
      projection === 'perspective' ? 'orthographic' : 'perspective';
    setLocalProjection(next);
    onToggleProjection?.(next);
  };

  const lightObjects = useMemo(
    () =>
      sceneObjects.filter(
        (obj) => obj.objectType === 'light' && obj.visible !== false,
      ),
    [sceneObjects],
  );

  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    perspCam: THREE.PerspectiveCamera;
    orthoCam: THREE.OrthographicCamera;
    activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    controls: OrbitControls;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.DirectionalLight;
    fillLight: THREE.DirectionalLight;
    gridHelper: THREE.GridHelper;
    axesGroup: THREE.Group;
    modelGroup: THREE.Group;
    lightsGroup: THREE.Group;
    isSoftwareGl: boolean;
    texturesToDispose: THREE.Texture[];
    requestRender: () => void;
    resetCamera: () => void;
    defaultTarget: THREE.Vector3;
    defaultDistance: number;
  } | null>(null);

  // Initialize Three.js viewport matching ViewportEngine
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(200, container.clientWidth || 320);
    const height = Math.max(160, container.clientHeight || 220);
    const aspect = width / height;

    renderer.setSize(width, height, false);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1d1f24);
    scene.fog = new THREE.FogExp2(0x1d1f24, 0.011);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.78;
    pmrem.dispose();

    const perspCam = new THREE.PerspectiveCamera(45, aspect, 0.05, 500);
    perspCam.up.set(0, 0, 1);
    perspCam.position.set(5.2, -5.8, 3.8);

    const frustum = 7;
    const orthoCam = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      -100,
      500,
    );
    orthoCam.up.set(0, 0, 1);
    orthoCam.position.copy(perspCam.position);

    const hemiLight = new THREE.HemisphereLight(0xa6bddb, 0x262930, 0.8);
    const keyLight = new THREE.DirectionalLight(0xfff5e8, 1.45);
    keyLight.position.set(7, -8, 12);
    const rimLight = new THREE.DirectionalLight(0xc2d4ff, 0.55);
    rimLight.position.set(-8, 7, 6);
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.28);
    fillLight.position.set(-6, -7, 4);
    scene.add(hemiLight, keyLight, rimLight, fillLight);

    const gridHelper = new THREE.GridHelper(32, 32, 0x3f444f, 0x2a2d35);
    const gridMaterials = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material];
    for (const mat of gridMaterials) {
      mat.transparent = true;
      mat.opacity = 0.85;
      mat.depthTest = true;
      mat.depthWrite = false;
      mat.needsUpdate = true;
    }
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.set(0, 0, -0.001);
    gridHelper.renderOrder = -2;
    scene.add(gridHelper);

    const axesGroup = createAxesGroup();
    scene.add(axesGroup);

    const modelGroup = new THREE.Group();
    const lightsGroup = new THREE.Group();
    scene.add(modelGroup, lightsGroup);

    const controls = new OrbitControls(perspCam, renderer.domElement);
    controls.target.set(0, 0, 0.5);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.85;
    controls.minDistance = 0.6;
    controls.maxDistance = 120;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const engine = engineRef.current;
        const activeCam = engine?.activeCam ?? perspCam;
        const moved = controls.update();
        renderer.render(scene, activeCam);
        const done = () => {
          renderBusy = false;
          if (renderDirty || moved) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const configurePointer = (e: PointerEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        controls.mouseButtons.MIDDLE =
          e.ctrlKey || e.metaKey
            ? THREE.MOUSE.DOLLY
            : e.shiftKey
              ? THREE.MOUSE.PAN
              : THREE.MOUSE.ROTATE;
      } else if (e.button === 0) {
        controls.mouseButtons.LEFT = e.shiftKey
          ? THREE.MOUSE.PAN
          : THREE.MOUSE.ROTATE;
      }
    };
    const suppressContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    renderer.domElement.addEventListener('pointerdown', configurePointer, true);
    renderer.domElement.addEventListener('contextmenu', suppressContextMenu);

    controls.addEventListener('change', requestRender);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored,
    );

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const rect = entries[0]?.contentRect;
            if (!rect || rect.width < 10 || rect.height < 10) return;
            const nextAspect = rect.width / rect.height;
            perspCam.aspect = nextAspect;
            perspCam.updateProjectionMatrix();
            orthoCam.left = (-frustum * nextAspect) / 2;
            orthoCam.right = (frustum * nextAspect) / 2;
            orthoCam.top = frustum / 2;
            orthoCam.bottom = -frustum / 2;
            orthoCam.updateProjectionMatrix();
            renderer.setSize(rect.width, rect.height, false);
            requestRender();
          })
        : null;
    resizeObserver?.observe(container);

    const defaultTarget = new THREE.Vector3(0, 0, 0.5);
    const resetCamera = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const dist = engine.defaultDistance;
      const tgt = engine.defaultTarget;
      controls.target.copy(tgt);
      const dir = new THREE.Vector3(0.68, -0.76, 0.52).normalize();
      engine.activeCam.position.copy(tgt).addScaledVector(dir, dist);
      engine.activeCam.lookAt(tgt);
      controls.update();
      requestRender();
    };

    engineRef.current = {
      renderer,
      scene,
      perspCam,
      orthoCam,
      activeCam: perspCam,
      controls,
      hemiLight,
      keyLight,
      rimLight,
      fillLight,
      gridHelper,
      axesGroup,
      modelGroup,
      lightsGroup,
      isSoftwareGl,
      texturesToDispose: [],
      requestRender,
      resetCamera,
      defaultTarget,
      defaultDistance: 6.2,
    };

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver?.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener(
        'pointerdown',
        configurePointer,
        true,
      );
      renderer.domElement.removeEventListener(
        'contextmenu',
        suppressContextMenu,
      );
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored,
      );
      for (const tex of engineRef.current?.texturesToDispose ?? []) {
        tex.dispose();
      }
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.Line
        ) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      envTarget.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync camera projection
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const prevCam = engine.activeCam;
    const nextCam =
      projection === 'orthographic' ? engine.orthoCam : engine.perspCam;
    if (prevCam !== nextCam) {
      nextCam.position.copy(prevCam.position);
      nextCam.quaternion.copy(prevCam.quaternion);
      if (nextCam instanceof THREE.OrthographicCamera) {
        const dist = prevCam.position.distanceTo(engine.controls.target);
        nextCam.zoom = Math.max(0.15, Math.min(20, 7 / Math.max(0.6, dist * 0.72)));
        nextCam.updateProjectionMatrix();
      }
      engine.activeCam = nextCam;
      engine.controls.object = nextCam;
      engine.controls.update();
      engine.requestRender();
    }
  }, [projection]);

  // Sync Grid & Axes visibility and Viewport Profile (background + lighting matching ViewportEngine)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.gridHelper.visible = showGrid;
    engine.axesGroup.visible = showAxes;

    const isMaterial = displayMode === 'material';
    if (isMaterial) {
      engine.hemiLight.color.setHex(0xdbeafe);
      engine.hemiLight.groundColor.setHex(0x1e222b);
      engine.hemiLight.intensity = 0.92;
      engine.keyLight.color.setHex(0xfff6ea);
      engine.keyLight.intensity = 1.85;
      engine.rimLight.color.setHex(0xc7dcff);
      engine.rimLight.intensity = 0.9;
      engine.fillLight.color.setHex(0xe2e8f0);
      engine.fillLight.intensity = 0.52;
      engine.scene.environmentIntensity = 1.35;
      engine.renderer.toneMappingExposure = 1.12;
    } else {
      engine.hemiLight.color.setHex(0xa6bddb);
      engine.hemiLight.groundColor.setHex(0x262930);
      engine.hemiLight.intensity = 0.8;
      engine.keyLight.color.setHex(0xfff5e8);
      engine.keyLight.intensity = 1.45;
      engine.rimLight.color.setHex(0xc2d4ff);
      engine.rimLight.intensity = 0.55;
      engine.fillLight.color.setHex(0xdbeafe);
      engine.fillLight.intensity = 0.28;
      engine.scene.environmentIntensity = 0.78;
      engine.renderer.toneMappingExposure = 1.02;
    }

    const bgHex = isMaterial ? 0x15181e : 0x1d1f24;
    engine.scene.background = new THREE.Color(bgHex);
    engine.scene.fog = new THREE.FogExp2(bgHex, isMaterial ? 0.0085 : 0.011);
    engine.requestRender();
  }, [displayMode, showAxes, showGrid]);

  // Sync Scene Lights
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    while (engine.lightsGroup.children.length > 0) {
      const child = engine.lightsGroup.children[0];
      engine.lightsGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    }

    for (const lightObj of lightObjects) {
      const lightCfg: LightData = lightObj.light ?? {
        lightType: 'point',
        color: '#fff3d6',
        intensity: 18,
        distance: 18,
        enabled: true,
        showIcon: true,
      };
      const holder = new THREE.Group();
      holder.position.set(...lightObj.transform.position);
      const pt = new THREE.PointLight(
        lightCfg.color || '#fff3d6',
        lightCfg.enabled ? lightCfg.intensity : 0,
        lightCfg.distance,
        2,
      );
      holder.add(pt);
      if (lightCfg.showIcon !== false) {
        holder.add(buildLightGizmo(lightCfg));
      }
      engine.lightsGroup.add(holder);
    }

    engine.requestRender();
  }, [lightObjects]);

  // Rebuild Mesh & Material Visuals
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    // Dispose previous meshes & textures
    while (engine.modelGroup.children.length > 0) {
      const child = engine.modelGroup.children[0];
      engine.modelGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    }
    for (const tex of engine.texturesToDispose.splice(0)) {
      tex.dispose();
    }

    const materialMap = new Map<string, MaterialAsset>();
    for (const mat of materials) {
      materialMap.set(mat.id, mat);
    }

    const loadTexture = (
      url: string | undefined,
      isColor: boolean,
      transform?: EvaluatedMaterialSurface['textureTransform'],
    ): THREE.Texture | null => {
      if (!url) return null;
      const loader = new THREE.TextureLoader();
      const tex = loader.load(url, () => engine.requestRender());
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (transform) {
        const location = transform.location ?? [0, 0, 0];
        const rotation = transform.rotation ?? [0, 0, 0];
        const scale = transform.scale ?? [1, 1, 1];
        tex.offset.set(location[0], location[1]);
        tex.repeat.set(scale[0], scale[1]);
        tex.rotation = rotation[2];
        tex.wrapS =
          scale[0] === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        tex.wrapT =
          scale[1] === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      }
      engine.texturesToDispose.push(tex);
      return tex;
    };

    const createPhysicalFromAsset = (
      asset: MaterialAsset | undefined,
      fallbackColor = '#8c929d',
      fallbackRoughness = 0.45,
      fallbackMetalness = 0.1,
    ): THREE.MeshPhysicalMaterial => {
      if (!asset) {
        return new THREE.MeshPhysicalMaterial({
          color: fallbackColor,
          roughness: fallbackRoughness,
          metalness: fallbackMetalness,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
      }

      const evaluation = asset.nodeGraph
        ? evaluateMaterialNodeGraph(asset.nodeGraph, asset)
        : null;
      const surface: EvaluatedMaterialSurface = evaluation?.ok
        ? evaluation.surface
        : {
            baseColor: asset.baseColor,
            baseColorTextureUrl: asset.textureDataUrl,
            textureName: asset.textureName,
            metallic: asset.metallic,
            roughness: asset.roughness,
            opacity: asset.opacity ?? 1,
            ior: 1.45,
            specular: 0.5,
            emissionColor: asset.emissiveColor ?? '#000000',
            emissionIntensity: asset.emissiveIntensity ?? 0,
          };

      const opacity = Math.max(0.02, Math.min(1, surface.opacity ?? 1));
      const isTransparent = opacity < 0.999;
      const mapTex = loadTexture(
        surface.baseColorTextureUrl,
        true,
        surface.textureTransform,
      );
      const emissiveTex = loadTexture(
        surface.emissionTextureUrl,
        true,
        surface.textureTransform,
      );
      const normalTex = loadTexture(
        surface.normalTextureUrl,
        false,
        surface.normalTextureTransform,
      );
      const bumpTex = loadTexture(
        surface.bumpTextureUrl,
        false,
        surface.bumpTextureTransform,
      );
      const roughTex = loadTexture(surface.roughnessTextureUrl, false);
      const metalTex = loadTexture(surface.metallicTextureUrl, false);

      const hasEmission = Boolean(
        emissiveTex ||
          (surface.emissionColor && (surface.emissionIntensity ?? 0) > 0),
      );

      const mat = new THREE.MeshPhysicalMaterial({
        color: mapTex ? '#ffffff' : surface.baseColor,
        metalness: metalTex ? 1 : surface.metallic,
        roughness: roughTex ? 1 : surface.roughness,
        ior: surface.ior,
        specularIntensity: surface.specular,
        opacity,
        transparent: isTransparent,
        depthWrite: !isTransparent,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        map: mapTex,
        emissiveMap: emissiveTex,
        normalMap: normalTex,
        bumpMap: bumpTex,
        roughnessMap: roughTex,
        metalnessMap: metalTex,
      });
      if (normalTex) {
        const s = surface.normalMapStrength ?? 1;
        mat.normalScale.set(s, s);
      }
      if (bumpTex) {
        mat.bumpScale = surface.bumpScale ?? 1;
      }
      if (hasEmission) {
        mat.emissive.set(surface.emissionColor || '#ffffff');
        mat.emissiveIntensity = surface.emissionIntensity ?? 1;
      }
      return mat;
    };

    const isWireframe = displayMode === 'wireframe';
    const isXray = displayMode === 'xray';
    const isMaterial = displayMode === 'material';
    const xrayOpacity = Math.max(
      0.05,
      Math.min(0.95, 1 - xrayTransparency / 100),
    );

    const addPartVisual = (
      editable: EditableMesh,
      partShading: ObjectShadingMode,
      partColor?: string,
      partRoughness?: number,
      partMetalness?: number,
    ) => {
      if (editable.vertices.length === 0 || editable.faces.length === 0) return;

      const built = buildBufferGeometryFromEditable(
        editable,
        partShading,
        defaultMaterialId,
      );

      if (!isWireframe) {
        let solidMaterial: THREE.Material | THREE.Material[];
        if (isMaterial) {
          const slotIds =
            built.materialIds.length > 0
              ? built.materialIds
              : [defaultMaterialId];
          const mats = slotIds.map((sid) => {
            const asset =
              materialMap.get(sid) ??
              (defaultMaterialId !== '__default__'
                ? materialMap.get(defaultMaterialId)
                : undefined);
            return createPhysicalFromAsset(
              asset,
              partColor ?? '#9ca3af',
              partRoughness ?? 0.45,
              partMetalness ?? 0.1,
            );
          });
          solidMaterial = mats.length <= 1 ? mats[0] : mats;
        } else {
          solidMaterial = new THREE.MeshStandardMaterial({
            color: '#8c929d',
            roughness: 0.58,
            metalness: 0.06,
            transparent: isXray,
            opacity: isXray ? xrayOpacity : 1,
            depthWrite: !isXray,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
          });
        }
        const solidMesh = new THREE.Mesh(built.geometry, solidMaterial);
        engine.modelGroup.add(solidMesh);
      } else {
        built.geometry.dispose();
      }

      if (isWireframe || isXray || (displayMode === 'solid' && showWireframeOverlay)) {
        const edgeGeo = new THREE.BufferGeometry();
        edgeGeo.setAttribute(
          'position',
          new THREE.BufferAttribute(built.edgePositions, 3),
        );
        const edgeMat = new THREE.LineBasicMaterial({
          color:
            isWireframe || (isXray && xrayTransparency > 35)
              ? 0xc8d0dc
              : 0x1e2430,
          transparent: true,
          opacity: isWireframe ? 0.9 : isXray ? 0.72 : 0.68,
          depthTest: !isXray,
          depthWrite: false,
        });
        const lines = new THREE.LineSegments(edgeGeo, edgeMat);
        engine.modelGroup.add(lines);
      }
    };

    if (previewParts && previewParts.length > 0) {
      for (const part of previewParts) {
        const transformed = applyObjectTransformToMesh(
          EditableMesh.fromJSON(part.mesh),
          part.transform,
        );
        addPartVisual(
          transformed,
          part.shading ?? shading,
          part.color,
          part.roughness,
          part.metalness,
        );
      }
    } else if (mesh && mesh.vertices.length > 0 && mesh.faces.length > 0) {
      addPartVisual(EditableMesh.fromJSON(mesh), shading);
    }

    // Frame camera on newly generated model bounds
    const box = new THREE.Box3().setFromObject(engine.modelGroup);
    if (!box.isEmpty()) {
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const radius = Math.max(0.8, size.length() * 0.5);
      engine.defaultTarget.copy(center);
      engine.defaultDistance = Math.max(2.6, radius * 2.4);

      if (engine.modelGroup.userData.lastCenterKey === undefined) {
        engine.resetCamera();
        engine.modelGroup.userData.lastCenterKey = 'framed';
      }
    } else {
      delete engine.modelGroup.userData.lastCenterKey;
    }

    engine.requestRender();
  }, [
    defaultMaterialId,
    displayMode,
    materials,
    mesh,
    previewParts,
    shading,
    showWireframeOverlay,
    xrayTransparency,
  ]);

  const hasGeometry = Boolean(
    (previewParts && previewParts.length > 0) ||
      (mesh && mesh.vertices.length > 0 && mesh.faces.length > 0),
  );

  return (
    <div
      data-testid="custom-node-preview-3d"
      className={`relative ${className ?? 'h-48'} w-full overflow-hidden rounded-lg border border-[#2b303c] ${
        displayMode === 'material' ? 'bg-[#15181e]' : 'bg-[#1d1f24]'
      }`}
    >
      {webglUnavailable ? (
        <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-[#94a3b8]">
          {mesh
            ? `Vista 3D simplificada: ${mesh.vertices.length} vértices · ${mesh.faces.length} caras`
            : emptyLabel}
        </div>
      ) : (
        <div ref={hostRef} className="h-full w-full touch-none" />
      )}

      {!hasGeometry && !webglUnavailable && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#1d1f24]/65 p-4 text-center text-[11px] text-[#94a3b8]">
          {emptyLabel}
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#1d1f24]/90 text-[11px] text-[#fde68a]">
          Contexto WebGL pausado… restaurando vista 3D.
        </div>
      )}

      {showViewportControls && !webglUnavailable && (
        <>
          <div className="pointer-events-none absolute left-2 right-2 top-2 z-10 flex flex-wrap items-start justify-between gap-1.5">
            <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[#2f333d] bg-[#181a1f]/95 p-1 shadow-lg">
              <button
                type="button"
                onClick={handleToggleGrid}
                title={showGrid ? 'Ocultar cuadrícula' : 'Mostrar cuadrícula'}
                aria-label="Alternar cuadrícula"
                aria-pressed={showGrid}
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  showGrid
                    ? 'border-[#5ecd6e]/65 bg-[#2c313b] text-[#5ecd6e]'
                    : 'border-transparent text-[#9ca3af] hover:bg-[#242832] hover:text-white'
                }`}
              >
                <Grid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleAxes}
                title={showAxes ? 'Ocultar ejes XYZ' : 'Mostrar ejes XYZ'}
                aria-label="Alternar ejes XYZ"
                aria-pressed={showAxes}
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  showAxes
                    ? 'border-[#5ecd6e]/65 bg-[#2c313b] text-[#5ecd6e]'
                    : 'border-transparent text-[#9ca3af] hover:bg-[#242832] hover:text-white'
                }`}
              >
                <Axis3d className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleProjection}
                title={`Proyección: ${
                  projection === 'perspective' ? 'Perspectiva' : 'Ortográfica'
                }`}
                aria-label="Alternar proyección de cámara"
                className="flex h-8 items-center gap-1 rounded-md border border-transparent px-2 text-[11px] font-semibold text-[#cbd5e1] transition-colors hover:bg-[#242832] hover:text-white"
              >
                <Box className="h-3.5 w-3.5 text-[#5ecd6e]" />
                <span>
                  {projection === 'perspective' ? 'Persp.' : 'Orto.'}
                </span>
              </button>
            </div>

            <div className="flex items-start gap-1.5">
              <ViewportDisplaySelector
                displayMode={displayMode}
                xrayTransparency={xrayTransparency}
                showWireframeOverlay={showWireframeOverlay}
                onSelectDisplayMode={handleSelectDisplayMode}
                onChangeXrayTransparency={handleChangeXray}
                onToggleWireframeOverlay={handleToggleWireframeOverlay}
              />
              <button
                type="button"
                title="Restablecer cámara de vista previa"
                aria-label="Restablecer cámara de vista previa"
                onClick={() => engineRef.current?.resetCamera()}
                className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#2f333d] bg-[#181a1f]/95 text-[#cbd5e1] shadow-lg transition-colors hover:border-[#38bdf8] hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-2 left-2 rounded-md border border-[#2f333d]/80 bg-[#181a1f]/80 px-2 py-1 text-[10px] text-[#9ca3af]">
            1 dedo / clic izq.: orbitar · 2 dedos / clic der.: mover y zoom
          </div>
        </>
      )}
    </div>
  );
};
