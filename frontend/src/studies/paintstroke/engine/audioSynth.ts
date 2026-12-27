import type { BrushStroke, PaintTimelinePlan, SoundPreset } from '../types/paint';

let sharedCtx: AudioContext | null = null;
let sharedGain: GainNode | null = null;
let sharedSessionBus: GainNode | null = null;
let sharedMaster: DynamicsCompressorNode | null = null;
const contextNoiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Unified live & offline throttle cadence (bounded AudioNode count on 180s renders). */
export function getStrokeAudioMinIntervalSec(totalDurationSec: number): number {
  return totalDurationSec > 90 ? 0.062 : 0.05;
}

function ensureLiveAudio(): { ctx: AudioContext; gain: GainNode; master: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    sharedCtx = new Ctor();
    sharedMaster = sharedCtx.createDynamicsCompressor();
    sharedMaster.threshold.setValueAtTime(-12, 0);
    sharedMaster.ratio.setValueAtTime(5, 0);
    sharedMaster.connect(sharedCtx.destination);
    sharedGain = sharedCtx.createGain();
    sharedGain.gain.setValueAtTime(1, 0);
    sharedGain.connect(sharedMaster);
    sharedSessionBus = sharedCtx.createGain();
    sharedSessionBus.gain.setValueAtTime(1, 0);
    sharedSessionBus.connect(sharedGain);
  } else if (!sharedSessionBus && sharedGain) {
    sharedSessionBus = sharedCtx.createGain();
    sharedSessionBus.gain.setValueAtTime(1, 0);
    sharedSessionBus.connect(sharedGain);
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  if (!sharedGain || !sharedSessionBus) return null;
  return { ctx: sharedCtx, gain: sharedGain, master: sharedSessionBus };
}

export function silenceLiveAudio(): void {
  try {
    if (sharedCtx && sharedGain) {
      sharedGain.gain.cancelScheduledValues(sharedCtx.currentTime);
      sharedGain.gain.setTargetAtTime(0, sharedCtx.currentTime, 0.015);
    }
    if (sharedSessionBus) {
      try {
        sharedSessionBus.disconnect();
      } catch {
        // ignore
      }
      sharedSessionBus = null;
    }
    if (sharedCtx && sharedGain) {
      sharedSessionBus = sharedCtx.createGain();
      sharedSessionBus.gain.setValueAtTime(1, 0);
      sharedSessionBus.connect(sharedGain);
    }
  } catch {
    // ignore
  }
}

export function unlockLiveAudio(): void {
  try {
    ensureLiveAudio();
  } catch {
    // ignore
  }
}

export function closeLiveAudio(): void {
  try {
    if (sharedSessionBus) {
      try {
        sharedSessionBus.disconnect();
      } catch {
        // ignore
      }
      sharedSessionBus = null;
    }
    if (sharedCtx && sharedCtx.state !== 'closed') {
      sharedCtx.close().catch(() => {});
    }
  } catch {
    // ignore
  } finally {
    sharedCtx = null;
    sharedGain = null;
    sharedSessionBus = null;
    sharedMaster = null;
  }
}

/**
 * 1.6s pink/brown linen-friction noise buffer sampled at deterministic offsets
 * so consecutive strokes and long 180s renders never loop or sound repetitive.
 */
function getOrCreateNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = contextNoiseBuffers.get(ctx);
  if (existing) return existing;
  const durationSec = 1.6;
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);

  // Deterministic pseudo-random generator for reproducible export audio
  let seed = 0x517cc1b7;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let brown = 0;
  for (let i = 0; i < len; i++) {
    const white = rand();
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    brown = (brown + 0.02 * white) / 1.02;
    // Blend pink + warm brown fiber texture with tiny linen grain
    ch[i] = (b0 + b1 + b2 + brown * 1.6 + white * 0.16) * 1.15;
  }
  contextNoiseBuffers.set(ctx, buf);
  return buf;
}

function deterministicOffset(bufDuration: number, index: number, clipDur: number): number {
  const usable = Math.max(0.05, bufDuration - clipDur - 0.04);
  const frac = ((Math.sin(index * 12.9898 + 78.233) * 43758.5453) % 1 + 1) % 1;
  return frac * usable;
}

