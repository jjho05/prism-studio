import type { SoundPreset, TimelinePlan } from '../types/pixelcut';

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
    // ignore mute errors
  }
}

export function unlockLiveAudio(): void {
  try {
    ensureLiveAudio();
  } catch {
    // ignore audio unlock errors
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
    // ignore teardown errors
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
  const len = Math.floor(ctx.sampleRate * 0.8);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = Math.random() * 2 - 1;
  }
  contextNoiseBuffers.set(ctx, buf);
  return buf;
}

function scheduleCutAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  preset: SoundPreset,
  gainAmount: number,
  pitchJitter = 1.0,
): void {
  const nBuf = getOrCreateNoiseBuffer(ctx);

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = nBuf;
  const noiseOffset = Math.random() * Math.max(0.01, nBuf.duration - 0.22);

  const filter = ctx.createBiquadFilter();
  const noiseGain = ctx.createGain();

  if (preset === 'soap_crisp') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400 * pitchJitter, when);
    filter.Q.setValueAtTime(1.8, when);
    noiseGain.gain.setValueAtTime(0.001, when);
    noiseGain.gain.exponentialRampToValueAtTime(0.38 * gainAmount, when + 0.015);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
  } else if (preset === 'clay_soft') {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100 * pitchJitter, when);
    noiseGain.gain.setValueAtTime(0.001, when);
    noiseGain.gain.exponentialRampToValueAtTime(0.30 * gainAmount, when + 0.02);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.12);
  } else if (preset === 'wood_chop') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600 * pitchJitter, when);
    filter.Q.setValueAtTime(1.2, when);
    noiseGain.gain.setValueAtTime(0.001, when);
    noiseGain.gain.exponentialRampToValueAtTime(0.35 * gainAmount, when + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
  } else {
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(3200 * pitchJitter, when);
    noiseGain.gain.setValueAtTime(0.001, when);
    noiseGain.gain.exponentialRampToValueAtTime(0.40 * gainAmount, when + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.16);
  }

  noiseSrc.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(dest);
  noiseSrc.start(when, noiseOffset);
  noiseSrc.stop(when + 0.18);

  const thockDelay = 0.045;
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  const baseFreq = preset === 'wood_chop' ? 165 : preset === 'clay_soft' ? 115 : 138;
  osc.frequency.setValueAtTime(baseFreq * pitchJitter, when + thockDelay);
  osc.frequency.exponentialRampToValueAtTime(48, when + thockDelay + 0.065);

  oscGain.gain.setValueAtTime(0.001, when + thockDelay);
  oscGain.gain.exponentialRampToValueAtTime(0.30 * gainAmount, when + thockDelay + 0.006);
  oscGain.gain.exponentialRampToValueAtTime(0.001, when + thockDelay + 0.08);

  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(when + thockDelay);
  osc.stop(when + thockDelay + 0.09);
}

/**
 * Delicate crystalline reveal chime (E Lydian glass celesta + fine airy sparkle),
 * distinct from paintstroke's Cmaj9 bell and mural's warm Dmaj9 chord.
 */
function scheduleRevealAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  gainAmount: number,
): void {
  const notes = [659.25, 987.77, 1244.51, 1479.98, 1975.53];
  notes.forEach((freq, i) => {
    const t = when + i * 0.056;
    const dur = 1.05 + i * 0.08;

    const fund = ctx.createOscillator();
    const sparkle = ctx.createOscillator();
    const g = ctx.createGain();
    const gSparkle = ctx.createGain();

    fund.type = 'sine';
    sparkle.type = 'sine';
    fund.frequency.setValueAtTime(freq, t);
    sparkle.frequency.setValueAtTime(freq * 2.756, t); // subtle glassy harmonic partial

    gSparkle.gain.setValueAtTime(0.001, t);
    gSparkle.gain.exponentialRampToValueAtTime(0.11 * gainAmount, t + 0.006);
    gSparkle.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);

    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.19 * gainAmount, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    fund.connect(g);
    sparkle.connect(gSparkle);
    g.connect(dest);
    gSparkle.connect(dest);

    fund.start(t);
    sparkle.start(t);
    fund.stop(t + dur + 0.04);
    sparkle.stop(t + 0.32);
  });

  // Delicate high airy shimmer sweep with random noise offset
  const nBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = nBuf;
  const offset = Math.random() * Math.max(0.01, nBuf.duration - 0.42);
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(3400, when);
  hp.frequency.exponentialRampToValueAtTime(7600, when + 0.32);
  hp.Q.setValueAtTime(2.6, when);

  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, when);
  ng.gain.exponentialRampToValueAtTime(0.095 * gainAmount, when + 0.11);
  ng.gain.exponentialRampToValueAtTime(0.0008, when + 0.35);

  src.connect(hp);
  hp.connect(ng);
  ng.connect(dest);
  src.start(when, offset);
  src.stop(when + 0.38);
}

export function triggerLiveCutSound(preset: SoundPreset, volumePct: number, cutIndex: number): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    const jitter = 0.92 + ((cutIndex * 17) % 16) * 0.01;
    scheduleCutAt(audio.ctx, audio.master, audio.ctx.currentTime, preset, vol, jitter);
  } catch {
    // ignore audio errors during page teardown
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
    // ignore audio errors during page teardown
  }
}

export async function renderAsmrAudioTrackOffline(
  plan: TimelinePlan,
  preset: SoundPreset,
  volumePct: number,
  sampleRate = 48000,
): Promise<AudioBuffer> {
  const totalSamples = Math.max(sampleRate, Math.ceil(plan.totalDurationSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-10, 0);
  comp.ratio.setValueAtTime(5, 0);
  comp.connect(offline.destination);

  const vol = Math.min(1, Math.max(0, volumePct / 100));

  if (vol > 0) {
    let lastSoundTime = -1;
    for (const cut of plan.cuts) {
      // Align audio hit to blade entering slab (p = 0.40) matching live playback, squash, and kerf open
      const hitTime = cut.startTime + (cut.endTime - cut.startTime) * 0.40;
      if (hitTime - lastSoundTime < 0.048) continue;
      lastSoundTime = hitTime;
      const jitter = 0.92 + ((cut.cutNumber * 17) % 16) * 0.01;
      scheduleCutAt(offline, comp, hitTime, preset, vol, jitter);
    }
    const lastCut = plan.cuts[plan.cuts.length - 1];
    const lastPause = plan.pauses[plan.pauses.length - 1];
    const revealAt =
      lastPause && (!lastCut || lastPause.endTime > lastCut.endTime)
        ? lastPause.endTime
        : lastCut?.endTime;
    if (revealAt !== undefined) {
      scheduleRevealAt(offline, comp, revealAt + 0.04, vol);
    }
  }

  return offline.startRendering();
}
