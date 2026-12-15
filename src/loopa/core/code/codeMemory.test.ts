import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearCodeMemory,
  loadCodeMemory,
  rememberAcceptedNode,
  toCodeMemoryExamples,
} from './codeMemory';
import { BUILTIN_CUSTOM_NODE_EXAMPLES } from '../nodes/customNodeTypes';

describe('LOOPA CODE local memory', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('stores accepted node examples per project and clears them', () => {
    const pkg = BUILTIN_CUSTOM_NODE_EXAMPLES[0];
    rememberAcceptedNode('project-a', pkg, 'Crea una escalera', 'Escalera modular');

    expect(loadCodeMemory('project-a')).toHaveLength(1);
    expect(loadCodeMemory('project-b')).toHaveLength(0);
    expect(toCodeMemoryExamples(loadCodeMemory('project-a'))[0]).toEqual({
      name: pkg.name,
      summary: 'Escalera modular',
      code: pkg.code,
    });

    clearCodeMemory('project-a');
    expect(loadCodeMemory('project-a')).toHaveLength(0);
  });

  it('reports corrupt persisted memory instead of silently discarding it', () => {
    window.localStorage.setItem('loopa_code_memory_v1:project-a', '{invalid');
    expect(() => loadCodeMemory('project-a')).toThrow();
  });
});
