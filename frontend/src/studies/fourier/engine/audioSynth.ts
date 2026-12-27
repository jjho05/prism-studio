import type { FourierStage, SoundPreset } from '../types/fourier';
import { computeTimelineSchedule } from './renderer2d';

interface SoundPresetProfile {
  droneFilterBase: number;
  droneFilterSpan: number;
  droneBaseGain: number;
  droneActGain: number;
  tickFreqScale: number;
  tickGainScale: number;
  tickDurScale: number;
  forceWave: OscillatorType | null;
  previewNotes: readonly number[];
}

const SOUND_PRESET_PROFILES: Record<SoundPreset, SoundPresetProfile> = {
  tiktok_crystal: {
    droneFilterBase: 195,
    droneFilterSpan: 170,
    droneBaseGain: 0.022,
    droneActGain: 0.018,
    tickFreqScale: 1.0,
    tickGainScale: 0.95,
    tickDurScale: 1.0,
    forceWave: null,
    previewNotes: [523.25, 659.25, 783.99, 1046.5],
  },
  soft_harmonic: {
    droneFilterBase: 175,
    droneFilterSpan: 130,
    droneBaseGain: 0.018,
    droneActGain: 0.014,
    tickFreqScale: 0.78,
    tickGainScale: 0.85,
    tickDurScale: 1.35,
    forceWave: 'sine',
    previewNotes: [392.0, 493.88, 587.33, 783.99],
  },
  digital_pulse: {
    droneFilterBase: 220,
    droneFilterSpan: 220,
    droneBaseGain: 0.020,
    droneActGain: 0.018,
    tickFreqScale: 1.25,
    tickGainScale: 1.05,
    tickDurScale: 0.76,
    forceWave: 'triangle',
    previewNotes: [587.33, 783.99, 987.77, 1318.51],
  },
};

const contextPinkBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function getOrCreatePinkNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = contextPinkBuffers.get(ctx);
  if (existing) return existing;
  const len = Math.floor(ctx.sampleRate * 2.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  const fadeSamples = Math.min(1800, Math.floor(len * 0.05));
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
  for (let i = 0; i < fadeSamples; i++) {
    const w = i / fadeSamples;
    const tailIdx = len - fadeSamples + i;
    ch[tailIdx] = ch[tailIdx] * (1 - w) + ch[i] * w;
  }
  contextPinkBuffers.set(ctx, buf);
  return buf;
}

function getSoundPresetProfile(preset: SoundPreset = 'tiktok_crystal'): SoundPresetProfile {
  return SOUND_PRESET_PROFILES[preset] ?? SOUND_PRESET_PROFILES.tiktok_crystal;
}

export const AUDIO_SLOTS = 512;
const PENTA_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export interface AudioEvent {
  prog: number;
  slot: number;
  freqHz: number;
  pan: number;
  gain: number;
  dur: number;
  wave: OscillatorType;
}

export interface StageChime {
  stageIndex: number;
  prog: number;
  noteHz: number;
}

export interface FourierAudioScore {
  activity: Float32Array;
  events: AudioEvent[];
  stageChimes: StageChime[];
  completionProg: number;
}

