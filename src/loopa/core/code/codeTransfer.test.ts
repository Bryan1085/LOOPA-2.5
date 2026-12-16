import { describe, expect, it } from 'vitest';
import { generateLocalGeometry } from './localGeometryGenerator';
import { parseLoopaCodeModel, serializeLoopaCodeModel } from './codeTransfer';

describe('LOOPA CODE model transfer', () => {
  it('round-trips model geometry, editable parts, and procedural code metadata', () => {
    const original = generateLocalGeometry('Crea un vehículo');
    original.language = 'javascript';
    original.proceduralCode = 'function build(loopa){ return loopa.mesh.createCube(1); }';
    original.previewParts = [
      {
        id: 'part_1',
        name: 'Chasis',
        mesh: original.mesh,
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: '#ef4444',
        roughness: 0.3,
        metalness: 0.6,
        shading: 'smooth',
      },
    ];
    const imported = parseLoopaCodeModel(serializeLoopaCodeModel(original));

    expect(imported.name).toBe(original.name);
    expect(imported.mesh).toEqual(original.mesh);
    expect(imported.parts).toEqual(original.parts);
    expect(imported.language).toBe('javascript');
    expect(imported.proceduralCode).toBe(original.proceduralCode);
    expect(imported.previewParts).toHaveLength(1);
    expect(imported.previewParts?.[0].color).toBe('#ef4444');
  });

  it('rejects invalid formats and references to missing vertices', () => {
    expect(() => parseLoopaCodeModel('{"format":"other"}')).toThrow(
      /formato no es compatible/,
    );

    const packageData = JSON.parse(
      serializeLoopaCodeModel(generateLocalGeometry('Crea un cubo')),
    ) as { mesh: { faces: Array<{ vertexIds: string[] }> } };
    packageData.mesh.faces[0].vertexIds[0] = 'missing-vertex';
    expect(() => parseLoopaCodeModel(JSON.stringify(packageData))).toThrow(
      /formato no es compatible/,
    );
  });

  it('rejects oversized and malformed JSON instead of evaluating it', () => {
    expect(() => parseLoopaCodeModel('{')).toThrow(/JSON válido/);
    expect(() => parseLoopaCodeModel(' '.repeat(12_000_001))).toThrow(
      /límite de tamaño/,
    );
  });
});
