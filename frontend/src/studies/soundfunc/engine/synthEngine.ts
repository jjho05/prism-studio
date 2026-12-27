import type {
  AudioMixMode,
  CompiledFormulaModel,
  DrumMode,
  SoundScore,
  SynthTimbre,
} from '../types/soundfunc';

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

let sharedCtx: AudioContext | null = null;
let sharedMaster: DynamicsCompressorNode | null = null;
let sharedOutGain: GainNode | null = null;
let sharedVoiceBus: GainNode | null = null;
const contextNoiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function ensureLiveCtx(): { ctx: AudioContext; dest: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    sharedCtx = new Ctor();
    sharedMaster = sharedCtx.createDynamicsCompressor();
    sharedMaster.threshold.setValueAtTime(-12, 0);
    sharedMaster.knee.setValueAtTime(10, 0);
    sharedMaster.ratio.setValueAtTime(4, 0);
    sharedMaster.connect(sharedCtx.destination);
    sharedOutGain = sharedCtx.createGain();
    sharedOutGain.gain.setValueAtTime(0.95, 0);
    sharedOutGain.connect(sharedMaster);
    sharedVoiceBus = sharedCtx.createGain();
    sharedVoiceBus.gain.setValueAtTime(1, 0);
    sharedVoiceBus.connect(sharedOutGain);
  } else if (!sharedVoiceBus && sharedOutGain) {
    sharedVoiceBus = sharedCtx.createGain();
    sharedVoiceBus.gain.setValueAtTime(1, 0);
    sharedVoiceBus.connect(sharedOutGain);
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  if (!sharedVoiceBus) return null;
  return { ctx: sharedCtx, dest: sharedVoiceBus };
}

export function silenceSoundFuncLiveAudio(): void {
  try {
    if (sharedVoiceBus) {
      try {
        sharedVoiceBus.disconnect();
      } catch {
        // ignore
      }
      sharedVoiceBus = null;
    }
    if (sharedCtx && sharedOutGain) {
      sharedVoiceBus = sharedCtx.createGain();
      sharedVoiceBus.gain.setValueAtTime(1, sharedCtx.currentTime);
      sharedVoiceBus.connect(sharedOutGain);
    }
  } catch {
    // ignore
  }
}

export function unlockSoundFuncLiveAudio(): void {
  try {
    ensureLiveCtx();
  } catch {
    // ignore audio unlock errors
  }
}

export function closeSoundFuncLiveAudio(): void {
  silenceSoundFuncLiveAudio();
  if (sharedCtx) {
    const ctx = sharedCtx;
    sharedCtx = null;
    sharedMaster = null;
    sharedOutGain = null;
    sharedVoiceBus = null;
    ctx.close().catch(() => {});
  }
}

function createStereoBuffer(numFrames: number, sampleRate: number): AudioBuffer {
  if (typeof AudioBuffer !== 'undefined') {
    return new AudioBuffer({ numberOfChannels: 2, length: numFrames, sampleRate });
  }
  const live = ensureLiveCtx();
  if (live) return live.ctx.createBuffer(2, numFrames, sampleRate);
  throw new Error('AudioBuffer no soportado en este entorno.');
}

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = contextNoiseBuffers.get(ctx);
  if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  contextNoiseBuffers.set(ctx, buf);
  return buf;
}

