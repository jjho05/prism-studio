export type SharedVideoFormat = 'mp4' | 'mov' | 'webm';
export type SharedCanvasAspect = '9:16' | '1:1' | '16:9';
export type SharedVideoQuality = '720p' | '1080p' | '1440p' | '4k';

export const VIDEO_QUALITY_OPTIONS: ReadonlyArray<{
  id: SharedVideoQuality;
  label: string;
  shortSide: number;
  longSide: number;
}> = [
  { id: '720p', label: '720p', shortSide: 720, longSide: 1280 },
  { id: '1080p', label: '1080p', shortSide: 1080, longSide: 1920 },
  { id: '1440p', label: '1440p', shortSide: 1440, longSide: 2560 },
  { id: '4k', label: '4K', shortSide: 2160, longSide: 3840 },
];

const VIDEO_QUALITY_STORAGE_KEY = 'prism_video_quality_v1';
const qualityListeners = new Set<(q: SharedVideoQuality) => void>();
let cachedQuality: SharedVideoQuality | null = null;

function isVideoQuality(val: unknown): val is SharedVideoQuality {
  return val === '720p' || val === '1080p' || val === '1440p' || val === '4k';
}

export function getQualityShortSide(quality: SharedVideoQuality = '1080p'): number {
  if (quality === '720p') return 720;
  if (quality === '1440p') return 1440;
  if (quality === '4k') return 2160;
  return 1080;
}

export function getQualityLongSide(quality: SharedVideoQuality = '1080p'): number {
  if (quality === '720p') return 1280;
  if (quality === '1440p') return 2560;
  if (quality === '4k') return 3840;
  return 1920;
}

export function getStoredVideoQuality(): SharedVideoQuality {
  if (cachedQuality) return cachedQuality;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(VIDEO_QUALITY_STORAGE_KEY);
      if (isVideoQuality(raw)) {
        cachedQuality = raw;
        return raw;
      }
    } catch {
      // ignore storage errors
    }
  }
  cachedQuality = '1080p';
  return cachedQuality;
}

export function setStoredVideoQuality(next: SharedVideoQuality): void {
  if (!isVideoQuality(next)) return;
  cachedQuality = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VIDEO_QUALITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }
  qualityListeners.forEach((fn) => fn(next));
}

export function subscribeVideoQuality(fn: (q: SharedVideoQuality) => void): () => void {
  qualityListeners.add(fn);
  return () => {
    qualityListeners.delete(fn);
  };
}

export interface EncodedVideoChunkItem {
  type: 'key' | 'delta';
  ts: number;
  bytes: Uint8Array;
}

export interface EncodedAudioChunkItem {
  ts: number;
  bytes: Uint8Array;
}

export function getExportResolution(
  aspect: SharedCanvasAspect,
  quality: SharedVideoQuality = '1080p',
): { width: number; height: number } {
  const shortSide = getQualityShortSide(quality);
  const longSide = getQualityLongSide(quality);
  if (aspect === '1:1') return { width: shortSide, height: shortSide };
  if (aspect === '16:9') return { width: longSide, height: shortSide };
  return { width: shortSide, height: longSide };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function toDescriptionBytes(desc: AllowSharedBufferSource): Uint8Array {
  if (ArrayBuffer.isView(desc)) {
    return new Uint8Array(desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength));
  }
  return new Uint8Array(desc.slice(0));
}

function mp4U32(val: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, val >>> 0, false);
  return b;
}

function mp4U16(val: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, val & 0xffff, false);
  return b;
}

function mp4Ascii(str: string): Uint8Array {
  const b = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) b[i] = str.charCodeAt(i) & 0xff;
  return b;
}

function mp4Concat(...parts: Uint8Array[]): Uint8Array {
  let len = 0;
  for (let i = 0; i < parts.length; i++) len += parts[i].length;
  const out = new Uint8Array(len);
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    out.set(parts[i], off);
    off += parts[i].length;
  }
  return out;
}

const MAX_U32 = 0xffffffff;

const AAC_SAMPLE_RATES = [
  96000, 88200, 64000, 48000, 44100, 32000,
  24000, 22050, 16000, 12000, 11025, 8000, 7350,
];

function encodeMpeg4DescLen(len: number): Uint8Array {
  if (!Number.isInteger(len) || len < 0 || len > 0x0fffffff) {
    throw new Error('Longitud de descriptor ESDS inválida.');
  }
  const bytes: number[] = [len & 0x7f];
  let rem = len >>> 7;
  while (rem > 0) {
    bytes.push((rem & 0x7f) | 0x80);
    rem >>>= 7;
  }
  bytes.reverse();
  return new Uint8Array(bytes);
}