export function analyzeFourierAudioScore(
  stages: ReadonlyArray<FourierStage>,
  width: number,
  height: number,
  speed = 1.0,
): FourierAudioScore {
  const activity = new Float32Array(AUDIO_SLOTS);
  const slotWeight = new Float32Array(AUDIO_SLOTS);
  const events: AudioEvent[] = [];
  const stageChimes: StageChime[] = [];
  if (!stages || stages.length === 0) return { activity, events, stageChimes, completionProg: 1.0 };

  const uiScale = Math.min(width / 1080, height / 1920) || 1;
  const { entries } = computeTimelineSchedule(stages, speed);
  const completionProg = entries.length > 0 ? entries[entries.length - 1].drawEndProg : 1.0;

  for (let i = 1; i < entries.length; i++) {
    stageChimes.push({
      stageIndex: i,
      prog: entries[i].startProg,
      noteHz: PENTA_HZ[Math.min(PENTA_HZ.length - 1, i * 2)],
    });
  }

  let maxSpeed = 1e-4;
  for (let si = 0; si < entries.length; si++) {
    const entry = entries[si];
    const st = entry.stage;
    const arms = st.arms;
    const nSteps = st.steps;
    const span = Math.max(1e-6, entry.drawEndProg - entry.startProg);
    const stride = Math.max(1, Math.floor(nSteps / 1024));

    for (let step = stride; step < nSteps; step += stride) {
      const frac = step / Math.max(1, nSteps - 1);
      const gProg = entry.startProg + frac * span;
      const slot = Math.min(AUDIO_SLOTS - 1, Math.floor(gProg * (AUDIO_SLOTS - 1)));
      let sumSpeed = 0;
      let activeCnt = 0;
      for (let a = 0; a < arms.length; a++) {
        const pts = arms[a].exactPoints;
        const p0 = pts[step - stride];
        const p1 = pts[step];
        if (p1.penDown) {
          const d = Math.hypot(p1.x - p0.x, p1.y - p0.y) / stride;
          if (d < 48 * uiScale) {
            sumSpeed += d;
            activeCnt++;
          }
        }
      }
      const avg = activeCnt > 0 ? sumSpeed / activeCnt : 0;
      activity[slot] += avg;
      slotWeight[slot] += 1;
      if (avg > maxSpeed) maxSpeed = avg;
    }
  }

  for (let s = 0; s < AUDIO_SLOTS; s++) {
    const meanSpd = slotWeight[s] > 0 ? activity[s] / slotWeight[s] : 0;
    activity[s] = Math.min(1, meanSpd / Math.max(2.0 * uiScale, maxSpeed * 0.72));
  }

  let lastGlobalSlot = -10;
  for (let si = 0; si < entries.length; si++) {
    const entry = entries[si];
    const st = entry.stage;
    const arms = st.arms;
    const nSteps = st.steps;
    const span = Math.max(1e-6, entry.drawEndProg - entry.startProg);
    const lastTickByArm = new Int32Array(arms.length).fill(-200);
    const minArmGap = Math.max(12, Math.floor(nSteps / 72));
    const stride = Math.max(1, Math.floor(nSteps / 1024));

    for (let step = 2 * stride; step < nSteps - 2; step += stride) {
      const gProg = entry.startProg + (step / Math.max(1, nSteps - 1)) * span;
      const slot = Math.min(AUDIO_SLOTS - 1, Math.floor(gProg * (AUDIO_SLOTS - 1)));
      if (slot - lastGlobalSlot < 2) continue;

      for (let a = 0; a < arms.length; a++) {
        if (step - lastTickByArm[a] < minArmGap) continue;
        const pts = arms[a].exactPoints;
        const p2 = pts[step - 2 * stride];
        const p1 = pts[step - stride];
        const pCurr = pts[step];
        if (!pCurr.penDown) continue;

        const isStart = !p1.penDown;
        let triggerSharp = false;
        if (!isStart && p1.penDown && p2.penDown) {
          const v1x = p1.x - p2.x;
          const v1y = p1.y - p2.y;
          const v2x = pCurr.x - p1.x;
          const v2y = pCurr.y - p1.y;
          const m1 = Math.hypot(v1x, v1y);
          const m2 = Math.hypot(v2x, v2y);
          if (m1 > 1.2 * uiScale && m2 > 1.2 * uiScale) {
            const cosA = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
            if (Math.acos(cosA) > 0.62) triggerSharp = true;
          }
        }

        if (isStart || triggerSharp) {
          const normY = Math.max(0, Math.min(1, 1 - pCurr.y / Math.max(1, height)));
          const normX = Math.max(-0.7, Math.min(0.7, (pCurr.x / Math.max(1, width)) * 2 - 1));
          const noteIdx = Math.min(PENTA_HZ.length - 1, Math.floor(normY * PENTA_HZ.length));
          const gainScale = st.isFinal ? 1.0 : 0.72;
          events.push({
            prog: gProg,
            slot,
            freqHz: PENTA_HZ[noteIdx],
            pan: normX,
            gain: (isStart ? 0.16 : 0.1) * gainScale,
            dur: isStart ? 0.085 : 0.052,
            wave: isStart ? 'triangle' : 'sine',
          });
          lastTickByArm[a] = step;
          lastGlobalSlot = slot;
          break;
        }
      }
    }
  }

  return { activity, events, stageChimes, completionProg };
}

function scheduleCrystalTick(
  audioCtx: BaseAudioContext,
  destNode: AudioNode,
  when: number,
  freqHz: number,
  pan: number,
  peakGain: number,
  durationSec: number,
  wave: OscillatorType = 'sine',
): void {
  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freqHz, when);
  osc.frequency.exponentialRampToValueAtTime(freqHz * 1.008, when + durationSec);

  gainNode.gain.setValueAtTime(0.0001, when);
  gainNode.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), when + 0.004);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

  if (typeof audioCtx.createStereoPanner === 'function') {
    const panner = audioCtx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), when);
    osc.connect(gainNode).connect(panner).connect(destNode);
  } else {
    osc.connect(gainNode).connect(destNode);
  }
  osc.start(when);
  osc.stop(when + durationSec + 0.015);
}

