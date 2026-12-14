import { describe, expect, it } from 'vitest';
import { createCompanionPointLight } from './CompanionViewport';
import type { CompanionObjectSummary } from './protocol';

function createLightSummary(): CompanionObjectSummary {
  return {
    id: 'light-1',
    name: 'Point Light',
    objectType: 'light',
    collectionId: 'collection-1',
    visible: true,
    locked: false,
    shading: 'flat',
    transform: {
      position: [2, -1, 4],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
    vertexCount: 0,
    edgeCount: 0,
    faceCount: 0,
    modifiers: [],
    isProcedural: false,
    light: {
      lightType: 'point',
      color: '#ff9900',
      intensity: 22,
      distance: 12,
      enabled: true,
      showIcon: true,
    },
    material: {
      color: '#ffffff',
      roughness: 0.5,
      metalness: 0,
      opacity: 1,
      emissiveColor: '#000000',
      emissiveIntensity: 0,
      ior: 1.5,
      specular: 0.5,
    },
  };
}

describe('Companion point-light viewport', () => {
  it('creates and positions a point light from the remote summary', () => {
    const light = createCompanionPointLight(createLightSummary());

    expect(light).not.toBeNull();
    expect(light?.visible).toBe(true);
    expect(light?.color.getHexString()).toBe('ff9900');
    expect(light?.intensity).toBe(22);
    expect(light?.distance).toBe(12);
    expect(light?.position.toArray()).toEqual([2, -1, 4]);
  });
});
