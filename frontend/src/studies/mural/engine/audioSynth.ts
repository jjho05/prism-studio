import type { MuralTimelinePlan, SoundPreset } from '../types/mural';

let sharedCtx: AudioContext | null = null;
let sharedGain: GainNode | null = null;
let sharedSessionBus: GainNode | null = null;
let sharedMaster: DynamicsCompressorNode | null = null;

interface LiveWindNodes {
  src: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}
let activeWind: LiveWindNodes | null = null;

const contextPinkBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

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

function stopActiveWind(): void {
  const wind = activeWind;
  activeWind = null;
  if (!wind) return;
  try {
    wind.src.stop();
  } catch {
    // ignore if already stopped
  }
  try {
    wind.src.disconnect();
    wind.filter.disconnect();
    wind.gain.disconnect();
  } catch {
    // ignore
  }
}

export function silenceLiveAudio(): void {
  try {
    stopActiveWind();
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
    stopActiveWind();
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

/** Stereo 2.8s loopable pink-noise buffer (Paul Kellet filter) with gentle seam crossfade. */
function getOrCreatePinkNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = contextPinkBuffers.get(ctx);
  if (existing) return existing;
  const durationSec = 2.8;
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const fadeSamples = Math.min(2048, Math.floor(len * 0.04));

  for (let chIdx = 0; chIdx < 2; chIdx++) {
    const ch = buf.getChannelData(chIdx);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      ch[i] = sample;
      const a = Math.abs(sample);
      if (a > peak) peak = a;
    }
    const norm = 0.82 / peak;
    for (let i = 0; i < len; i++) ch[i] *= norm;
    // Crossfade end into start for seamless looping
    for (let i = 0; i < fadeSamples; i++) {
      const w = i / fadeSamples;
      const tailIdx = len - fadeSamples + i;
      const blended = ch[tailIdx] * (1 - w) + ch[i] * w;
      ch[tailIdx] = blended;
    }
  }

  contextPinkBuffers.set(ctx, buf);
  return buf;
}

function getWindFilterHz(preset: SoundPreset, waveActivity01: number): number {
  const act = Math.max(0, Math.min(1, waveActivity01));
  if (preset === 'spray_mist') return 360 + act * 420;
  if (preset === 'roller_soft') return 260 + act * 300;
  return 310 + act * 360;
}

function getWindTargetGain(preset: SoundPreset, vol: number, waveActivity01: number): number {
  const act = Math.max(0, Math.min(1, waveActivity01));
  const base = preset === 'aerial_wind' ? 0.085 : 0.055;
  const swell = preset === 'aerial_wind' ? 0.11 : 0.075;
  return (base + act * swell) * vol;
}

/** Updates the continuous gentle pink-noise aerial wind bed during live playback. */
export function updateLiveWindBed(
  preset: SoundPreset,
  volumePct: number,
  waveActivity01: number,
  isOrbitOnly = false,
): void {
  try {
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    if (vol <= 0.001) {
      stopActiveWind();
      return;
    }
    const audio = ensureLiveAudio();
    if (!audio || audio.ctx.state !== 'running') return;
    const effectivePreset: SoundPreset = isOrbitOnly ? 'aerial_wind' : preset;
    const now = audio.ctx.currentTime;
    audio.gain.gain.cancelScheduledValues(now);
    audio.gain.gain.setValueAtTime(1, now);

    if (!activeWind) {
      const pBuf = getOrCreatePinkNoiseBuffer(audio.ctx);
      const src = audio.ctx.createBufferSource();
      src.buffer = pBuf;
      src.loop = true;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.85, now);
      filter.frequency.setValueAtTime(getWindFilterHz(effectivePreset, waveActivity01), now);
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      src.connect(filter);
      filter.connect(g);
      g.connect(audio.master);
      const randOffset = Math.random() * Math.max(0.05, pBuf.duration - 0.2);
      src.start(now, randOffset);
      activeWind = { src, filter, gain: g };
    }

    activeWind.filter.frequency.setTargetAtTime(
      getWindFilterHz(effectivePreset, waveActivity01),
      now,
      0.16,
    );
    activeWind.gain.gain.setTargetAtTime(
      getWindTargetGain(effectivePreset, vol, waveActivity01),
      now,
      0.18,
    );
  } catch {
    // ignore
  }
}

