import type { PaintTimelinePlan, StudioConfig, VideoFormat } from '../types/paint';
import { renderBrushAudioTrackOffline } from './audioSynth';
import { IncrementalPaintRenderer } from './painterEngine';
import { compositePaintSceneWithOverlay, PaintStrokeScene3D } from './scene3d';
import { evaluatePaintTimelineAt } from './timelinePlanner';

export function getExportResolution(aspect: StudioConfig['aspect']): { width: number; height: number } {
  if (aspect === '9:16') return { width: 1080, height: 1920 };
  if (aspect === '1:1') return { width: 1080, height: 1080 };
  return { width: 1920, height: 1080 };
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
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
function mp4Box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const payload = mp4Concat(...parts);
  return mp4Concat(mp4U32(8 + payload.length), mp4Ascii(type), payload);
}
function mp4FullBox(type: string, ver: number, flags: number, ...parts: Uint8Array[]): Uint8Array {
  return mp4Box(type, mp4U32(((ver & 0xff) << 24) | (flags & 0xffffff)), ...parts);
}

function buildEsdsBox(audioSpecConfig: Uint8Array): Uint8Array {
  const asc = audioSpecConfig || new Uint8Array([0x11, 0x90]);
  const dsi = new Uint8Array(2 + asc.length);
  dsi[0] = 0x05;
  dsi[1] = asc.length & 0x7f;
  dsi.set(asc, 2);

  const dcPayloadLen = 13 + dsi.length;
  const dc = new Uint8Array(2 + dcPayloadLen);
  const dcView = new DataView(dc.buffer);
  dc[0] = 0x04;
  dc[1] = dcPayloadLen & 0x7f;
  dc[2] = 0x40;
  dc[3] = 0x15;
  dcView.setUint32(7, 192000, false);
  dcView.setUint32(11, 128000, false);
  dc.set(dsi, 15);

  const sl = new Uint8Array([0x06, 0x01, 0x02]);
  const esPayloadLen = 3 + dc.length + sl.length;
  const es = new Uint8Array(2 + esPayloadLen);
  es[0] = 0x03;
  es[1] = esPayloadLen & 0x7f;
  es[3] = 0x02;
  es.set(dc, 5);
  es.set(sl, 5 + dc.length);
  return mp4FullBox('esds', 0, 0, es);
}