export function scheduleDrumHit(
  ctx: BaseAudioContext,
  dest: AudioNode,
  kind: 'kick' | 'snare' | 'hihat',
  when: number,
  gainAmount: number,
): void {
  if (gainAmount <= 0.001) return;
  if (kind === 'kick') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.14);
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(0.38 * gainAmount, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.22);
    osc.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + 0.24);
    return;
  }

  if (kind === 'snare') {
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1200, when);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, when);
    ng.gain.linearRampToValueAtTime(0.22 * gainAmount, when + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.001, when + 0.13);
    nSrc.connect(hp);
    hp.connect(ng);
    ng.connect(dest);
    nSrc.start(when);
    nSrc.stop(when + 0.15);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, when);
    body.frequency.exponentialRampToValueAtTime(98, when + 0.09);
    bg.gain.setValueAtTime(0.001, when);
    bg.gain.linearRampToValueAtTime(0.22 * gainAmount, when + 0.003);
    bg.gain.exponentialRampToValueAtTime(0.001, when + 0.11);
    body.connect(bg);
    bg.connect(dest);
    body.start(when);
    body.stop(when + 0.12);
    return;
  }

  // Crisp hi-hat tick
  const hSrc = ctx.createBufferSource();
  hSrc.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'highpass';
  bp.frequency.setValueAtTime(6200, when);
  const hg = ctx.createGain();
  hg.gain.setValueAtTime(0.001, when);
  hg.gain.linearRampToValueAtTime(0.11 * gainAmount, when + 0.002);
  hg.gain.exponentialRampToValueAtTime(0.001, when + 0.055);
  hSrc.connect(bp);
  bp.connect(hg);
  hg.connect(dest);
  hSrc.start(when);
  hSrc.stop(when + 0.065);
}

export function scheduleMelodyVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  when: number,
  durSec: number,
  timbre: SynthTimbre,
  gainAmount: number,
): void {
  if (gainAmount <= 0.001) return;
  const freq = midiToHz(midi);
  const tail = Math.min(0.9, Math.max(0.16, durSec * 1.45));

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0008, when);

  if (timbre === 'dreamy') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lpf = ctx.createBiquadFilter();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 1.0035, when);

    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(6800, freq * 6.5), when);
    lpf.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.8), when + tail);
    lpf.Q.setValueAtTime(1.1, when);

    env.gain.linearRampToValueAtTime(0.24 * gainAmount, when + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0008, when + tail + 0.09);

    osc1.connect(lpf);
    osc2.connect(lpf);
    lpf.connect(env);
    env.connect(dest);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + tail + 0.12);
    osc2.stop(when + tail + 0.12);
    return;
  }

  if (timbre === 'epiano') {
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    carrier.type = 'sine';
    mod.type = 'sine';
    carrier.frequency.setValueAtTime(freq, when);
    mod.frequency.setValueAtTime(freq * 2, when);
    modGain.gain.setValueAtTime(freq * 0.45, when);
    modGain.gain.exponentialRampToValueAtTime(1, when + tail * 0.45);

    env.gain.linearRampToValueAtTime(0.25 * gainAmount, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0008, when + tail + 0.12);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(dest);

    carrier.start(when);
    mod.start(when);
    carrier.stop(when + tail + 0.15);
    mod.stop(when + tail + 0.15);
    return;
  }

  if (timbre === 'celesta') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 4, when);
    g2.gain.setValueAtTime(0.22, when);
    g2.gain.exponentialRampToValueAtTime(0.005, when + 0.14);

    env.gain.linearRampToValueAtTime(0.23 * gainAmount, when + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0008, when + tail + 0.16);

    osc1.connect(env);
    osc2.connect(g2);
    g2.connect(env);
    env.connect(dest);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + tail + 0.18);
    osc2.stop(when + tail + 0.18);
    return;
  }

  if (timbre === 'chiptune') {
    const osc = ctx.createOscillator();
    const lpf = ctx.createBiquadFilter();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, when);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(Math.min(4800, freq * 5), when);
    env.gain.linearRampToValueAtTime(0.14 * gainAmount, when + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0008, when + Math.max(0.12, durSec * 0.92));

    osc.connect(lpf);
    lpf.connect(env);
    env.connect(dest);
    osc.start(when);
    osc.stop(when + durSec + 0.04);
    return;
  }

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);
  env.gain.linearRampToValueAtTime(0.22 * gainAmount, when + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0008, when + Math.max(0.14, durSec * 0.95));
  osc.connect(env);
  env.connect(dest);
  osc.start(when);
  osc.stop(when + durSec + 0.05);
}

