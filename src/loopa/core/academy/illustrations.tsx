import React from 'react';
import type { StepDiagramId, TutorialIllustrationId } from './types';

export const TutorialModelIllustration: React.FC<{
  id: TutorialIllustrationId;
  className?: string;
}> = ({ id, className = 'w-full h-full' }) => {
  switch (id) {
    case 'donut':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <defs>
            <radialGradient id="ac-bg-donut" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stopColor="#263128" />
              <stop offset="100%" stopColor="#12161c" />
            </radialGradient>
            <linearGradient id="ac-dough" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e6a868" />
              <stop offset="100%" stopColor="#b9763b" />
            </linearGradient>
            <linearGradient id="ac-icing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f998bf" />
              <stop offset="100%" stopColor="#d9598d" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" rx="8" fill="url(#ac-bg-donut)" />
          <ellipse cx="80" cy="86" rx="44" ry="10" fill="#090b0f" opacity="0.55" />
          <path
            d="M32 58c0-20 21-34 48-34s48 14 48 34-21 31-48 31-48-11-48-31Zm32-2c0 6 7 11 16 11s16-5 16-11-7-10-16-10-16 4-16 10Z"
            fill="url(#ac-dough)"
          />
          <path
            d="M35 52c3-16 21-28 45-28s42 12 45 28c-4 8-12 4-17 10s-9-2-15 3-11-2-16 2-12-4-18 1-11-6-17-4c-4 1-6-6-7-12Zm29 1c0 6 7 11 16 11s16-5 16-11-7-10-16-10-16 4-16 10Z"
            fill="url(#ac-icing)"
          />
          <rect x="52" y="39" width="7" height="2.6" rx="1.3" transform="rotate(-18 52 39)" fill="#fde047" />
          <rect x="96" y="34" width="7" height="2.6" rx="1.3" transform="rotate(24 96 34)" fill="#5eead4" />
          <rect x="108" y="47" width="6.5" height="2.5" rx="1.2" transform="rotate(-32 108 47)" fill="#fef08a" />
          <rect x="46" y="51" width="6.5" height="2.5" rx="1.2" transform="rotate(28 46 51)" fill="#ffffff" />
          <rect x="78" y="29" width="6.5" height="2.5" rx="1.2" transform="rotate(8 78 29)" fill="#93c5fd" />
        </svg>
      );

    case 'coffee_mug':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#141820" />
          <ellipse cx="76" cy="91" rx="36" ry="8" fill="#090b0f" opacity="0.6" />
          <path
            d="M104 42h12c9 0 15 7 15 16s-6 17-15 17h-12"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M46 34h60v44c0 8-13 13-30 13s-30-5-30-13V34Z"
            fill="#e2e8f0"
          />
          <ellipse cx="76" cy="34" rx="30" ry="9" fill="#f8fafc" />
          <ellipse cx="76" cy="35" rx="24" ry="6.5" fill="#6f4324" />
          <path d="M64 21c-2-5 3-8 1-13M78 19c-2-5 3-7 1-12M90 22c-2-4 2-7 1-11" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.7" />
        </svg>
      );

    case 'bottle':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#131922" />
          <ellipse cx="80" cy="94" rx="26" ry="7" fill="#090b0f" opacity="0.6" />
          <path
            d="M71 17h18v12l11 14v45c0 4-9 6-20 6s-20-2-20-6V43l11-14V17Z"
            fill="#38bdf8"
            fillOpacity="0.45"
            stroke="#7dd3fc"
            strokeWidth="1.6"
          />
          <rect x="69" y="11" width="22" height="7" rx="2" fill="#5ecd6e" />
          <rect x="61" y="54" width="38" height="21" rx="2" fill="#e2e8f0" fillOpacity="0.88" />
          <line x1="67" y1="62" x2="93" y2="62" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="71" y1="68" x2="89" y2="68" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'simple_table':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#161920" />
          <ellipse cx="80" cy="92" rx="52" ry="9" fill="#090b0f" opacity="0.55" />
          <rect x="46" y="45" width="7" height="39" rx="1.5" fill="#7c4e2a" />
          <rect x="107" y="45" width="7" height="39" rx="1.5" fill="#7c4e2a" />
          <polygon points="28,42 80,26 132,42 80,58" fill="#d39659" />
          <polygon points="28,42 80,58 80,64 28,48" fill="#b4743c" />
          <polygon points="80,58 132,42 132,48 80,64" fill="#9a602e" />
          <rect x="37" y="51" width="8" height="40" rx="1.5" fill="#b4743c" />
          <rect x="115" y="51" width="8" height="40" rx="1.5" fill="#9a602e" />
          <rect x="76" y="61" width="8" height="33" rx="1.5" fill="#a86b35" />
        </svg>
      );

    case 'flower_pot':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#161a1e" />
          <ellipse cx="80" cy="94" rx="30" ry="7" fill="#090b0f" opacity="0.6" />
          <ellipse cx="80" cy="40" rx="28" ry="7" fill="#4a3122" />
          <path d="M80 40c-4-14-18-20-26-14 5 11 16 15 26 14Z" fill="#5ecd6e" />
          <path d="M80 40c4-16 18-22 27-15-5 12-17 16-27 15Z" fill="#46b557" />
          <path d="M80 40c0-15 0-24 2-29 7 8 7 20-2 29Z" fill="#7de38b" />
          <polygon points="52,47 108,47 98,92 62,92" fill="#c96b45" />
          <rect x="46" y="38" width="68" height="11" rx="3" fill="#df7c54" />
        </svg>
      );

    case 'flower':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#141a1d" />
          <path d="M80 46v50" stroke="#46b557" strokeWidth="5" strokeLinecap="round" />
          <path d="M80 76c-14-4-22-14-20-22 10 1 18 10 20 22Z" fill="#5ecd6e" />
          <ellipse cx="80" cy="24" rx="10" ry="15" fill="#f472b6" />
          <ellipse cx="80" cy="60" rx="10" ry="15" fill="#ec4899" />
          <ellipse cx="62" cy="42" rx="15" ry="10" fill="#f472b6" />
          <ellipse cx="98" cy="42" rx="15" ry="10" fill="#ec4899" />
          <ellipse cx="67" cy="29" rx="11" ry="11" fill="#f9a8d4" />
          <ellipse cx="93" cy="29" rx="11" ry="11" fill="#f472b6" />
          <ellipse cx="67" cy="55" rx="11" ry="11" fill="#f472b6" />
          <ellipse cx="93" cy="55" rx="11" ry="11" fill="#db2777" />
          <circle cx="80" cy="42" r="10" fill="#facc15" />
        </svg>
      );

    case 'chair':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#161920" />
          <ellipse cx="80" cy="94" rx="36" ry="7" fill="#090b0f" opacity="0.55" />
          <rect x="52" y="16" width="7" height="44" rx="2" fill="#8b5a2b" />
          <rect x="96" y="16" width="7" height="44" rx="2" fill="#8b5a2b" />
          <rect x="52" y="18" width="51" height="16" rx="3" fill="#c7884d" />
          <rect x="54" y="60" width="6" height="30" rx="1.5" fill="#7c4e24" />
          <rect x="95" y="60" width="6" height="30" rx="1.5" fill="#7c4e24" />
          <polygon points="46,58 108,58 116,66 54,66" fill="#d99a5b" />
          <rect x="54" y="66" width="62" height="6" rx="1" fill="#a86d37" />
          <rect x="54" y="72" width="6.5" height="24" rx="1.5" fill="#b77942" />
          <rect x="108" y="72" width="6.5" height="24" rx="1.5" fill="#99612f" />
        </svg>
      );

    case 'lamp':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#14161e" />
          <polygon points="60,52 100,52 122,92 38,92" fill="#fde047" opacity="0.14" />
          <ellipse cx="80" cy="92" rx="24" ry="6" fill="#090b0f" opacity="0.55" />
          <ellipse cx="80" cy="90" rx="18" ry="5" fill="#475569" />
          <rect x="77" y="48" width="6" height="42" fill="#94a3b8" />
          <circle cx="80" cy="52" r="5" fill="#fef08a" />
          <polygon points="62,20 98,20 112,52 48,52" fill="#f59e0b" />
          <ellipse cx="80" cy="20" rx="18" ry="4.5" fill="#fbbf24" />
        </svg>
      );

    case 'vase':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#141820" />
          <ellipse cx="80" cy="94" rx="26" ry="6" fill="#090b0f" opacity="0.6" />
          <path
            d="M67 22h26c-3 10-4 15 3 23 9 11 10 28-4 45H68c-14-17-13-34-4-45 7-8 6-13 3-23Z"
            fill="#38bdf8"
          />
          <ellipse cx="80" cy="22" rx="13" ry="4" fill="#bae6fd" />
          <ellipse cx="80" cy="22" rx="9" ry="2.4" fill="#0f172a" />
          <path d="M68 49c-4 9-3 22 4 33" stroke="#e0f2fe" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.6" />
        </svg>
      );

    case 'small_bench':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#161920" />
          <ellipse cx="80" cy="92" rx="52" ry="8" fill="#090b0f" opacity="0.55" />
          <rect x="38" y="56" width="12" height="32" rx="2" fill="#7c4e24" />
          <rect x="110" y="56" width="12" height="32" rx="2" fill="#7c4e24" />
          <rect x="48" y="72" width="64" height="6" rx="1.5" fill="#9a602e" />
          <rect x="24" y="46" width="112" height="12" rx="4" fill="#d99a5b" />
          <line x1="28" y1="52" x2="132" y2="52" stroke="#b4743c" strokeWidth="1.5" />
        </svg>
      );

    case 'nodes_particles':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#10151c" />
          <circle cx="80" cy="55" r="18" fill="#38bdf8" fillOpacity="0.18" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="80" cy="55" r="5" fill="#f97316" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
            const rad = (angle * Math.PI) / 180;
            const x = 80 + Math.cos(rad) * 34;
            const y = 55 + Math.sin(rad) * 34;
            return <circle key={angle} cx={x} cy={y} r="3" fill="#5ecd6e" />;
          })}
          <path d="M80 55L114 21M80 55L46 89M80 55L114 89M80 55L46 21" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.5" />
        </svg>
      );

    case 'materials_pbr':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#141820" />
          <circle cx="80" cy="55" r="35" fill="#b45309" />
          <circle cx="69" cy="43" r="12" fill="#f97316" fillOpacity="0.65" />
          <circle cx="96" cy="68" r="10" fill="#451a03" fillOpacity="0.8" />
          <path d="M50 72c18-12 43-12 61 0" stroke="#fed7aa" strokeWidth="2" fill="none" opacity="0.65" />
          <text x="80" y="103" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="sans-serif">Rugosidad · Metal · PBR</text>
        </svg>
      );

    case 'uvs_unwrap':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#11151c" />
          <path d="M35 25l22-10 22 10-22 12Z" fill="#38bdf8" fillOpacity="0.25" stroke="#38bdf8" strokeWidth="2" />
          <path d="M35 25l22 12v34L35 58Z" fill="#38bdf8" fillOpacity="0.18" stroke="#38bdf8" strokeWidth="2" />
          <path d="M79 25l22-10 22 10-22 12Z" fill="#5ecd6e" fillOpacity="0.25" stroke="#5ecd6e" strokeWidth="2" />
          <path d="M79 25l22 12v34L79 58Z" fill="#5ecd6e" fillOpacity="0.18" stroke="#5ecd6e" strokeWidth="2" />
          <path d="M46 82h70" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
          <text x="80" y="101" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="sans-serif">UVs ordenadas para el material</text>
        </svg>
      );

    case 'sculpt_shapes':
      return (
        <svg viewBox="0 0 160 110" className={className} aria-hidden="true">
          <rect width="160" height="110" rx="8" fill="#141820" />
          <ellipse cx="52" cy="58" rx="25" ry="32" fill="#5ecd6e" fillOpacity="0.65" />
          <ellipse cx="108" cy="58" rx="28" ry="18" fill="#38bdf8" fillOpacity="0.55" />
          <path d="M52 26c14 12 18 46 0 64M108 40c-13 8-15 28 0 36" stroke="#e2e8f0" strokeOpacity="0.55" strokeWidth="1.5" fill="none" />
          <text x="80" y="103" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="sans-serif">Formas simples · Pinceles · Suavizado</text>
        </svg>
      );
  }
};