function buildIsoBmffFile(params: {
  width: number;
  height: number;
  fps: number;
  videoDescription: Uint8Array;
  videoChunks: { type: 'key' | 'delta'; bytes: Uint8Array }[];
  audioDescription: Uint8Array | null;
  audioSampleRate: number;
  audioChannels: number;
  audioChunks: { bytes: Uint8Array }[];
  format: VideoFormat;
}): Uint8Array {
  const { width, height, fps, videoDescription, videoChunks, audioDescription, audioSampleRate, audioChannels, audioChunks, format } = params;
  const timescale = 90000;
  const frameDur = Math.round(timescale / fps);
  const vDur = videoChunks.length * frameDur;
  const hasAudio = Boolean(audioDescription && audioChunks.length > 0);
  const aScale = audioSampleRate;
  const aFrameDur = 1024;
  const aDur = audioChunks.length * aFrameDur;
  const movieDur = Math.max(vDur, hasAudio ? Math.round((aDur / aScale) * timescale) : 0);

  const vOffsets: number[] = [];
  const aOffsets: number[] = [];
  const mdatParts: Uint8Array[] = [];
  let mdatPos = 8;
  for (const vc of videoChunks) {
    vOffsets.push(mdatPos);
    mdatParts.push(vc.bytes);
    mdatPos += vc.bytes.length;
  }
  if (hasAudio) {
    for (const ac of audioChunks) {
      aOffsets.push(mdatPos);
      mdatParts.push(ac.bytes);
      mdatPos += ac.bytes.length;
    }
  }

  const identityMatrix = mp4Concat(
    mp4U32(0x00010000), mp4U32(0), mp4U32(0),
    mp4U32(0), mp4U32(0x00010000), mp4U32(0),
    mp4U32(0), mp4U32(0), mp4U32(0x40000000),
  );

  const ftyp = format === 'mov'
    ? mp4Box('ftyp', mp4Ascii('qt  '), mp4U32(512), mp4Ascii('qt  '))
    : mp4Box('ftyp', mp4Ascii('isom'), mp4U32(512), mp4Ascii('isom'), mp4Ascii('iso2'), mp4Ascii('avc1'), mp4Ascii('mp41'));
  const mvhd = mp4FullBox('mvhd', 0, 0, mp4U32(0), mp4U32(0), mp4U32(timescale), mp4U32(movieDur), mp4U32(0x00010000), mp4U16(0x0100), new Uint8Array(10), identityMatrix, new Uint8Array(24), mp4U32(hasAudio ? 3 : 2));

  const tkhdV = mp4FullBox('tkhd', 0, 3, mp4U32(0), mp4U32(0), mp4U32(1), mp4U32(0), mp4U32(vDur), new Uint8Array(8), mp4U16(0), mp4U16(0), mp4U16(0), mp4U16(0), identityMatrix, mp4U32(width << 16), mp4U32(height << 16));
  const mdhdV = mp4FullBox('mdhd', 0, 0, mp4U32(0), mp4U32(0), mp4U32(timescale), mp4U32(vDur), mp4U16(0x55c4), mp4U16(0));
  const hdlrV = mp4FullBox('hdlr', 0, 0, mp4U32(0), mp4Ascii('vide'), new Uint8Array(12), mp4Ascii('VideoHandler\0'));
  const vmhd = mp4FullBox('vmhd', 0, 1, mp4U16(0), mp4U16(0), mp4U16(0), mp4U16(0));
  const dinf = mp4Box('dinf', mp4FullBox('dref', 0, 0, mp4U32(1), mp4FullBox('url ', 0, 1)));
  const avcC = mp4Box('avcC', videoDescription);
  const avc1 = mp4Box('avc1', new Uint8Array(6), mp4U16(1), new Uint8Array(16), mp4U16(width), mp4U16(height), mp4U32(0x00480000), mp4U32(0x00480000), mp4U32(0), mp4U16(1), new Uint8Array(32), mp4U16(0x0018), mp4U16(0xffff), avcC);
  const stsdV = mp4FullBox('stsd', 0, 0, mp4U32(1), avc1);
  const sttsV = mp4FullBox('stts', 0, 0, mp4U32(1), mp4U32(videoChunks.length), mp4U32(frameDur));
  const keyIndices = videoChunks.map((c, i) => (c.type === 'key' ? i + 1 : -1)).filter((x) => x > 0);
  const stssV = mp4FullBox('stss', 0, 0, mp4U32(keyIndices.length), ...keyIndices.map((k) => mp4U32(k)));
  const stscV = mp4FullBox('stsc', 0, 0, mp4U32(1), mp4U32(1), mp4U32(1), mp4U32(1));
  const stszV = mp4FullBox('stsz', 0, 0, mp4U32(0), mp4U32(videoChunks.length), ...videoChunks.map((c) => mp4U32(c.bytes.length)));
  const stcoV = mp4FullBox('stco', 0, 0, mp4U32(vOffsets.length), ...vOffsets.map((o) => mp4U32(o)));
  const stblV = mp4Box('stbl', stsdV, sttsV, stssV, stscV, stszV, stcoV);
  const trakV = mp4Box('trak', tkhdV, mp4Box('mdia', mdhdV, hdlrV, mp4Box('minf', vmhd, dinf, stblV)));

  const tracks = [trakV];
  if (hasAudio && audioDescription) {
    const tkhdA = mp4FullBox('tkhd', 0, 3, mp4U32(0), mp4U32(0), mp4U32(2), mp4U32(0), mp4U32(Math.round((aDur / aScale) * timescale)), new Uint8Array(8), mp4U16(0), mp4U16(0), mp4U16(0x0100), mp4U16(0), identityMatrix, mp4U32(0), mp4U32(0));
    const mdhdA = mp4FullBox('mdhd', 0, 0, mp4U32(0), mp4U32(0), mp4U32(aScale), mp4U32(aDur), mp4U16(0x55c4), mp4U16(0));
    const hdlrA = mp4FullBox('hdlr', 0, 0, mp4U32(0), mp4Ascii('soun'), new Uint8Array(12), mp4Ascii('SoundHandler\0'));
    const smhd = mp4FullBox('smhd', 0, 0, mp4U16(0), mp4U16(0));
    const mp4a = mp4Box('mp4a', new Uint8Array(6), mp4U16(1), new Uint8Array(8), mp4U16(audioChannels), mp4U16(16), mp4U16(0), mp4U16(0), mp4U32(audioSampleRate << 16), buildEsdsBox(audioDescription));
    const stsdA = mp4FullBox('stsd', 0, 0, mp4U32(1), mp4a);
    const sttsA = mp4FullBox('stts', 0, 0, mp4U32(1), mp4U32(audioChunks.length), mp4U32(aFrameDur));
    const stscA = mp4FullBox('stsc', 0, 0, mp4U32(1), mp4U32(1), mp4U32(1), mp4U32(1));
    const stszA = mp4FullBox('stsz', 0, 0, mp4U32(0), mp4U32(audioChunks.length), ...audioChunks.map((c) => mp4U32(c.bytes.length)));
    const stcoA = mp4FullBox('stco', 0, 0, mp4U32(aOffsets.length), ...aOffsets.map((o) => mp4U32(o)));
    const stblA = mp4Box('stbl', stsdA, sttsA, stscA, stszA, stcoA);
    tracks.push(mp4Box('trak', tkhdA, mp4Box('mdia', mdhdA, hdlrA, mp4Box('minf', smhd, dinf, stblA))));
  }

  const moovTemp = mp4Box('moov', mvhd, ...tracks);
  const shift = ftyp.length + moovTemp.length;

  const stcoVFixed = mp4FullBox('stco', 0, 0, mp4U32(vOffsets.length), ...vOffsets.map((o) => mp4U32(o + shift)));
  const stblVFixed = mp4Box('stbl', stsdV, sttsV, stssV, stscV, stszV, stcoVFixed);
  const trakVFixed = mp4Box('trak', tkhdV, mp4Box('mdia', mdhdV, hdlrV, mp4Box('minf', vmhd, dinf, stblVFixed)));
  const fixedTracks = [trakVFixed];

  if (hasAudio && audioDescription) {
    const tkhdA = mp4FullBox('tkhd', 0, 3, mp4U32(0), mp4U32(0), mp4U32(2), mp4U32(0), mp4U32(Math.round((aDur / aScale) * timescale)), new Uint8Array(8), mp4U16(0), mp4U16(0), mp4U16(0x0100), mp4U16(0), identityMatrix, mp4U32(0), mp4U32(0));
    const mdhdA = mp4FullBox('mdhd', 0, 0, mp4U32(0), mp4U32(0), mp4U32(aScale), mp4U32(aDur), mp4U16(0x55c4), mp4U16(0));
    const hdlrA = mp4FullBox('hdlr', 0, 0, mp4U32(0), mp4Ascii('soun'), new Uint8Array(12), mp4Ascii('SoundHandler\0'));
    const smhd = mp4FullBox('smhd', 0, 0, mp4U16(0), mp4U16(0));
    const mp4a = mp4Box('mp4a', new Uint8Array(6), mp4U16(1), new Uint8Array(8), mp4U16(audioChannels), mp4U16(16), mp4U16(0), mp4U16(0), mp4U32(audioSampleRate << 16), buildEsdsBox(audioDescription));
    const stsdA = mp4FullBox('stsd', 0, 0, mp4U32(1), mp4a);
    const sttsA = mp4FullBox('stts', 0, 0, mp4U32(1), mp4U32(audioChunks.length), mp4U32(aFrameDur));
    const stscA = mp4FullBox('stsc', 0, 0, mp4U32(1), mp4U32(1), mp4U32(1), mp4U32(1));
    const stszA = mp4FullBox('stsz', 0, 0, mp4U32(0), mp4U32(audioChunks.length), ...audioChunks.map((c) => mp4U32(c.bytes.length)));
    const stcoAFixed = mp4FullBox('stco', 0, 0, mp4U32(aOffsets.length), ...aOffsets.map((o) => mp4U32(o + shift)));
    const stblAFixed = mp4Box('stbl', stsdA, sttsA, stscA, stszA, stcoAFixed);
    fixedTracks.push(mp4Box('trak', tkhdA, mp4Box('mdia', mdhdA, hdlrA, mp4Box('minf', smhd, dinf, stblAFixed))));
  }

  const moov = mp4Box('moov', mvhd, ...fixedTracks);
  const mdat = mp4Box('mdat', ...mdatParts);
  return mp4Concat(ftyp, moov, mdat);
}

