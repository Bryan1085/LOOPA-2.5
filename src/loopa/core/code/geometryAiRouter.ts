/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import type { CodeEditorLanguage } from './codeGeometryTypes.ts';
import { evaluateLoopaCode } from './codeSandbox.ts';
import { getGeminiModelName } from './geminiModelConfig.ts';

const GEMINI_GEOMETRY_MODEL = getGeminiModelName();

const SYSTEM_INSTRUCTION = `Eres LOOPA Geometry Architect, un generador experto de modelos y geometría 3D reales en LOOPA Code a partir de descripciones en lenguaje natural.

SISTEMA DE COORDENADAS LOOPA:
- Eje Z apunta hacia ARRIBA (Z-up). El suelo es Z = 0.
- Eje X es ancho (izquierda/derecha), Eje Y es profundidad (frente/fondo).
- Unidades estándar en metros (aprox. escala 0.5 a 8 metros). Coloca los objetos apoyados limpiamente sobre Z = 0 o ensamblados con precisión sin flotar ni atravesarse innecesariamente.

FORMATOS QUE PUEDES GENERAR (campo \`format\`):
1) \`"json"\` — Ideal para arquitectura, mobiliario, vehículos estilizados, objetos compuestos y escenas estructuradas:
   JSON válido con esta estructura:
   {
     "name": "Nombre del modelo",
     "units": "m",
     "objects": [
       {
         "name": "Parte",
         "type": "box" | "cylinder" | "cone" | "uv_sphere" | "torus" | "pyramid" | "plane" | "circle" | "custom",
         "width": 1.0,
         "depth": 1.0,
         "height": 1.0,
         "radius": 0.5,
         "segments": 24,
         "rings": 16,
         "position": [x, y, z],
         "rotation": [rxDeg, ryDeg, rzDeg],
         "scale": [1, 1, 1],
         "color": "#hexcolor",
         "roughness": 0.5,
         "metalness": 0.1,
         "shading": "flat" | "smooth"
       }
     ]
   }
   También puedes usar \`"type": "custom"\` con \`"vertices": [[x,y,z], ...]\` y \`"faces": [[i0,i1,i2,i3], ...]\`.

2) \`"javascript"\` — Ideal para geometría paramétrica, escaleras espirales, ondas, engranajes, torres retorcidas, árboles, cúpulas y estructuras repetitivas:
   Código JavaScript puro que defina \`function build(loopa) { ... }\` y devuelva \`{ title: "...", objects: [{ name, mesh, color, shading, roughness, metalness }] }\`.
   API disponible en \`loopa\`:
   - \`loopa.mesh.createEmpty()\`
   - \`loopa.mesh.clone(mesh)\`
   - \`loopa.mesh.createBox(width, depth, height, segX, segY, segZ)\` (centrada en 0,0,0)
   - \`loopa.mesh.createCube(size)\`
   - \`loopa.mesh.createPlane(size)\`
   - \`loopa.mesh.createCircle(radius, segments, filled)\`
   - \`loopa.mesh.createGrid(sizeX, sizeY, vertsX, vertsY)\`
   - \`loopa.mesh.createCylinder(radius, height, segments, fillCaps)\`
   - \`loopa.mesh.createCone(radius, height, segments)\`
   - \`loopa.mesh.createPyramid(baseSize, height)\`
   - \`loopa.mesh.createTorus(majorRadius, minorRadius, majorSegments, minorSegments)\`
   - \`loopa.mesh.createUVSphere(radius, segments, rings)\`
   - \`loopa.mesh.lathe(profilePoints, segments, angleDeg, closeCaps)\` (revolución 2D \`[[radio, z], ...]\`)
   - \`loopa.mesh.loft(rings, closeCaps)\` (une secciones 3D \`[[[x,y,z], ...], ...]\`)
   - \`loopa.mesh.sweep(pathPoints, radius, radialSegments, closedPath)\` (tubo sobre ruta 3D \`[[x,y,z], ...]\` o \`[x,y,z,radio]\`)
   - \`loopa.mesh.subdivide(mesh, levels)\`, \`loopa.mesh.mirror(mesh, axis, mergeOriginal)\`, \`loopa.mesh.displace(mesh, amplitude, freq, seed)\`, \`loopa.mesh.taper(mesh, axis, bottomScale, topScale)\`, \`loopa.mesh.bend(mesh, angleDeg, axis)\`
   - \`loopa.mesh.addVertex(mesh, x, y, z)\` (devuelve \`{ id, x, y, z, position }\`)
   - \`loopa.mesh.addFace(mesh, [vId0, vId1, ...])\`
   - \`loopa.mesh.translate(mesh, dx, dy, dz)\`, \`loopa.mesh.rotate(mesh, rxDeg, ryDeg, rzDeg)\`, \`loopa.mesh.scale(mesh, sx, sy, sz)\`
   - \`loopa.mesh.merge(meshes)\`, \`loopa.mesh.getBounds(mesh)\`
   - \`loopa.math.clamp\`, \`loopa.math.lerp\`, \`loopa.math.degToRad\`, \`loopa.math.seededRandom(seed)\`
   - \`loopa.noise.value3D(x, y, z)\`
   PROHIBIDO usar window, document, fetch, eval, Function, import, require, DOM o librerías externas.

REGLAS DE CALIDAD:
- Crea modelos detallados y bien proporcionados con varias partes con colores hexadecimales coherentes y nombres claros en español.
- Mantén la densidad poligonal segura (máximo 45,000 vértices y 64 objetos).
- Si se solicita modificar código existente (\`currentCode\`), conserva el diseño previo y aplica los cambios solicitados de acuerdo con el historial.
- Responde en el campo \`summary\` como un mensaje breve y natural en español, explicando qué modelo creaste y cómo seguir ajustándolo.`;

