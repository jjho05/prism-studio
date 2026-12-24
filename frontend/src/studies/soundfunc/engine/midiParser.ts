import type { BassSpan, SoundScore } from '../types/soundfunc';

interface MidiNoteEvent {
  midi: number;
  startBeat: number;
  endBeat: number;
  velocity: number;
  channel: number;
}

class BinaryReader {
  private pos = 0;
  private readonly view: DataView;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get offset(): number {
    return this.pos;
  }

  get remaining(): number {
    return Math.max(0, this.bytes.length - this.pos);
  }

  readAscii(len: number): string {
    let out = '';
    for (let i = 0; i < len && this.pos < this.bytes.length; i++) {
      out += String.fromCharCode(this.bytes[this.pos++]);
    }
    return out;
  }

  readU8(): number {
    if (this.pos >= this.bytes.length) throw new Error('Archivo MIDI truncado.');
    return this.bytes[this.pos++];
  }

  peekU8(): number {
    if (this.pos >= this.bytes.length) return 0;
    return this.bytes[this.pos];
  }

  readU16(): number {
    if (this.pos + 2 > this.bytes.length) throw new Error('Archivo MIDI truncado.');
    const v = this.view.getUint16(this.pos, false);
    this.pos += 2;
    return v;
  }

  readU32(): number {
    if (this.pos + 4 > this.bytes.length) throw new Error('Archivo MIDI truncado.');
    const v = this.view.getUint32(this.pos, false);
    this.pos += 4;
    return v;
  }

  skip(n: number): void {
    this.pos = Math.min(this.bytes.length, this.pos + Math.max(0, n));
  }

  readVarLen(): number {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.readU8();
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return value;
  }
}

