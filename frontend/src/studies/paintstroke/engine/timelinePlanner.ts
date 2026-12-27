import type {
  BrushDipEvent,
  BrushPose3D,
  BrushStroke,
  DipSubPhase,
  PaintTimelinePlan,
  PaletteAnchorsLocal,
  PaletteMixState,
  TimelinePhase,
} from '../types/paint';

function smooth01(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [
    Math.round(lerp(a[0], b[0], k)),
    Math.round(lerp(a[1], b[1], k)),
    Math.round(lerp(a[2], b[2], k)),
  ];
}

function evalQuad(p0: number, pc: number, p1: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * pc + t * t * p1;
}

function strokeNormToLocal(
  nx: number,
  ny: number,
  zOffset: number,
  w: number,
  h: number,
): { x: number; y: number; z: number } {
  return {
    x: (nx - 0.5) * w,
    y: (0.5 - ny) * h,
    z: 0.045 + zOffset,
  };
}

function defaultPaletteAnchors(w: number, h: number): PaletteAnchorsLocal {
  const baseX = w * 0.28;
  const baseY = -h * 0.58;
  const dabs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 7) * Math.PI * 1.15 - Math.PI * 0.1;
    return {
      x: baseX + Math.cos(a) * 0.48,
      y: baseY + Math.sin(a) * 0.22,
      z: 0.35,
    };
  });
  return {
    dabs,
    puddle: { x: baseX, y: baseY - 0.04, z: 0.34 },
    normal: { x: 0, y: 0.32, z: 0.947 },
  };
}

function findActiveStrokeIdx(strokes: BrushStroke[], timeSec: number): number {
  let lo = 0;
  let hi = strokes.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = strokes[mid];
    if (timeSec < s.startTime) {
      hi = mid - 1;
    } else if (timeSec >= s.endTime) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  return -1;
}

function findActiveDip(dips: BrushDipEvent[] | undefined, timeSec: number): BrushDipEvent | null {
  if (!dips || dips.length === 0) return null;
  let lo = 0;
  let hi = dips.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const d = dips[mid];
    if (timeSec < d.startTime) {
      hi = mid - 1;
    } else if (timeSec >= d.endTime) {
      lo = mid + 1;
    } else {
      return d;
    }
  }
  return null;
}

interface RawStrokeKinematics {
  x: number;
  y: number;
  z: number;
  drawProgress: number;
  touching: boolean;
  splay: number;
  tangentAngle: number;
  stagePct: number;
  strokeIdx: number;
}