function scheduleSoftSweepAt(
  ctx: BaseAudioContext,
  dest: AudioNode,
  when: number,
  preset: SoundPreset,
  gainAmount: number,
  waveEnv01: number,
  jitter = 1.0,
): void {
  if (preset === 'aerial_wind') {
    // Pure wind mode relies on the continuous pink-noise aerial bed with soft gusts
    const pBuf = getOrCreatePinkNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = pBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(0.9, when);
    bp.frequency.setValueAtTime(340 * jitter, when);
    bp.frequency.exponentialRampToValueAtTime(620 * jitter, when + 0.36);
    const g = ctx.createGain();
    const peak = (0.045 + waveEnv01 * 0.05) * gainAmount;
    g.gain.setValueAtTime(0.0005, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), when + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0005, when + 0.42);
    const offset = Math.random() * Math.max(0.05, pBuf.duration - 0.5);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(when, offset);
    src.stop(when + 0.45);
    return;
  }

  const pBuf = getOrCreatePinkNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = pBuf;
  const filter = ctx.createBiquadFilter();
  const g = ctx.createGain();
  const swellScale = 0.45 + 0.55 * Math.max(0, Math.min(1, waveEnv01));

  if (preset === 'spray_mist') {
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.15, when);
    filter.frequency.setValueAtTime(1950 * jitter, when);
    filter.frequency.exponentialRampToValueAtTime(3100 * jitter, when + 0.24);
    const peak = 0.095 * gainAmount * swellScale;
    g.gain.setValueAtTime(0.0005, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), when + 0.065);
    g.gain.exponentialRampToValueAtTime(0.0005, when + 0.28);
    const offset = Math.random() * Math.max(0.05, pBuf.duration - 0.35);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(when, offset);
    src.stop(when + 0.31);
    return;
  }

  // roller_soft — velvety filtered brush/roller pass with zero metronomic 180Hz thump
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(0.95, when);
  filter.frequency.setValueAtTime(640 * jitter, when);
  filter.frequency.exponentialRampToValueAtTime(1280 * jitter, when + 0.22);
  const peak = 0.115 * gainAmount * swellScale;
  g.gain.setValueAtTime(0.0005, when);
  g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), when + 0.075);
  g.gain.exponentialRampToValueAtTime(0.0005, when + 0.30);
  const offset = Math.random() * Math.max(0.05, pBuf.duration - 0.38);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(when, offset);
  src.stop(when + 0.33);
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

  // Soft breeze shimmer swell using pink noise with random start offset
  const pBuf = getOrCreatePinkNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = pBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(750, when);
  bp.frequency.exponentialRampToValueAtTime(2900, when + 0.48);
  bp.Q.setValueAtTime(1.25, when);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, when);
  ng.gain.exponentialRampToValueAtTime(0.14 * gainAmount, when + 0.18);
  ng.gain.exponentialRampToValueAtTime(0.001, when + 0.56);
  const offset = Math.random() * Math.max(0.05, pBuf.duration - 0.62);
  src.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  src.start(when, offset);
  src.stop(when + 0.60);
}

export function triggerLivePaintPulse(
  preset: SoundPreset,
  volumePct: number,
  idx: number,
  totalPulses = 48,
): void {
  try {
    const audio = ensureLiveAudio();
    if (!audio || volumePct <= 0 || audio.ctx.state !== 'running') return;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setValueAtTime(1, audio.ctx.currentTime);
    const vol = Math.min(1, Math.max(0, volumePct / 100));
    const frac = totalPulses > 1 ? Math.max(0, Math.min(1, idx / (totalPulses - 1))) : 0.5;
    const waveEnv = Math.sin(frac * Math.PI);
    const jitter = 0.88 + ((idx * 19) % 25) * 0.01;
    scheduleSoftSweepAt(audio.ctx, audio.master, audio.ctx.currentTime, preset, vol, waveEnv, jitter);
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
    // Force pure aerial wind bed in orbit-only mode so no roller sweeps leak in
    const effectivePreset: SoundPreset = plan.mode === 'orbit' ? 'aerial_wind' : preset;
    const dur = Math.max(0.5, plan.totalDurationSec);

    // 1. Continuous filtered pink-noise aerial wind bed with random start offset
    const pBuf = getOrCreatePinkNoiseBuffer(offline);
    const windSrc = offline.createBufferSource();
    windSrc.buffer = pBuf;
    windSrc.loop = true;
    const windFilter = offline.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.Q.setValueAtTime(0.85, 0);
    const windGain = offline.createGain();
    windGain.gain.setValueAtTime(0.0001, 0);
    windFilter.frequency.setValueAtTime(getWindFilterHz(effectivePreset, 0.15), 0);

    const slices = 48;
    const activeEnd = Math.max(0.1, plan.holdStartSec);
    for (let s = 1; s <= slices; s++) {
      const t = (s / slices) * dur;
      const inWave = t <= activeEnd;
      const frac = inWave ? t / activeEnd : 1;
      const waveAct = inWave ? Math.sin(frac * Math.PI) : Math.max(0.12, 0.35 * (1 - (t - activeEnd) / Math.max(0.2, dur - activeEnd)));
      windFilter.frequency.linearRampToValueAtTime(getWindFilterHz(effectivePreset, waveAct), t);
      windGain.gain.linearRampToValueAtTime(
        Math.max(0.0005, getWindTargetGain(effectivePreset, vol, waveAct)),
        t,
      );
    }
    const endFade = Math.max(0.05, dur - 0.18);
    windGain.gain.setValueAtTime(Math.max(0.0005, getWindTargetGain(effectivePreset, vol, 0.12)), endFade);
    windGain.gain.linearRampToValueAtTime(0.0001, dur);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(comp);
    const windOffset = Math.random() * Math.max(0.05, pBuf.duration - 0.2);
    windSrc.start(0, windOffset);
    windSrc.stop(dur);

    // 2. Soft overlapping roller/spray wisps only when painting (orbit uses pure aerial wind bed)
    if (plan.mode !== 'orbit') {
      const total = plan.paintPulseTimes.length;
      plan.paintPulseTimes.forEach((t, i) => {
        const frac = total > 1 ? i / (total - 1) : 0.5;
        const waveEnv = Math.sin(frac * Math.PI);
        const jitter = 0.88 + ((i * 19) % 25) * 0.01;
        scheduleSoftSweepAt(offline, comp, t, effectivePreset, vol, waveEnv, jitter);
      });
    }

    scheduleRevealAt(offline, comp, Math.max(0.1, plan.holdStartSec + 0.02), vol);
  }

  return offline.startRendering();
}
