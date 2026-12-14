import { describe, expect, it } from 'vitest';
import { createPrimitiveMesh } from '../mesh/primitives';
import { parseModelSpecJson } from './modelSpec';

describe('parseModelSpecJson', () => {
  it('reads a downloaded external AI spec', () => {
    const result = parseModelSpecJson(
      JSON.stringify({
        name: 'Caja para cables',
        units: 'mm',
        dimensions: { width: 120, depth: 80, height: 40 },
      }),
    );

    expect(result).toEqual({
      name: 'Caja para cables',
      units: 'mm',
      width: 120,
      depth: 80,
      height: 40,
    });
  });

  it('unwraps a complete chat response and converts centimeters', () => {
    const result = parseModelSpecJson(
      JSON.stringify({
        ready: true,
        spec: {
          objective: 'Caja de almacenamiento',
          units: 'cm',
          dimensions: { width: 12, depth: 8, height: 4 },
        },
      }),
    );

    expect(result.name).toBe('Caja de almacenamiento');
    expect(result.width).toBe(120);
    expect(result.depth).toBe(80);
    expect(result.height).toBe(40);
  });

  it('rejects missing or invalid dimensions', () => {
    expect(() =>
      parseModelSpecJson(
        JSON.stringify({
          units: 'mm',
          dimensions: { width: 120, depth: 80 },
        }),
      ),
    ).toThrow('width, depth y height');
  });
});

describe('createPrimitiveMesh rectangular cube', () => {
  it('creates exact width, depth and height', () => {
    const mesh = createPrimitiveMesh('cube', {
      width: 120,
      depth: 80,
      height: 40,
    });
    const xs = mesh.vertices.map((vertex) => vertex.position[0]);
    const ys = mesh.vertices.map((vertex) => vertex.position[1]);
    const zs = mesh.vertices.map((vertex) => vertex.position[2]);

    expect(Math.max(...xs) - Math.min(...xs)).toBe(120);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(80);
    expect(Math.max(...zs) - Math.min(...zs)).toBe(40);
  });
});