function scheduleStageChime(
  audioCtx: BaseAudioContext,
  destNode: AudioNode,
  when: number,
  noteHz: number,
  masterVol: number,
): void {
  if (masterVol <= 0.01) return;
  scheduleCrystalTick(audioCtx, destNode, when, noteHz, 0, 0.14 * masterVol, 0.24, 'triangle');
  scheduleCrystalTick(audioCtx, destNode, when + 0.038, noteHz * 1.25, 0.18, 0.1 * masterVol, 0.26, 'sine');
}

function scheduleCompletionChime(
  audioCtx: BaseAudioContext,
  destNode: AudioNode,
  when: number,
  masterVol: number,
  preset: SoundPreset = 'tiktok_crystal',
): void {
  if (masterVol <= 0.01) return;
  const profile = getSoundPresetProfile(preset);
  const bellWave: OscillatorType = profile.forceWave || 'triangle';
  const notes = [659.25, 783.99, 1046.5, 1318.51];
  for (let i = 0; i < notes.length; i++) {
    const f = notes[i] * profile.tickFreqScale;
    const t0 = when + i * 0.055;
    const pan = (i - 1.5) * 0.24;
    const dur = (i === notes.length - 1 ? 0.72 : 0.42) * profile.tickDurScale;
    const gain = (i === notes.length - 1 ? 0.19 : 0.15) * masterVol * profile.tickGainScale;
    scheduleCrystalTick(audioCtx, destNode, t0, f, pan, gain, dur, bellWave);
    scheduleCrystalTick(audioCtx, destNode, t0 + 0.018, f * 1.5, pan * 0.6, gain * 0.45, dur * 0.85, 'sine');
  }
}

export class LiveFourierAudioController {
  private ctx: AudioContext | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private droneNodes: {
    master: GainNode;
    filter: BiquadFilterNode;
    droneGain: GainNode;
    oscA: OscillatorNode;
    oscB: OscillatorNode;
    oscSubGain: GainNode;
    paperSrc: AudioBufferSourceNode;
    paperFilter: BiquadFilterNode;
    paperGain: GainNode;
  } | null = null;
  private lastSlot = -1;
  private lastStageIdx = -1;
  private completionChimeDone = false;
  private previewActiveUntilMs = 0;
  private suspendTimerId: number | null = null;

  resetTrack(hasStages: boolean): void {
    this.lastSlot = -1;
    this.lastStageIdx = hasStages ? 0 : -1;
    this.completionChimeDone = false;
  }

  seekTo(globalProg: number, stageIndex: number, completionProg = 0.996): void {
    this.lastStageIdx = stageIndex;
    this.lastSlot = Math.min(AUDIO_SLOTS - 1, Math.floor(globalProg * (AUDIO_SLOTS - 1)));
    this.completionChimeDone = globalProg >= completionProg;
  }

  ensureReady(): AudioContext | null {
    if (this.suspendTimerId !== null) {
      window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = null;
    }
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AudioCtor = w.AudioContext || w.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtor();
      const master = this.ctx.createGain();
      master.gain.value = 0.0;
      master.connect(this.ctx.destination);
      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        try {
          this.streamDest = this.ctx.createMediaStreamDestination();
          master.connect(this.streamDest);
        } catch {
          this.streamDest = null;
        }
      }

      // Gentle warm filtered pad (soft pure sine fifth, no harsh resonant triangle buzz)
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      filter.Q.value = 0.7;

      const droneGain = this.ctx.createGain();
      droneGain.gain.value = 0.0;

      const oscA = this.ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.value = 130.81; // C3 warm root
      const oscB = this.ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.value = 196.0; // G3 gentle fifth
      const oscSubGain = this.ctx.createGain();
      oscSubGain.gain.value = 0.28;

      oscA.connect(filter);
      oscB.connect(oscSubGain).connect(filter);
      filter.connect(droneGain).connect(master);