export function scheduleBassVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  when: number,
  durSec: number,
  timbre: SynthTimbre,
  gainAmount: number,
): void {
  if (gainAmount <= 0.001) return;
  const freq = midiToHz(midi);
  const tail = Math.min(2.6, Math.max(0.25, durSec * 0.92));

  const sub = ctx.createOscillator();
  const warm = ctx.createOscillator();
  const lpf = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const warmGain = ctx.createGain();

  sub.type = 'sine';
  warm.type = timbre === 'chiptune' ? 'sawtooth' : 'triangle';
  sub.frequency.setValueAtTime(freq, when);
  warm.frequency.setValueAtTime(freq * 2, when);

  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(Math.max(260, freq * 3.4), when);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(140, freq * 1.5), when + tail);

  warmGain.gain.setValueAtTime(timbre === 'desmos' ? 0.15 : 0.3, when);
  env.gain.setValueAtTime(0.0008, when);
  env.gain.linearRampToValueAtTime(0.28 * gainAmount, when + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0008, when + tail + 0.06);

  sub.connect(env);
  warm.connect(warmGain);
  warmGain.connect(lpf);
  lpf.connect(env);
  env.connect(dest);

  sub.start(when);
  warm.start(when);
  sub.stop(when + tail + 0.08);
  warm.stop(when + tail + 0.08);
}

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Sound Factory / Desmos exact pitch mapping with soft fade near visual plot clip limit:
 * y = 0 corresponds to F3 (174.614 Hz), +1/7.79 up increases pitch by 1 semitone.
 * Smoothly tapers gain across |y| in [6.2, 8.1] to match renderer2d visual clamp (~8.1).
 */
function rawYToVoiceParams(rawY: number): { hz: number; ampScale: number } | null {
  if (!Number.isFinite(rawY)) return null;
  const absY = Math.abs(rawY);
  if (absY >= 8.1) return null; // match visual draw clamp boundary
  const semitonesAboveF3 = rawY * 7.79;
  const hz = 174.6141157 * Math.pow(2, semitonesAboveF3 / 12);
  if (!Number.isFinite(hz) || hz < 46 || hz > 5400) return null;
  const ampScale = absY <= 6.2 ? 1.0 : 1.0 - smoothstep01((absY - 6.2) / 1.9);
  return { hz, ampScale };
}

function sampleWaveByTimbre(phaseRad: number, timbre: SynthTimbre): number {
  if (timbre === 'chiptune') {
    const wrapped = (phaseRad / (Math.PI * 2)) % 1;
    return wrapped < 0.35 ? 0.55 : -0.55;
  }
  if (timbre === 'desmos') {
    // Soft triangle wave matching crisp math trace sound
    const p = ((phaseRad / (Math.PI * 2)) % 1 + 1) % 1;
    return 1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25));
  }
  if (timbre === 'epiano' || timbre === 'celesta') {
    return 0.72 * Math.sin(phaseRad) + 0.22 * Math.sin(phaseRad * 2) + 0.08 * Math.sin(phaseRad * 4);
  }
  // 'dreamy' warm blend
  const p = ((phaseRad / (Math.PI * 2)) % 1 + 1) % 1;
  return 0.65 * Math.sin(phaseRad) + 0.28 * Math.sin(phaseRad * 2) * 0.45 + 0.25 * (1 - 4 * Math.abs(Math.round(p - 0.25) - (p - 0.25)));
}

/**
 * Sample-accurate synthesis for Free Formula mode (tan(x^3/20), drum formulas, lasers, sweeps).
 */
