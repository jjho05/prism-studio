export type StudyId = 'fourier' | 'pixelcut' | 'paintstroke' | 'soundfunc' | 'mural';
export type RouteView = 'hub' | StudyId;
export type StudyInputKind = 'image' | 'audio';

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
  inputKind: StudyInputKind;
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
    shortName: 'Fourier Studio',
    badge: 'FFT & Epiciclos',
    accent: '#4db2ff',
    inputKind: 'image',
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
    name: 'PixelCut 3D',
    shortName: 'PixelCut 3D',
    badge: '2ⁿ Cortes ASMR',
    accent: '#ff3b47',
    inputKind: 'image',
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
    name: 'PaintStroke 3D',
    shortName: 'PaintStroke 3D',
    badge: 'Óleo & Pincel 3D',
    accent: '#f97316',
    inputKind: 'image',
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
  {
    id: 'soundfunc',
    name: 'SoundFunc',
    shortName: 'SoundFunc',
    badge: 'Audio & Fórmulas',
    accent: '#10b981',
    inputKind: 'audio',
    tagline: 'Funciones matemáticas por tramos que suenan en tiempo real',
    description:
      'Transforma música de YouTube, audios MP3/WAV, archivos MIDI o capturas de pestaña en ecuaciones piecewise estilo Desmos con curvas sincronizadas y resaltado dinámico.',
    highlights: [
      'Extractor dual Melodía + Bajo con detector de BPM',
      'Fórmulas iluminadas al ritmo exacto de cada nota',
      'Piano Roll editable, síntesis musical y mezcla con original',
    ],
    idealFor: 'Videos "math functions you can hear", música algorítmica y divulgación',
  },
  {
    id: 'mural',
    name: 'MacroMural 3D',
    shortName: 'MacroMural',
    badge: 'Sierra Anamórfica',
    accent: '#a855f7',
    inputKind: 'image',
    tagline: 'Macromural anamórfico proyectado sobre un cerro de casas 3D',
    description:
      'Replica el efecto viral de los macromurales en cerros de CDMX: miles de casas con azoteas, ventanas y tinacos se alinean o pintan en vivo hasta revelar tu imagen.',
    highlights: [
      'Hasta ~16,000 casas 3D con azoteas, ventanas y tinacos',
      'Borde orgánico casa por casa + cielo con nubes en movimiento',
      'Modos Órbita + Pintado (~25s), Ángulo secreto y Ola en vivo',
    ],
    idealFor: 'Retratos virales, cultura pop, tributos urbanos y reels anamórficos',
  },
];
