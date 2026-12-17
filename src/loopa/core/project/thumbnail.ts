import { ProjectTemplateId } from './types';

function encodeSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const PROJECT_TEMPLATE_META: Record<
  ProjectTemplateId,
  {
    id: ProjectTemplateId;
    label: string;
    subtitle: string;
    defaultObjectName: string;
  }
> = {
  empty: {
    id: 'empty',
    label: 'Proyecto vacío',
    subtitle: 'Escena limpia lista para modelar desde cero',
    defaultObjectName: 'Sin objetos',
  },
  cube: {
    id: 'cube',
    label: 'Cubo',
    subtitle: 'Malla base cúbica de 2×2×2 m',
    defaultObjectName: 'Cubo',
  },
  uv_sphere: {
    id: 'uv_sphere',
    label: 'Esfera',
    subtitle: 'Esfera UV subdividida lista para esculpir',
    defaultObjectName: 'Esfera',
  },
  plane: {
    id: 'plane',
    label: 'Plano',
    subtitle: 'Superficie base horizontal para arquitectura o terreno',
    defaultObjectName: 'Plano',
  },
};

export function generateTemplateThumbnailDataUrl(
  templateId: ProjectTemplateId = 'empty',
): string {
  const defs = `
    <defs>
      <linearGradient id="amberFace" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#7def8e" stop-opacity="0.92" />
        <stop offset="100%" stop-color="#49b459" stop-opacity="0.88" />
      </linearGradient>
      <linearGradient id="slateTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#cbd5e1" />
        <stop offset="100%" stop-color="#94a3b8" />
      </linearGradient>
      <linearGradient id="slateRight" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#7a8494" />
        <stop offset="100%" stop-color="#515866" />
      </linearGradient>
      <linearGradient id="slateLeft" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#9aa3b2" />
        <stop offset="100%" stop-color="#697180" />
      </linearGradient>
    </defs>
  `;

  let subject = '';
  if (templateId === 'cube') {
    subject = `
      <ellipse cx="240" cy="242" rx="84" ry="18" fill="#000000" opacity="0.28" />
      <polygon points="240,68 328,116 240,164 152,116" fill="url(#slateTop)" stroke="#1f232b" stroke-width="1.5" />
      <polygon points="152,116 240,164 240,246 152,198" fill="url(#slateLeft)" stroke="#1f232b" stroke-width="1.5" />
      <polygon points="328,116 240,164 240,246 328,198" fill="url(#slateRight)" stroke="#1f232b" stroke-width="1.5" />
      <polygon points="240,68 328,116 328,198 240,246 152,198 152,116" fill="none" stroke="#5ecd6e" stroke-width="1.75" opacity="0.85" />
    `;
  } else if (templateId === 'uv_sphere') {
    subject = `
      <ellipse cx="240" cy="248" rx="82" ry="18" fill="#000000" opacity="0.28" />
      <defs>
        <radialGradient id="sphereGrad" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stop-color="#dce2ec" />
          <stop offset="55%" stop-color="#8b94a4" />
          <stop offset="100%" stop-color="#3c424f" />
        </radialGradient>
      </defs>
      <circle cx="240" cy="154" r="84" fill="url(#sphereGrad)" stroke="#5ecd6e" stroke-width="1.6" />
      <ellipse cx="240" cy="154" rx="84" ry="26" fill="none" stroke="#1e222a" stroke-width="1.2" opacity="0.55" />
      <ellipse cx="240" cy="154" rx="34" ry="84" fill="none" stroke="#1e222a" stroke-width="1.2" opacity="0.55" />
    `;
  } else if (templateId === 'plane') {
    subject = `
      <polygon points="240,122 384,180 240,242 96,180" fill="#000000" opacity="0.24" transform="translate(0, 14)" />
      <polygon points="240,114 384,172 240,234 96,172" fill="url(#slateTop)" stroke="#5ecd6e" stroke-width="2" />
      <line x1="168" y1="143" x2="312" y2="203" stroke="#1e222a" stroke-width="1.2" opacity="0.45" />
      <line x1="312" y1="143" x2="168" y2="203" stroke="#1e222a" stroke-width="1.2" opacity="0.45" />
    `;
  } else {
    subject = `
      <circle cx="240" cy="160" r="40" fill="none" stroke="#5ecd6e" stroke-width="2" stroke-dasharray="6 5" opacity="0.8" />
      <line x1="240" y1="160" x2="312" y2="160" stroke="#e05252" stroke-width="3" stroke-linecap="round" />
      <line x1="240" y1="160" x2="240" y2="88" stroke="#48bce8" stroke-width="3" stroke-linecap="round" />
      <line x1="240" y1="160" x2="196" y2="196" stroke="#52b852" stroke-width="3" stroke-linecap="round" />
      <circle cx="240" cy="160" r="5" fill="#5ecd6e" />
    `;
  }

  return encodeSvgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" width="480" height="320">${defs}${subject}</svg>`,
  );
}

export function encodeProjectThumbnailFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  targetWidth = 480,
  targetHeight = 320,
): string | null {
  if (typeof document === 'undefined') return null;
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (sw <= 0 || sh <= 0) return null;

  try {
    const out = document.createElement('canvas');
    out.width = targetWidth;
    out.height = targetHeight;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, targetWidth, targetHeight);

    const srcAspect = sw / sh;
    const dstAspect = targetWidth / targetHeight;
    let sx = 0;
    let sy = 0;
    let cropW = sw;
    let cropH = sh;

    if (srcAspect > dstAspect) {
      cropW = Math.round(sh * dstAspect);
      sx = Math.max(0, Math.floor((sw - cropW) / 2));
    } else if (srcAspect < dstAspect) {
      cropH = Math.round(sw / dstAspect);
      sy = Math.max(0, Math.floor((sh - cropH) / 2));
    }

    ctx.drawImage(
      sourceCanvas,
      sx,
      sy,
      cropW,
      cropH,
      0,
      0,
      targetWidth,
      targetHeight,
    );

    return out.toDataURL('image/png');
  } catch {
    return null;
  }
}