export function synthesizeFreeFormulaAudioBuffer(params: {
  model: CompiledFormulaModel;
  timbre: SynthTimbre;
  volumePct: number;
  durationSec?: number;
  sampleRate?: number;
}): AudioBuffer {
  const { model, timbre, volumePct, sampleRate = 48000 } = params;
  const dur = Math.max(0.5, params.durationSec ?? model.getDurationSec());
  const numFrames = Math.max(Math.round(sampleRate * 0.5), Math.ceil(dur * sampleRate));
  const buffer = createStereoBuffer(numFrames, sampleRate);

  const chL = buffer.getChannelData(0);
  const chR = buffer.getChannelData(1);

  const vol = Math.max(0, Math.min(1, volumePct / 100));
  if (vol <= 0.001) return buffer;

  const evalPrimary = model.evalRawY || model.evalY;
  const evalSecondary = model.evalRawY2 || model.evalY2;

  const spanX = model.halfSpanX * 2;
  const xStart = -model.halfSpanX;
  const stride = 4; // evaluate math at 12 kHz control rate -> zero lag & crisp drum bursts
  const dt = 1 / sampleRate;
  const attackCoef = 1 - Math.exp(-dt / 0.003);
  const releaseCoef = 1 - Math.exp(-dt / 0.005);

  let phase1 = 0;
  let phase2 = 0;
  let env1 = 0;
  let env2 = 0;
  let freq1Start = 220;
  let freq1End = 220;
  let freq2Start = 110;
  let freq2End = 110;
  let target1 = 0;
  let target2 = 0;

  const fadeOutSamples = Math.min(Math.round(sampleRate * 0.014), Math.floor(numFrames * 0.1));
  const fadeOutStart = numFrames - fadeOutSamples;

  for (let i = 0; i < numFrames; i++) {
    const sub = i % stride;
    if (sub === 0) {
      const u = i / numFrames;
      const uNext = Math.min(1, (i + stride) / numFrames);
      const x = xStart + u * spanX;
      const xNext = xStart + uNext * spanX;

      const r1 = evalPrimary(x);
      const v1 = r1 !== null ? rawYToVoiceParams(r1) : null;
      if (v1 !== null) {
        const r1Next = evalPrimary(xNext);
        const v1Next = r1Next !== null ? rawYToVoiceParams(r1Next) : null;
        freq1Start = v1.hz;
        // Hold frequency cleanly when leaving into an asymptote/rest so no swoop occurs
        freq1End = v1Next !== null ? v1Next.hz : v1.hz;
        target1 = v1.ampScale;
      } else {
        freq1End = freq1Start;
        target1 = 0;
      }

      const r2 = evalSecondary(x);
      const v2 = r2 !== null ? rawYToVoiceParams(r2) : null;
      if (v2 !== null) {
        const r2Next = evalSecondary(xNext);
        const v2Next = r2Next !== null ? rawYToVoiceParams(r2Next) : null;
        freq2Start = v2.hz;
        freq2End = v2Next !== null ? v2Next.hz : v2.hz;
        target2 = 0.85 * v2.ampScale;
      } else {
        freq2End = freq2Start;
        target2 = 0;
      }
    }

    // Linear frequency interpolation eliminates 12 kHz control-rate zipper aliasing on fast sweeps
    const interpFrac = sub / stride;
    const instFreq1 = freq1Start + (freq1End - freq1Start) * interpFrac;
    const instFreq2 = freq2Start + (freq2End - freq2Start) * interpFrac;

    env1 += (target1 > env1 ? attackCoef : releaseCoef) * (target1 - env1);
    env2 += (target2 > env2 ? attackCoef : releaseCoef) * (target2 - env2);

    phase1 = (phase1 + Math.PI * 2 * instFreq1 * dt) % (Math.PI * 2);
    phase2 = (phase2 + Math.PI * 2 * instFreq2 * dt) % (Math.PI * 2);

    const w1 = env1 > 0.0005 ? env1 * sampleWaveByTimbre(phase1, timbre) * 0.42 : 0;
    const w2 = env2 > 0.0005 ? env2 * Math.sin(phase2) * 0.34 : 0;

    // Gentle stereo spread (-0.25 -> +0.25 pan sweep across X) + click-free loop fade-out
    const pan = ((i / numFrames) - 0.5) * 0.36;
    const edgeFade = i >= fadeOutStart ? Math.max(0, (numFrames - 1 - i) / Math.max(1, fadeOutSamples)) : 1;
    const mono = Math.tanh((w1 + w2) * vol * 1.15) * edgeFade;
    chL[i] = mono * (1 - Math.max(0, pan));
    chR[i] = mono * (1 + Math.min(0, pan));
  }

  return buffer;
}

export function resolveDrumForScoreStep(drumMode: DrumMode, stepIdx: number, stepsPerBeat: 2 | 4): 'kick' | 'snare' | 'hihat' | null {
  if (drumMode === 'off') return null;
  const subIdx = stepIdx % (stepsPerBeat * 4);
  if (drumMode === 'groove') {
    const slot = stepIdx % 4;
    if (slot === 0) return 'kick';
    if (slot === 2) return 'snare';
    return 'hihat';
  }
  if (subIdx === 0 || subIdx === 3 || subIdx === 6) return 'kick';
  if (subIdx === 2 || (stepsPerBeat === 4 && subIdx === 10)) return 'snare';
  return 'hihat';
}