interface StrokeAcousticMeta {
  widthNorm?: number;
  arcLenNorm?: number;
  stageIndex?: number;
}

function strokeMetaFromObj(s: BrushStroke): StrokeAcousticMeta {
  return {
    widthNorm: s.widthNorm,
    arcLenNorm: Math.hypot(s.cx - s.x0, s.cy - s.y0) + Math.hypot(s.x1 - s.cx, s.y1 - s.cy),
    stageIndex: s.stageIndex,
  };
}

function scheduleBrushStrokeAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  durSec: number,
  preset: SoundPreset,
  gainAmount: number,
  strokeIndex: number,
  meta: StrokeAcousticMeta,
  autoDisconnect = false,
): void {
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;

  const widthNorm = meta.widthNorm ?? 0.025;
  const arcLen = meta.arcLenNorm ?? 0.06;
  const stageIdx = meta.stageIndex ?? 3;
  // Estimate normalized stroke speed for natural friction brightness
  const speedNorm = Math.min(2.2, Math.max(0.35, arcLen / Math.max(0.02, durSec) * 0.4));
  const widthFactor = Math.min(1.4, Math.max(0.6, widthNorm * 14));
  const stageScale = stageIdx <= 2 ? 1.15 : stageIdx === 3 ? 0.98 : stageIdx === 4 ? 0.84 : 0.72;
  const pitchJitter = 0.88 + ((strokeIndex * 37) % 24) * 0.01;
  // Wider strokes sit slightly lower & fuller; narrow fast strokes sound crisper
  const freqScale = pitchJitter * (0.78 + speedNorm * 0.22) * (1.18 - Math.min(0.45, widthNorm * 4.5));
  const sweepDur = Math.max(0.04, Math.min(0.95, durSec * 0.78));
  const level = gainAmount * (0.72 + widthFactor * 0.26) * stageScale;

  const bp = ctx.createBiquadFilter();
  const g = ctx.createGain();

  if (preset === 'canvas_brush') {
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1180 * freqScale, when);
    bp.frequency.exponentialRampToValueAtTime(Math.max(400, 2100 * freqScale), when + sweepDur);
    bp.Q.setValueAtTime(stageIdx <= 2 ? 1.15 : 1.75, when);
    g.gain.setValueAtTime(0.0008, when);
    g.gain.exponentialRampToValueAtTime(0.24 * level, when + Math.min(0.08, sweepDur * 0.26));
    g.gain.exponentialRampToValueAtTime(0.11 * level, when + sweepDur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0008, when + sweepDur);
  } else if (preset === 'watercolor_soft') {
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(980 * freqScale, when);
    bp.frequency.exponentialRampToValueAtTime(Math.max(350, 1450 * freqScale), when + sweepDur * 0.6);
    g.gain.setValueAtTime(0.0008, when);
    g.gain.exponentialRampToValueAtTime(0.17 * level, when + Math.min(0.11, sweepDur * 0.34));
    g.gain.exponentialRampToValueAtTime(0.0008, when + sweepDur);
  } else if (preset === 'impasto_palette') {
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750 * freqScale, when);
    bp.frequency.exponentialRampToValueAtTime(Math.max(500, 2550 * freqScale), when + sweepDur * 0.55);
    bp.Q.setValueAtTime(2.05, when);
    g.gain.setValueAtTime(0.0008, when);
    g.gain.exponentialRampToValueAtTime(0.29 * level, when + Math.min(0.025, sweepDur * 0.16));
    g.gain.exponentialRampToValueAtTime(0.0008, when + sweepDur);
  } else {
    // charcoal_dry
    bp.type = 'highpass';
    bp.frequency.setValueAtTime(2150 * freqScale, when);
    g.gain.setValueAtTime(0.0008, when);
    g.gain.exponentialRampToValueAtTime(0.22 * level, when + Math.min(0.06, sweepDur * 0.24));
    g.gain.exponentialRampToValueAtTime(0.0008, when + sweepDur);
  }

  src.connect(bp);
  bp.connect(g);
  g.connect(dest);

  if (autoDisconnect) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
  }

  const startOffset = deterministicOffset(nBuf.duration, strokeIndex, sweepDur);
  src.start(when, startOffset, sweepDur + 0.03);
}