export const StepConceptDiagram: React.FC<{
  id: StepDiagramId;
  className?: string;
}> = ({ id, className = 'w-full h-20' }) => {
  switch (id) {
    case 'primitive_add':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <circle cx="52" cy="36" r="18" fill="none" stroke="#5ecd6e" strokeWidth="2.2" strokeDasharray="3 3" />
          <path d="M52 28v16M44 36h16" stroke="#5ecd6e" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M92 36h34" stroke="#64748b" strokeWidth="2" />
          <ellipse cx="172" cy="36" rx="26" ry="15" fill="none" stroke="#5ecd6e" strokeWidth="5" />
          <ellipse cx="172" cy="36" rx="10" ry="5" fill="#11141a" />
          <text x="172" y="64" textAnchor="middle" fill="#9ca3af" fontSize="9" fontFamily="sans-serif">Forma base en escena</text>
        </svg>
      );
    case 'modifier_subdiv':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <polygon points="48,18 76,30 70,54 34,54 28,30" fill="none" stroke="#94a3b8" strokeWidth="2" />
          <path d="M98 36h34" stroke="#5ecd6e" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M126 31l7 5-7 5" fill="none" stroke="#5ecd6e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="176" cy="36" r="19" fill="none" stroke="#5ecd6e" strokeWidth="2.6" />
          <text x="52" y="65" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Angular</text>
          <text x="176" y="65" textAnchor="middle" fill="#5ecd6e" fontSize="8.5" fontFamily="sans-serif">Subdividido</text>
        </svg>
      );
    case 'shade_smooth':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <circle cx="58" cy="34" r="18" fill="#475569" stroke="#94a3b8" strokeWidth="1.5" />
          <line x1="40" y1="34" x2="76" y2="34" stroke="#1e293b" strokeWidth="1.2" />
          <line x1="58" y1="16" x2="58" y2="52" stroke="#1e293b" strokeWidth="1.2" />
          <path d="M98 34h34" stroke="#5ecd6e" strokeWidth="2" />
          <circle cx="176" cy="34" r="18" fill="#5ecd6e" fillOpacity="0.82" />
          <circle cx="170" cy="28" r="5" fill="#ffffff" fillOpacity="0.45" />
          <text x="58" y="64" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Flat</text>
          <text x="176" y="64" textAnchor="middle" fill="#5ecd6e" fontSize="8.5" fontFamily="sans-serif">Smooth</text>
        </svg>
      );
    case 'edit_mode_faces':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <polygon points="44,24 84,24 94,48 34,48" fill="#38bdf8" fillOpacity="0.28" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="44" cy="24" r="2.8" fill="#fbbf24" />
          <circle cx="84" cy="24" r="2.8" fill="#fbbf24" />
          <circle cx="94" cy="48" r="2.8" fill="#fbbf24" />
          <circle cx="34" cy="48" r="2.8" fill="#fbbf24" />
          <text x="165" y="34" textAnchor="middle" fill="#e4e6eb" fontSize="10" fontWeight="bold" fontFamily="sans-serif">Caras = Superficies</text>
          <text x="165" y="48" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Toca una cara en el visor 3D</text>
        </svg>
      );
    case 'extrude_inset':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <rect x="34" y="18" width="44" height="36" rx="2" fill="none" stroke="#94a3b8" strokeWidth="2" />
          <rect x="44" y="26" width="24" height="20" rx="1" fill="#5ecd6e" fillOpacity="0.25" stroke="#5ecd6e" strokeWidth="1.8" />
          <path d="M98 36h30" stroke="#5ecd6e" strokeWidth="2" />
          <path d="M150 20h44v34h-44z" fill="none" stroke="#94a3b8" strokeWidth="2" />
          <path d="M160 20v20h24V20" fill="#5ecd6e" fillOpacity="0.22" stroke="#5ecd6e" strokeWidth="2" />
          <text x="56" y="65" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">1. Inset</text>
          <text x="172" y="65" textAnchor="middle" fill="#5ecd6e" fontSize="8.5" fontFamily="sans-serif">2. Extruir hueco</text>
        </svg>
      );
    case 'loop_cut':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <rect x="52" y="16" width="38" height="40" rx="3" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.8" />
          <line x1="52" y1="36" x2="90" y2="36" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="3 2" />
          <path d="M110 36h26" stroke="#38bdf8" strokeWidth="2" />
          <path d="M158 16h34l-6 18 8 22h-38l8-22-6-18Z" fill="#1e293b" stroke="#5ecd6e" strokeWidth="1.8" />
          <line x1="152" y1="34" x2="194" y2="34" stroke="#38bdf8" strokeWidth="2" />
          <text x="173" y="66" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Anillo nuevo para dar silueta</text>
        </svg>
      );
    case 'duplicate_arrange':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <rect x="44" y="20" width="22" height="32" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="1.6" />
          <rect x="80" y="20" width="22" height="32" rx="2" fill="#162a1d" stroke="#5ecd6e" strokeWidth="1.8" strokeDasharray="3 2" />
          <rect x="116" y="20" width="22" height="32" rx="2" fill="#162a1d" stroke="#5ecd6e" strokeWidth="1.8" />
          <text x="184" y="34" textAnchor="middle" fill="#e4e6eb" fontSize="9.5" fontWeight="bold" fontFamily="sans-serif">Copiar y mover</text>
          <text x="184" y="48" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Reutiliza piezas iguales</text>
        </svg>
      );
    case 'mirror_symmetry':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <line x1="120" y1="12" x2="120" y2="60" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="4 3" />
          <rect x="74" y="22" width="32" height="28" rx="3" fill="#5ecd6e" fillOpacity="0.3" stroke="#5ecd6e" strokeWidth="2" />
          <rect x="134" y="22" width="32" height="28" rx="3" fill="#38bdf8" fillOpacity="0.2" stroke="#38bdf8" strokeWidth="2" strokeDasharray="3 2" />
          <text x="120" y="67" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Reflejo exacto automático</text>
        </svg>
      );
    case 'material_color':
      return (
        <svg viewBox="0 0 240 72" className={className} aria-hidden="true">
          <rect width="240" height="72" rx="6" fill="#11141a" />
          <circle cx="58" cy="36" r="16" fill="#f998bf" />
          <circle cx="52" cy="30" r="4" fill="#ffffff" fillOpacity="0.55" />
          <circle cx="110" cy="36" r="16" fill="#d39659" />
          <circle cx="162" cy="36" r="16" fill="#38bdf8" />
          <circle cx="206" cy="36" r="10" fill="#5ecd6e" />
          <text x="120" y="65" textAnchor="middle" fill="#9ca3af" fontSize="8.5" fontFamily="sans-serif">Activa Material Preview para ver colores PBR</text>
        </svg>
      );
  }
};