interface SchedulerParams {
  score: SoundScore;
  playbackSpeed: number;
  timbre: SynthTimbre;
  mixMode: AudioMixMode;
  drumMode: DrumMode;
  soundEnabled: boolean;
  soundVol: number;
  loopPlayback: boolean;
  durationSec: number;
}

const LOOKAHEAD_SCHEDULE_AHEAD_SEC = 0.1;
const LOOKAHEAD_INTERVAL_MS = 25;

export class LiveScoreAudioController {
  private streamSrcNode: AudioBufferSourceNode | null = null;
  private streamGainNode: GainNode | null = null;
  private streamToken = 0;

  // Lightweight audio-clock lookahead scheduler (prevents frame-jitter flam & chord-burst dumps)
  private schedulerRunning = false;
  private schedulerTimerId: number | null = null;
  private schedulerAnchorAudioTime = 0;
  private schedulerAnchorScoreTime = 0;
  private schedulerLastStep = -1;
  private schedulerTriggeredBass = new Set<number>();
  private schedulerParams: SchedulerParams | null = null;

  stopAll(): void {
    this.stopScheduler();
    this.stopBufferStream();
    silenceSoundFuncLiveAudio();
  }

  resetCursor(): void {
    this.stopScheduler();
  }

  private stopScheduler(): void {
    if (this.schedulerTimerId !== null) {
      window.clearInterval(this.schedulerTimerId);
      this.schedulerTimerId = null;
    }
    this.schedulerRunning = false;
    this.schedulerLastStep = -1;
    this.schedulerTriggeredBass.clear();
    this.schedulerParams = null;
  }

  /** Returns the exact audio-clock score time while the lookahead scheduler is actively running. */
  getClockScoreTime(): number | null {
    if (!this.schedulerRunning || !this.schedulerParams || !sharedCtx || sharedCtx.state !== 'running') {
      return null;
    }
    const speed = Math.max(0.25, this.schedulerParams.playbackSpeed);
    const t = this.schedulerAnchorScoreTime + (sharedCtx.currentTime - this.schedulerAnchorAudioTime) * speed;
    if (!Number.isFinite(t)) return null;
    return Math.max(0, t);
  }

