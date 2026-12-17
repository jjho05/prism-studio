import type { BassSpan, FormulaPresetMeta, SoundFuncPresetMeta, SoundScore } from '../types/soundfunc';

function buildBassSpansFromPairs(
  pairs: Array<[number, number, number]>, // [startStep, endStep, midi]
): BassSpan[] {
  if (pairs.length === 0) return [];
  const maxMidi = Math.max(...pairs.map((p) => p[2]));
  return pairs.map(([startStep, endStep, midi]) => ({
    startStep,
    endStep,
    midi,
    code: Math.max(4, Math.min(30, 10 + (maxMidi - midi))),
  }));
}

export const SOUNDFUNC_PRESETS: ReadonlyArray<SoundFuncPresetMeta> = [
  {
    id: 'dreamy_arpeggio',
    label: 'Dreamy Synth',
    bpm: 93.9,
    buildScore: (): SoundScore => ({
      id: 'preset_dreamy_arpeggio',
      title: 'math functions you can hear',
      subtitle: 'Dreamy Synth',
      sourceKind: 'preset',
      sourceName: 'Dreamy Synth (Preset)',
      bpm: 93.9,
      stepsPerBeat: 2,
      totalSteps: 32,
      baseMidiRef: 60,
      scaleLabel: 'F#m / A Mayor',
      melodyMidi: [
        69, 73, 76, 69, 73, 76, 69, 73,
        78, 69, 73, 76, 69, 73, 76, 73,
        66, 69, 73, 66, 69, 73, 66, 69,
        65, 69, 73, 65, 73, 69, 65, 69,
      ],
      bassSpans: buildBassSpansFromPairs([
        [0, 3, 50],
        [3, 6, 45],
        [6, 8, 47],
        [8, 11.5, 54],
        [11.5, 14, 47],
        [14, 16, 50],
        [16, 19, 46],
        [19, 22, 54],
        [22, 24, 45],
        [24, 27, 48],
        [27, 29.5, 54],
        [29.5, 32, 46],
      ]),
    }),
  },
  {
    id: 'cosmic_waltz',
    label: 'Cosmic Clockwork',
    bpm: 112,
    buildScore: (): SoundScore => ({
      id: 'preset_cosmic_waltz',
      title: 'math functions you can hear',
      subtitle: 'Cosmic Clockwork',
      sourceKind: 'preset',
      sourceName: 'Cosmic Clockwork (Preset)',
      bpm: 112,
      stepsPerBeat: 2,
      totalSteps: 32,
      baseMidiRef: 58,
      scaleLabel: 'A Menor Armónica',
      melodyMidi: [
        69, 76, 69, 76, 69, 76, 69, 76,
        71, 76, 71, 76, 71, 76, 71, 76,
        72, 76, 72, 76, 72, 76, 72, 76,
        74, 79, 76, 74, 72, 71, 69, null,
      ],
      bassSpans: buildBassSpansFromPairs([
        [0, 4, 45],
        [4, 8, 45],
        [8, 12, 43],
        [12, 16, 43],
        [16, 20, 41],
        [20, 24, 41],
        [24, 28, 40],
        [28, 32, 45],
      ]),
    }),
  },
  {
    id: 'midnight_ballad',
    label: 'Midnight Piano',
    bpm: 84,
    buildScore: (): SoundScore => ({
      id: 'preset_midnight_ballad',
      title: 'math functions you can hear',
      subtitle: 'Midnight Piano',
      sourceKind: 'preset',
      sourceName: 'Midnight Piano (Preset)',
      bpm: 84,
      stepsPerBeat: 2,
      totalSteps: 32,
      baseMidiRef: 56,
      scaleLabel: 'E Menor Natural',
      melodyMidi: [
        64, 71, 74, 76, 74, 71, 67, null,
        62, 69, 74, 78, 76, 74, 71, null,
        60, 67, 71, 76, 74, 72, 71, 69,
        67, 71, 74, 79, 78, 76, 71, null,
      ],
      bassSpans: buildBassSpansFromPairs([
        [0, 4, 40],
        [4, 8, 47],
        [8, 12, 38],
        [12, 16, 45],
        [16, 20, 36],
        [20, 24, 43],
        [24, 28, 43],
        [28, 32, 40],
      ]),
    }),
  },
  {
    id: 'neon_arcade',
    label: 'Neon 8-Bit',
    bpm: 132,
    buildScore: (): SoundScore => ({
      id: 'preset_neon_arcade',
      title: 'math functions you can hear',
      subtitle: 'Neon 8-Bit',
      sourceKind: 'preset',
      sourceName: 'Neon 8-Bit (Preset)',
      bpm: 132,
      stepsPerBeat: 2,
      totalSteps: 32,
      baseMidiRef: 60,
      scaleLabel: 'C Menor Pentatónica',
      melodyMidi: [
        72, 75, 79, 84, 79, 75, 72, null,
        70, 74, 77, 82, 77, 74, 70, null,
        68, 72, 75, 80, 75, 72, 68, null,
        67, 71, 74, 79, 82, 79, 74, 71,
      ],
      bassSpans: buildBassSpansFromPairs([
        [0, 4, 48],
        [4, 8, 48],
        [8, 12, 46],
        [12, 16, 46],
        [16, 20, 44],
        [20, 24, 44],
        [24, 28, 43],
        [28, 32, 43],
      ]),
    }),
  },
];