/** Tactile viscous oil-paint dab squish when loading bristles on the wooden palette. */
function schedulePaletteDabAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  durSec: number,
  gainAmount: number,
  dipId: number,
  autoDisconnect = false,
): void {
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;
  const clipDur = Math.max(0.11, Math.min(0.32, durSec));

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(420, when);
  bp.frequency.exponentialRampToValueAtTime(980, when + clipDur * 0.45);
  bp.frequency.exponentialRampToValueAtTime(520, when + clipDur);
  bp.Q.setValueAtTime(3.2, when);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0008, when);
  g.gain.exponentialRampToValueAtTime(0.22 * gainAmount, when + clipDur * 0.22);
  g.gain.exponentialRampToValueAtTime(0.0008, when + clipDur);

  src.connect(bp);
  bp.connect(g);
  g.connect(dest);

  if (autoDisconnect) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
  }

  const offset = deterministicOffset(nBuf.duration, dipId * 17 + 5, clipDur);
  src.start(when, offset, clipDur + 0.03);
}

/** Soft circular wet-paint mixing-well swirl sound during palette blending. */
function schedulePaletteMixAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  durSec: number,
  gainAmount: number,
  dipId: number,
  autoDisconnect = false,
): void {
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;
  const clipDur = Math.max(0.18, Math.min(0.45, durSec));

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.setValueAtTime(2.6, when);
  bp.frequency.setValueAtTime(640, when);
  bp.frequency.exponentialRampToValueAtTime(1180, when + clipDur * 0.35);
  bp.frequency.exponentialRampToValueAtTime(580, when + clipDur * 0.72);
  bp.frequency.exponentialRampToValueAtTime(920, when + clipDur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0008, when);
  g.gain.exponentialRampToValueAtTime(0.16 * gainAmount, when + clipDur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.12 * gainAmount, when + clipDur * 0.72);
  g.gain.exponentialRampToValueAtTime(0.0008, when + clipDur);

  src.connect(bp);
  bp.connect(g);
  g.connect(dest);

  if (autoDisconnect) {
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
  }

  const offset = deterministicOffset(nBuf.duration, dipId * 31 + 11, clipDur);
  src.start(when, offset, clipDur + 0.03);
}

/**
 * Warm studio wooden/acoustic major-9th reveal chord (plucked nylon/marimba timbre
 * distinct from PixelCut's crisp crystalline chime).
 */
function scheduleFinalChimeAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  gainAmount: number,
): void {
  // Warm Dmaj9 wooden atelier chord: D3, A3, F#4, C#5, E5
  const notes = [146.83, 220.0, 369.99, 554.37, 659.25];
  const bodyFilter = ctx.createBiquadFilter();
  bodyFilter.type = 'lowpass';
  bodyFilter.frequency.setValueAtTime(2400, when);
  bodyFilter.Q.setValueAtTime(0.8, when);
  bodyFilter.connect(dest);

  let remainingNotes = notes.length;
  notes.forEach((freq, i) => {
    const t = when + i * 0.11;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();

    // Warm woody fundamental + soft plucked 2nd harmonic
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2.002, t);
    g2.gain.setValueAtTime(0.18, t);

    const decay = i < 2 ? 2.1 : 1.75;
    g.gain.setValueAtTime(0.0008, t);
    g.gain.exponentialRampToValueAtTime((i < 2 ? 0.24 : 0.20) * gainAmount, t + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(bodyFilter);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + decay + 0.05);
    osc2.stop(t + decay + 0.05);
    osc1.onended = () => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        g.disconnect();
        g2.disconnect();
        remainingNotes -= 1;
        if (remainingNotes <= 0) {
          bodyFilter.disconnect();
        }
      } catch {
        // ignore
      }
    };
  });
}