function sampleRawStrokeKinematics(
  plan: PaintTimelinePlan,
  strokeIdx: number,
  timeSec: number,
  canvasWorldW: number,
  canvasWorldH: number,
  restPos: { x: number; y: number; z: number },
): RawStrokeKinematics {
  const s = plan.strokes[strokeIdx];
  const dur = Math.max(0.0005, s.endTime - s.startTime);
  const p = clamp((timeSec - s.startTime) / dur, 0, 1);

  const prev = strokeIdx > 0 ? plan.strokes[strokeIdx - 1] : null;
  const next = strokeIdx + 1 < plan.strokes.length ? plan.strokes[strokeIdx + 1] : null;
  const hadDipBefore = Boolean(findActiveDip(plan.dipEvents, s.startTime - 0.002));
  const hadPauseBefore = !hadDipBefore && (!prev || s.startTime - prev.endTime > 0.02);
  const hasDipAfter = Boolean(next && findActiveDip(plan.dipEvents, next.startTime - 0.002));
  const hasPauseAfter = !hasDipAfter && (!next || next.startTime - s.endTime > 0.02);

  const travelBefore = prev && !hadDipBefore ? Math.hypot(s.x0 - prev.x1, s.y0 - prev.y1) : 0.08;
  const travelAfter = next && !hasDipAfter ? Math.hypot(next.x0 - s.x1, next.y0 - s.y1) : 0.12;

  // Distance-proportional approach & lift fractions (compact on dense micro-strokes)
  const denseScale = clamp(dur / 0.055, 0.35, 1.0);
  const approachFrac = hadDipBefore
    ? 0.08
    : hadPauseBefore
      ? 0.22
      : clamp(0.08 + travelBefore * 0.26 * denseScale, 0.08, 0.26);
  const liftFrac = hasDipAfter
    ? 0.10
    : hasPauseAfter
      ? 0.14
      : clamp(0.06 + travelAfter * 0.14 * denseScale, 0.06, 0.14);
  const drawEnd = 1 - liftFrac;

  const startPt = strokeNormToLocal(s.x0, s.y0, 0.0, canvasWorldW, canvasWorldH);
  const endPt = strokeNormToLocal(s.x1, s.y1, 0.0, canvasWorldW, canvasWorldH);
  const fromPt = hadDipBefore
    ? { x: startPt.x, y: startPt.y, z: startPt.z + 0.04 }
    : hadPauseBefore
      ? { x: restPos.x, y: restPos.y, z: restPos.z }
      : strokeNormToLocal(
          prev!.x1,
          prev!.y1,
          clamp(0.024 + travelBefore * 0.14, 0.024, 0.12),
          canvasWorldW,
          canvasWorldH,
        );
  const liftZ = hasDipAfter ? 0.22 : hasPauseAfter ? 0.34 : clamp(0.028 + travelAfter * 0.18, 0.028, 0.18);

  let bx: number;
  let by: number;
  let bz: number;
  let drawProgress = 0;
  let touching = false;
  let splay = 0;

  if (p < approachFrac) {
    const t = smooth01(p / Math.max(0.01, approachFrac));
    bx = lerp(fromPt.x, startPt.x, t);
    by = lerp(fromPt.y, startPt.y, t);
    const arcH = hadDipBefore ? 0.0 : hadPauseBefore ? 0.18 : clamp(0.018 + travelBefore * 0.18, 0.018, 0.16);
    bz = lerp(fromPt.z, startPt.z, t) + Math.sin(t * Math.PI) * arcH;
  } else if (p < drawEnd) {
    const rawT = (p - approachFrac) / Math.max(0.01, drawEnd - approachFrac);
    // Ease-in/out draw velocity like a real hand
    const easedT = lerp(rawT, smooth01(rawT), 0.55);
    const nx = evalQuad(s.x0, s.cx, s.x1, easedT);
    const ny = evalQuad(s.y0, s.cy, s.y1, easedT);
    const curPt = strokeNormToLocal(nx, ny, 0.0, canvasWorldW, canvasWorldH);
    bx = curPt.x;
    by = curPt.y;
    // Slight dip into canvas surface under mid-stroke pressure
    const pressure = Math.sin(Math.pow(rawT, 0.82) * Math.PI);
    bz = curPt.z - pressure * 0.012;
    drawProgress = easedT;
    touching = true;
    splay = pressure * clamp(0.28 + s.widthNorm * 4.5, 0.28, 0.72);
  } else {
    const t = smooth01((p - drawEnd) / Math.max(0.01, 1 - drawEnd));
    bx = endPt.x;
    by = endPt.y;
    bz = endPt.z + t * liftZ;
    drawProgress = 1;
  }

  // Approximate local tangent angle on canvas
  const tx = s.x1 - s.x0;
  const ty = s.y0 - s.y1;
  const tangentAngle = Math.hypot(tx, ty) > 1e-4 ? Math.atan2(ty, tx) : 0;

  // Progress percent
  const paintEnd = plan.strokes[plan.strokes.length - 1].endTime;
  const hasMidStagePauses = plan.pauses.some((pw) => pw.endTime < paintEnd - 1e-4);
  let stagePct: number;
  if (!hasMidStagePauses) {
    const span = Math.max(0.01, paintEnd - plan.introHoldSec);
    stagePct = Math.min(99, Math.max(0, Math.floor(((timeSec - plan.introHoldSec) / span) * 100)));
  } else {
    let sLo = 0;
    let sHi = strokeIdx;
    while (sLo < sHi) {
      const mid = (sLo + sHi) >> 1;
      if (plan.strokes[mid].stageIndex < s.stageIndex) sLo = mid + 1;
      else sHi = mid;
    }
    const stageStart = sLo;
    let eLo = strokeIdx;
    let eHi = plan.strokes.length;
    while (eLo < eHi) {
      const mid = (eLo + eHi) >> 1;
      if (plan.strokes[mid].stageIndex <= s.stageIndex) eLo = mid + 1;
      else eHi = mid;
    }
    const stageEnd = eLo;
    const basePct =
      s.stageIndex === 1 ? 0 : s.stageIndex === 2 ? 10 : s.stageIndex === 3 ? 30 : s.stageIndex === 4 ? 55 : 80;
    const endPct =
      s.stageIndex === 1 ? 10 : s.stageIndex === 2 ? 30 : s.stageIndex === 3 ? 55 : s.stageIndex === 4 ? 80 : 100;
    stagePct = Math.min(
      99,
      Math.round(basePct + (endPct - basePct) * ((strokeIdx - stageStart + p) / Math.max(1, stageEnd - stageStart))),
    );
  }

  return {
    x: bx,
    y: by,
    z: bz,
    drawProgress,
    touching,
    splay,
    tangentAngle,
    stagePct,
    strokeIdx,
  };
}

