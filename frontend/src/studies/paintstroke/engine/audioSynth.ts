import type { PaintTimelinePlan, SoundPreset } from '../types/paint';

let sharedCtx: AudioContext | null = null;
let sharedGain: GainNode | null = null;
let sharedSessionBus: GainNode | null = null;
let sharedMaster: DynamicsCompressorNode | null = null;
const contextNoiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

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

function getOrCreateNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = contextNoiseBuffers.get(ctx);
  if (existing) return existing;
  const len = Math.floor(ctx.sampleRate * 0.45);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  // Pink-tinted soft noise for natural linen canvas friction
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    ch[i] = (b0 + b1 + b2 + white * 0.18) * 1.4;
  }
  contextNoiseBuffers.set(ctx, buf);
  return buf;
}

function scheduleBrushStrokeAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  durSec: number,
  preset: SoundPreset,
  gainAmount: number,
  pitchJitter = 1.0,
): void {
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;

  const bp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  const sweepDur = Math.max(0.035, Math.min(0.24, durSec * 0.8));

  if (preset === 'canvas_brush') {
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450 * pitchJitter, when);
    bp.frequency.exponentialRampToValueAtTime(2400 * pitchJitter, when + sweepDur);
    bp.Q.setValueAtTime(1.4, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.26 * gainAmount, when + sweepDur * 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, when + sweepDur);
  } else if (preset === 'watercolor_soft') {
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(1250 * pitchJitter, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.18 * gainAmount, when + sweepDur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, when + sweepDur);
  } else if (preset === 'impasto_palette') {
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200 * pitchJitter, when);
    bp.Q.setValueAtTime(2.1, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.32 * gainAmount, when + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, when + sweepDur);
  } else {
    // charcoal_dry
    bp.type = 'highpass';
    bp.frequency.setValueAtTime(2600 * pitchJitter, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.24 * gainAmount, when + sweepDur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, when + sweepDur);
  }

  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(when);
  src.stop(when + sweepDur + 0.02);
}

function scheduleFinalChimeAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  gainAmount: number,
): void {
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
  notes.forEach((freq, i) => {
    const t = when + i * 0.085;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);
    g2.gain.setValueAtTime(0.26, t);

    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.26 * gainAmount, t + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.55);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(dest);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 1.6);
    osc2.stop(t + 1.6);
  });
}

export function triggerLiveBrushSound(
  preset: SoundPreset,
  volumePct: number,
  strokeIndex: number,
  durSec: number,
): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    const jitter = 0.90 + ((strokeIndex * 19) % 20) * 0.01;
    scheduleBrushStrokeAt(audio.ctx, audio.master, audio.ctx.currentTime, durSec, preset, vol, jitter);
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
  const totalSamples = Math.max(sampleRate, Math.ceil(plan.totalDurationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-12, 0);
  comp.ratio.setValueAtTime(5, 0);
  comp.connect(offline.destination);

  const vol = Math.min(1, Math.max(0, volumePct / 100));

  if (vol > 0) {
    let lastSoundTime = -1;
    for (const s of plan.strokes) {
      const hitTime = s.startTime + (s.endTime - s.startTime) * 0.16;
      // Throttle ultra-dense Stage 4 strokes slightly so audio sounds rhythmic and velvety
      if (hitTime - lastSoundTime < 0.048) continue;
      lastSoundTime = hitTime;
      const jitter = 0.90 + ((s.index * 19) % 20) * 0.01;
      scheduleBrushStrokeAt(offline, comp, hitTime, s.endTime - s.startTime, preset, vol, jitter);
    }

    const lastStroke = plan.strokes[plan.strokes.length - 1];
    if (lastStroke) {
      const lastPause = plan.pauses[plan.pauses.length - 1];
      const revealAt = lastPause && lastPause.endTime > lastStroke.endTime ? lastPause.endTime : lastStroke.endTime;
      scheduleFinalChimeAt(offline, comp, revealAt + 0.04, vol);
    }
  }

  return offline.startRendering();
}
