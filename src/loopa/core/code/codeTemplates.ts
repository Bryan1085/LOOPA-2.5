/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CodeEditorLanguage } from './codeGeometryTypes';

export interface CodeTemplate {
  id: string;
  name: string;
  language: CodeEditorLanguage;
  description: string;
  code: string;
}

export const LOOPA_CODE_TEMPLATES: CodeTemplate[] = [
  {
    id: 'json-table',
    name: 'Mesa Arquitectónica (JSON)',
    language: 'json',
    description: 'Ensamblaje multiparte con tablero y 4 patas en formato JSON.',
    code: `{
  "name": "Mesa Arquitectónica",
  "units": "m",
  "objects": [
    {
      "name": "Tablero",
      "type": "box",
      "width": 2.4,
      "depth": 1.2,
      "height": 0.1,
      "position": [0, 0, 0.85],
      "color": "#c98a5b",
      "roughness": 0.55
    },
    {
      "name": "Pata Delantera Izquierda",
      "type": "box",
      "width": 0.1,
      "depth": 0.1,
      "height": 0.8,
      "position": [-1.05, -0.48, 0.4],
      "color": "#3f4654",
      "metalness": 0.6
    },
    {
      "name": "Pata Delantera Derecha",
      "type": "box",
      "width": 0.1,
      "depth": 0.1,
      "height": 0.8,
      "position": [1.05, -0.48, 0.4],
      "color": "#3f4654",
      "metalness": 0.6
    },
    {
      "name": "Pata Trasera Izquierda",
      "type": "box",
      "width": 0.1,
      "depth": 0.1,
      "height": 0.8,
      "position": [-1.05, 0.48, 0.4],
      "color": "#3f4654",
      "metalness": 0.6
    },
    {
      "name": "Pata Trasera Derecha",
      "type": "box",
      "width": 0.1,
      "depth": 0.1,
      "height": 0.8,
      "position": [1.05, 0.48, 0.4],
      "color": "#3f4654",
      "metalness": 0.6
    }
  ]
}`,
  },
  {
    id: 'json-pavilion',
    name: 'Pabellón Clásico (JSON)',
    language: 'json',
    description: 'Plataforma, cuatro columnas cilíndricas y cubierta cónica.',
    code: `{
  "name": "Pabellón Clásico",
  "units": "m",
  "objects": [
    {
      "name": "Base",
      "type": "cylinder",
      "radius": 2.2,
      "height": 0.24,
      "segments": 24,
      "position": [0, 0, 0.12],
      "color": "#cbd5e1"
    },
    {
      "name": "Columna NO",
      "type": "cylinder",
      "radius": 0.16,
      "height": 2.0,
      "segments": 16,
      "position": [-1.2, 1.2, 1.24],
      "color": "#e2e8f0"
    },
    {
      "name": "Columna NE",
      "type": "cylinder",
      "radius": 0.16,
      "height": 2.0,
      "segments": 16,
      "position": [1.2, 1.2, 1.24],
      "color": "#e2e8f0"
    },
    {
      "name": "Columna SO",
      "type": "cylinder",
      "radius": 0.16,
      "height": 2.0,
      "segments": 16,
      "position": [-1.2, -1.2, 1.24],
      "color": "#e2e8f0"
    },
    {
      "name": "Columna SE",
      "type": "cylinder",
      "radius": 0.16,
      "height": 2.0,
      "segments": 16,
      "position": [1.2, -1.2, 1.24],
      "color": "#e2e8f0"
    },
    {
      "name": "Cúpula",
      "type": "cone",
      "radius": 2.4,
      "height": 1.1,
      "segments": 24,
      "position": [0, 0, 2.79],
      "color": "#38bdf8"
    }
  ]
}`,
  },
  {
    id: 'js-spiral-stairs',
    name: 'Escalera Espiral (JS)',
    language: 'javascript',
    description: 'Genera una escalera de caracol paramétrica con eje central.',
    code: `function build(loopa) {
  const steps = 18;
  const radius = 1.6;
  const stepHeight = 0.22;
  const parts = [];

  const pole = loopa.mesh.createCylinder(0.18, steps * stepHeight + 0.4, 16, true);
  loopa.mesh.translate(pole, 0, 0, (steps * stepHeight) / 2);
  parts.push({ name: 'Eje Central', mesh: pole, color: '#64748b', shading: 'smooth' });

  for (let i = 0; i < steps; i++) {
    const angleDeg = i * 20;
    const rad = loopa.math.degToRad(angleDeg);
    const step = loopa.mesh.createBox(1.4, 0.48, 0.08);
    loopa.mesh.rotate(step, 0, 0, angleDeg);
    loopa.mesh.translate(
      step,
      Math.cos(rad) * (radius * 0.55),
      Math.sin(rad) * (radius * 0.55),
      0.16 + i * stepHeight
    );
    parts.push({ name: 'Peldaño ' + (i + 1), mesh: step, color: '#d4a373' });
  }

  return { title: 'Escalera Espiral', objects: parts };
}`,
  },
  {
    id: 'js-wave-grid',
    name: 'Superficie Ondulada (JS)',
    language: 'javascript',
    description: 'Malla paramétrica con ondas matemáticas en el eje Z.',
    code: `function build(loopa) {
  const mesh = loopa.mesh.createGrid(4.5, 4.5, 28, 28);
  for (const v of mesh.vertices) {
    const dist = Math.hypot(v.x, v.y);
    v.z = Math.cos(dist * 2.4) * 0.42 * Math.exp(-dist * 0.25);
  }
  return {
    title: 'Superficie Ondulada',
    objects: [
      { name: 'Onda Radial', mesh, color: '#38bdf8', shading: 'smooth' }
    ]
  };
}`,
  },
];

export function getDefaultTemplateForLanguage(language: CodeEditorLanguage): CodeTemplate {
  return (
    LOOPA_CODE_TEMPLATES.find((t) => t.language === language) ??
    LOOPA_CODE_TEMPLATES[0]
  );
}