export async function exportPaintStrokeVideo(params: {
  config: StudioConfig;
  plan: PaintTimelinePlan;
  sourceCanvas: HTMLCanvasElement;
  canvasWorldW: number;
  canvasWorldH: number;
  format: VideoFormat;
  fps?: number;
  onProgress: (pct: number, msg: string) => void;
}): Promise<{ blob: Blob; filename: string }> {
  const { config, plan, sourceCanvas, canvasWorldW, canvasWorldH, format, fps = 30, onProgress } = params;
  const { width, height } = getExportResolution(config.aspect);

  onProgress(2, 'Preparando caballete 3D en 1080p...');
  const exportScene = new PaintStrokeScene3D(width, height);
  exportScene.setSize(width, height, config.aspect);
  exportScene.setRevealPhotoSource(sourceCanvas);

  const exportPainter = new IncrementalPaintRenderer(
    sourceCanvas.width,
    sourceCanvas.height,
    config.paintStyle,
  );

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = width;
  compositeCanvas.height = height;

  const totalFrames = Math.max(1, Math.ceil(plan.totalDurationSec * fps));
  const useWebCodecs = (format === 'mp4' || format === 'mov') && typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  if (useWebCodecs) {
    try {
      const videoChunks: { type: 'key' | 'delta'; bytes: Uint8Array }[] = [];
      let videoDescription: Uint8Array | null = null;

      const vEnc = new VideoEncoder({
        output: (chunk, meta) => {
          const bytes = new Uint8Array(chunk.byteLength);
          chunk.copyTo(bytes);
          videoChunks.push({ type: chunk.type, bytes });
          if (meta?.decoderConfig?.description && !videoDescription) {
            const desc = meta.decoderConfig.description;
            videoDescription = desc instanceof ArrayBuffer ? new Uint8Array(desc) : new Uint8Array(desc as ArrayBufferLike);
          }
        },
        error: (e) => console.error('VideoEncoder error', e),
      });

      vEnc.configure({
        codec: 'avc1.640028',
        width,
        height,
        bitrate: 9_000_000,
        framerate: fps,
        avc: { format: 'avc' },
      });

      for (let f = 0; f < totalFrames; f++) {
        const t = f / fps;
        const ev = evaluatePaintTimelineAt(plan, t, canvasWorldW, canvasWorldH);
        const paintCanvas = exportPainter.renderAtState(
          plan.strokes,
          ev.completedCount,
          ev.activeStroke,
          ev.strokeDrawProgress,
        );
        exportScene.renderFrame({
          config,
          paintCanvas,
          canvasWorldW,
          canvasWorldH,
          revealProgress: ev.revealProgress,
          phase: ev.phase,
          brushPose: ev.brushPose,
        });
        compositePaintSceneWithOverlay({
          targetCanvas: compositeCanvas,
          webglCanvas: exportScene.getDomCanvas(),
          config,
          currentStrokes: ev.completedCount + (ev.activeStroke ? 1 : 0),
          stageName: ev.currentStageName,
          detailPct: ev.detailPct,
          phase: ev.phase,
          revealProgress: ev.revealProgress,
          milestonePop: ev.milestonePop,
        });

        const frame = new VideoFrame(compositeCanvas, {
          timestamp: Math.round((f / fps) * 1_000_000),
          duration: Math.round((1 / fps) * 1_000_000),
        });
        vEnc.encode(frame, { keyFrame: f % fps === 0 });
        frame.close();

        if (f % 8 === 0) {
          onProgress(5 + Math.round((f / totalFrames) * 75), `Pintando frame ${f + 1}/${totalFrames}...`);
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      onProgress(84, 'Codificando audio ASMR...');
      await vEnc.flush();
      vEnc.close();

      const audioChunks: { bytes: Uint8Array }[] = [];
      let audioDescription: Uint8Array | null = null;
      const sampleRate = 48000;
      const channels = 2;

      if (config.soundEnabled && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
        const audioBuf = await renderBrushAudioTrackOffline(plan, config.soundPreset, config.soundVol, sampleRate);
        const aEnc = new AudioEncoder({
          output: (chunk, meta) => {
            const bytes = new Uint8Array(chunk.byteLength);
            chunk.copyTo(bytes);
            audioChunks.push({ bytes });
            if (meta?.decoderConfig?.description && !audioDescription) {
              const desc = meta.decoderConfig.description;
              audioDescription = desc instanceof ArrayBuffer ? new Uint8Array(desc) : new Uint8Array(desc as ArrayBufferLike);
            }
          },
          error: (e) => console.warn('AudioEncoder warning', e),
        });

        aEnc.configure({
          codec: 'mp4a.40.2',
          sampleRate,
          numberOfChannels: channels,
          bitrate: 128000,
        });

        const left = audioBuf.getChannelData(0);
        const right = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : left;
        const blockFrames = 1024;
        for (let off = 0; off < audioBuf.length; off += blockFrames) {
          const count = Math.min(blockFrames, audioBuf.length - off);
          const planar = new Float32Array(count * 2);
          planar.set(left.subarray(off, off + count), 0);
          planar.set(right.subarray(off, off + count), count);
          const ad = new AudioData({
            format: 'f32-planar',
            sampleRate,
            numberOfFrames: count,
            numberOfChannels: 2,
            timestamp: Math.round((off / sampleRate) * 1_000_000),
            data: planar,
          });
          aEnc.encode(ad);
          ad.close();
        }
        await aEnc.flush();
        aEnc.close();
      }

      onProgress(95, `Empaquetando ${format.toUpperCase()}...`);
      if (videoDescription) {
        const mp4Bytes = buildIsoBmffFile({
          width,
          height,
          fps,
          videoDescription,
          videoChunks,
          audioDescription,
          audioSampleRate: sampleRate,
          audioChannels: channels,
          audioChunks,
          format,
        });
        exportScene.dispose();
        onProgress(100, `¡Video ${format.toUpperCase()} listo!`);
        const copy = new Uint8Array(mp4Bytes.byteLength);
        copy.set(mp4Bytes);
        return {
          blob: new Blob([copy.buffer], { type: format === 'mov' ? 'video/quicktime' : 'video/mp4' }),
          filename: `paintstroke_${config.aspect.replace(':', 'x')}.${format}`,
        };
      }
    } catch (err) {
      console.warn('WebCodecs fallback to WebM:', err);
    }
  }

  onProgress(10, 'Grabando en WebM...');
  const stream = compositeCanvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm',
    videoBitsPerSecond: 8_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start();
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    const ev = evaluatePaintTimelineAt(plan, t, canvasWorldW, canvasWorldH);
    const paintCanvas = exportPainter.renderAtState(
      plan.strokes,
      ev.completedCount,
      ev.activeStroke,
      ev.strokeDrawProgress,
    );
    exportScene.renderFrame({
      config,
      paintCanvas,
      canvasWorldW,
      canvasWorldH,
      revealProgress: ev.revealProgress,
      phase: ev.phase,
      brushPose: ev.brushPose,
    });
    compositePaintSceneWithOverlay({
      targetCanvas: compositeCanvas,
      webglCanvas: exportScene.getDomCanvas(),
      config,
      currentStrokes: ev.completedCount + (ev.activeStroke ? 1 : 0),
      stageName: ev.currentStageName,
      detailPct: ev.detailPct,
      phase: ev.phase,
      revealProgress: ev.revealProgress,
      milestonePop: ev.milestonePop,
    });
    onProgress(10 + Math.round((f / totalFrames) * 85), `Grabando frame ${f + 1}/${totalFrames}...`);
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }
  recorder.stop();
  const blob = await donePromise;
  exportScene.dispose();
  onProgress(100, '¡Video WebM listo!');
  return {
    blob,
    filename: `paintstroke_${config.aspect.replace(':', 'x')}.webm`,
  };
}