  private pumpScheduler = (): void => {
    if (!this.schedulerRunning || !this.schedulerParams) return;
    const params = this.schedulerParams;
    if (!params.soundEnabled || params.soundVol <= 0 || params.mixMode === 'original') return;
    const audio = ensureLiveCtx();
    if (!audio || audio.ctx.state !== 'running') return;

    const { score, timbre, mixMode, drumMode, soundVol, loopPlayback, durationSec } = params;
    const speed = Math.max(0.25, params.playbackSpeed);
    const stepsPerSec = (score.bpm * score.stepsPerBeat) / 60;
    const stepScoreDur = 1 / Math.max(0.1, stepsPerSec);
    const stepRealDur = stepScoreDur / speed;
    const nowAudio = audio.ctx.currentTime;

    let curScoreTime = this.schedulerAnchorScoreTime + (nowAudio - this.schedulerAnchorAudioTime) * speed;
    if (durationSec > 0 && curScoreTime >= durationSec) {
      if (loopPlayback) {
        this.schedulerAnchorAudioTime += (durationSec - this.schedulerAnchorScoreTime) / speed;
        this.schedulerAnchorScoreTime = 0;
        this.schedulerLastStep = -1;
        this.schedulerTriggeredBass.clear();
        curScoreTime = Math.max(0, (nowAudio - this.schedulerAnchorAudioTime) * speed);
      } else {
        return;
      }
    }

    const horizonScoreTime = curScoreTime + LOOKAHEAD_SCHEDULE_AHEAD_SEC * speed;
    const horizonStep = Math.min(score.totalSteps - 1, Math.floor(horizonScoreTime * stepsPerSec));
    const isFreshStart = this.schedulerLastStep < 0;
    const startStep = isFreshStart ? Math.max(0, Math.floor(curScoreTime * stepsPerSec)) : this.schedulerLastStep + 1;
    const volNorm = Math.max(0, Math.min(1, soundVol / 100)) * (mixMode === 'blend' ? 0.72 : 1.0);

    for (let st = startStep; st <= horizonStep; st++) {
      const stepScoreTime = st * stepScoreDur;
      if (durationSec > 0 && stepScoreTime >= durationSec) break;
      const exactWhen = this.schedulerAnchorAudioTime + (stepScoreTime - this.schedulerAnchorScoreTime) / speed;
      this.schedulerLastStep = st;

      // Drop stale steps (>50ms late) instead of dumping chord bursts after tab throttling / frame stalls
      if (exactWhen < nowAudio - 0.05) continue;
      const when = Math.max(nowAudio + 0.002, exactWhen);

      const mel = score.melodyMidi[st];
      if (mel !== null && mel !== undefined) {
        scheduleMelodyVoice(audio.ctx, audio.dest, mel, when, stepRealDur, timbre, volNorm);
      }

      for (let bi = 0; bi < score.bassSpans.length; bi++) {
        if (this.schedulerTriggeredBass.has(bi)) continue;
        const sp = score.bassSpans[bi];
        const hitsStart = sp.startStep === st;
        const catchesActiveOnStart = isFreshStart && st === startStep && st > sp.startStep && st < sp.endStep;
        if (hitsStart || catchesActiveOnStart) {
          this.schedulerTriggeredBass.add(bi);
          const remainingSteps = Math.max(1, sp.endStep - (catchesActiveOnStart ? st : sp.startStep));
          scheduleBassVoice(audio.ctx, audio.dest, sp.midi, when, remainingSteps * stepRealDur, timbre, volNorm);
        }
      }

      const drumKind = resolveDrumForScoreStep(drumMode, st, score.stepsPerBeat);
      if (drumKind) {
        scheduleDrumHit(audio.ctx, audio.dest, drumKind, when, volNorm * 0.78);
      }
    }
  };

