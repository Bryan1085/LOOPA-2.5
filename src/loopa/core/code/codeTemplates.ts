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
  {
    id: 'js-christmas-scene',
    name: 'Escena Navideña (JS)',
    language: 'javascript',
    description: 'Escena invernal con árbol de Navidad, guirnalda, esferas, muñeco de nieve, regalos, bastones y cabaña usando lathe, sweep, loft y displace.',
    code: `function build(loopa) {
  const objects = [];

  // 1. Terreno nevado orgánico
  const ground = loopa.mesh.createGrid(10.5, 10.5, 28, 28);
  loopa.mesh.displace(ground, 0.22, 0.55, 7);
  for (const v of ground.vertices) {
    const r = Math.hypot(v.x, v.y);
    if (r < 2.2) v.z *= r / 2.2;
    v.z = Math.max(-0.08, v.z);
  }
  objects.push({ name: 'Nieve Base', mesh: ground, color: '#eef4fb', roughness: 0.88, metalness: 0.02, shading: 'smooth' });

  // 2. Tronco torneado y maceta del árbol
  const trunk = loopa.mesh.lathe([[0.36, 0], [0.32, 0.35], [0.24, 0.7], [0.2, 1.3], [0, 1.35]], 18);
  objects.push({ name: 'Tronco Árbol', mesh: trunk, color: '#6b4226', roughness: 0.85, shading: 'smooth' });

  // 3. Copas de pino en 5 niveles con relieve orgánico
  const tiers = [
    { r: 1.55, h: 1.35, z: 1.25 },
    { r: 1.32, h: 1.25, z: 2.0 },
    { r: 1.08, h: 1.15, z: 2.75 },
    { r: 0.82, h: 1.0, z: 3.45 },
    { r: 0.54, h: 0.85, z: 4.08 }
  ];
  const foliageMeshes = tiers.map((t, idx) => {
    const c = loopa.mesh.createCone(t.r, t.h, 22);
    loopa.mesh.displace(c, 0.045, 2.8, idx + 3);
    loopa.mesh.translate(c, 0, 0, t.z);
    return c;
  });
  objects.push({ name: 'Pino Navideño', mesh: loopa.mesh.merge(foliageMeshes), color: '#166534', roughness: 0.78, shading: 'flat' });

  // 4. Estrella dorada en la cima
  const star = loopa.mesh.createEmpty();
  const front = loopa.mesh.addVertex(star, 0, 0.12, 4.68).id;
  const back = loopa.mesh.addVertex(star, 0, -0.12, 4.68).id;
  const starRing = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const rad = i % 2 === 0 ? 0.36 : 0.15;
    starRing.push(loopa.mesh.addVertex(star, Math.cos(a) * rad, 0, 4.68 + Math.sin(a) * rad).id);
  }
  for (let i = 0; i < 10; i++) {
    const ni = (i + 1) % 10;
    loopa.mesh.addFace(star, [front, starRing[i], starRing[ni]]);
    loopa.mesh.addFace(star, [back, starRing[ni], starRing[i]]);
  }
  objects.push({ name: 'Estrella Cima', mesh: star, color: '#fbbf24', roughness: 0.2, metalness: 0.85, shading: 'flat' });

  // 5. Guirnalda en espiral alrededor del árbol (sweep)
  const garlandPath = [];
  for (let i = 0; i <= 56; i++) {
    const t = i / 56;
    const angle = t * Math.PI * 8.5;
    const z = 0.75 + t * 3.55;
    const r = loopa.math.lerp(1.52, 0.26, t) + 0.05;
    garlandPath.push([Math.cos(angle) * r, Math.sin(angle) * r, z]);
  }
  const garland = loopa.mesh.sweep(garlandPath, 0.045, 8, false);
  objects.push({ name: 'Guirnalda Dorada', mesh: garland, color: '#f59e0b', roughness: 0.25, metalness: 0.8, shading: 'smooth' });

  // 6. Esferas navideñas (lathe)
  const redBaubles = [];
  const goldBaubles = [];
  for (let i = 0; i < 18; i++) {
    const t = (i + 0.5) / 18;
    const a = i * 2.399;
    const z = 0.9 + t * 3.1;
    const r = loopa.math.lerp(1.46, 0.34, t);
    const orb = loopa.mesh.createUVSphere(0.11, 12, 10);
    loopa.mesh.translate(orb, Math.cos(a) * r, Math.sin(a) * r, z);
    if (i % 2 === 0) redBaubles.push(orb);
    else goldBaubles.push(orb);
  }
  objects.push({ name: 'Esferas Rojas', mesh: loopa.mesh.merge(redBaubles), color: '#dc2626', roughness: 0.18, metalness: 0.72, shading: 'smooth' });
  objects.push({ name: 'Esferas Doradas', mesh: loopa.mesh.merge(goldBaubles), color: '#fde047', roughness: 0.16, metalness: 0.85, shading: 'smooth' });

  // 7. Muñeco de nieve (lathe + sombrero + nariz + bufanda)
  const snowman = loopa.mesh.lathe([
    [0, 0.02], [0.48, 0.1], [0.54, 0.42], [0.36, 0.76],
    [0.4, 1.0], [0.38, 1.24], [0.22, 1.42],
    [0.29, 1.62], [0.26, 1.84], [0, 1.94]
  ], 20);
  loopa.mesh.translate(snowman, -2.5, -1.2, 0);
  objects.push({ name: 'Muñeco de Nieve', mesh: snowman, color: '#f8fafc', roughness: 0.7, shading: 'smooth' });

  const hat = loopa.mesh.lathe([[0.36, 1.88], [0.36, 1.94], [0.22, 1.95], [0.24, 2.32], [0, 2.33]], 18);
  loopa.mesh.translate(hat, -2.5, -1.2, 0);
  objects.push({ name: 'Sombrero Muñeco', mesh: hat, color: '#1e293b', roughness: 0.65, shading: 'smooth' });

  const nose = loopa.mesh.createCone(0.055, 0.24, 10);
  loopa.mesh.rotate(nose, 90, 0, 0);
  loopa.mesh.translate(nose, -2.5, -1.56, 1.68);
  objects.push({ name: 'Nariz Zanahoria', mesh: nose, color: '#f97316', roughness: 0.5, shading: 'smooth' });

  const scarf = loopa.mesh.createTorus(0.26, 0.06, 18, 10);
  loopa.mesh.translate(scarf, -2.5, -1.2, 1.44);
  objects.push({ name: 'Bufanda Muñeco', mesh: scarf, color: '#dc2626', roughness: 0.75, shading: 'smooth' });

  // 8. Regalos alrededor del árbol
  const gifts = [
    { pos: [1.1, -1.2, 0.25], size: [0.55, 0.55, 0.5], color: '#dc2626', rot: 18 },
    { pos: [-1.15, -1.0, 0.22], size: [0.48, 0.48, 0.44], color: '#2563eb', rot: -25 },
    { pos: [0.35, -1.55, 0.18], size: [0.4, 0.4, 0.36], color: '#16a34a', rot: 12 },
    { pos: [-0.45, 1.3, 0.24], size: [0.5, 0.45, 0.48], color: '#9333ea', rot: 32 }
  ];
  const ribbons = [];
  gifts.forEach((g, idx) => {
    const box = loopa.mesh.createBox(g.size[0], g.size[1], g.size[2]);
    loopa.mesh.rotate(box, 0, 0, g.rot);
    loopa.mesh.translate(box, g.pos[0], g.pos[1], g.pos[2]);
    objects.push({ name: 'Regalo ' + (idx + 1), mesh: box, color: g.color, roughness: 0.42 });

    const r1 = loopa.mesh.createBox(g.size[0] + 0.03, 0.08, g.size[2] + 0.03);
    const r2 = loopa.mesh.createBox(0.08, g.size[1] + 0.03, g.size[2] + 0.03);
    const rib = loopa.mesh.merge([r1, r2]);
    loopa.mesh.rotate(rib, 0, 0, g.rot);
    loopa.mesh.translate(rib, g.pos[0], g.pos[1], g.pos[2]);
    ribbons.push(rib);
  });
  objects.push({ name: 'Lazos de Regalos', mesh: loopa.mesh.merge(ribbons), color: '#fbbf24', roughness: 0.25, metalness: 0.7 });

  // 9. Bastones de caramelo (sweep + mirror)
  const canePath = [[0, 0, 0], [0, 0, 0.65], [0.05, 0, 0.82], [0.16, 0, 0.87], [0.26, 0, 0.8], [0.29, 0, 0.68]];
  const cane = loopa.mesh.sweep(canePath, 0.055, 10, false);
  loopa.mesh.translate(cane, 2.0, -0.4, 0);
  const canes = loopa.mesh.mirror(cane, 'y', true);
  objects.push({ name: 'Bastones Caramelo', mesh: canes, color: '#ef4444', roughness: 0.3, shading: 'smooth' });

  // 10. Cabaña invernal al fondo (loft techo + chimenea + ventana iluminada)
  const cabinBody = loopa.mesh.createBox(2.2, 1.8, 1.35);
  loopa.mesh.translate(cabinBody, 2.7, 2.5, 0.68);
  objects.push({ name: 'Cabaña Madera', mesh: cabinBody, color: '#7c4a2d', roughness: 0.8 });

  const cabinRoof = loopa.mesh.loft([
    [[-1.35, -1.08, 1.3], [1.35, -1.08, 1.3], [1.35, 1.08, 1.3], [-1.35, 1.08, 1.3]],
    [[-1.35, -0.05, 2.25], [1.35, -0.05, 2.25], [1.35, 0.05, 2.25], [-1.35, 0.05, 2.25]]
  ], true);
  loopa.mesh.translate(cabinRoof, 2.7, 2.5, 0);
  objects.push({ name: 'Techo Nevado', mesh: cabinRoof, color: '#f1f5f9', roughness: 0.82 });

  const chimney = loopa.mesh.createBox(0.36, 0.36, 0.85);
  loopa.mesh.translate(chimney, 3.3, 2.9, 2.05);
  objects.push({ name: 'Chimenea', mesh: chimney, color: '#991b1b', roughness: 0.85 });

  const glowWindow = loopa.mesh.createBox(0.55, 0.08, 0.55);
  loopa.mesh.translate(glowWindow, 2.7, 1.58, 0.72);
  objects.push({ name: 'Ventana Cálida', mesh: glowWindow, color: '#fde047', roughness: 0.15 });

  return { title: 'Escena Navideña', objects };
}`,
  },
];

export function getDefaultTemplateForLanguage(language: CodeEditorLanguage): CodeTemplate {
  return (
    LOOPA_CODE_TEMPLATES.find((t) => t.language === language) ??
    LOOPA_CODE_TEMPLATES[0]
  );
}
