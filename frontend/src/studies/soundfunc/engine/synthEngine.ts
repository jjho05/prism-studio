import type { AudioMixMode, SoundScore, SynthTimbre } from '../types/soundfunc';

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

let sharedCtx: AudioContext | null = null;
let sharedMaster: DynamicsCompressorNode | null = null;
let sharedOutGain: GainNode | null = null;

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
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  if (!sharedOutGain) return null;
  return { ctx: sharedCtx, dest: sharedOutGain };
}

export function unlockSoundFuncLiveAudio(): void {
  try {
    ensureLiveCtx();
  } catch {
    // ignore audio unlock errors
  }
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

  // 'desmos' clean mathematical triangle trace tone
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

export class LiveScoreAudioController {
  private activeNodes = new Set<{ stop?: (w?: number) => void; disconnect?: () => void }>();
  private lastTriggeredStep = -1;
  private lastTriggeredBassIdx = -1;
  private originalSrcNode: AudioBufferSourceNode | null = null;
  private originalGainNode: GainNode | null = null;

  stopAll(): void {
    this.stopOriginalStream();
    for (const node of this.activeNodes) {
      try {
        node.stop?.();
      } catch {
        // ignore already stopped
      }
      try {
        node.disconnect?.();
      } catch {
        // ignore disconnect errors
      }
    }
    this.activeNodes.clear();
    this.lastTriggeredStep = -1;
    this.lastTriggeredBassIdx = -1;
  }

  resetCursor(): void {
    this.lastTriggeredStep = -1;
    this.lastTriggeredBassIdx = -1;
  }

  private stopOriginalStream(): void {
    try {
      this.originalSrcNode?.stop();
    } catch {
      // ignore
    }
    try {
      this.originalSrcNode?.disconnect();
      this.originalGainNode?.disconnect();
    } catch {
      // ignore
    }
    this.originalSrcNode = null;
    this.originalGainNode = null;
  }

  startOriginalTrack(params: {
    buffer: AudioBuffer | null;
    clipStartSec: number;
    playbackOffsetSec: number;
    playbackRate: number;
    mixMode: AudioMixMode;
    soundEnabled: boolean;
    originalVol: number;
  }): void {
    this.stopOriginalStream();
    const {
      buffer,
      clipStartSec,
      playbackOffsetSec,
      playbackRate,
      mixMode,
      soundEnabled,
      originalVol,
    } = params;
    if (!buffer || !soundEnabled || mixMode === 'synth') return;

    const audio = ensureLiveCtx();
    if (!audio || audio.ctx.state !== 'running') return;

    const offset = Math.max(0, clipStartSec + playbackOffsetSec);
    if (offset >= buffer.duration - 0.02) return;

    const src = audio.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(Math.max(0.5, Math.min(2, playbackRate)), audio.ctx.currentTime);

    const g = audio.ctx.createGain();
    const baseVol = Math.max(0, Math.min(1, originalVol / 100));
    const mixMult = mixMode === 'blend' ? 0.52 : 0.92;
    g.gain.setValueAtTime(baseVol * mixMult, audio.ctx.currentTime);

    src.connect(g);
    g.connect(audio.dest);
    src.start(audio.ctx.currentTime, offset);

    this.originalSrcNode = src;
    this.originalGainNode = g;
  }

  updateOriginalVolume(mixMode: AudioMixMode, soundEnabled: boolean, originalVol: number): void {
    if (!this.originalGainNode || !sharedCtx) return;
    const baseVol = Math.max(0, Math.min(1, originalVol / 100));
    const target = !soundEnabled || mixMode === 'synth' ? 0 : baseVol * (mixMode === 'blend' ? 0.52 : 0.92);
    this.originalGainNode.gain.setTargetAtTime(target, sharedCtx.currentTime, 0.03);
  }

  tickPlayback(params: {
    score: SoundScore;
    currentTimeSec: number;
    playbackSpeed: number;
    timbre: SynthTimbre;
    mixMode: AudioMixMode;
    soundEnabled: boolean;
    soundVol: number;
  }): void {
    const { score, currentTimeSec, playbackSpeed, timbre, mixMode, soundEnabled, soundVol } = params;
    if (!soundEnabled || soundVol <= 0 || mixMode === 'original') return;

    const audio = ensureLiveCtx();
    if (!audio || audio.ctx.state !== 'running') return;

    const stepsPerSec = (score.bpm * score.stepsPerBeat) / 60;
    const curStep = Math.floor(currentTimeSec * stepsPerSec);
    if (curStep < 0 || curStep >= score.totalSteps) return;

    const volNorm = Math.max(0, Math.min(1, soundVol / 100)) * (mixMode === 'blend' ? 0.72 : 1.0);
    const stepDurSec = 1 / Math.max(0.1, stepsPerSec * playbackSpeed);
    const now = audio.ctx.currentTime;

    if (curStep !== this.lastTriggeredStep) {
      if (this.lastTriggeredStep >= 0 && curStep < this.lastTriggeredStep) {
        this.lastTriggeredBassIdx = -1;
      }
      this.lastTriggeredStep = curStep;

      const mel = score.melodyMidi[curStep];
      if (mel !== null && mel !== undefined) {
        scheduleMelodyVoice(audio.ctx, audio.dest, mel, now, stepDurSec, timbre, volNorm);
      }

      const bassIdx = score.bassSpans.findIndex(
        (sp) => curStep >= sp.startStep && curStep < sp.endStep,
      );
      if (bassIdx >= 0 && bassIdx !== this.lastTriggeredBassIdx) {
        this.lastTriggeredBassIdx = bassIdx;
        const span = score.bassSpans[bassIdx];
        const spanDur = (span.endStep - span.startStep) * stepDurSec;
        scheduleBassVoice(audio.ctx, audio.dest, span.midi, now, spanDur, timbre, volNorm);
      }
    }
  }

  previewSingleNote(midi: number, isBass: boolean, timbre: SynthTimbre, soundVol: number): void {
    const audio = ensureLiveCtx();
    if (!audio || soundVol <= 0) return;
    if (audio.ctx.state === 'suspended') {
      void audio.ctx.resume();
    }
    const vol = Math.max(0.15, Math.min(1, soundVol / 100));
    const when = audio.ctx.currentTime + 0.01;
    if (isBass) {
      scheduleBassVoice(audio.ctx, audio.dest, midi, when, 0.48, timbre, vol);
    } else {
      scheduleMelodyVoice(audio.ctx, audio.dest, midi, when, 0.34, timbre, vol);
    }
  }
}

export async function renderSoundFuncAudioOffline(params: {
  score: SoundScore;
  playbackSpeed: number;
  timbre: SynthTimbre;
  mixMode: AudioMixMode;
  soundVol: number;
  originalVol: number;
  originalBuffer: AudioBuffer | null;
  clipStartSec: number;
  durationSec: number;
  sampleRate?: number;
}): Promise<AudioBuffer> {
  const {
    score,
    playbackSpeed,
    timbre,
    mixMode,
    soundVol,
    originalVol,
    originalBuffer,
    clipStartSec,
    durationSec,
    sampleRate = 48000,
  } = params;

  const totalSamples = Math.max(sampleRate, Math.ceil((durationSec + 0.35) * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const comp = offline.createDynamicsCompressor();
  comp.threshold.setValueAtTime(-12, 0);
  comp.ratio.setValueAtTime(4, 0);
  comp.connect(offline.destination);

  if (originalBuffer && (mixMode === 'original' || mixMode === 'blend')) {
    const origSrc = offline.createBufferSource();
    origSrc.buffer = originalBuffer;
    origSrc.playbackRate.setValueAtTime(Math.max(0.5, Math.min(2, playbackSpeed)), 0);
    const g = offline.createGain();
    const baseVol = Math.max(0, Math.min(1, originalVol / 100));
    g.gain.setValueAtTime(baseVol * (mixMode === 'blend' ? 0.52 : 0.94), 0);
    origSrc.connect(g);
    g.connect(comp);
    origSrc.start(0, Math.max(0, clipStartSec), durationSec * playbackSpeed + 0.1);
  }

  if (mixMode !== 'original' && soundVol > 0) {
    const volNorm = Math.max(0, Math.min(1, soundVol / 100)) * (mixMode === 'blend' ? 0.72 : 1.0);
    const stepDurSec = 60 / (score.bpm * score.stepsPerBeat * Math.max(0.25, playbackSpeed));

    for (let s = 0; s < score.totalSteps; s++) {
      const mel = score.melodyMidi[s];
      if (mel !== null && mel !== undefined) {
        const when = s * stepDurSec;
        if (when < durationSec) {
          scheduleMelodyVoice(offline, comp, mel, when, stepDurSec, timbre, volNorm);
        }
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