function buildAudioSpecificConfig(sampleRate: number, channels: number): Uint8Array {
  const chanCfg = Math.min(15, Math.max(1, Math.round(channels)));
  const freqIdx = AAC_SAMPLE_RATES.indexOf(Math.round(sampleRate));
  if (freqIdx >= 0) {
    return new Uint8Array([
      (2 << 3) | (freqIdx >>> 1),
      ((freqIdx & 1) << 7) | (chanCfg << 3),
    ]);
  }
  const sr = Math.round(sampleRate) & 0xffffff;
  return new Uint8Array([
    0x17,
    0x80 | ((sr >>> 17) & 0x7f),
    (sr >>> 9) & 0xff,
    (sr >>> 1) & 0xff,
    ((sr & 1) << 7) | (chanCfg << 3),
  ]);
}

function mp4Box(type: string, ...parts: Uint8Array[]): Uint8Array {
  let payloadLen = 0;
  for (let i = 0; i < parts.length; i++) payloadLen += parts[i].length;
  const totalLen = 8 + payloadLen;
  if (!Number.isSafeInteger(totalLen) || totalLen > MAX_U32) {
    throw new Error('El contenedor MP4/MOV excede el límite de 4 GiB.');
  }
  const out = new Uint8Array(totalLen);
  new DataView(out.buffer).setUint32(0, totalLen >>> 0, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i) & 0xff;
  let off = 8;
  for (let i = 0; i < parts.length; i++) {
    out.set(parts[i], off);
    off += parts[i].length;
  }
  return out;
}

function mp4FullBox(type: string, ver: number, flags: number, ...parts: Uint8Array[]): Uint8Array {
  const vf = ((ver & 0xff) << 24) | (flags & 0xffffff);
  return mp4Box(type, mp4U32(vf), ...parts);
}

function buildEsdsBox(
  audioSpecConfig: Uint8Array | null,
  audioSampleRate: number,
  audioChannels: number,
  avgBitrate = 128000,
  maxBitrate = 192000,
): Uint8Array {
  const asc =
    audioSpecConfig && audioSpecConfig.length > 0
      ? audioSpecConfig
      : buildAudioSpecificConfig(audioSampleRate, audioChannels);
  const dsi = mp4Concat(new Uint8Array([0x05]), encodeMpeg4DescLen(asc.length), asc);

  const dcFixed = new Uint8Array(13);
  const dcView = new DataView(dcFixed.buffer);
  dcFixed[0] = 0x40;
  dcFixed[1] = 0x15;
  dcFixed[2] = 0x00;
  dcFixed[3] = 0x18;
  dcFixed[4] = 0x00;
  dcView.setUint32(5, maxBitrate >>> 0, false);
  dcView.setUint32(9, avgBitrate >>> 0, false);
  const dc = mp4Concat(
    new Uint8Array([0x04]),
    encodeMpeg4DescLen(dcFixed.length + dsi.length),
    dcFixed,
    dsi,
  );

  const sl = new Uint8Array([0x06, 0x01, 0x02]);
  const esHeader = new Uint8Array([0x00, 0x02, 0x00]);
  const es = mp4Concat(
    new Uint8Array([0x03]),
    encodeMpeg4DescLen(esHeader.length + dc.length + sl.length),
    esHeader,
    dc,
    sl,
  );
  return mp4FullBox('esds', 0, 0, es);
}

function buildMatrix(): Uint8Array {
  return mp4Concat(
    mp4U32(0x00010000), mp4U32(0), mp4U32(0),
    mp4U32(0), mp4U32(0x00010000), mp4U32(0),
    mp4U32(0), mp4U32(0), mp4U32(0x40000000),
  );
}

function buildDinf(): Uint8Array {
  const url = mp4FullBox('url ', 0, 1);
  const dref = mp4FullBox('dref', 0, 0, mp4U32(1), url);
  return mp4Box('dinf', dref);
}

function buildStscOneToOne(): Uint8Array {
  return mp4FullBox('stsc', 0, 0, mp4U32(1), mp4U32(1), mp4U32(1), mp4U32(1));
}

function buildStsz(sizes: Uint32Array): Uint8Array {
  const arr = new Uint8Array(8 + sizes.length * 4);
  const v = new DataView(arr.buffer);
  v.setUint32(0, 0, false);
  v.setUint32(4, sizes.length, false);
  for (let i = 0; i < sizes.length; i++) v.setUint32(8 + i * 4, sizes[i], false);
  return mp4FullBox('stsz', 0, 0, arr);
}

function buildStco(relOffsets: Uint32Array, baseOffset: number): Uint8Array {
  const arr = new Uint8Array(4 + relOffsets.length * 4);
  const v = new DataView(arr.buffer);
  v.setUint32(0, relOffsets.length, false);
  for (let i = 0; i < relOffsets.length; i++) {
    const absOff = baseOffset + relOffsets[i];
    if (!Number.isSafeInteger(absOff) || absOff < 0 || absOff > MAX_U32) {
      throw new Error('El offset de chunk excede el límite de 4 GiB de MP4/MOV clásico.');
    }
    v.setUint32(4 + i * 4, absOff >>> 0, false);
  }
  return mp4FullBox('stco', 0, 0, arr);
}

