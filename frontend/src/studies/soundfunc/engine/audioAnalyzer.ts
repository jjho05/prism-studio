import { wasmDetectBpm, wasmEstimatePitchYin } from '../../../shared/wasm/prismCore';
import type { BassSpan, SoundScore, SourceKind } from '../types/soundfunc';

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAJOR_INTERVALS = new Set([0, 2, 4, 5, 7, 9, 11]);
const MINOR_INTERVALS = new Set([0, 2, 3, 5, 7, 8, 10]);

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function makeLowpass(fs: number, fc: number, q = 0.7071): BiquadCoeffs {
  const w0 = (2 * Math.PI * fc) / fs;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 - cosW0) * 0.5) / a0,
    b1: (1 - cosW0) / a0,
    b2: ((1 - cosW0) * 0.5) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makeHighpass(fs: number, fc: number, q = 0.7071): BiquadCoeffs {
  const w0 = (2 * Math.PI * fc) / fs;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 + cosW0) * 0.5) / a0,
    b1: -(1 + cosW0) / a0,
    b2: ((1 + cosW0) * 0.5) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

function applyBiquad(samples: Float32Array, c: BiquadCoeffs): Float32Array {
  const out = new Float32Array(samples.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

function downsampleToMono22k(audioBuffer: AudioBuffer, startSec: number, durationSec: number): Float32Array {
  const sr = audioBuffer.sampleRate;
  const s0 = Math.max(0, Math.floor(startSec * sr));
  const s1 = Math.min(audioBuffer.length, Math.floor((startSec + durationSec) * sr));
  const len = Math.max(1, s1 - s0);
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;

  const targetSr = 22050;
  const ratio = sr / targetSr;
  const outLen = Math.max(1024, Math.floor(len / ratio));
  const out = new Float32Array(outLen);

  if (ratio < 1) {
    // Linear interpolation upsampling when source SR < 22050 Hz (avoids stair-step aliasing)
    for (let i = 0; i < outLen; i++) {
      const pos = s0 + i * ratio;
      const idx0 = Math.min(s1 - 1, Math.floor(pos));
      const idx1 = Math.min(s1 - 1, idx0 + 1);
      const f = pos - idx0;
      const a = 0.5 * (ch0[idx0] + ch1[idx0]);
      const b = 0.5 * (ch0[idx1] + ch1[idx1]);
      out[i] = a + (b - a) * f;
    }
    return out;
  }

  for (let i = 0; i < outLen; i++) {
    const start = s0 + Math.floor(i * ratio);
    const end = Math.min(s1, s0 + Math.max(start - s0 + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    let count = 0;
    for (let k = start; k < end; k++) {
      sum += 0.5 * (ch0[k] + ch1[k]);
      count++;
    }
    out[i] = count > 0 ? sum / count : 0;
  }
  return out;
}

function freqToMidi(hz: number): number {
  return Math.round(69 + 12 * Math.log2(hz / 440));
}

function detectBpmFromMono(mono: Float32Array, fs: number): number {
  const wasmBpm = wasmDetectBpm(mono, fs);
  if (wasmBpm !== null && Number.isFinite(wasmBpm)) return wasmBpm;
  const hop = 220; // ~10ms at 22050 Hz
  const frameCount = Math.floor(mono.length / hop);
  if (frameCount < 40) return 110;

  const env = new Float32Array(frameCount);
  let prevE = 0;
  for (let i = 0; i < frameCount; i++) {
    let e = 0;
    const base = i * hop;
    for (let j = 0; j < hop; j++) {
      const s = mono[base + j];
      e += s * s;
    }
    const rms = Math.sqrt(e / hop);
    env[i] = Math.max(0, rms - prevE * 0.85);
    prevE = rms;
  }

  // Smooth & demean onset flux
  let mean = 0;
  for (let i = 0; i < env.length; i++) mean += env[i];
  mean /= env.length;
  for (let i = 0; i < env.length; i++) env[i] -= mean;

  const framesPerSec = fs / hop;
  let bestBpm = 120;
  let bestScore = 0;

  for (let bpm = 68; bpm <= 168; bpm += 1) {
    const lag = Math.round((60 / bpm) * framesPerSec);
    if (lag >= env.length - 8) continue;
    let ac = 0;
    const limit = env.length - lag;
    for (let i = 0; i < limit; i++) {
      ac += env[i] * env[i + lag];
      if (i + lag * 2 < env.length) {
        ac += 0.5 * env[i] * env[i + lag * 2];
      }
    }
    // Gentle Gaussian prior around 108 BPM to resist double/half-time drift
    const prior = Math.exp(-Math.pow((bpm - 108) / 48, 2));
    const score = (ac / Math.max(1, limit)) * (0.75 + 0.25 * prior);
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  return bestBpm;
}

function estimatePitchYin(
  frame: Float32Array,
  startIdx: number,
  winSize: number,
  fs: number,
  minHz: number,
  maxHz: number,
  threshold: number,
): { hz: number; clarity: number; rms: number } | null {
  const wasmRes = wasmEstimatePitchYin(frame, startIdx, winSize, fs, minHz, maxHz, threshold);
  if (wasmRes !== null) return wasmRes.pitch;
  const avail = frame.length - startIdx;
  if (avail < Math.floor(winSize * 1.15)) return null;
  const effWin = Math.min(winSize, Math.floor(avail * 0.5));

  let energy = 0;
  for (let i = 0; i < effWin; i++) {
    const s = frame[startIdx + i];
    energy += s * s;
  }
  const rms = Math.sqrt(energy / effWin);
  if (rms < 0.008) return null;

  const minTau = Math.max(4, Math.floor(fs / maxHz));
  const maxTau = Math.min(effWin - 2, Math.ceil(fs / minHz));
  if (maxTau <= minTau + 2) return null;

  const diff = new Float32Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let sum = 0;
    for (let j = 0; j < effWin; j++) {
      const d = frame[startIdx + j] - frame[startIdx + j + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }

  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 1e-9 ? (diff[tau] * tau) / runningSum : 1;
  }

  let bestTau = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) tau++;
      bestTau = tau;
      break;
    }
  }

  if (bestTau < 0) {
    // Fallback to global minimum if moderately pitched
    let minVal = 1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmnd[tau] < minVal) {
        minVal = cmnd[tau];
        bestTau = tau;
      }
    }
    if (minVal > 0.42 || bestTau < 0) return null;
  }

  // Parabolic interpolation around bestTau
  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmnd[bestTau - 1];
    const s1 = cmnd[bestTau];
    const s2 = cmnd[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-7) {
      refinedTau = bestTau + (s2 - s0) / denom;
    }
  }

  const hz = fs / Math.max(1, refinedTau);
  if (hz < minHz || hz > maxHz) return null;
  return { hz, clarity: Math.max(0, 1 - cmnd[bestTau]), rms };
}