export const FORMULA_PRESETS: ReadonlyArray<FormulaPresetMeta> = [
  {
    id: 'drop_drums',
    label: 'Drop + Batería',
    title: 'Wait for the Drop',
    durationSec: 7.5,
    code: [
      'u = mod(4*x, 1)',
      'd = mod(floor(piecewise(x < -6, 14342434, x < -4, 34142434, x < -2, 17372063, x < 0, 54142434, x < 2, 14342434, x < 4, 34142434, x < 6, 17372063, 54122222)/10^(7 - floor(4*mod(x, 2)))), 10)',
      'y = piecewise(d < 0.5, 0/0, d < 1.5, piecewise(u < 0.95, -16 + 24*exp(-6*u), 0/0), d < 2.5, piecewise(u < 0.9, 3 + 6*exp(-8*u) + 3*sin(90*pi*u), 0/0), d < 3.5, piecewise(u < 0.4, 19 + 3*sin(160*pi*u), 0/0), d < 4.5, piecewise(u < 0.9, piecewise(x < -4, -12, x < 0, -16, x < 4, -9, -14) + 0.9*sin(30*pi*u), 0/0), d < 5.5, piecewise(u < 0.85, 7 + 1.5*exp(-10*u), 0/0), d < 6.5, piecewise(u < 0.85, 10 + 1.5*exp(-10*u), 0/0), piecewise(u < 0.85, 12 + 1.5*exp(-10*u), 0/0))/7.79',
    ].join('\n'),
  },
  {
    id: 'tan_cubic',
    label: 'tan(x³/20)',
    title: 'math functions you can hear',
    durationSec: 6.5,
    code: 'y = tan(x^3/20)',
  },
  {
    id: 'harmonic_mod',
    label: '2sin·cos',
    title: 'Harmonic Modulation',
    durationSec: 7.0,
    code: [
      'y = 2.4*sin(x)*cos(3*x)',
      'y2 = -1.6 + 0.7*sin(1.5*x)',
    ].join('\n'),
  },
  {
    id: 'laser_sweep',
    label: 'Sub Láser',
    title: 'Frequency Sweep',
    durationSec: 6.0,
    code: [
      'u = mod(2*x, 1)',
      'y = piecewise(u < 0.82, (16*exp(-3.5*u) - 4 + 1.2*sin(42*pi*u))/7.79, 0/0)',
      'y2 = piecewise(u < 0.9, (-14 + 16*exp(-7*u))/7.79, 0/0)',
    ].join('\n'),
  },
  {
    id: 'stair_arp',
    label: 'Escalera Fibonacci',
    title: 'Algorithmic Stairs',
    durationSec: 8.0,
    code: [
      'k = floor(mod(3*x, 12))',
      'u = mod(3*x, 1)',
      'y = piecewise(u < 0.8, (mod(k*5, 16) + 2*exp(-14*u))/7.79, 0/0)',
      'y2 = piecewise(u < 0.92, (-8 - mod(floor(x), 5)*2 + 6*exp(-8*u))/7.79, 0/0)',
    ].join('\n'),
  },
];

const RANDOM_GENERATORS: Array<() => string> = [
  () => {
    const a = (1.6 + Math.random() * 1.4).toFixed(1);
    const f1 = Math.floor(1 + Math.random() * 4);
    const f2 = Math.floor(2 + Math.random() * 5);
    return `y = ${a}*sin(${f1}*x)*cos(${f2}*x)\ny2 = -1.4 + 0.8*sin(0.5*x)`;
  },
  () => {
    const d = Math.floor(12 + Math.random() * 22);
    return `y = tan(x^3/${d})`;
  },
  () => {
    const step = Math.floor(2 + Math.random() * 4);
    const mult = Math.floor(3 + Math.random() * 7);
    const decay = Math.floor(4 + Math.random() * 10);
    return `u = mod(${step}*x, 1)\ny = piecewise(u < 0.85, (mod(floor(${step}*x)*${mult}, 18) + 4*exp(-${decay}*u))/7.79, 0/0)\ny2 = piecewise(u < 0.9, (-12 + 10*exp(-7*u))/7.79, 0/0)`;
  },
  () => {
    const freq = Math.floor(40 + Math.random() * 100);
    return `u = mod(3*x, 1)\ny = piecewise(u < 0.78, (14*exp(-4*u) - 2 + 2.2*sin(${freq}*pi*u))/7.79, 0/0)`;
  },
];

export function generateRandomMathFormula(): string {
  const gen = RANDOM_GENERATORS[Math.floor(Math.random() * RANDOM_GENERATORS.length)];
  return gen ? gen() : 'y = tan(x^3/20)';
}