function computeSmoothedCameraBias(
  plan: PaintTimelinePlan,
  timeSec: number,
  phase: TimelinePhase,
): { x: number; y: number } {
  if (phase !== 'painting' || plan.strokes.length === 0) {
    return { x: 0, y: 0 };
  }
  const offsets = [-0.45, -0.22, 0, 0.22, 0.45];
  const weights = [0.12, 0.22, 0.32, 0.22, 0.12];
  let sx = 0;
  let sy = 0;
  let sw = 0;
  for (let i = 0; i < offsets.length; i++) {
    const t = timeSec + offsets[i];
    const idx = findActiveStrokeIdx(plan.strokes, t);
    if (idx >= 0) {
      const s = plan.strokes[idx];
      const mx = (s.x0 + 2 * s.cx + s.x1) * 0.25 - 0.5;
      const my = 0.5 - (s.y0 + 2 * s.cy + s.y1) * 0.25;
      sx += mx * weights[i];
      sy += my * weights[i];
      sw += weights[i];
    }
  }
  if (sw <= 1e-4) return { x: 0, y: 0 };
  // Fade smoothly near start/end of painting so reveal pullback is silky
  const paintStart = plan.introHoldSec;
  const paintEnd = plan.strokes[plan.strokes.length - 1].endTime;
  const fadeIn = smooth01((timeSec - paintStart) / 1.2);
  const fadeOut = smooth01((paintEnd - timeSec) / 1.6);
  const fade = fadeIn * fadeOut;
  return {
    x: clamp((sx / sw) * 0.28, -0.14, 0.14) * fade,
    y: clamp((sy / sw) * 0.22, -0.10, 0.10) * fade,
  };
}

function findLastCompletedDip(
  dips: BrushDipEvent[] | undefined,
  beforeTime: number,
): BrushDipEvent | null {
  if (!dips || dips.length === 0) return null;
  let lo = 0;
  let hi = dips.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dips[mid].endTime <= beforeTime + 0.004) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans >= 0 ? dips[ans] : null;
}

