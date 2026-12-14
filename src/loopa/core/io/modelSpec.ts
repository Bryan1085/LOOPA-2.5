export interface ModelSpecBox {
  name: string;
  units: 'mm' | 'cm' | 'm' | 'in';
  width: number;
  depth: number;
  height: number;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readPositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function normalizeUnits(value: unknown): ModelSpecBox['units'] {
  if (typeof value !== 'string') return 'mm';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'cm' || normalized === 'centimeter' || normalized === 'centimeters') {
    return 'cm';
  }
  if (normalized === 'm' || normalized === 'meter' || normalized === 'meters') {
    return 'm';
  }
  if (
    normalized === 'in' ||
    normalized === 'inch' ||
    normalized === 'inches' ||
    normalized === 'pulgada' ||
    normalized === 'pulgadas'
  ) {
    return 'in';
  }
  return 'mm';
}

function convertToMillimeters(value: number, units: ModelSpecBox['units']): number {
  switch (units) {
    case 'cm':
      return value * 10;
    case 'm':
      return value * 1000;
    case 'in':
      return value * 25.4;
    default:
      return value;
  }
}

export function parseModelSpecJson(text: string): ModelSpecBox {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no contiene JSON válido.');
  }

  if (!isRecord(parsed)) {
    throw new Error('La ficha técnica debe ser un objeto JSON.');
  }

  const spec = isRecord(parsed.spec) ? parsed.spec : parsed;
  const dimensions = spec.dimensions;
  if (!isRecord(dimensions)) {
    throw new Error('La ficha técnica no incluye dimensiones.');
  }

  const width = readPositiveNumber(dimensions.width);
  const depth = readPositiveNumber(dimensions.depth);
  const height = readPositiveNumber(dimensions.height);
  if (width === null || depth === null || height === null) {
    throw new Error('La ficha requiere width, depth y height mayores que cero.');
  }

  const units = normalizeUnits(spec.units);
  const widthMm = convertToMillimeters(width, units);
  const depthMm = convertToMillimeters(depth, units);
  const heightMm = convertToMillimeters(height, units);

  if (
    widthMm > 100000 ||
    depthMm > 100000 ||
    heightMm > 100000
  ) {
    throw new Error('Las dimensiones exceden el límite seguro de 100000 mm.');
  }

  const nameCandidate =
    typeof spec.name === 'string'
      ? spec.name.trim()
      : typeof spec.objective === 'string'
        ? spec.objective.trim()
        : '';

  return {
    name: nameCandidate || 'Modelo generado por IA',
    units,
    width: widthMm,
    depth: depthMm,
    height: heightMm,
  };
}