/**
 * Builds the ISO BMFF (MP4 / QuickTime MOV) segments without allocating a second
 * contiguous buffer covering the entire media payload (`mdat`). Pass the returned
 * array directly to `new Blob(parts, { type })` to halve peak export RAM.
 */
export function buildIsoBmffVideoParts(params: {
  width: number;
  height: number;
  fps: number;
  videoDescription: Uint8Array;
  videoChunks: EncodedVideoChunkItem[];
  audioDescription: Uint8Array | null;
  audioSampleRate: number;
  audioChannels: number;
  audioChunks: EncodedAudioChunkItem[];
  format: 'mp4' | 'mov';
}): Uint8Array[] {
  const {
    width,
    height,
    fps,
    videoDescription,
    videoChunks,
    audioDescription,
    audioSampleRate,
    audioChannels,
    audioChunks,
    format,
  } = params;

  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > 65535 ||
    height > 65535 ||
    width % 2 !== 0 ||
    height % 2 !== 0
  ) {
    throw new Error('Dimensiones inválidas para exportar video MP4/MOV (deben ser pares y positivas).');
  }
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error('FPS inválido para exportar video MP4/MOV.');
  }
  if (videoChunks.length === 0) {
    throw new Error('No hay cuadros de video codificados para empaquetar.');
  }
  const hasAudio = audioChunks.length > 0;
  if (
    hasAudio &&
    (!Number.isFinite(audioSampleRate) ||
      audioSampleRate <= 0 ||
      audioSampleRate > 65535 ||
      !Number.isInteger(audioChannels) ||
      audioChannels <= 0 ||
      audioChannels > 15)
  ) {
    throw new Error('Parámetros de audio inválidos para empaquetar MP4/MOV.');
  }

  const isMov = format === 'mov';
  const ftyp = isMov
    ? mp4Box('ftyp', mp4Ascii('qt  '), mp4U32(0x20050300), mp4Ascii('qt  '))
    : mp4Box('ftyp', mp4Ascii('isom'), mp4U32(512), mp4Ascii('isom'), mp4Ascii('iso2'), mp4Ascii('avc1'), mp4Ascii('mp41'));

  const videoRelOffsets = new Uint32Array(videoChunks.length);
  const videoSizes = new Uint32Array(videoChunks.length);
  const videoSyncIndices: number[] = [];
  let cursor = 0;
  const mdatParts: Uint8Array[] = [];

  for (let i = 0; i < videoChunks.length; i++) {
    const ch = videoChunks[i];
    if (ch.bytes.length > MAX_U32 || cursor + ch.bytes.length > MAX_U32) {
      throw new Error('El video excede el límite de 4 GiB del contenedor MP4/MOV clásico.');
    }
    videoRelOffsets[i] = cursor;
    videoSizes[i] = ch.bytes.length;
    if (ch.type === 'key') videoSyncIndices.push(i + 1);
    mdatParts.push(ch.bytes);
    cursor += ch.bytes.length;
  }

  const audioRelOffsets = hasAudio ? new Uint32Array(audioChunks.length) : null;
  const audioSizes = hasAudio ? new Uint32Array(audioChunks.length) : null;
  if (hasAudio && audioRelOffsets && audioSizes) {
    for (let i = 0; i < audioChunks.length; i++) {
      const ch = audioChunks[i];
      if (ch.bytes.length > MAX_U32 || cursor + ch.bytes.length > MAX_U32) {
        throw new Error('El video excede el límite de 4 GiB del contenedor MP4/MOV clásico.');
      }
      audioRelOffsets[i] = cursor;
      audioSizes[i] = ch.bytes.length;
      mdatParts.push(ch.bytes);
      cursor += ch.bytes.length;
    }
  }

  const vidTimescale = 90000;
  const vidStep = Math.round(vidTimescale / fps);
  const vidDuration90k = videoChunks.length * vidStep;
  const audDurationSr = hasAudio ? audioChunks.length * 1024 : 0;
  const movieTimescale = 1000;
  const vidDurationMs = Math.round((vidDuration90k / vidTimescale) * movieTimescale);
  const audDurationMs = hasAudio ? Math.round((audDurationSr / audioSampleRate) * movieTimescale) : 0;
  const movieDurationMs = Math.max(vidDurationMs, audDurationMs);

  const buildMoov = (baseDataOffset: number): Uint8Array => {
    const mvhd = mp4FullBox(
      'mvhd',
      0,
      0,
      mp4U32(0),
      mp4U32(0),
      mp4U32(movieTimescale),
      mp4U32(movieDurationMs),
      mp4U32(0x00010000),
      mp4U16(0x0100),
      new Uint8Array(10),
      buildMatrix(),
      new Uint8Array(24),
      mp4U32(hasAudio ? 3 : 2),
    );

    const tkhd = mp4FullBox(
      'tkhd',
      0,
      0x000007,
      mp4U32(0),
      mp4U32(0),
      mp4U32(1),
      mp4U32(0),
      mp4U32(vidDurationMs),
      new Uint8Array(8),
      mp4U16(0),
      mp4U16(0),
      mp4U16(0),
      mp4U16(0),
      buildMatrix(),
      mp4U32(width << 16),
      mp4U32(height << 16),
    );

    const mdhd = mp4FullBox(
      'mdhd',
      0,
      0,
      mp4U32(0),
      mp4U32(0),
      mp4U32(vidTimescale),
      mp4U32(vidDuration90k),
      mp4U16(0x55c4),
      mp4U16(0),
    );
    const hdlr = mp4FullBox(
      'hdlr',
      0,
      0,
      mp4U32(0),
      mp4Ascii('vide'),
      new Uint8Array(12),
      mp4Ascii('VideoHandler\0'),
    );
    const vmhd = mp4FullBox('vmhd', 0, 1, mp4U16(0), mp4U16(0), mp4U16(0), mp4U16(0));

    const avcCBox = mp4Box('avcC', videoDescription);
    const avc1Pre = new Uint8Array(78);
    const avcView = new DataView(avc1Pre.buffer);
    avcView.setUint16(6, 1, false);
    avcView.setUint16(24, width, false);
    avcView.setUint16(26, height, false);
    avcView.setUint32(28, 0x00480000, false);
    avcView.setUint32(32, 0x00480000, false);
    avcView.setUint16(40, 1, false);
    avcView.setUint16(74, 0x0018, false);
    avcView.setInt16(76, -1, false);

    const avc1 = mp4Box('avc1', avc1Pre, avcCBox);
    const stsd = mp4FullBox('stsd', 0, 0, mp4U32(1), avc1);
    const stts = mp4FullBox('stts', 0, 0, mp4U32(1), mp4U32(videoChunks.length), mp4U32(vidStep));
    const stssArr = new Uint8Array(4 + videoSyncIndices.length * 4);
    const stssV = new DataView(stssArr.buffer);
    stssV.setUint32(0, videoSyncIndices.length, false);
    for (let i = 0; i < videoSyncIndices.length; i++) stssV.setUint32(4 + i * 4, videoSyncIndices[i], false);
    const stss = mp4FullBox('stss', 0, 0, stssArr);

    const vStbl = mp4Box(
      'stbl',
      stsd,
      stts,
      stss,
      buildStscOneToOne(),
      buildStsz(videoSizes),
      buildStco(videoRelOffsets, baseDataOffset),
    );
    const vTrak = mp4Box('trak', tkhd, mp4Box('mdia', mdhd, hdlr, mp4Box('minf', vmhd, buildDinf(), vStbl)));
    if (!hasAudio || !audioRelOffsets || !audioSizes) {
      return mp4Box('moov', mvhd, vTrak);
    }

    const aTkhd = mp4FullBox(
      'tkhd',
      0,
      0x000007,
      mp4U32(0),
      mp4U32(0),
      mp4U32(2),
      mp4U32(0),
      mp4U32(audDurationMs),
      new Uint8Array(8),
      mp4U16(0),
      mp4U16(0),
      mp4U16(0x0100),
      mp4U16(0),
      buildMatrix(),
      mp4U32(0),
      mp4U32(0),
    );
    const aMdhd = mp4FullBox(
      'mdhd',
      0,
      0,
      mp4U32(0),
      mp4U32(0),
      mp4U32(audioSampleRate),
      mp4U32(audDurationSr),
      mp4U16(0x55c4),
      mp4U16(0),
    );
    const aHdlr = mp4FullBox(
      'hdlr',
      0,
      0,
      mp4U32(0),
      mp4Ascii('soun'),
      new Uint8Array(12),
      mp4Ascii('SoundHandler\0'),
    );
    const smhd = mp4FullBox('smhd', 0, 0, mp4U16(0), mp4U16(0));
    const mp4a = mp4Box(
      'mp4a',
      new Uint8Array(6),
      mp4U16(1),
      new Uint8Array(8),
      mp4U16(audioChannels),
      mp4U16(16),
      mp4U16(0),
      mp4U16(0),
      mp4U32((audioSampleRate << 16) >>> 0),
      buildEsdsBox(audioDescription, audioSampleRate, audioChannels),
    );
    const aStsd = mp4FullBox('stsd', 0, 0, mp4U32(1), mp4a);
    const aStts = mp4FullBox('stts', 0, 0, mp4U32(1), mp4U32(audioChunks.length), mp4U32(1024));
    const aStbl = mp4Box(
      'stbl',
      aStsd,
      aStts,
      buildStscOneToOne(),
      buildStsz(audioSizes),
      buildStco(audioRelOffsets, baseDataOffset),
    );
    const aTrak = mp4Box('trak', aTkhd, mp4Box('mdia', aMdhd, aHdlr, mp4Box('minf', smhd, buildDinf(), aStbl)));

    return mp4Box('moov', mvhd, vTrak, aTrak);
  };

  const moovMeasure = buildMoov(0);
  const exactDataOffset = ftyp.length + moovMeasure.length + 8;
  const mdatSize = 8 + cursor;
  if (
    !Number.isSafeInteger(exactDataOffset) ||
    exactDataOffset > MAX_U32 ||
    !Number.isSafeInteger(mdatSize) ||
    mdatSize > MAX_U32 ||
    !Number.isSafeInteger(exactDataOffset + cursor) ||
    exactDataOffset + cursor > MAX_U32
  ) {
    throw new Error('El video excede el límite de 4 GiB del contenedor MP4/MOV clásico.');
  }
  const moovFinal = buildMoov(exactDataOffset);
  const mdatHeader = mp4Concat(mp4U32(mdatSize), mp4Ascii('mdat'));
  return [ftyp, moovFinal, mdatHeader, ...mdatParts];
}

