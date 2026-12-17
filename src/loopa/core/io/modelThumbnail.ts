import {
  createDefaultScene,
  createHierarchyId,
  createMaterialAsset,
  DEFAULT_MATERIAL_COLOR,
  DEFAULT_MATERIAL_METALLIC,
  DEFAULT_MATERIAL_NAME,
  DEFAULT_MATERIAL_ROUGHNESS,
  syncProjectMaterialsAndObjects,
  toMaterialSlot,
} from '../project/hierarchy';
import { MaterialAsset, ProjectData, SceneObjectData } from '../project/types';
import { ImportedMeshPart } from './objImport';
import { StlImportResult } from './stlImport';
import { renderObjectsSceneTransparentPng } from './pngExport';

/**
 * Generates an offscreen 3D transparent WebGL PNG thumbnail for an array of SceneObjectData
 * framed automatically around the combined bounding box in Z-up space.
 * Returns null cleanly if WebGL is unavailable (e.g., headless environments).
 */
export function generateOffscreenProjectThumbnail(
  objects: SceneObjectData[],
  materials: MaterialAsset[] = [],
  width = 512,
  height = 512,
): string | null {
  return renderObjectsSceneTransparentPng(objects, materials, {
    width,
    height,
    padding: 18,
  });
}

export function buildImportedModelProjectData(params: {
  projectName: string;
  folderId?: string | null;
  objParts?: ImportedMeshPart[];
  stlResult?: StlImportResult;
}): ProjectData {
  const now = Date.now();
  const baseScene = createDefaultScene('Scene', false);
  const collectionId = baseScene.activeCollectionId;

  const defaultMat = createMaterialAsset({
    id: 'mat_default',
    name: DEFAULT_MATERIAL_NAME,
    baseColor: DEFAULT_MATERIAL_COLOR,
    metallic: DEFAULT_MATERIAL_METALLIC,
    roughness: DEFAULT_MATERIAL_ROUGHNESS,
  });

  const materials: MaterialAsset[] = [defaultMat];
  const matByKey = new Map<string, MaterialAsset>();
  const objects: SceneObjectData[] = [];

  if (params.objParts && params.objParts.length > 0) {
    for (const part of params.objParts) {
      let assignedMat = defaultMat;
      if (part.materialInfo) {
        const existing = matByKey.get(part.materialInfo.key);
        if (existing) {
          assignedMat = existing;
        } else {
          const created = createMaterialAsset({
            name: part.materialInfo.name,
            baseColor: part.materialInfo.baseColor,
            metallic: part.materialInfo.metallic,
            roughness: part.materialInfo.roughness,
          });
          materials.push(created);
          matByKey.set(part.materialInfo.key, created);
          assignedMat = created;
        }
      }

      objects.push({
        id: createHierarchyId('obj'),
        name: part.name,
        objectType: 'mesh',
        primitiveType: 'custom',
        collectionId,
        visible: true,
        locked: false,
        transform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
        mesh: part.mesh.toJSON(),
        materialId: assignedMat.id,
        material: toMaterialSlot(assignedMat),
        shading: 'flat',
        modifiers: [],
      });
    }
  } else if (params.stlResult) {
    objects.push({
      id: createHierarchyId('obj'),
      name: params.stlResult.name,
      objectType: 'mesh',
      primitiveType: 'custom',
      collectionId,
      visible: true,
      locked: false,
      transform: {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      mesh: params.stlResult.mesh.toJSON(),
      materialId: defaultMat.id,
      material: toMaterialSlot(defaultMat),
      shading: 'flat',
      modifiers: [],
    });
  }

  const cleanName = params.projectName.trim() || 'Modelo Importado';
  const thumbnailDataUrl = generateOffscreenProjectThumbnail(objects, materials);

  const project: ProjectData = {
    version: 2,
    coordinateSystem: 'z-up',
    id: createHierarchyId('proj'),
    name: cleanName,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    folderId: params.folderId ?? null,
    thumbnailDataUrl,
    thumbnailUpdatedAt: thumbnailDataUrl ? now : undefined,
    activeSceneId: baseScene.id,
    materials,
    scenes: [
      {
        ...baseScene,
        objects,
      },
    ],
  };

  return syncProjectMaterialsAndObjects(project);
}