      // Soft paper-friction whisper modulated by curvature drawing speed
      const paperBuf = getOrCreatePinkNoiseBuffer(this.ctx);
      const paperSrc = this.ctx.createBufferSource();
      paperSrc.buffer = paperBuf;
      paperSrc.loop = true;
      const paperFilter = this.ctx.createBiquadFilter();
      paperFilter.type = 'bandpass';
      paperFilter.frequency.value = 920;
      paperFilter.Q.value = 1.1;
      const paperGain = this.ctx.createGain();
      paperGain.gain.value = 0.0;
      paperSrc.connect(paperFilter).connect(paperGain).connect(master);

      oscA.start();
      oscB.start();
      paperSrc.start(0, Math.random() * Math.max(0.05, paperBuf.duration - 0.2));
      this.droneNodes = {
        master,
        filter,
        droneGain,
        oscA,
        oscB,
        oscSubGain,
        paperSrc,
        paperFilter,
        paperGain,
      };
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getStreamTrack(): MediaStreamTrack | null {
    const ctx = this.ensureReady();
    if (!ctx || !this.streamDest) return null;
    const tracks = this.streamDest.stream.getAudioTracks();
    return tracks[0] ?? null;
  }

  silence(): void {
    if (this.suspendTimerId !== null) {
      window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = null;
    }
    if (!this.ctx || !this.droneNodes) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.droneNodes.droneGain.gain.cancelScheduledValues(now);
    this.droneNodes.droneGain.gain.setTargetAtTime(0, now, 0.025);
    this.droneNodes.paperGain.gain.cancelScheduledValues(now);
    this.droneNodes.paperGain.gain.setTargetAtTime(0, now, 0.025);
    if (performance.now() >= this.previewActiveUntilMs) {
      this.droneNodes.master.gain.cancelScheduledValues(now);
      this.droneNodes.master.gain.setTargetAtTime(0, now, 0.02);
      if (ctx.state === 'running') {
        this.suspendTimerId = window.setTimeout(() => {
          this.suspendTimerId = null;
          if (this.ctx === ctx && ctx.state === 'running' && performance.now() >= this.previewActiveUntilMs) {
            ctx.suspend().catch(() => {});
          }
        }, 120);
      }
    }
  }

  dispose(): void {
    if (this.suspendTimerId !== null) {
      window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = null;
    }
    const nodes = this.droneNodes;
    const ctx = this.ctx;
    this.droneNodes = null;
    this.streamDest = null;
    this.ctx = null;
    if (nodes) {
      for (const src of [nodes.oscA, nodes.oscB, nodes.paperSrc]) {
        try {
          src.stop();
        } catch {
          // ignore if already stopped
        }
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      }
      for (const node of [
        nodes.oscSubGain,
        nodes.filter,
        nodes.droneGain,
        nodes.paperFilter,
        nodes.paperGain,
        nodes.master,
      ]) {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      }
    }
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  }

