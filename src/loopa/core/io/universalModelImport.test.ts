import { describe, expect, it } from 'vitest';
import { importUniversal3dModelFile } from './universalModelImport';

describe('universalModelImport', () => {
  it('imports an OBJ file and normalizes base alignment cleanly', async () => {
    const objContent = [
      'o Jarron',
      'v -0.5 0 -0.5',
      'v 0.5 0 -0.5',
      'v 0.5 2 -0.5',
      'v -0.5 2 -0.5',
      'v -0.5 0 0.5',
      'v 0.5 0 0.5',
      'v 0.5 2 0.5',
      'v -0.5 2 0.5',
      'f 1 2 3 4',
      'f 5 6 7 8',
      'f 1 2 6 5',
      'f 2 3 7 6',
      'f 3 4 8 7',
      'f 4 1 5 8',
    ].join('\n');

    const file = new File([objContent], 'jarron_prueba.obj', {
      type: 'text/plain',
    });

    const result = await importUniversal3dModelFile(file);
    expect(result.name).toBe('jarron_prueba');
    expect(result.extension).toBe('obj');
    expect(result.vertexCount).toBe(8);
    expect(result.faceCount).toBe(6);
    // Tall Y axis (height 2) should be rotated upright to Z axis
    expect(result.boundsSize[2]).toBeGreaterThan(1.5);
  });

  it('imports an ASCII STL file cleanly', async () => {
    const stlAscii = [
      'solid test_tri',
      '  facet normal 0 0 1',
      '    outer loop',
      '      vertex 0 0 0',
      '      vertex 1 0 0',
      '      vertex 0 1 0',
      '    endloop',
      '  endfacet',
      'endsolid test_tri',
    ].join('\n');

    const file = new File([stlAscii], 'pieza_soporte.stl', {
      type: 'application/octet-stream',
    });

    const result = await importUniversal3dModelFile(file);
    expect(result.name).toBe('pieza_soporte');
    expect(result.extension).toBe('stl');
    expect(result.vertexCount).toBe(3);
    expect(result.faceCount).toBe(1);
  });

  it('rejects unsupported file extensions clearly', async () => {
    const file = new File(['abc'], 'archivo.txt', { type: 'text/plain' });
    await expect(importUniversal3dModelFile(file)).rejects.toThrow(
      /no soportado/i,
    );
  });
});
