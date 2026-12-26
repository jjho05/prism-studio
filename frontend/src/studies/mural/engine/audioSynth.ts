import type { MuralTimelinePlan, SoundPreset } from '../types/mural';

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
    sharedMaster.threshold.setValueAtTime(-10, 0);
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
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  contextNoiseBuffers.set(ctx, buf);
  return buf;
}

function schedulePaintPulseAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  preset: SoundPreset,
  gainAmount: number,
  jitter = 1.0,
): void {
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;
  const filter = ctx.createBiquadFilter();
  const g = ctx.createGain();

  if (preset === 'spray_mist') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800 * jitter, when);
    filter.Q.setValueAtTime(1.4, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.14 * gainAmount, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
  } else if (preset === 'aerial_wind') {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520 * jitter, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.11 * gainAmount, when + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
  } else {
    // roller_soft — warm gentle paint coat thump + soft roll
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350 * jitter, when);
    filter.Q.setValueAtTime(1.1, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(0.13 * gainAmount, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.075);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180 * jitter, when);
    osc.frequency.exponentialRampToValueAtTime(92, when + 0.055);
    og.gain.setValueAtTime(0.001, when);
    og.gain.exponentialRampToValueAtTime(0.09 * gainAmount, when + 0.006);
    og.gain.exponentialRampToValueAtTime(0.001, when + 0.065);
    osc.connect(og);
    og.connect(dest);
    osc.start(when);
    osc.stop(when + 0.07);
  }

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(when);
  src.stop(when + 0.16);
}

function scheduleRevealAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  gainAmount: number,
): void {
  // Warm panoramic chord chime (D major 9th) right as the mural locks in
  const notes = [293.66, 440.0, 587.33, 659.25, 739.99, 880.0];
  notes.forEach((freq, i) => {
    const t = when + i * 0.075;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);
    g2.gain.setValueAtTime(0.24, t);

    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.24 * gainAmount, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.85);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(dest);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 1.9);
    osc2.stop(t + 1.9);
  });

  // Soft breeze shimmer swell
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(900, when);
  bp.frequency.exponentialRampToValueAtTime(3600, when + 0.42);
  bp.Q.setValueAtTime(1.6, when);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, when);
  ng.gain.exponentialRampToValueAtTime(0.14 * gainAmount, when + 0.16);
  ng.gain.exponentialRampToValueAtTime(0.001, when + 0.45);
  src.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  src.start(when);
  src.stop(when + 0.48);
}

export function triggerLivePaintPulse(preset: SoundPreset, volumePct: number, idx: number): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    const jitter = 0.9 + ((idx * 19) % 21) * 0.01;
    schedulePaintPulseAt(audio.ctx, audio.master, audio.ctx.currentTime, preset, vol, jitter);
  } catch {
    // ignore
  }
}

export function triggerLiveRevealSound(volumePct: number): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0) return;
    const play = () => {
      if (audio.ctx !== sharedCtx || audio.ctx.state !== 'running' || !sharedGain || !sharedSessionBus) return;
      sharedGain.gain.cancelScheduledValues(audio.ctx.currentTime);
      sharedGain.gain.setValueAtTime(1, audio.ctx.currentTime);
      const vol = Math.min(1, Math.max(0, volumePct / 100));
      scheduleRevealAt(audio.ctx, sharedSessionBus, audio.ctx.currentTime, vol);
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

export async function renderMuralAudioTrackOffline(
  plan: MuralTimelinePlan,
  preset: SoundPreset,
  volumePct: number,
  sampleRate = 48000,
): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const totalSamples = Math.max(sampleRate, Math.ceil(plan.totalDurationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-10, 0);
  comp.ratio.setValueAtTime(5, 0);
  comp.connect(offline.destination);

  const vol = Math.min(1, Math.max(0, volumePct / 100));
  if (vol > 0) {
    plan.paintPulseTimes.forEach((t, i) => {
      const jitter = 0.9 + ((i * 19) % 21) * 0.01;
      schedulePaintPulseAt(offline, comp, t, preset, vol, jitter);
    });
    scheduleRevealAt(offline, comp, Math.max(0.1, plan.holdStartSec + 0.02), vol);
  }

  return offline.startRendering();
}