function detectBestScale(notes: Array<number | null>, weights: number[]): {
  root: number;
  isMinor: boolean;
  label: string;
} {
  const chroma = new Float32Array(12);
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (n !== null) {
      chroma[((n % 12) + 12) % 12] += weights[i] || 1;
    }
  }

  let bestRoot = 0;
  let bestMinor = false;
  let bestScore = -Infinity;

  for (let root = 0; root < 12; root++) {
    let majScore = 0;
    let minScore = 0;
    for (let pc = 0; pc < 12; pc++) {
      const iv = (pc - root + 12) % 12;
      if (MAJOR_INTERVALS.has(iv)) majScore += chroma[pc];
      else majScore -= chroma[pc] * 0.45;
      if (MINOR_INTERVALS.has(iv)) minScore += chroma[pc];
      else minScore -= chroma[pc] * 0.45;
    }
    if (majScore > bestScore) {
      bestScore = majScore;
      bestRoot = root;
      bestMinor = false;
    }
    if (minScore > bestScore) {
      bestScore = minScore;
      bestRoot = root;
      bestMinor = true;
    }
  }

  return {
    root: bestRoot,
    isMinor: bestMinor,
    label: `${NOTE_NAMES[bestRoot]} ${bestMinor ? 'Menor' : 'Mayor'}`,
  };
}

