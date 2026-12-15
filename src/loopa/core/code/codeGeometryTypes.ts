/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SerializedEditableMesh } from '../mesh/EditableMesh.ts';
import type { ObjectShadingMode, ObjectTransform } from '../project/types.ts';
import { checkForbiddenCodePatterns } from '../nodes/customNodeTypes.ts';

export type CodeEditorLanguage = 'json' | 'javascript';

export const CODE_MAX_PARTS = 64;
export const CODE_MAX_VERTICES = 45000;
export const CODE_MAX_FACES = 45000;
export const CODE_DEFAULT_TIMEOUT_MS = 900;

export interface CodeGeneratedPart {
  id: string;
  name: string;
  mesh: SerializedEditableMesh;
  transform: ObjectTransform;
  color?: string;
  roughness?: number;
  metalness?: number;
  shading?: ObjectShadingMode;
}

export interface CodeEvaluationStats {
  partCount: number;
  vertexCount: number;
  edgeCount: number;
  faceCount: number;
}

export interface CodeEvaluationResult {
  ok: boolean;
  language: CodeEditorLanguage;
  title: string;
  parts: CodeGeneratedPart[];
  errors: string[];
  warnings: string[];
  durationMs: number;
  stats: CodeEvaluationStats;
}

export function checkCodeEditorSecurity(code: string): string[] {
  if (!code || !code.trim()) {
    return ['El editor de código JavaScript está vacío.'];
  }
  return checkForbiddenCodePatterns(code);
}

export function computeCodeStats(parts: CodeGeneratedPart[]): CodeEvaluationStats {
  let vertexCount = 0;
  let edgeCount = 0;
  let faceCount = 0;
  for (const part of parts) {
    vertexCount += part.mesh.vertices.length;
    edgeCount += part.mesh.edges.length;
    faceCount += part.mesh.faces.length;
  }
  return {
    partCount: parts.length,
    vertexCount,
    edgeCount,
    faceCount,
  };
}