  /** Plays a short harmonic chime so the user can audition the active sound preset immediately. */
  playPreviewChime(preset: SoundPreset = 'tiktok_crystal', soundVolPct = 65): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.droneNodes) return;
    this.previewActiveUntilMs = performance.now() + 950;
    const schedule = () => {
      if (!this.ctx || !this.droneNodes || this.ctx !== ctx) return;
      const vol = soundVolPct <= 0 ? 0 : Math.max(0.18, soundVolPct / 100);
      if (vol <= 0) return;
      const now = ctx.currentTime;
      const profile = getSoundPresetProfile(preset);
      this.droneNodes.master.gain.setTargetAtTime(vol, now, 0.02);
      const wave: OscillatorType = profile.forceWave || 'triangle';
      for (let i = 0; i < profile.previewNotes.length; i++) {
        scheduleCrystalTick(
          ctx,
          this.droneNodes.master,
          now + 0.015 + i * 0.06,
          profile.previewNotes[i],
          (i - 1.5) * 0.25,
          0.14 * profile.tickGainScale,
          0.36 * profile.tickDurScale,
          wave,
        );
      }
    };
    if (ctx.state === 'suspended') {
      ctx.resume().then(schedule).catch(() => {});
    } else {
      schedule();
    }
  }

  update(
    globalProg: number,
    activePlaying: boolean,
    currentStageIdx: number,
    stageCount: number,
    soundEnabled: boolean,
    soundVolPct: number,
    audioScore: FourierAudioScore | null,
    preset: SoundPreset = 'tiktok_crystal',
    isHolding = false,
    totalDurationSec = 12,
  ): void {
    if (!this.ctx || !this.droneNodes) return;
    const vol = soundEnabled ? soundVolPct / 100 : 0;
    const now = this.ctx.currentTime;
    const profile = getSoundPresetProfile(preset);
    this.droneNodes.master.gain.setTargetAtTime(vol, now, 0.03);

    const completionProg = audioScore ? audioScore.completionProg : 0.996;
    // Align live completion chime trigger ~0.04s before activeDrawEnd to match offline render
    const leadProg = Math.min(0.018, 0.04 / Math.max(0.5, totalDurationSec));
    const chimeReady = globalProg >= Math.max(0, completionProg - leadProg);
    const isFinalHoldOrDone =
      stageCount > 0 &&
      currentStageIdx === stageCount - 1 &&
      (isHolding || globalProg >= completionProg);

    if (!activePlaying || vol <= 0.01 || !audioScore || isFinalHoldOrDone) {
      this.droneNodes.droneGain.gain.setTargetAtTime(0, now, 0.05);
      this.droneNodes.paperGain.gain.setTargetAtTime(0, now, 0.04);
      if (
        activePlaying &&
        vol > 0.01 &&
        stageCount > 0 &&
        currentStageIdx === stageCount - 1 &&
        (isHolding || chimeReady) &&
        !this.completionChimeDone
      ) {
        this.completionChimeDone = true;
        scheduleCompletionChime(this.ctx, this.droneNodes.master, now + 0.01, 1.0, preset);
      }
      return;
    }

    if (
      stageCount > 0 &&
      currentStageIdx === stageCount - 1 &&
      chimeReady &&
      !this.completionChimeDone
    ) {
      this.completionChimeDone = true;
      scheduleCompletionChime(this.ctx, this.droneNodes.master, now + 0.01, 1.0, preset);
    }

    if (currentStageIdx > this.lastStageIdx && this.lastStageIdx >= 0) {
      const ch = audioScore.stageChimes.find((c) => c.stageIndex === currentStageIdx);
      if (ch) scheduleStageChime(this.ctx, this.droneNodes.master, now + 0.008, ch.noteHz, 1.0);
    }
    this.lastStageIdx = currentStageIdx;

    if (isHolding) {
      this.droneNodes.droneGain.gain.setTargetAtTime(profile.droneBaseGain * 0.25, now, 0.06);
      this.droneNodes.filter.frequency.setTargetAtTime(profile.droneFilterBase, now, 0.06);
      this.droneNodes.paperGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const slot = Math.min(AUDIO_SLOTS - 1, Math.floor(globalProg * (AUDIO_SLOTS - 1)));
    const act = audioScore.activity[slot] || 0;
    this.droneNodes.droneGain.gain.setTargetAtTime(
      profile.droneBaseGain + act * profile.droneActGain,
      now,
      0.06,
    );
    this.droneNodes.filter.frequency.setTargetAtTime(
      profile.droneFilterBase + act * profile.droneFilterSpan,
      now,
      0.08,
    );
    // Paper-friction whisper scales smoothly with pen curvature speed
    const paperScale = preset === 'soft_harmonic' ? 0.72 : preset === 'digital_pulse' ? 0.85 : 1.0;
    this.droneNodes.paperFilter.frequency.setTargetAtTime(820 + act * 1450, now, 0.06);
    this.droneNodes.paperGain.gain.setTargetAtTime(
      (0.008 + act * 0.048) * paperScale,
      now,
      0.05,
    );

    if (slot > this.lastSlot) {
      const evs = audioScore.events;
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.slot > this.lastSlot && ev.slot <= slot) {
          scheduleCrystalTick(
            this.ctx,
            this.droneNodes.master,
            now + 0.005,
            ev.freqHz * profile.tickFreqScale,
            ev.pan,
            ev.gain * profile.tickGainScale,
            ev.dur * profile.tickDurScale,
            profile.forceWave || ev.wave,
          );
        }
      }
      this.lastSlot = slot;
    }
  }
}