export function buildIsoBmffVideoFile(params: {
  width: number;
  height: number;
  fps: number;
  videoDescription: Uint8Array;
  videoChunks: EncodedVideoChunkItem[];
  audioDescription: Uint8Array | null;
  audioSampleRate: number;
  audioChannels: number;
  audioChunks: EncodedAudioChunkItem[];
  format: 'mp4' | 'mov';
}): Uint8Array {
  return mp4Concat(...buildIsoBmffVideoParts(params));
}

export async function findSupportedAvcConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const pixels = width * height;
  // Choose H.264 level high enough for 1440p (L5.0/L5.1) and 4K (L5.1/L5.2) macroblock rates
  const profiles =
    pixels > 4_000_000
      ? [
          'avc1.640034',
          'avc1.4d0034',
          'avc1.640033',
          'avc1.4d0033',
          'avc1.420033',
          'avc1.640032',
        ]
      : pixels > 2_100_000
        ? [
            'avc1.640033',
            'avc1.4d0033',
            'avc1.640032',
            'avc1.4d0032',
            'avc1.420033',
            'avc1.64002a',
          ]
        : [
            'avc1.64002a',
            'avc1.4d002a',
            'avc1.42002a',
            'avc1.640032',
            'avc1.4d0032',
            'avc1.640028',
            'avc1.4d0028',
            'avc1.420028',
          ];
  for (const codec of profiles) {
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      latencyMode: 'realtime',
      avc: { format: 'avc' },
    };
    try {
      const sup = await VideoEncoder.isConfigSupported(cfg);
      if (sup && sup.supported) return cfg;
    } catch {
      // try next profile
    }
  }
  return null;
}