export function evaluatePaintTimelineAt(
  plan: PaintTimelinePlan,
  timeSec: number,
  canvasWorldW: number,
  canvasWorldH: number,
  paletteAnchors?: PaletteAnchorsLocal | null,
): {
  phase: TimelinePhase;
  completedCount: number;
  activeStroke: BrushStroke | null;
  strokeDrawProgress: number; // 0..1 of the paint line itself
  currentStageName: string;
  detailPct: number;
  revealProgress: number;
  milestonePop: number;
  brushPose: BrushPose3D;
  cameraBias: { x: number; y: number };
  activeDip: BrushDipEvent | null;
  dipSubPhase: DipSubPhase | null;
  dipProgress: number;
} {
  const anchors = paletteAnchors ?? defaultPaletteAnchors(canvasWorldW, canvasWorldH);
  const restPos = {
    x: canvasWorldW * 0.58 + 0.32,
    y: -canvasWorldH * 0.30,
    z: 0.96,
    tiltX: 0.44,
    tiltZ: -0.32,
  };
  const offPos = {
    x: canvasWorldW * 0.95 + 1.0,
    y: -canvasWorldH * 0.55,
    z: 2.25,
    tiltX: 0.5,
    tiltZ: -0.45,
  };

  if (plan.strokes.length === 0 || timeSec < plan.introHoldSec) {
    const enterT = smooth01(timeSec / Math.max(0.25, plan.introHoldSec * 0.72));
    const startsWithDip = Boolean(
      plan.dipEvents && plan.dipEvents.length > 0 && plan.dipEvents[0].beforeStrokeIdx === 0,
    );
    const firstColor: [number, number, number] = startsWithDip
      ? [228, 214, 192]
      : (plan.strokes[0]?.rgb ?? [228, 214, 192]);
    return {
      phase: 'intro',
      completedCount: 0,
      activeStroke: null,
      strokeDrawProgress: 0,
      currentStageName: 'Lienzo en blanco',
      detailPct: 0,
      revealProgress: 0,
      milestonePop: 0,
      brushPose: {
        x: lerp(offPos.x, restPos.x, enterT),
        y: lerp(offPos.y, restPos.y, enterT),
        z: lerp(offPos.z, restPos.z, enterT),
        tiltX: lerp(offPos.tiltX, restPos.tiltX, enterT),
        tiltZ: lerp(offPos.tiltZ, restPos.tiltZ, enterT),
        spinY: 0,
        bristleColor: firstColor,
        visible: true,
        touchingCanvas: false,
        bristleSplay: 0,
        isDipping: false,
        paletteMix: null,
      },
      cameraBias: { x: 0, y: 0 },
      activeDip: null,
      dipSubPhase: null,
      dipProgress: 0,
    };
  }

  // 1) Active palette dip / color-mixing event
  const dip = findActiveDip(plan.dipEvents, timeSec);
  if (dip) {
    const u = clamp((timeSec - dip.startTime) / Math.max(0.05, dip.endTime - dip.startTime), 0, 1);
    const dabIdx = clamp(dip.swatchIdx, 0, Math.max(0, anchors.dabs.length - 1));
    const dab = anchors.dabs[dabIdx] ?? anchors.puddle;
    const puddle = anchors.puddle;
    const n = anchors.normal;
    const hoverDist = 0.28;
    const dabHover = { x: dab.x + n.x * hoverDist, y: dab.y + n.y * hoverDist, z: dab.z + n.z * hoverDist };
    const pudHover = {
      x: puddle.x + n.x * hoverDist,
      y: puddle.y + n.y * hoverDist,
      z: puddle.z + n.z * hoverDist,
    };
    const fromPt = dip.hadPauseBefore
      ? { x: restPos.x, y: restPos.y, z: restPos.z }
      : strokeNormToLocal(dip.fromNormX, dip.fromNormY, 0.22, canvasWorldW, canvasWorldH);
    const toPt = strokeNormToLocal(dip.toNormX, dip.toNormY, 0.04, canvasWorldW, canvasWorldH);

    let bx = dabHover.x;
    let by = dabHover.y;
    let bz = dabHover.z;
    let splay = 0;
    let subPhase: DipSubPhase = 'to_dab';
    let colorMixT = 0;
    let paletteMix: PaletteMixState | null = null;

    if (dip.mixInPuddle) {
      if (u < 0.14) {
        subPhase = 'lift';
        const t = smooth01(u / 0.14);
        bx = lerp(fromPt.x, lerp(fromPt.x, dabHover.x, 0.35), t);
        by = lerp(fromPt.y, lerp(fromPt.y, dabHover.y, 0.35), t);
        bz = lerp(fromPt.z, Math.max(fromPt.z, dabHover.z) + 0.18, t);
      } else if (u < 0.34) {
        subPhase = 'to_dab';
        const t = smooth01((u - 0.14) / 0.20);
        const startX = lerp(fromPt.x, dabHover.x, 0.35);
        const startY = lerp(fromPt.y, dabHover.y, 0.35);
        const startZ = Math.max(fromPt.z, dabHover.z) + 0.18;
        bx = lerp(startX, dab.x + n.x * 0.05, t);
        by = lerp(startY, dab.y + n.y * 0.05, t);
        bz = lerp(startZ, dab.z + n.z * 0.05, t) + Math.sin(t * Math.PI) * 0.20;
      } else if (u < 0.52) {
        subPhase = 'dab';
        const t = (u - 0.34) / 0.18;
        const press = Math.sin(t * Math.PI);
        // Tiny organic figure-8 dab inside mound
        const figX = Math.sin(t * Math.PI * 2) * 0.032;
        const figY = Math.sin(t * Math.PI * 4) * 0.018;
        bx = dab.x + figX + n.x * (0.018 - press * 0.02);
        by = dab.y + figY + n.y * (0.018 - press * 0.02);
        bz = dab.z + n.z * (0.018 - press * 0.02);
        splay = press * 0.82;
        colorMixT = smooth01(t) * 0.55;
      } else if (u < 0.64) {
        subPhase = 'to_puddle';
        const t = smooth01((u - 0.52) / 0.12);
        bx = lerp(dab.x, puddle.x, t) + n.x * (0.03 + Math.sin(t * Math.PI) * 0.14);
        by = lerp(dab.y, puddle.y, t) + n.y * (0.03 + Math.sin(t * Math.PI) * 0.14);
        bz = lerp(dab.z, puddle.z, t) + n.z * (0.03 + Math.sin(t * Math.PI) * 0.14);
        colorMixT = 0.55;
      } else if (u < 0.82) {
        subPhase = 'mix';
        const t = (u - 0.64) / 0.18;
        const swirlR = 0.045 + 0.05 * Math.sin(t * Math.PI);
        const swirlAng = t * Math.PI * 4.5;
        const press = Math.sin(t * Math.PI);
        bx = puddle.x + Math.cos(swirlAng) * swirlR + n.x * (0.012 - press * 0.014);
        by = puddle.y + Math.sin(swirlAng) * swirlR * 0.72 + n.y * (0.012 - press * 0.014);
        bz = puddle.z + n.z * (0.012 - press * 0.014);
        splay = 0.62 + press * 0.28;
        colorMixT = 0.55 + smooth01(t) * 0.45;
        paletteMix = {
          fromRgb: dip.fromRgb,
          toRgb: dip.toRgb,
          t: smooth01(t),
          dabIdx,
          dipId: dip.id,
        };
      } else {
        subPhase = 'to_canvas';
        const t = smooth01((u - 0.82) / 0.18);
        bx = lerp(pudHover.x - n.x * (hoverDist * 0.5), toPt.x, t);
        by = lerp(pudHover.y - n.y * (hoverDist * 0.5), toPt.y, t);
        bz = lerp(pudHover.z, toPt.z, t) + Math.sin(t * Math.PI) * 0.34;
        colorMixT = 1;
      }
    } else {
      if (u < 0.30) {
        subPhase = 'to_dab';
        const t = smooth01(u / 0.30);
        bx = lerp(fromPt.x, dab.x + n.x * 0.04, t);
        by = lerp(fromPt.y, dab.y + n.y * 0.04, t);
        bz = lerp(fromPt.z, dab.z + n.z * 0.04, t) + Math.sin(t * Math.PI) * 0.28;
      } else if (u < 0.68) {
        subPhase = 'dab';
        const t = (u - 0.30) / 0.38;
        const press = Math.sin(t * Math.PI);
        const figX = Math.sin(t * Math.PI * 2) * 0.036;
        const figY = Math.sin(t * Math.PI * 4) * 0.022;
        bx = dab.x + figX + n.x * (0.018 - press * 0.02);
        by = dab.y + figY + n.y * (0.018 - press * 0.02);
        bz = dab.z + n.z * (0.018 - press * 0.02);
        splay = press * 0.88;
        colorMixT = smooth01(t);
      } else {
        subPhase = 'to_canvas';
        const t = smooth01((u - 0.68) / 0.32);
        bx = lerp(dabHover.x - n.x * (hoverDist * 0.6), toPt.x, t);
        by = lerp(dabHover.y - n.y * (hoverDist * 0.6), toPt.y, t);
        bz = lerp(dabHover.z, toPt.z, t) + Math.sin(t * Math.PI) * 0.32;
        colorMixT = 1;
      }
    }

    const paintEnd = plan.strokes[plan.strokes.length - 1].endTime;
    const approxPct = Math.min(
      99,
      Math.max(0, Math.floor(((timeSec - plan.introHoldSec) / Math.max(0.01, paintEnd - plan.introHoldSec)) * 100)),
    );
    const angleTilt = subPhase === 'dab' || subPhase === 'mix' ? 0.56 : 0.44;
    const stageName = subPhase === 'mix' ? 'Mezclando colores' : 'Cargando pigmento';

    return {
      phase: 'painting',
      completedCount: dip.beforeStrokeIdx,
      activeStroke: null,
      strokeDrawProgress: 0,
      currentStageName: stageName,
      detailPct: approxPct,
      revealProgress: 0,
      milestonePop: 0,
      brushPose: {
        x: bx,
        y: by,
        z: bz,
        tiltX: angleTilt + Math.sin(u * Math.PI * 2) * 0.04,
        tiltZ: -0.34 + Math.cos(u * Math.PI * 2) * 0.05,
        spinY: Math.sin(u * Math.PI * 4) * 0.35,
        bristleColor: lerpRgb(dip.fromRgb, dip.toRgb, colorMixT),
        visible: true,
        touchingCanvas: false,
        bristleSplay: splay,
        isDipping: true,
        paletteMix,
      },
      cameraBias: computeSmoothedCameraBias(plan, timeSec, 'painting'),
      activeDip: dip,
      dipSubPhase: subPhase,
      dipProgress: u,
    };
  }

  // 2) Active stroke lookup via binary search
  const activeIdx = findActiveStrokeIdx(plan.strokes, timeSec);
  if (activeIdx >= 0) {
    const s = plan.strokes[activeIdx];
    const strokeDur = Math.max(0.0005, s.endTime - s.startTime);
    const raw = sampleRawStrokeKinematics(plan, activeIdx, timeSec, canvasWorldW, canvasWorldH, restPos);

    // Low-pass smooth the 3D brush target across dense micro-strokes within a ~33-52ms window
    // so Stage 5B never teleports or strobes, while staying 100% deterministic for scrubbing & export.
    let bx = raw.x;
    let by = raw.y;
    let bz = raw.z;
    let splay = raw.splay;

    if (strokeDur < 0.075) {
      const blendAmount = clamp(1 - strokeDur / 0.075, 0.2, 0.88);
      const kernelOff = [-0.028, -0.014, 0, 0.014, 0.028];
      const kernelW = [0.12, 0.22, 0.32, 0.22, 0.12];
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let sp = 0;
      let wSum = 0;
      for (let i = 0; i < kernelOff.length; i++) {
        const kt = timeSec + kernelOff[i];
        const kIdx = findActiveStrokeIdx(plan.strokes, kt);
        if (kIdx < 0) continue;
        const kr = sampleRawStrokeKinematics(plan, kIdx, kt, canvasWorldW, canvasWorldH, restPos);
        sx += kr.x * kernelW[i];
        sy += kr.y * kernelW[i];
        sz += kr.z * kernelW[i];
        sp += kr.splay * kernelW[i];
        wSum += kernelW[i];
      }
      if (wSum > 0.01) {
        bx = lerp(bx, sx / wSum, blendAmount);
        by = lerp(by, sy / wSum, blendAmount);
        bz = lerp(bz, sz / wSum, blendAmount);
        splay = lerp(splay, sp / wSum, blendAmount * 0.7);
      }
    }

    // Continuous velocity-coupled tilt via deterministic symmetric finite difference (zero discrete snaps!)
    const dt = 0.018;
    const prevIdx = findActiveStrokeIdx(plan.strokes, timeSec - dt);
    const nextIdx = findActiveStrokeIdx(plan.strokes, timeSec + dt);
    const pA =
      prevIdx >= 0
        ? sampleRawStrokeKinematics(plan, prevIdx, timeSec - dt, canvasWorldW, canvasWorldH, restPos)
        : raw;
    const pB =
      nextIdx >= 0
        ? sampleRawStrokeKinematics(plan, nextIdx, timeSec + dt, canvasWorldW, canvasWorldH, restPos)
        : raw;
    const vx = clamp((pB.x - pA.x) / (dt * 2), -6, 6);
    const vy = clamp((pB.y - pA.y) / (dt * 2), -6, 6);

    const tiltX = clamp((raw.touching ? 0.30 : 0.41) - vy * 0.032, 0.16, 0.62);
    const tiltZ = clamp(-0.28 + vx * 0.038, -0.56, 0.12);
    const spinY = Math.sin(timeSec * 1.15) * 0.12 + clamp(vx * 0.025, -0.18, 0.18);

    // Bristle color only changes hue inside a real palette dip; within the same swatch it blends gently.
    const prevStroke = activeIdx > 0 ? plan.strokes[activeIdx - 1] : null;
    const sameSwatchAsPrev =
      prevStroke !== null &&
      prevStroke.swatchIdx !== undefined &&
      s.swatchIdx !== undefined &&
      prevStroke.swatchIdx === s.swatchIdx;
    const lastDip = findLastCompletedDip(plan.dipEvents, s.startTime);
    const bristleColor =
      sameSwatchAsPrev && raw.drawProgress < 0.35
        ? lerpRgb(prevStroke.rgb, s.rgb, smooth01(raw.drawProgress / 0.35))
        : lastDip && lastDip.swatchIdx === s.swatchIdx && raw.drawProgress < 0.25
          ? lerpRgb(lastDip.toRgb, s.rgb, smooth01(raw.drawProgress / 0.25))
          : s.rgb;

    return {
      phase: 'painting',
      completedCount: activeIdx,
      activeStroke: s,
      strokeDrawProgress: raw.drawProgress,
      currentStageName: s.stageName,
      detailPct: raw.stagePct,
      revealProgress: 0,
      milestonePop: 0,
      brushPose: {
        x: bx,
        y: by,
        z: bz,
        tiltX,
        tiltZ,
        spinY,
        bristleColor,
        visible: true,
        touchingCanvas: raw.touching,
        bristleSplay: splay,
        isDipping: false,
        paletteMix: null,
      },
      cameraBias: computeSmoothedCameraBias(plan, timeSec, 'painting'),
      activeDip: null,
      dipSubPhase: null,
      dipProgress: 0,
    };
  }

  // 3) Stage pause windows
  for (let i = 0; i < plan.pauses.length; i++) {
    const pw = plan.pauses[i];
    if (timeSec >= pw.startTime && timeSec < pw.endTime) {
      const elapsed = timeSec - pw.startTime;
      const pwDur = Math.max(0.05, pw.endTime - pw.startTime);
      const lastS = plan.strokes[Math.max(0, pw.strokesCompleted - 1)];
      const nextS = plan.strokes[pw.strokesCompleted];
      const liftPt = lastS
        ? strokeNormToLocal(lastS.x1, lastS.y1, 0.42, canvasWorldW, canvasWorldH)
        : restPos;

      const retractDur = Math.min(0.38, pwDur * 0.44);
      const t = smooth01(elapsed / retractDur);
      const popDur = 0.4;
      const milestonePop = elapsed < popDur ? Math.sin((elapsed / popDur) * Math.PI) : 0;

      return {
        phase: 'pause',
        completedCount: pw.strokesCompleted,
        activeStroke: null,
        strokeDrawProgress: 0,
        currentStageName: pw.stageName,
        detailPct: pw.detailPct,
        revealProgress: 0,
        milestonePop,
        brushPose: {
          x: lerp(liftPt.x, restPos.x, t),
          y: lerp(liftPt.y, restPos.y, t),
          z: lerp(liftPt.z, restPos.z, t),
          tiltX: lerp(0.36, restPos.tiltX, t),
          tiltZ: lerp(-0.28, restPos.tiltZ, t),
          spinY: 0,
          bristleColor: lastS?.rgb ?? nextS?.rgb ?? [90, 100, 110],
          visible: true,
          touchingCanvas: false,
          bristleSplay: 0,
          isDipping: false,
          paletteMix: null,
        },
        cameraBias: { x: 0, y: 0 },
        activeDip: null,
        dipSubPhase: null,
        dipProgress: 0,
      };
    }
  }

  // 4) Final completed artwork hold
  const lastStroke = plan.strokes[plan.strokes.length - 1];
  const lastPause = plan.pauses[plan.pauses.length - 1];
  const hadPauseAtEnd = Boolean(lastPause && lastPause.endTime > lastStroke.endTime);
  const revealStart = hadPauseAtEnd ? lastPause!.endTime : lastStroke.endTime;
  const elapsed = Math.max(0, timeSec - revealStart);
  const exitT = smooth01(elapsed / 0.78);
  const revealProgress = smooth01(elapsed / Math.max(1.0, plan.finalHoldSec * 0.55));
  const startExitPt = hadPauseAtEnd
    ? restPos
    : {
        ...strokeNormToLocal(lastStroke.x1, lastStroke.y1, 0.42, canvasWorldW, canvasWorldH),
        tiltX: 0.36,
        tiltZ: -0.28,
      };
  const milestonePop = elapsed < 0.4 ? Math.sin((elapsed / 0.4) * Math.PI) * 0.85 : 0;

  return {
    phase: 'reveal',
    completedCount: plan.strokes.length,
    activeStroke: null,
    strokeDrawProgress: 0,
    currentStageName: 'Obra terminada',
    detailPct: 100,
    revealProgress,
    milestonePop,
    brushPose: {
      x: lerp(startExitPt.x, offPos.x, exitT),
      y: lerp(startExitPt.y, offPos.y, exitT),
      z: lerp(startExitPt.z, offPos.z, exitT),
      tiltX: lerp(startExitPt.tiltX, offPos.tiltX, exitT),
      tiltZ: lerp(startExitPt.tiltZ, offPos.tiltZ, exitT),
      spinY: 0,
      bristleColor: lastStroke.rgb,
      visible: exitT < 1,
      touchingCanvas: false,
      bristleSplay: 0,
      isDipping: false,
      paletteMix: null,
    },
    cameraBias: { x: 0, y: 0 },
    activeDip: null,
    dipSubPhase: null,
    dipProgress: 0,
  };
}
