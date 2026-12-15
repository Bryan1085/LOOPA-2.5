import { describe, expect, it } from 'vitest';
import {
  applyLocalGeometryEdit,
  generateLocalGeometry,
} from './localGeometryGenerator';

describe('LOOPA CODE local geometry generator', () => {
  it('creates a requested primitive at the requested dimensions', () => {
    const design = generateLocalGeometry('Crea un cubo de 3 unidades');

    expect(design.name).toBe('Cubo');
    expect(design.mesh.vertices).toHaveLength(8);
    expect(design.mesh.faces).toHaveLength(6);
    expect(design.mesh.vertices.map((vertex) => vertex.position[0])).toContain(1.5);
    expect(design.mesh.vertices.map((vertex) => vertex.position[0])).toContain(-1.5);
    expect(JSON.parse(design.code).generador).toBe('LOOPA local');
  });

  it('uses three explicit dimensions for a rectangular box', () => {
    const design = generateLocalGeometry('Crea una caja de 3x2x1');
    const bounds = [0, 1, 2].map((axis) => {
      const positions = design.mesh.vertices.map((vertex) => vertex.position[axis]);
      return [Math.min(...positions), Math.max(...positions)];
    });

    expect(bounds).toEqual([
      [-1.5, 1.5],
      [-1, 1],
      [-0.5, 0.5],
    ]);
  });

  it('assembles a multi-part furniture design for the 3D viewer', () => {
    const design = generateLocalGeometry('Crea una mesa redonda');

    expect(design.name).toBe('Mesa redonda');
    expect(design.mesh.faces.length).toBeGreaterThan(6);
    expect(design.mesh.vertices.every((vertex) =>
      vertex.position.every(Number.isFinite),
    )).toBe(true);
    expect(JSON.parse(design.code).partes).toHaveLength(5);
  });

  it('creates local recipes for a Christmas tree and a staircase', () => {
    const tree = generateLocalGeometry('Crea un árbol navideño');
    const stairs = generateLocalGeometry('Crea una escalera de 4 peldaños');
    const dog = generateLocalGeometry('Hazme un perro');
    const vehicle = generateLocalGeometry('Crea un vehículo');

    expect(tree.name).toBe('Árbol');
    expect(JSON.parse(tree.code).partes).toHaveLength(4);
    expect(JSON.parse(stairs.code).partes).toHaveLength(4);
    expect(dog.name).toBe('Perro');
    expect(JSON.parse(dog.code).partes).toHaveLength(11);
    expect(vehicle.name).toBe('Vehículo');
    expect(JSON.parse(vehicle.code).partes).toHaveLength(8);
  });

  it('reports unsupported prompts instead of silently substituting a shape', () => {
    expect(() => generateLocalGeometry('Crea un dragón mecánico')).toThrow(
      /Aún no reconozco ese diseño/,
    );
  });

  it('adds and removes tagged components without rebuilding unrelated geometry', () => {
    const vehicle = generateLocalGeometry('Crea un vehículo');
    const withoutWheels = applyLocalGeometryEdit(vehicle, 'Quita las ruedas');

    expect(withoutWheels?.parts.filter((part) => part.component === 'wheel')).toHaveLength(0);
    expect(withoutWheels?.parts).toHaveLength(vehicle.parts.length - 4);

    const withWheels = applyLocalGeometryEdit(withoutWheels!, 'Agrega las ruedas');
    expect(withWheels?.parts.filter((part) => part.component === 'wheel')).toHaveLength(4);
    expect(withWheels?.id).toBe(vehicle.id);
  });

  it('adds a separate primitive and reports unsupported component edits', () => {
    const table = generateLocalGeometry('Crea una mesa');
    const updated = applyLocalGeometryEdit(table, 'Agrega una esfera');

    expect(updated?.parts).toHaveLength(table.parts.length + 1);
    expect(updated?.parts.at(-1)?.shape).toBe('uv_sphere');
    expect(() => applyLocalGeometryEdit(table, 'Quita las ruedas')).toThrow(
      /no tiene wheel/,
    );
  });

  it('scales all parts and allows replacing the current design', () => {
    const table = generateLocalGeometry('Crea una mesa');
    const enlarged = applyLocalGeometryEdit(table, 'Hazla más grande');
    const replacement = applyLocalGeometryEdit(table, 'Crea un perro');

    expect(enlarged?.parts[0].scale[0]).toBeCloseTo(table.parts[0].scale[0] * 1.2);
    expect(replacement?.name).toBe('Perro');
  });
});
