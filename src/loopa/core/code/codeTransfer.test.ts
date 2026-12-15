import { describe, expect, it } from 'vitest';
import { generateLocalGeometry } from './localGeometryGenerator';
import { parseLoopaCodeModel, serializeLoopaCodeModel } from './codeTransfer';

describe('LOOPA CODE model transfer', () => {
  it('round-trips model geometry and editable parts', () => {
    const original = generateLocalGeometry('Crea un vehículo');
    const imported = parseLoopaCodeModel(serializeLoopaCodeModel(original));

    expect(imported.name).toBe(original.name);
    expect(imported.mesh).toEqual(original.mesh);
    expect(imported.parts).toEqual(original.parts);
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