type GeometryChatMessage = {
  role: 'user' | 'assistant';
  text: string;
};

function isGeometryChatMessage(value: unknown): value is GeometryChatMessage {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'role' in value &&
    'text' in value &&
    (value.role === 'user' || value.role === 'assistant') &&
    typeof value.text === 'string'
  );
}

export function createGeometryAiRouter(aiClient?: GoogleGenAI) {
  const router = express.Router();

  router.get('/status', (_req, res) => {
    const configured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
    res.json({
      configured,
      model: getGeminiModelName(),
    });
  });

  router.post('/', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey && !aiClient) {
      res.status(503).json({
        error:
          'El generador de geometría con IA no está disponible porque falta GEMINI_API_KEY en el servidor.',
      });
      return;
    }

    const body = req.body as {
      prompt?: unknown;
      targetFormat?: unknown;
      currentCode?: unknown;
      currentLanguage?: unknown;
      chatHistory?: unknown;
    };

    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length > 4000) {
      res.status(400).json({
        error: 'Describe la geometría que deseas generar (entre 1 y 4000 caracteres).',
      });
      return;
    }

    const targetFormat =
      body.targetFormat === 'json' || body.targetFormat === 'javascript'
        ? body.targetFormat
        : 'auto';
    const currentCode =
      typeof body.currentCode === 'string' && body.currentCode.trim()
        ? body.currentCode.trim().slice(0, 12000)
        : '';
    const currentLanguage: CodeEditorLanguage =
      body.currentLanguage === 'javascript' ? 'javascript' : 'json';
    const chatHistory = Array.isArray(body.chatHistory)
      ? body.chatHistory
          .slice(-6)
          .filter(isGeometryChatMessage)
          .map(
            (message) =>
              `${message.role === 'user' ? 'Usuario' : 'Asistente'}: ${message.text.slice(0, 2000)}`,
          )
      : [];

    const ai =
      aiClient ??
      new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

    const formatInstruction =
      targetFormat === 'json'
        ? 'FORMATO OBLIGATORIO DE SALIDA: "json" (devuelve JSON válido en el campo code).'
        : targetFormat === 'javascript'
          ? 'FORMATO OBLIGATORIO DE SALIDA: "javascript" (devuelve un script con function build(loopa) en el campo code).'
          : 'FORMATO SUGERIDO: elige "json" para ensamblajes/arquitectura/objetos o "javascript" si requiere bucles/geometría paramétrica.';

    const historyLines = chatHistory.join('\n');

    const userMessage = [
      formatInstruction,
      currentCode
        ? `CÓDIGO ACTUAL (${currentLanguage.toUpperCase()}) A MODIFICAR O TOMAR COMO BASE (APRENDE DE ESTE ESTADO): \n${currentCode}`
        : 'MODO: Generar geometría 3D nueva desde cero.',
      historyLines ? `HISTORIAL DE APRENDIZAJE Y CONVERSACIÓN ANTERIOR:\n${historyLines}` : '',
      `NUEVA SOLICITUD / INSTRUCCIÓN DEL USUARIO:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const response = await ai.models.generateContent({
        model: getGeminiModelName(),
        contents: userMessage,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              format: { type: Type.STRING },
              code: { type: Type.STRING },
            },
            required: ['title', 'summary', 'format', 'code'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({
          error: 'La IA no devolvió geometría utilizable. Intenta detallar un poco más la descripción.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        title?: unknown;
        summary?: unknown;
        format?: unknown;
        code?: unknown;
      };

      const rawFormat = typeof parsed.format === 'string' ? parsed.format.trim().toLowerCase() : '';
      let format: CodeEditorLanguage =
        targetFormat !== 'auto'
          ? targetFormat
          : rawFormat === 'javascript' || rawFormat === 'js'
            ? 'javascript'
            : 'json';

      let code = typeof parsed.code === 'string' ? parsed.code.trim() : '';
      if (!code) {
        res.status(422).json({
          error: 'La IA generó un código vacío. Intenta reformular tu descripción.',
        });
        return;
      }

      // Strip accidental markdown fences if any
      const fenceMatch = code.match(/^```(?:json|javascript|js)?\s*([\s\S]*?)```$/i);
      if (fenceMatch) {
        code = fenceMatch[1].trim();
      }

      if (format === 'json') {
        try {
          code = JSON.stringify(JSON.parse(code), null, 2);
        } catch {
          // Will be reported cleanly below by evaluateLoopaCode
        }
      }

      const evaluation = await evaluateLoopaCode(format, code);
      if (!evaluation.ok || evaluation.parts.length === 0) {
        res.status(422).json({
          error: `La geometría generada no superó la validación: ${evaluation.errors.join(' ')}`,
          validationErrors: evaluation.errors,
          format,
          code,
        });
        return;
      }

      res.json({
        ok: true,
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim()
            : evaluation.title,
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : `Geometría "${evaluation.title}" generada (${evaluation.stats.partCount} parte(s)).`,
        format,
        code,
        stats: evaluation.stats,
      });
    } catch (error) {
      console.error('LOOPA Geometry AI error:', error);
      const rawMessage = error instanceof Error ? error.message : '';
      let message = rawMessage
        ? `Error al generar geometría con IA: ${rawMessage}`
        : 'No se pudo generar la geometría con IA.';
      if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(rawMessage)) {
        message =
          'La clave GEMINI_API_KEY es inválida o no tiene permisos. Verifica tu clave en Settings > Secrets.';
      } else if (/RESOURCE_EXHAUSTED|429|quota/i.test(rawMessage)) {
        message =
          'Se agotó la cuota de la API de Gemini (429). Revisa tu plan o espera un momento.';
      }
      res.status(502).json({
        error: message,
      });
    }
  });

  return router;
}
