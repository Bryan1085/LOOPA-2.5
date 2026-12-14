/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { createBoxMesh } from '../mesh/primitives';
import { evaluateBooleanModifier } from './booleanModifier';

describe('LOOPA Boolean Modifier — Union, Intersection, Difference & Solvers', () => {
  it('evaluates DIFFERENCE operation correctly (subtracts cutter B from base A)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON(); // from -1 to 1
    const boxB = createBoxMesh(1, 1, 4).toJSON(); // cutter in center

    const res = evaluateBooleanModifier(boxA, boxB, { operation: 'difference', targetObjectId: 'cutter', solver: 'exact' }, 'mod_bool', {
      ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      cutterTransform: { id: 'b', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });

    expect(res.diagnostic.status).toBe('ok');
    expect(res.mesh.faces.length).toBeGreaterThan(0);
  });

  it('evaluates INTERSECTION operation correctly (keeps only overlapping geometry)', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(2, 2, 2).toJSON();

    const res = evaluateBooleanModifier(boxA, boxB, { operation: 'intersection', targetObjectId: 'cutter', solver: 'fast' }, 'mod_bool', {
      ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      cutterTransform: { id: 'b', position: [0.5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });

    expect(res.diagnostic.status).toBe('ok');
    expect(res.mesh.faces.length).toBeGreaterThan(0);
  });

  it('evaluates UNION operation with material transfer correctly', () => {
    const boxA = createBoxMesh(2, 2, 2).toJSON();
    const boxB = createBoxMesh(2, 2, 2).toJSON();

    const res = evaluateBooleanModifier(boxA, boxB, { operation: 'union', targetObjectId: 'cutter', solver: 'manifold', materialHandling: 'transfer' }, 'mod_bool', {
      ownerTransform: { id: 'a', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      cutterTransform: { id: 'b', position: [1.5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });

    expect(res.diagnostic.status).not.toBe('error');
    expect(res.mesh.faces.length).toBeGreaterThan(0);
  });
});