function snapMidiToScale(midi: number, root: number, isMinor: boolean): number {
  const scaleSet = isMinor ? MINOR_INTERVALS : MAJOR_INTERVALS;
  const iv = ((midi - root) % 12 + 12) % 12;
  if (scaleSet.has(iv)) return midi;
  const up = (iv + 1) % 12;
  if (scaleSet.has(up)) return midi + 1;
  return midi - 1;
}

export function analyzeAudioBufferToScore(params: {
  audioBuffer: AudioBuffer;
  sourceKind: SourceKind;
  sourceName: string;
  startSec: number;
  durationSec: number;
  stepsPerBeat: 2 | 4;
  bpmOverride?: number;
  sensitivity?: number; // 20..90 (higher = keeps more notes)
  scaleSnap?: boolean;
}): { score: SoundScore; detectedBpm: number } {
  const {
    audioBuffer,
    sourceKind,
    sourceName,
    startSec,
    durationSec,
    stepsPerBeat,
    bpmOverride = 0,
    sensitivity = 58,
    scaleSnap = true,
  } = params;

  const fs = 22050;
  const mono = downsampleToMono22k(audioBuffer, startSec, durationSec);
  const detectedBpm = detectBpmFromMono(mono, fs);
  const bpm = bpmOverride > 0 ? bpmOverride : detectedBpm;

  // Dual-band DSP filtering: Bass (<220 Hz) + Melody (240..2150 Hz)
  let bassBand = applyBiquad(mono, makeHighpass(fs, 42));
  bassBand = applyBiquad(bassBand, makeLowpass(fs, 215));
  bassBand = applyBiquad(bassBand, makeLowpass(fs, 215));

  let melodyBand = applyBiquad(mono, makeHighpass(fs, 240));
  melodyBand = applyBiquad(melodyBand, makeHighpass(fs, 240));
  melodyBand = applyBiquad(melodyBand, makeLowpass(fs, 2150));

  const stepSec = 60 / (bpm * stepsPerBeat);
  const maxFittingSteps = Math.max(8, Math.floor(durationSec / stepSec / 8) * 8);
  const totalSteps = Math.max(16, Math.min(80, maxFittingSteps));

  // Normalize global RMS so gate works identically on quiet & loud masters
  let globalSq = 0;
  for (let i = 0; i < melodyBand.length; i++) globalSq += melodyBand[i] * melodyBand[i];
  const globalRms = Math.sqrt(globalSq / Math.max(1, melodyBand.length));
  const gateFloor = globalRms * (1.15 - (sensitivity / 100) * 0.92);

  const rawMelody: Array<number | null> = new Array(totalSteps).fill(null);
  const melodyWeights: number[] = new Array(totalSteps).fill(0);
  const rawBassPerStep: Array<number | null> = new Array(totalSteps).fill(null);

  const melWin = Math.round(fs * 0.036); // ~36ms frame for YIN melody
  const bassWin = Math.round(fs * 0.055); // ~55ms frame for YIN bass

  for (let s = 0; s < totalSteps; s++) {
    const centerSample = Math.floor((s + 0.38) * stepSec * fs);
    const altSample = Math.floor((s + 0.62) * stepSec * fs);

    // 1. Track melody candidate across two probes inside step
    const p1 = estimatePitchYin(melodyBand, centerSample, melWin, fs, 220, 1760, 0.2);
    const p2 = estimatePitchYin(melodyBand, altSample, melWin, fs, 220, 1760, 0.2);
    const bestMel =
      p1 && p2 ? (p1.clarity * p1.rms >= p2.clarity * p2.rms ? p1 : p2) : p1 || p2;

    if (bestMel && bestMel.rms >= gateFloor * 0.45 && bestMel.clarity >= 0.42) {
      let midi = freqToMidi(bestMel.hz);
      while (midi < 58) midi += 12;
      while (midi > 88) midi -= 12;
      rawMelody[s] = midi;
      melodyWeights[s] = bestMel.clarity * bestMel.rms;
    }

    // 2. Track bass candidate inside step
    const bassCenter = Math.floor((s + 0.35) * stepSec * fs);
    const bEst = estimatePitchYin(bassBand, bassCenter, bassWin, fs, 45, 210, 0.26);
    if (bEst && bEst.clarity >= 0.35) {
      let bMidi = freqToMidi(bEst.hz);
      while (bMidi < 34) bMidi += 12;
      while (bMidi > 55) bMidi -= 12;
      rawBassPerStep[s] = bMidi;
    }
  }

  // Smooth isolated melody octave glitches
  for (let s = 1; s < totalSteps - 1; s++) {
    const prev = rawMelody[s - 1];
    const cur = rawMelody[s];
    const next = rawMelody[s + 1];
    if (cur !== null && prev !== null && next !== null) {
      if (Math.abs(cur - prev) >= 11 && Math.abs(cur - next) >= 11 && Math.abs(prev - next) <= 5) {
        const shift = cur > prev ? -12 : 12;
        if (Math.abs(cur + shift - prev) <= 6) {
          rawMelody[s] = cur + shift;
        }
      }
    }
  }

  const keyInfo = detectBestScale(rawMelody, melodyWeights);
  const melodyMidi = rawMelody.map((m) =>
    m === null ? null : scaleSnap ? snapMidiToScale(m, keyInfo.root, keyInfo.isMinor) : m,
  );

  // Fill missing bass steps & build clean 2..4 step chord root spans
  const chunkSpan = stepsPerBeat * 2; // group bass every beat/2-beats for clean piecewise B curves
  const bassSpans: BassSpan[] = [];
  for (let start = 0; start < totalSteps; start += chunkSpan) {
    const end = Math.min(totalSteps, start + chunkSpan);
    const votes = new Map<number, number>();
    for (let s = start; s < end; s++) {
      const bm = rawBassPerStep[s];
      if (bm !== null) {
        const snapped = scaleSnap ? snapMidiToScale(bm, keyInfo.root, keyInfo.isMinor) : bm;
        votes.set(snapped, (votes.get(snapped) ?? 0) + 1);
      }
    }
    let chosen: number | null = null;
    let maxV = 0;
    for (const [m, count] of votes.entries()) {
      if (count > maxV) {
        maxV = count;
        chosen = m;
      }
    }
    if (chosen === null) {
      const melNote = melodyMidi.slice(start, end).find((n) => n !== null);
      chosen = melNote !== undefined && melNote !== null ? Math.max(36, melNote - 24) : 45;
    }
    const prevSpan = bassSpans[bassSpans.length - 1];
    if (prevSpan && prevSpan.midi === chosen && prevSpan.endStep === start && prevSpan.endStep - prevSpan.startStep < 8) {
      prevSpan.endStep = end;
    } else {
      bassSpans.push({ startStep: start, endStep: end, midi: chosen, code: 14 });
    }
  }

  const maxBassMidi = bassSpans.length > 0 ? Math.max(...bassSpans.map((b) => b.midi)) : 52;
  for (const sp of bassSpans) {
    sp.code = Math.max(4, Math.min(30, 10 + (maxBassMidi - sp.midi)));
  }

  const validMelody = melodyMidi.filter((m): m is number => m !== null);
  const minMelody = validMelody.length > 0 ? Math.min(...validMelody) : 60;
  const baseMidiRef = Math.max(0, minMelody - 6);

  return {
    detectedBpm,
    score: {
      id: `${sourceKind}_${Date.now()}`,
      title: 'math functions you can hear',
      subtitle: sourceName,
      sourceKind,
      sourceName,
      bpm,
      stepsPerBeat,
      totalSteps,
      melodyMidi,
      bassSpans,
      baseMidiRef,
      scaleLabel: keyInfo.label,
    },
  };
}