export function parseMidiBufferToScore(params: {
  buffer: ArrayBuffer;
  fileName: string;
  stepsPerBeat: 2 | 4;
  bpmOverride?: number;
  startSec?: number;
  durationSec?: number;
}): { score: SoundScore; totalAudioSec: number } {
  const { buffer, fileName, stepsPerBeat, bpmOverride = 0, startSec = 0, durationSec = 16 } = params;
  const reader = new BinaryReader(new Uint8Array(buffer));

  const headerId = reader.readAscii(4);
  if (headerId !== 'MThd') {
    throw new Error('El archivo no es un MIDI estándar válido (.mid).');
  }
  const headerLen = reader.readU32();
  reader.readU16(); // format
  const trackCount = reader.readU16();
  const division = reader.readU16();
  if (headerLen > 6) reader.skip(headerLen - 6);

  const ppq = (division & 0x8000) !== 0 ? 480 : Math.max(24, division);
  let detectedBpm = 120;
  let tempoCaptured = false;

  const events: MidiNoteEvent[] = [];

  for (let t = 0; t < trackCount && reader.remaining >= 8; t++) {
    const chunkId = reader.readAscii(4);
    const chunkLen = reader.readU32();
    const trackEnd = Math.min(reader.offset + chunkLen, new Uint8Array(buffer).length);
    if (chunkId !== 'MTrk') {
      reader.skip(chunkLen);
      continue;
    }

    let ticks = 0;
    let runningStatus = 0;
    const openNotes = new Map<string, { startTick: number; velocity: number }>();

    while (reader.offset < trackEnd) {
      const delta = reader.readVarLen();
      ticks += delta;
      if (reader.offset >= trackEnd) break;

      let status = reader.peekU8();
      if ((status & 0x80) !== 0) {
        status = reader.readU8();
        if (status < 0xf0) runningStatus = status;
      } else {
        status = runningStatus;
      }

      if (status === 0xff) {
        const metaType = reader.readU8();
        const len = reader.readVarLen();
        if (metaType === 0x51 && len === 3 && !tempoCaptured) {
          const b0 = reader.readU8();
          const b1 = reader.readU8();
          const b2 = reader.readU8();
          const usPerBeat = (b0 << 16) | (b1 << 8) | b2;
          if (usPerBeat > 0) {
            detectedBpm = Math.max(45, Math.min(220, Math.round((60_000_000 / usPerBeat) * 10) / 10));
            tempoCaptured = true;
          }
        } else {
          reader.skip(len);
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const len = reader.readVarLen();
        reader.skip(len);
        continue;
      }

      const kind = status & 0xf0;
      const ch = status & 0x0f;
      if (kind === 0x90 || kind === 0x80) {
        const note = reader.readU8() & 0x7f;
        const vel = reader.readU8() & 0x7f;
        // Skip drum channel 9 unless everything is percussion
        const key = `${ch}:${note}`;
        if (kind === 0x90 && vel > 0) {
          const prev = openNotes.get(key);
          if (prev && ch !== 9) {
            events.push({
              midi: note,
              startBeat: prev.startTick / ppq,
              endBeat: Math.max(prev.startTick / ppq + 0.125, ticks / ppq),
              velocity: prev.velocity,
              channel: ch,
            });
          }
          openNotes.set(key, { startTick: ticks, velocity: vel });
        } else {
          const prev = openNotes.get(key);
          if (prev && ch !== 9) {
            events.push({
              midi: note,
              startBeat: prev.startTick / ppq,
              endBeat: Math.max(prev.startTick / ppq + 0.125, ticks / ppq),
              velocity: prev.velocity,
              channel: ch,
            });
          }
          openNotes.delete(key);
        }
      } else if (kind === 0xa0 || kind === 0xb0 || kind === 0xe0) {
        reader.readU8();
        reader.readU8();
      } else if (kind === 0xc0 || kind === 0xd0) {
        reader.readU8();
      } else {
        reader.skip(trackEnd - reader.offset);
        break;
      }
    }

    for (const [key, prev] of openNotes.entries()) {
      const [chStr, noteStr] = key.split(':');
      const ch = parseInt(chStr, 10);
      if (ch === 9) continue;
      events.push({
        midi: parseInt(noteStr, 10),
        startBeat: prev.startTick / ppq,
        endBeat: Math.max(prev.startTick / ppq + 0.25, ticks / ppq),
        velocity: prev.velocity,
        channel: ch,
      });
    }
  }

  if (events.length === 0) {
    throw new Error('No se encontraron notas melódicas en el archivo MIDI.');
  }

  const effectiveBpm = bpmOverride > 0 ? bpmOverride : detectedBpm;
  let maxBeatAll = 0;
  for (let i = 0; i < events.length; i++) {
    if (events[i].endBeat > maxBeatAll) maxBeatAll = events[i].endBeat;
  }
  const totalAudioSec = (maxBeatAll * 60) / effectiveBpm;

  const startBeat = Math.max(0, (startSec * effectiveBpm) / 60);
  const clipBeats = Math.max(4, Math.min(64, (durationSec * effectiveBpm) / 60));
  const rawSteps = Math.round(clipBeats * stepsPerBeat);
  const totalSteps = Math.max(16, Math.min(96, Math.ceil(rawSteps / 8) * 8));

  const melodyMidi: Array<number | null> = new Array(totalSteps).fill(null);
  const bassCandidatePerStep: Array<number | null> = new Array(totalSteps).fill(null);

  for (let s = 0; s < totalSteps; s++) {
    const b0 = startBeat + s / stepsPerBeat;
    const b1 = startBeat + (s + 1) / stepsPerBeat;
    const active = events.filter((e) => e.startBeat < b1 - 0.02 && e.endBeat > b0 + 0.02);
    if (active.length === 0) continue;

    // Prefer fresh attacks on this step for crisp arpeggios/leads
    const fresh = active.filter((e) => e.startBeat >= b0 - 0.08 && e.startBeat < b1);
    const pool = fresh.length > 0 ? fresh : active;

    // Highest note becomes melody lead; lowest note < C4 becomes bass line
    let maxNote = -1;
    let minBass = 999;
    for (const ev of active) {
      if (ev.midi < 60 && ev.midi < minBass) minBass = ev.midi;
    }
    for (const ev of pool) {
      if (ev.midi > maxNote) maxNote = ev.midi;
    }
    if (maxNote >= 0) melodyMidi[s] = maxNote;
    if (minBass < 999) bassCandidatePerStep[s] = minBass;
  }

  // Fallback: if no explicit sub-C4 notes existed, derive bass from lowest chord root
  const hasExplicitBass = bassCandidatePerStep.some((v) => v !== null);
  if (!hasExplicitBass) {
    for (let s = 0; s < totalSteps; s++) {
      const m = melodyMidi[s];
      if (m !== null) bassCandidatePerStep[s] = Math.max(36, m - 24);
    }
  }

  const bassSpans: BassSpan[] = [];
  let spanStart = -1;
  let curBass: number | null = null;
  for (let s = 0; s <= totalSteps; s++) {
    const val = s < totalSteps ? bassCandidatePerStep[s] : null;
    if (val !== curBass) {
      if (curBass !== null && spanStart >= 0) {
        bassSpans.push({ startStep: spanStart, endStep: s, midi: curBass, code: 12 });
      }
      curBass = val;
      spanStart = val !== null ? s : -1;
    }
  }

  // Limit bass span count for clean piecewise rendering by merging ultra-short steps
  const mergedBass: BassSpan[] = [];
  for (const sp of bassSpans) {
    const prev = mergedBass[mergedBass.length - 1];
    if (prev && sp.startStep === prev.endStep && prev.midi === sp.midi) {
      prev.endStep = sp.endStep;
    } else {
      mergedBass.push({ ...sp });
    }
  }

  const maxBassMidi = mergedBass.length > 0 ? Math.max(...mergedBass.map((b) => b.midi)) : 52;
  for (const sp of mergedBass) {
    sp.code = Math.max(4, Math.min(30, 10 + (maxBassMidi - sp.midi)));
  }

  const validMelody = melodyMidi.filter((n): n is number => n !== null);
  const minMelody = validMelody.length > 0 ? Math.min(...validMelody) : 60;
  const baseMidiRef = Math.max(0, minMelody - 6);

  return {
    totalAudioSec,
    score: {
      id: `midi_${Date.now()}`,
      title: 'math functions you can hear',
      subtitle: fileName.replace(/\.(mid|midi)$/i, ''),
      sourceKind: 'midi',
      sourceName: fileName,
      bpm: effectiveBpm,
      stepsPerBeat,
      totalSteps,
      melodyMidi,
      bassSpans: mergedBass,
      baseMidiRef,
      scaleLabel: 'MIDI Original',
    },
  };
}