  private stopBufferStream(): void {
    this.streamToken++;
    const oldSrc = this.streamSrcNode;
    const oldGain = this.streamGainNode;
    this.streamSrcNode = null;
    this.streamGainNode = null;
    if (!oldSrc && !oldGain) return;
    try {
      if (oldGain && sharedCtx && sharedCtx.state === 'running') {
        const now = sharedCtx.currentTime;
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0, now + 0.012);
        oldSrc?.stop(now + 0.016);
        window.setTimeout(() => {
          try {
            oldSrc?.disconnect();
            oldGain.disconnect();
          } catch {
            // ignore
          }
        }, 30);
        return;
      }
      oldSrc?.stop();
      oldSrc?.disconnect();
      oldGain?.disconnect();
    } catch {
      // ignore
    }
  }

  startPreRenderedStream(params: {
    buffer: AudioBuffer | null;
    offsetSec: number;
    playbackRate: number;
    gainNorm: number;
  }): void {
    this.stopBufferStream();
    const { buffer, offsetSec, playbackRate, gainNorm } = params;
    if (!buffer || gainNorm <= 0.001) return;

    const audio = ensureLiveCtx();
    if (!audio) return;
    if (offsetSec >= buffer.duration - 0.02) return;

    const token = this.streamToken;
    const startNode = () => {
      if (token !== this.streamToken || audio.ctx.state !== 'running') return;
      if (offsetSec >= buffer.duration - 0.02) return;
      const src = audio.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.setValueAtTime(Math.max(0.25, Math.min(3.0, playbackRate)), audio.ctx.currentTime);

      const g = audio.ctx.createGain();
      const now = audio.ctx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainNorm, now + 0.012);
      src.connect(g);
      g.connect(audio.dest);
      src.start(now, Math.max(0, offsetSec));

      this.streamSrcNode = src;
      this.streamGainNode = g;
    };

    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().then(startNode).catch(() => {});
      return;
    }
    if (audio.ctx.state !== 'running') return;
    startNode();
  }

  updateStreamGain(gainNorm: number): void {
    if (!this.streamGainNode || !sharedCtx) return;
    this.streamGainNode.gain.setTargetAtTime(Math.max(0, Math.min(1.2, gainNorm)), sharedCtx.currentTime, 0.03);
  }

  tickPlayback(params: {
    score: SoundScore;
    currentTimeSec: number;
    playbackSpeed: number;
    timbre: SynthTimbre;
    mixMode: AudioMixMode;
    drumMode: DrumMode;
    soundEnabled: boolean;
    soundVol: number;
    loopPlayback?: boolean;
    durationSec?: number;
  }): void {
    const {
      score,
      currentTimeSec,
      playbackSpeed,
      timbre,
      mixMode,
      drumMode,
      soundEnabled,
      soundVol,
      loopPlayback = false,
      durationSec,
    } = params;
    if (!soundEnabled || soundVol <= 0 || mixMode === 'original') {
      if (this.schedulerRunning) this.stopScheduler();
      return;
    }

    const audio = ensureLiveCtx();
    if (!audio || audio.ctx.state !== 'running') return;

    const effDur =
      durationSec && durationSec > 0
        ? durationSec
        : score.totalSteps / Math.max(0.1, (score.bpm * score.stepsPerBeat) / 60);
    const prev = this.schedulerParams;
    const speedChanged = prev ? Math.abs(prev.playbackSpeed - playbackSpeed) > 0.001 : false;
    const scoreChanged = prev ? prev.score !== score : true;
    const mixChanged = prev ? prev.mixMode !== mixMode || prev.drumMode !== drumMode : false;

    const expectedClock = this.getClockScoreTime();
    const rawDrift = expectedClock === null ? Infinity : Math.abs(expectedClock - currentTimeSec);
    const wrappedDrift =
      expectedClock !== null && loopPlayback && effDur > 0
        ? Math.min(rawDrift, Math.abs(expectedClock - effDur - currentTimeSec))
        : rawDrift;
    const drifted = expectedClock === null || wrappedDrift > 0.16;

    this.schedulerParams = {
      score,
      playbackSpeed,
      timbre,
      mixMode,
      drumMode,
      soundEnabled,
      soundVol,
      loopPlayback,
      durationSec: effDur,
    };

    if (!this.schedulerRunning || scoreChanged || speedChanged || mixChanged || drifted) {
      if (speedChanged || scoreChanged || mixChanged || drifted) {
        silenceSoundFuncLiveAudio();
      }
      this.schedulerAnchorAudioTime = audio.ctx.currentTime;
      this.schedulerAnchorScoreTime = Math.max(0, currentTimeSec);
      this.schedulerLastStep = -1;
      this.schedulerTriggeredBass.clear();
      this.schedulerRunning = true;
      if (this.schedulerTimerId === null) {
        this.schedulerTimerId = window.setInterval(this.pumpScheduler, LOOKAHEAD_INTERVAL_MS);
      }
    }

    this.pumpScheduler();
  }

  previewSingleNote(midi: number, isBass: boolean, timbre: SynthTimbre, soundVol: number): void {
    const audio = ensureLiveCtx();
    if (!audio || soundVol <= 0) return;
    const play = () => {
      if (audio.ctx !== sharedCtx || audio.ctx.state !== 'running' || !sharedVoiceBus) return;
      const vol = Math.max(0.15, Math.min(1, soundVol / 100));
      const when = audio.ctx.currentTime + 0.01;
      if (isBass) {
        scheduleBassVoice(audio.ctx, sharedVoiceBus, midi, when, 0.48, timbre, vol);
      } else {
        scheduleMelodyVoice(audio.ctx, sharedVoiceBus, midi, when, 0.34, timbre, vol);
      }
    };
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  }

  previewTimbreDemo(timbre: SynthTimbre, soundVol: number): void {
    const audio = ensureLiveCtx();
    if (!audio) return;
    const play = () => {
      if (audio.ctx.state !== 'running') return;
      const vol = soundVol <= 0 ? 0.35 : Math.max(0.18, Math.min(1, soundVol / 100));
      const when = audio.ctx.currentTime + 0.015;
      const demoNotes = [65, 69, 72, 77]; // F4-A4-C5-F5 around F3 reference
      scheduleBassVoice(audio.ctx, audio.dest, 41, when, 0.55, timbre, vol * 0.85);
      demoNotes.forEach((n, i) => {
        scheduleMelodyVoice(audio.ctx, audio.dest, n, when + i * 0.08, 0.24, timbre, vol);
      });
    };
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  }
}

