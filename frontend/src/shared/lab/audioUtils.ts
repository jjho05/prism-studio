let liveCtx: AudioContext | null = null;

export function getLiveAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!liveCtx || liveCtx.state === 'closed') {
    liveCtx = new Ctor();
  }
  if (liveCtx.state === 'suspended') {
    liveCtx.resume().catch(() => undefined);
  }
  return liveCtx;
}

export function playSoftClick(opts: {
  freq: number;
  decaySec?: number;
  gain?: number;
  type?: OscillatorType;
  q?: number;
}): void {
  const ctx = getLiveAudioContext();
  if (!ctx) return;
  const freq = Number.isFinite(opts.freq) && opts.freq > 0 ? opts.freq : 440;
  const decay = Math.max(0.015, opts.decaySec ?? 0.055);
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), now + decay);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, opts.gain ?? 0.08), now + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0001, now + decay);
  osc.connect(env);
  env.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      env.disconnect();
    } catch {
      // ignore
    }
  };
  osc.start(now);
  osc.stop(now + decay + 0.02);
}

export function playPluckTone(opts: {
  freq: number;
  decaySec?: number;
  gain?: number;
}): void {
  const ctx = getLiveAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const filt = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const dur = opts.decaySec ?? 0.16;

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(opts.freq, now);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(Math.min(4800, opts.freq * 5), now);
  filt.frequency.exponentialRampToValueAtTime(Math.max(220, opts.freq * 1.1), now + dur);

  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(opts.gain ?? 0.04, now + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(filt);
  filt.connect(env);
  env.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      filt.disconnect();
      env.disconnect();
    } catch {
      // ignore
    }
  };
  osc.start(now);
  osc.stop(now + dur + 0.03);
}

export function playRevealChord(volPct: number, baseHz = 261.63): void {
  const ctx = getLiveAudioContext();
  if (!ctx) return;
  const vol = Math.max(0, Math.min(1, volPct / 100)) * 0.08;
  if (vol < 0.001) return;
  const now = ctx.currentTime;
  const ratios = [1, 1.25, 1.5, 2];
  ratios.forEach((r, idx) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const start = now + idx * 0.055;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseHz * r, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(vol, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(start);
    osc.stop(start + 0.92);
  });
}

export async function renderOfflineImpulseTrack(opts: {
  durationSec: number;
  holdSec: number;
  soundVol: number;
  baseHz: number;
  eventDensityPerSec: number;
  wave?: OscillatorType;
  chordBaseHz?: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sr = 48000;
  const total = Math.max(1, opts.durationSec);
  const vol = Math.max(0, Math.min(1, opts.soundVol / 100));
  if (vol <= 0.005) return null;

  const ctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
  const activeDur = Math.max(0.2, total - Math.max(0.4, opts.holdSec));
  const step = 1 / Math.max(2, opts.eventDensityPerSec);

  // Pentatonic-ish harmonic ticks during animation
  const scale = [1, 1.125, 1.25, 1.5, 1.667, 2];
  let idx = 0;
  for (let t = 0.02; t < activeDur - 0.05; t += step * (0.85 + ((idx * 17) % 10) * 0.03)) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = opts.wave ?? 'triangle';
    const f = opts.baseHz * scale[idx % scale.length];
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(45, f * 0.55), t + 0.045);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol * 0.045, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
    idx++;
  }

  // Reveal chord
  const chordStart = Math.max(0.1, activeDur);
  const baseChord = opts.chordBaseHz ?? 261.63;
  [1, 1.25, 1.5, 2].forEach((r, ci) => {
    const t = chordStart + ci * 0.055;
    if (t >= total - 0.1) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseChord * r, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol * 0.07, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(total, t + 0.9));
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(t);
    osc.stop(Math.min(total, t + 0.95));
  });

  return ctx.startRendering();
}
