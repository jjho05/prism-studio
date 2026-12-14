export type StudyId = 'fourier' | 'pixelcut' | 'paintstroke';
export type RouteView = 'hub' | StudyId;

export interface SharedSourcePayload {
  canvas: HTMLCanvasElement;
  name: string;
}

export interface StudyCatalogMeta {
  id: StudyId;
  name: string;
  shortName: string;
  badge: string;
  accent: string;
  tagline: string;
  description: string;
  highlights: ReadonlyArray<string>;
  idealFor: string;
}

/** Central brand identity — rename here to rebrand the entire suite at once. */
export const STUDIO_BRAND = {
  name: 'Prism Studio',
  subtitle: 'Suite de Revelación Visual & Matemática',
  defaultWatermark: '@prism.studio',
};

export const STUDY_CATALOG: ReadonlyArray<StudyCatalogMeta> = [
  {
    id: 'fourier',
    name: 'Fourier Studio',
    shortName: 'Fourier',
    badge: 'FFT & Epiciclos',
    accent: '#4db2ff',
    tagline: 'Contornos vectoriales, epiciclos rotatorios y ondas 1D',
    description:
      'Descompone cualquier imagen o símbolo en decenas o miles de círculos giratorios mediante la Transformada Rápida de Fourier y gráfica armónica.',
    highlights: [
      'Epiciclos progresivos, Foto HD y Siluetas',
      'Modo Simulación π + Ondas de señal 1D',
      'Fórmula en vivo + título y marca de agua',
    ],
    idealFor: 'Logos, retratos lineales, divulgación científica y demos visuales',
  },
  {
    id: 'pixelcut',
    name: 'PixelCut Studio',
    shortName: 'PixelCut 3D',
    badge: '2ⁿ Cortes ASMR',
    accent: '#ff375f',
    tagline: 'Bloques 3D divididos exponencialmente con cuchillo real',
    description:
      'Toma tu imagen sobre un bloque 3D y la subdivide ronda por ronda (1, 2, 4, 8… hasta 16,384 píxeles) con cortes animados y audio táctil ASMR.',
    highlights: [
      'Hasta 128×128 (16,384 bloques) con cuchillo 3D',
      'Jabón, arcilla, cristal o madera con mesa y jardín',
      'Encuadre completo, quita-fondo e idioma visual TikTok',
    ],
    idealFor: 'Videos cortos de "adivina la imagen", retos virales y reveals por rondas',
  },
  {
    id: 'paintstroke',
    name: 'PaintStroke Studio',
    shortName: 'PaintStroke 3D',
    badge: 'Óleo & Pincel 3D',
    accent: '#f59e0b',
    tagline: 'Pintura continua 0 → 100% sobre caballete en 3D',
    description:
      'Un pincel 3D construye tu obra capa por capa: desde un boceto aguado misterioso hasta micro-pinceladas fieles de óleo, acuarela, acrílico o carboncillo.',
    highlights: [
      'Pintado guiado por error residual sin cortes en bordes',
      'Flujo continuo 0 → 100% sin pausas hasta el remate',
      'Estilos Óleo Impasto, Acuarela, Acrílico y Carboncillo',
    ],
    idealFor: 'Retratos artísticos, memes pintados, timelapses de taller y pósters',
  },
];
