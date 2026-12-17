import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EditableMesh } from '../mesh/EditableMesh';
import { evaluateObjectsForExport } from '../modifiers/evaluateModifiers';
import { getActiveScene, resolveObjectMaterial } from '../project/hierarchy';
import type { MaterialAsset, ProjectData, SceneObjectData } from '../project/types';

/**
 * Crops a transparent WebGL canvas tightly around non-transparent pixels
 * and encodes a clean PNG data URL with zero background box or border.
 */
export function cropCanvasToTransparentPng(
  sourceCanvas: HTMLCanvasElement,
  padding = 24,
  maxDimension?: number,
): string | null {
  if (typeof document === 'undefined') return null;
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (sw <= 0 || sh <= 0) return null;

  try {
    const workCanvas = document.createElement('canvas');
    workCanvas.width = sw;
    workCanvas.height = sh;
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    if (!workCtx) {
      return sourceCanvas.toDataURL('image/png');
    }

    workCtx.clearRect(0, 0, sw, sh);
    workCtx.drawImage(sourceCanvas, 0, 0, sw, sh);

    const imgData = workCtx.getImageData(0, 0, sw, sh);
    const pixels = imgData.data;

    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < sh; y++) {
      const rowOffset = y * sw * 4;
      for (let x = 0; x < sw; x++) {
        const alpha = pixels[rowOffset + x * 4 + 3];
        if (alpha > 4) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return null;
    }

    const pad = Math.max(0, Math.round(padding));
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const ex = Math.min(sw - 1, maxX + pad);
    const ey = Math.min(sh - 1, maxY + pad);
    const cropW = Math.max(1, ex - sx + 1);
    const cropH = Math.max(1, ey - sy + 1);

    const scale =
      maxDimension && maxDimension > 0 && Math.max(cropW, cropH) > maxDimension
        ? maxDimension / Math.max(cropW, cropH)
        : 1;
    const outW = Math.max(1, Math.round(cropW * scale));
    const outH = Math.max(1, Math.round(cropH * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return sourceCanvas.toDataURL('image/png');
    }

    outCtx.clearRect(0, 0, outW, outH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(workCanvas, sx, sy, cropW, cropH, 0, 0, outW, outH);
    return outCanvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Renders only the visible 3D mesh objects of a scene onto a transparent canvas
 * (no background, no viewport box, no grid, no axes, no gizmos) and crops to a clean PNG.
 */
export function renderObjectsSceneTransparentPng(
  objects: SceneObjectData[],
  materials: MaterialAsset[] = [],
  options?: {
    width?: number;
    height?: number;
    padding?: number;
    cameraPosition?: [number, number, number];
    cameraTarget?: [number, number, number];
  },
): string | null {
  if (typeof document === 'undefined' || objects.length === 0) return null;

  const width = Math.max(64, options?.width ?? 1280);
  const height = Math.max(64, options?.height ?? 960);
  const padding = options?.padding ?? 28;

  let renderer: THREE.WebGLRenderer | null = null;
  let envRenderTarget: THREE.WebGLRenderTarget | null = null;
  const geometries: THREE.BufferGeometry[] = [];
  const threeMaterials: THREE.Material[] = [];

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.background = null;
    scene.fog = null;

    const pmrem = new THREE.PMREMGenerator(renderer);
    envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRenderTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.01, 5000);
    camera.up.set(0, 0, 1);

    const hemi = new THREE.HemisphereLight('#f2f6ff', '#262b34', 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.75);
    keyLight.position.set(6, -7, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#9ec7ff', 0.65);
    rimLight.position.set(-7, 6, 4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#ffe8cc', 0.35);
    fillLight.position.set(0, 8, -4);
    scene.add(fillLight);

    const group = new THREE.Group();
    const box = new THREE.Box3();
    let hasGeometry = false;

    for (const obj of objects) {
      if (obj.objectType !== 'mesh' || !obj.visible) continue;
      if (!obj.mesh || obj.mesh.vertices.length === 0 || obj.mesh.faces.length === 0) continue;

      const editable = EditableMesh.fromJSON(obj.mesh);
      const tri = editable.buildTriangulatedData(obj.shading ?? 'flat');
      if (tri.positions.length === 0) continue;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(tri.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(tri.normals, 3));
      geometries.push(geo);

      const matAsset = resolveObjectMaterial(obj, materials);
      const opacity = typeof matAsset.opacity === 'number' ? matAsset.opacity : 1;
      const mat = new THREE.MeshStandardMaterial({
        color: matAsset.baseColor,
        metalness: matAsset.metallic,
        roughness: matAsset.roughness,
        transparent: opacity < 1,
        opacity,
        emissive: matAsset.emissiveColor
          ? new THREE.Color(matAsset.emissiveColor)
          : new THREE.Color(0x000000),
        emissiveIntensity: matAsset.emissiveIntensity ?? 0,
        side: THREE.DoubleSide,
      });
      threeMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...obj.transform.position);
      mesh.rotation.set(...obj.transform.rotation);
      mesh.scale.set(...obj.transform.scale);
      mesh.updateMatrixWorld(true);
      group.add(mesh);

      const meshBox = new THREE.Box3().setFromObject(mesh);
      if (!meshBox.isEmpty()) {
        box.union(meshBox);
        hasGeometry = true;
      }
    }

    if (!hasGeometry || box.isEmpty()) {
      return null;
    }

    scene.add(group);

    if (options?.cameraPosition && options?.cameraTarget) {
      camera.position.set(...options.cameraPosition);
      camera.lookAt(...options.cameraTarget);
      const dist = camera.position.distanceTo(new THREE.Vector3(...options.cameraTarget));
      camera.near = Math.max(0.001, dist * 0.01);
      camera.far = Math.max(500, dist * 14);
    } else {
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const radius = Math.max(0.25, size.length() * 0.5);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const dist = (radius / Math.sin(fovRad * 0.5)) * 1.15;

      const dir = new THREE.Vector3(0.72, -0.78, 0.54).normalize();
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.near = Math.max(0.001, dist * 0.01);
      camera.far = Math.max(500, dist * 14);
      camera.lookAt(center);
    }
    camera.updateProjectionMatrix();

    renderer.clear();
    renderer.render(scene, camera);
    return cropCanvasToTransparentPng(canvas, padding);
  } catch {
    return null;
  } finally {
    for (const geo of geometries) geo.dispose();
    for (const mat of threeMaterials) mat.dispose();
    envRenderTarget?.dispose();
    renderer?.dispose();
  }
}

export function renderProjectSceneTransparentPng(
  project: ProjectData,
  options?: {
    width?: number;
    height?: number;
    padding?: number;
  },
): string | null {
  const activeScene = getActiveScene(project);
  const evaluated = evaluateObjectsForExport(
    activeScene.objects,
    activeScene.objects,
  );
  return renderObjectsSceneTransparentPng(
    evaluated,
    project.materials ?? [],
    options,
  );
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const base64 = parts[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