export function triggerLiveBrushSound(
  preset: SoundPreset,
  volumePct: number,
  strokeIndex: number,
  durSec: number,
  meta?: StrokeAcousticMeta,
): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    scheduleBrushStrokeAt(
      audio.ctx,
      audio.master,
      audio.ctx.currentTime,
      durSec,
      preset,
      vol,
      strokeIndex,
      meta ?? {},
      true,
    );
  } catch {
    // ignore
  }
}

export function triggerLivePaletteDab(volumePct: number, dipId: number, durSec = 0.18): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    schedulePaletteDabAt(audio.ctx, audio.master, audio.ctx.currentTime, durSec, vol, dipId, true);
  } catch {
    // ignore
  }
}

export function triggerLivePaletteMix(volumePct: number, dipId: number, durSec = 0.28): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    schedulePaletteMixAt(audio.ctx, audio.master, audio.ctx.currentTime, durSec, vol, dipId, true);
  } catch {
    // ignore
  }
}

export function triggerLiveFinalChime(volumePct: number): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0) return;
    const play = () => {
      if (audio.ctx !== sharedCtx || audio.ctx.state !== 'running' || !sharedGain || !sharedSessionBus) return;
      sharedGain.gain.cancelScheduledValues(audio.ctx.currentTime);
      sharedGain.gain.setValueAtTime(1, audio.ctx.currentTime);
      const vol = Math.min(1, Math.max(0, volumePct / 100));
      scheduleFinalChimeAt(audio.ctx, sharedSessionBus, audio.ctx.currentTime, vol);
    };
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  } catch {
    // ignore
  }
}

export async function renderBrushAudioTrackOffline(
  plan: PaintTimelinePlan,
  preset: SoundPreset,
  volumePct: number,
  sampleRate = 48000,
): Promise<AudioBuffer> {
  const safeDur = Math.max(1, Math.min(180, plan.totalDurationSec));
  const totalSamples = Math.max(sampleRate, Math.ceil(safeDur * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-12, 0);
  comp.ratio.setValueAtTime(5, 0);
  comp.connect(offline.destination);

  const vol = Math.min(1, Math.max(0, volumePct / 100));

  if (vol > 0) {
    const minInterval = getStrokeAudioMinIntervalSec(safeDur);
    let lastSoundTime = -1;
    for (const s of plan.strokes) {
      const hitTime = s.startTime + (s.endTime - s.startTime) * 0.16;
      if (hitTime - lastSoundTime < minInterval) continue;
      if (hitTime >= safeDur - 0.1) break;
      lastSoundTime = hitTime;
      scheduleBrushStrokeAt(
        offline,
        comp,
        hitTime,
        s.endTime - s.startTime,
        preset,
        vol,
        s.index,
        strokeMetaFromObj(s),
      );
    }

    // Palette dab squish & mixing-well swirl cues synced exactly with BrushDipEvent contact windows
    const dips = plan.dipEvents ?? [];
    for (const d of dips) {
      const span = Math.max(0.05, d.endTime - d.startTime);
      if (d.mixInPuddle) {
        const dabAt = d.startTime + span * 0.36;
        const mixAt = d.startTime + span * 0.65;
        if (dabAt < safeDur - 0.1) schedulePaletteDabAt(offline, comp, dabAt, span * 0.16, vol, d.id);
        if (mixAt < safeDur - 0.1) schedulePaletteMixAt(offline, comp, mixAt, span * 0.18, vol, d.id);
      } else {
        const dabAt = d.startTime + span * 0.32;
        if (dabAt < safeDur - 0.1) schedulePaletteDabAt(offline, comp, dabAt, span * 0.24, vol, d.id);
      }
    }

    const lastStroke = plan.strokes[plan.strokes.length - 1];
    if (lastStroke) {
      const lastPause = plan.pauses[plan.pauses.length - 1];
      const revealAt = lastPause && lastPause.endTime > lastStroke.endTime ? lastPause.endTime : lastStroke.endTime;
      if (revealAt + 0.04 < safeDur) {
        scheduleFinalChimeAt(offline, comp, revealAt + 0.04, vol);
      }
    }
  }

  return offline.startRendering();
}