function pickSupportedFallbackMime(withAudio: boolean): { mime: string; ext: 'webm' | 'mp4' } | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  const webmCandidates = withAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm',
      ]
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (const m of webmCandidates) {
    if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: 'webm' };
  }
  const mp4Candidates = withAudio
    ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4']
    : ['video/mp4;codecs=avc1', 'video/mp4'];
  for (const m of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(m)) return { mime: m, ext: 'mp4' };
  }
  return null;
}

/**
 * Unified WebCodecs (MP4/MOV H.264+AAC) + WebM MediaRecorder (with live audio track) exporter.
 * Guarantees backpressure, AudioEncoder failure isolation, full stream cleanup, and abort support.
 */
export async function exportEncodedVideoPipeline(params: {
  width: number;
  height: number;
  fps?: number;
  totalFrames: number;
  format: SharedVideoFormat;
  canvas: HTMLCanvasElement;
  filenamePrefix: string;
  renderFrame: (frameIndex: number, timeSec: number) => void;
  audioEnabled: boolean;
  renderAudioBuffer?: () => Promise<AudioBuffer | null>;
  shouldAbort?: () => boolean;
  onProgress: (pct: number, msg: string) => void;
  bitrate?: number;
}): Promise<{ blob: Blob; filename: string; actualFormat: SharedVideoFormat }> {
  const {
    width,
    height,
    totalFrames: baseTotalFrames,
    format,
    canvas,
    filenamePrefix,
    renderFrame,
    audioEnabled,
    renderAudioBuffer,
    shouldAbort = () => false,
    onProgress,
  } = params;

  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > 65535 ||
    height > 65535 ||
    width % 2 !== 0 ||
    height % 2 !== 0
  ) {
    throw new Error('Dimensiones inválidas para exportar video (deben ser pares y positivas).');
  }
  const pixels = width * height;
  const bppFactor = pixels >= 7_000_000 ? 4.0 : pixels >= 3_200_000 ? 4.5 : 5.2;
  const defaultFloor = pixels >= 1_100_000 && pixels < 2_200_000 ? 8_500_000 : 4_500_000;
  const bitrate =
    params.bitrate ?? Math.min(40_000_000, Math.round(Math.max(defaultFloor, pixels * bppFactor)));
  const fps = params.fps ?? 30;
  if (!Number.isFinite(fps) || fps <= 0) {
    throw new Error('FPS inválido para exportar video.');
  }
  if (!Number.isFinite(baseTotalFrames) || baseTotalFrames < 1) {
    throw new Error('Número de cuadros inválido para exportar video.');
  }
  const totalFrames = Math.max(1, Math.round(baseTotalFrames));
  const durationSec = totalFrames / fps;
  const effectiveBitrate =
    params.bitrate !== undefined || durationSec <= 90
      ? bitrate
      : Math.min(bitrate, Math.round(Math.max(3_000_000, pixels * (bppFactor * 0.66))));
  const gop = Math.max(1, Math.round(fps * 2));

  const canTryWebCodecs =
    (format === 'mp4' || format === 'mov') &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined';

  if (canTryWebCodecs) {
    const avcCfg = await findSupportedAvcConfig(width, height, fps, effectiveBitrate);
    if (avcCfg) {
      let vEnc: VideoEncoder | null = null;
      let aEnc: AudioEncoder | null = null;
      try {
        const videoChunks: EncodedVideoChunkItem[] = [];
        let videoDescription: Uint8Array | null = null;
        let vEncodeError: Error | null = null;

        vEnc = new VideoEncoder({
          output: (chunk, meta) => {
            if (!videoDescription && meta?.decoderConfig?.description) {
              videoDescription = toDescriptionBytes(meta.decoderConfig.description);
            }
            const bytes = new Uint8Array(chunk.byteLength);
            chunk.copyTo(bytes);
            videoChunks.push({ type: chunk.type, ts: chunk.timestamp, bytes });
          },
          error: (e) => {
            vEncodeError = e instanceof Error ? e : new Error(String(e));
          },
        });
        vEnc.configure(avcCfg);

        const frameDurUs = Math.round(1_000_000 / fps);
        for (let f = 0; f < totalFrames; f++) {
          if (shouldAbort()) throw new Error('Exportación cancelada.');
          if (vEncodeError) throw vEncodeError;

          const t = f / fps;
          renderFrame(f, t);

          const frame = new VideoFrame(canvas, {
            timestamp: Math.round((f * 1_000_000) / fps),
            duration: frameDurUs,
          });
          try {
            while (vEnc.encodeQueueSize > 6 && !shouldAbort() && !vEncodeError) {
              await new Promise((r) => window.setTimeout(r, 2));
            }
            if (shouldAbort()) throw new Error('Exportación cancelada.');
            if (vEncodeError) throw vEncodeError;
            vEnc.encode(frame, { keyFrame: f % gop === 0 });
          } finally {
            frame.close();
          }

          if (f % 8 === 0) {
            onProgress(5 + Math.round((f / totalFrames) * 75), `Renderizando frame ${f + 1}/${totalFrames}...`);
            await new Promise((r) => window.setTimeout(r, 0));
          }
        }

        if (shouldAbort()) throw new Error('Exportación cancelada.');
        await vEnc.flush();
        if (vEncodeError) throw vEncodeError;
        if (!videoDescription) {
          throw new Error('No se recibió descripción AVC del codificador.');
        }

        // Isolate audio encoding so missing AAC support preserves the encoded H.264 video track
        const audioChunks: EncodedAudioChunkItem[] = [];
        let audioDescription: Uint8Array | null = null;
        let audioSampleRate = 48000;
        let audioChannels = 2;

        if (
          audioEnabled &&
          renderAudioBuffer &&
          typeof AudioEncoder !== 'undefined' &&
          typeof AudioData !== 'undefined'
        ) {
          try {
            onProgress(84, 'Codificando pista de audio...');
            const audioBuf = await renderAudioBuffer();
            if (audioBuf && !shouldAbort()) {
              audioSampleRate = audioBuf.sampleRate;
              if (!Number.isFinite(audioSampleRate) || audioSampleRate <= 0 || audioSampleRate > 65535) {
                throw new Error('Frecuencia de muestreo de audio no soportada para MP4/MOV.');
              }
              audioChannels = Math.min(2, Math.max(1, audioBuf.numberOfChannels));
              const acCfg: AudioEncoderConfig = {
                codec: 'mp4a.40.2',
                sampleRate: audioSampleRate,
                numberOfChannels: audioChannels,
                bitrate: 128000,
              };
              const acSup = await AudioEncoder.isConfigSupported(acCfg).catch(() => ({ supported: false }));
              if (acSup?.supported) {
                let aEncodeErr: Error | null = null;
                aEnc = new AudioEncoder({
                  output: (chunk, meta) => {
                    if (!audioDescription && meta?.decoderConfig?.description) {
                      audioDescription = toDescriptionBytes(meta.decoderConfig.description);
                    }
                    const bytes = new Uint8Array(chunk.byteLength);
                    chunk.copyTo(bytes);
                    audioChunks.push({ ts: chunk.timestamp, bytes });
                  },
                  error: (e) => {
                    aEncodeErr = e instanceof Error ? e : new Error(String(e));
                  },
                });
                aEnc.configure(acCfg);

                const ch0 = audioBuf.getChannelData(0);
                const ch1 = audioChannels > 1 ? audioBuf.getChannelData(1) : ch0;
                const blockFrames = 1024;
                for (let off = 0; off < audioBuf.length; off += blockFrames) {
                  if (shouldAbort() || aEncodeErr) break;
                  while (aEnc.encodeQueueSize > 16 && !shouldAbort() && !aEncodeErr) {
                    await new Promise((r) => window.setTimeout(r, 4));
                  }
                  if (shouldAbort() || aEncodeErr) break;
                  const count = Math.min(blockFrames, audioBuf.length - off);
                  const planar = new Float32Array(count * audioChannels);
                  planar.set(ch0.subarray(off, off + count), 0);
                  if (audioChannels > 1) {
                    planar.set(ch1.subarray(off, off + count), count);
                  }
                  const ad = new AudioData({
                    format: 'f32-planar',
                    sampleRate: audioSampleRate,
                    numberOfFrames: count,
                    numberOfChannels: audioChannels,
                    timestamp: Math.round((off / audioSampleRate) * 1_000_000),
                    data: planar,
                  });
                  try {
                    aEnc.encode(ad);
                  } finally {
                    ad.close();
                  }
                }
                if (!aEncodeErr && !shouldAbort()) {
                  await aEnc.flush();
                }
                if (aEncodeErr) {
                  audioChunks.length = 0;
                  audioDescription = null;
                }
              }
            }
          } catch (audErr) {
            console.warn('AudioEncoder omitido para preservar MP4/MOV:', audErr);
            audioChunks.length = 0;
            audioDescription = null;
          }
        }

        if (shouldAbort()) throw new Error('Exportación cancelada.');
        onProgress(95, `Empaquetando ${format.toUpperCase()}...`);
        const mp4Parts = buildIsoBmffVideoParts({
          width,
          height,
          fps,
          videoDescription,
          videoChunks,
          audioDescription,
          audioSampleRate,
          audioChannels,
          audioChunks,
          format,
        });
        onProgress(100, `¡Video ${format.toUpperCase()} listo!`);
        return {
          blob: new Blob(mp4Parts as Uint8Array<ArrayBuffer>[], {
            type: format === 'mov' ? 'video/quicktime' : 'video/mp4',
          }),
          filename: `${filenamePrefix}.${format}`,
          actualFormat: format,
        };
      } catch (err) {
        if (err instanceof Error && err.message === 'Exportación cancelada.') {
          throw err;
        }
        if (format !== 'mp4' && format !== 'mov') throw err;
        console.warn('WebCodecs falló; intentando WebM fallback:', err);
      } finally {
        try {
          if (vEnc && vEnc.state !== 'closed') vEnc.close();
        } catch {
          // ignore
        }
        try {
          if (aEnc && aEnc.state !== 'closed') aEnc.close();
        } catch {
          // ignore
        }
      }
    }
  }

  // Fallback / explicit WebM (or MP4 on Safari/iOS WebKit) via MediaRecorder
  onProgress(8, 'Preparando grabación...');
  let audioBuf: AudioBuffer | null = null;
  if (audioEnabled && renderAudioBuffer) {
    try {
      audioBuf = await renderAudioBuffer();
    } catch {
      audioBuf = null;
    }
  }
  if (shouldAbort()) throw new Error('Exportación cancelada.');

  const picked = pickSupportedFallbackMime(Boolean(audioBuf));
  if (!picked) {
    throw new Error('Este navegador no soporta exportación de video MP4/WebM.');
  }
  const { mime, ext } = picked;
  const labelFmt = ext.toUpperCase();

  // Prefer captureStream(0) + manual requestFrame() so slow renders stay frame-locked
  const capFn = (canvas as unknown as { captureStream?: (fps?: number) => MediaStream }).captureStream;
  if (typeof capFn !== 'function') {
    throw new Error('Este navegador no soporta captureStream para exportar video.');
  }
  const videoStream = capFn.call(canvas, 0);
  const videoTrack = videoStream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
  const hasManualFrame = Boolean(videoTrack && typeof videoTrack.requestFrame === 'function');
  const combinedStream = new MediaStream(videoStream.getVideoTracks());
  let liveAudioCtx: AudioContext | null = null;
  let audioSrc: AudioBufferSourceNode | null = null;
  let recorder: MediaRecorder | null = null;
  let donePromise: Promise<Blob> | null = null;

  try {
    if (audioBuf && typeof AudioContext !== 'undefined') {
      let destStream: MediaStream | null = null;
      try {
        liveAudioCtx = new AudioContext({ sampleRate: audioBuf.sampleRate });
        if (liveAudioCtx.state === 'suspended') {
          await Promise.race([
            liveAudioCtx.resume(),
            new Promise<void>((r) => window.setTimeout(r, 1500)),
          ]);
        }
        if (liveAudioCtx.state === 'running') {
          const dest = liveAudioCtx.createMediaStreamDestination();
          destStream = dest.stream;
          audioSrc = liveAudioCtx.createBufferSource();
          audioSrc.buffer = audioBuf;
          audioSrc.connect(dest);
          for (const track of dest.stream.getAudioTracks()) {
            combinedStream.addTrack(track);
          }
        } else {
          await liveAudioCtx.close().catch(() => undefined);
          liveAudioCtx = null;
        }
      } catch {
        if (destStream) {
          for (const track of destStream.getTracks()) track.stop();
        }
        if (liveAudioCtx) {
          await liveAudioCtx.close().catch(() => undefined);
          liveAudioCtx = null;
        }
        audioSrc = null;
      }
    }

    const activeRecorder = new MediaRecorder(combinedStream, {
      mimeType: mime,
      videoBitsPerSecond: Math.min(
        36_000_000,
        Math.round(Math.max(bitrate * 1.15, pixels >= 2_000_000 ? 12_000_000 : bitrate)),
      ),
    });
    recorder = activeRecorder;
    const chunks: BlobPart[] = [];
    let recError: Error | null = null;
    activeRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const recDone = new Promise<Blob>((resolve, reject) => {
      activeRecorder.onstop = () => {
        if (recError) {
          reject(recError);
          return;
        }
        resolve(new Blob(chunks, { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' }));
      };
      activeRecorder.onerror = (ev) => {
        const detail = (ev as { error?: { message?: string } }).error?.message;
        const err = new Error(detail ? `Error grabando el stream ${labelFmt}: ${detail}` : `Error grabando el stream ${labelFmt}.`);
        recError = err;
        reject(err);
      };
    });
    donePromise = recDone;

    const awaitRecDone = (timeoutMs: number): Promise<Blob> =>
      new Promise<Blob>((resolve, reject) => {
        let settled = false;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(new Error(`Tiempo de espera agotado finalizando ${labelFmt}.`));
        }, timeoutMs);
        recDone.then(
          (blob) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve(blob);
          },
          (err) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            reject(err);
          },
        );
      });

    // Draw frame 0 BEFORE starting recorder/audio so A/V start cleanly aligned
    renderFrame(0, 0);
    activeRecorder.start();
    if (hasManualFrame) videoTrack!.requestFrame!();
    if (audioSrc) audioSrc.start();
    const startMs = performance.now();

    for (let f = 1; f < totalFrames; f++) {
      if (recError) throw recError;
      if (activeRecorder.state === 'inactive') {
        throw new Error(`La grabación ${labelFmt} se detuvo inesperadamente.`);
      }
      if (shouldAbort()) {
        activeRecorder.stop();
        await awaitRecDone(5000).catch(() => null);
        throw new Error('Exportación cancelada.');
      }
      const t = f / fps;
      renderFrame(f, t);
      if (hasManualFrame) videoTrack!.requestFrame!();
      onProgress(10 + Math.round((f / totalFrames) * 85), `Grabando ${labelFmt} ${f + 1}/${totalFrames}...`);

      const targetElapsedMs = ((f + 1) * 1000) / fps;
      const waitMs = Math.max(0, Math.round(targetElapsedMs - (performance.now() - startMs)));
      await new Promise((r) => window.setTimeout(r, waitMs));
    }

    await new Promise((r) => window.setTimeout(r, 16));
    if (recError) throw recError;
    if (activeRecorder.state !== 'inactive') activeRecorder.stop();
    const finalizeTimeoutMs = Math.min(60000, Math.max(15000, Math.round(durationSec * 250)));
    const blob = await awaitRecDone(finalizeTimeoutMs);
    onProgress(100, `¡Video ${labelFmt} listo!`);
    return {
      blob,
      filename: `${filenamePrefix}.${ext}`,
      actualFormat: ext,
    };
  } finally {
    if (donePromise) void donePromise.catch(() => null);
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } catch {
      // ignore
    }
    try {
      audioSrc?.stop();
    } catch {
      // ignore
    }
    if (liveAudioCtx) {
      liveAudioCtx.close().catch(() => undefined);
    }
    for (const t of combinedStream.getTracks()) t.stop();
    for (const t of videoStream.getTracks()) t.stop();
  }
}