export async function renderAudioTrackOffline(
  score: FourierAudioScore | null,
  drawDurationSec: number,
  totalDurationSec: number,
  masterVol: number,
  preset: SoundPreset = 'tiktok_crystal',
): Promise<AudioBuffer | null> {
  const w = window as unknown as {
    OfflineAudioContext?: typeof OfflineAudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const OfflineCtor = w.OfflineAudioContext || w.webkitOfflineAudioContext;
  if (!OfflineCtor || masterVol <= 0.01) return null;

  const profile = getSoundPresetProfile(preset);
  const sampleRate = 48000;
  const totalSamples = Math.max(1, Math.ceil(Math.max(0.05, totalDurationSec) * sampleRate));
  const offCtx = new OfflineCtor(2, totalSamples, sampleRate);

  const master = offCtx.createGain();
  master.gain.setValueAtTime(masterVol, 0);
  master.connect(offCtx.destination);

  // Gentle warm filtered pad (pure sine fifth, Q = 0.7) matching live controller
  const filter = offCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.7, 0);

  const droneGain = offCtx.createGain();
  const oscA = offCtx.createOscillator();
  oscA.type = 'sine';
  oscA.frequency.setValueAtTime(130.81, 0);
  const oscB = offCtx.createOscillator();
  oscB.type = 'sine';
  oscB.frequency.setValueAtTime(196.0, 0);
  const subB = offCtx.createGain();
  subB.gain.setValueAtTime(0.28, 0);

  oscA.connect(filter);
  oscB.connect(subB).connect(filter);
  filter.connect(droneGain).connect(master);

  // Soft pink-noise paper-friction whisper modulated by curvature speed
  const paperBuf = getOrCreatePinkNoiseBuffer(offCtx);
  const paperSrc = offCtx.createBufferSource();
  paperSrc.buffer = paperBuf;
  paperSrc.loop = true;
  const paperFilter = offCtx.createBiquadFilter();
  paperFilter.type = 'bandpass';
  paperFilter.Q.setValueAtTime(1.1, 0);
  paperFilter.frequency.setValueAtTime(820, 0);
  const paperGain = offCtx.createGain();
  paperGain.gain.setValueAtTime(0.0001, 0);
  paperSrc.connect(paperFilter).connect(paperGain).connect(master);
  const paperScale = preset === 'soft_harmonic' ? 0.72 : preset === 'digital_pulse' ? 0.85 : 1.0;

  const completionProg = score ? score.completionProg : 1.0;
  const activeDrawSec = Math.max(0.2, completionProg * drawDurationSec);

  droneGain.gain.setValueAtTime(0.0001, 0);
  droneGain.gain.linearRampToValueAtTime(
    profile.droneBaseGain,
    Math.min(0.18, activeDrawSec * 0.1),
  );

  const slices = 112;
  for (let s = 0; s <= slices; s++) {
    const frac = s / slices;
    const tSec = frac * activeDrawSec;
    const gProg = frac * completionProg;
    const slot = Math.min(AUDIO_SLOTS - 1, Math.floor(gProg * (AUDIO_SLOTS - 1)));
    const act = score ? score.activity[slot] || 0 : 0;
    filter.frequency.linearRampToValueAtTime(
      profile.droneFilterBase + act * profile.droneFilterSpan,
      tSec,
    );
    droneGain.gain.linearRampToValueAtTime(
      act > 0.01 ? profile.droneBaseGain + act * profile.droneActGain : profile.droneBaseGain * 0.25,
      tSec,
    );
    paperFilter.frequency.linearRampToValueAtTime(820 + act * 1450, tSec);
    paperGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, (act > 0.01 ? 0.008 + act * 0.048 : 0.0001) * paperScale),
      tSec,
    );
  }
  droneGain.gain.linearRampToValueAtTime(0.0001, activeDrawSec + 0.14);
  paperGain.gain.linearRampToValueAtTime(0.0001, activeDrawSec + 0.12);
  oscA.start(0);
  oscB.start(0);
  paperSrc.start(0, Math.random() * Math.max(0.05, paperBuf.duration - 0.2));
  oscA.stop(activeDrawSec + 0.18);
  oscB.stop(activeDrawSec + 0.18);
  paperSrc.stop(activeDrawSec + 0.18);

  if (score && score.events) {
    for (let i = 0; i < score.events.length; i++) {
      const ev = score.events[i];
      const when = ev.prog * drawDurationSec;
      scheduleCrystalTick(
        offCtx,
        master,
        when,
        ev.freqHz * profile.tickFreqScale,
        ev.pan,
        ev.gain * profile.tickGainScale,
        ev.dur * profile.tickDurScale,
        profile.forceWave || ev.wave,
      );
    }
  }
  if (score && score.stageChimes) {
    for (let i = 0; i < score.stageChimes.length; i++) {
      const ch = score.stageChimes[i];
      scheduleStageChime(offCtx, master, ch.prog * drawDurationSec, ch.noteHz, 1.0);
    }
  }
  scheduleCompletionChime(offCtx, master, Math.max(0.05, activeDrawSec - 0.04), 1.0, preset);
  return offCtx.startRendering();
}