export async function renderSoundFuncAudioOffline(params: {
  model: CompiledFormulaModel;
  playbackSpeed: number;
  timbre: SynthTimbre;
  mixMode: AudioMixMode;
  soundVol: number;
  originalVol: number;
  originalBuffer: AudioBuffer | null;
  clipStartSec: number;
  durationSec: number;
  totalAudioSec?: number;
  sampleRate?: number;
}): Promise<AudioBuffer> {
  const {
    model,
    playbackSpeed,
    timbre,
    mixMode,
    soundVol,
    originalVol,
    originalBuffer,
    clipStartSec,
    durationSec,
    totalAudioSec,
    sampleRate = 48000,
  } = params;

  const containerSec = Math.max(durationSec, totalAudioSec ?? durationSec);

  if (model.kind === 'formula') {
    const formulaBuf = synthesizeFreeFormulaAudioBuffer({
      model,
      timbre,
      volumePct: soundVol,
      durationSec,
      sampleRate,
    });
    if (containerSec <= durationSec + 0.02) {
      return formulaBuf;
    }
    const totalSamples = Math.ceil(containerSec * sampleRate);
    const padded = createStereoBuffer(totalSamples, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      padded.getChannelData(ch).set(formulaBuf.getChannelData(ch).subarray(0, totalSamples));
    }
    return padded;
  }

  const { score, drumMode } = model;
  const totalSamples = Math.max(Math.round(sampleRate * 0.5), Math.ceil(containerSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-12, 0);
  comp.ratio.setValueAtTime(4, 0);
  comp.connect(offline.destination);

  if (originalBuffer && (mixMode === 'original' || mixMode === 'blend') && clipStartSec < originalBuffer.duration) {
    const rate = Math.max(0.25, Math.min(3.0, playbackSpeed));
    const safeOffset = Math.max(0, clipStartSec);
    const playDur = Math.min(durationSec * rate, Math.max(0, originalBuffer.duration - safeOffset));
    if (playDur > 0.001) {
      const origSrc = offline.createBufferSource();
      origSrc.buffer = originalBuffer;
      origSrc.playbackRate.setValueAtTime(rate, 0);
      const g = offline.createGain();
      const baseVol = Math.max(0, Math.min(1, originalVol / 100));
      const gainTarget = baseVol * (mixMode === 'blend' ? 0.52 : 0.94);
      g.gain.setValueAtTime(gainTarget, 0);
      const fadeStart = Math.max(0, durationSec - 0.02);
      g.gain.setValueAtTime(gainTarget, fadeStart);
      g.gain.linearRampToValueAtTime(0, durationSec);
      origSrc.connect(g);
      g.connect(comp);
      origSrc.start(0, safeOffset, playDur);
    }
  }

  if (mixMode !== 'original' && soundVol > 0) {
    const volNorm = Math.max(0, Math.min(1, soundVol / 100)) * (mixMode === 'blend' ? 0.72 : 1.0);
    const stepDurSec = 60 / (score.bpm * score.stepsPerBeat * Math.max(0.25, playbackSpeed));

    for (let s = 0; s < score.totalSteps; s++) {
      const when = s * stepDurSec;
      if (when >= durationSec) continue;

      const mel = score.melodyMidi[s];
      if (mel !== null && mel !== undefined) {
        scheduleMelodyVoice(offline, comp, mel, when, stepDurSec, timbre, volNorm);
      }

      const drumKind = resolveDrumForScoreStep(drumMode, s, score.stepsPerBeat);
      if (drumKind) {
        scheduleDrumHit(offline, comp, drumKind, when, volNorm * 0.78);
      }
    }

    for (const sp of score.bassSpans) {
      const when = sp.startStep * stepDurSec;
      const spanDur = (sp.endStep - sp.startStep) * stepDurSec;
      if (when < durationSec) {
        scheduleBassVoice(offline, comp, sp.midi, when, spanDur, timbre, volNorm);
      }
    }
  }

  return offline.startRendering();
}
