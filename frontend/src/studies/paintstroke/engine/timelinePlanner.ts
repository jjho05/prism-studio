import type {
  BrushPose3D,
  BrushStroke,
  PaintTimelinePlan,
  TimelinePhase,
} from '../types/paint';

function smooth01(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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

export function evaluatePaintTimelineAt(
  plan: PaintTimelinePlan,
  timeSec: number,
  canvasWorldW: number,
  canvasWorldH: number,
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
} {
  const restPos = {
    x: canvasWorldW * 0.62 + 0.35,
    y: -canvasWorldH * 0.28,
    z: 1.15,
    tiltX: 0.45,
    tiltZ: -0.35,
  };
  const offPos = {
    x: canvasWorldW * 0.95 + 1.0,
    y: -canvasWorldH * 0.55,
    z: 2.35,
    tiltX: 0.5,
    tiltZ: -0.45,
  };

  if (plan.strokes.length === 0 || timeSec < plan.introHoldSec) {
    const enterT = smooth01(timeSec / Math.max(0.25, plan.introHoldSec * 0.7));
    const firstColor = plan.strokes[0]?.rgb ?? [90, 100, 110];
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
      },
    };
  }

  // Active stroke lookup via binary search
  let lo = 0;
  let hi = plan.strokes.length - 1;
  let activeIdx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = plan.strokes[mid];
    if (timeSec < s.startTime) {
      hi = mid - 1;
    } else if (timeSec >= s.endTime) {
      lo = mid + 1;
    } else {
      activeIdx = mid;
      break;
    }
  }

  if (activeIdx >= 0) {
    const s = plan.strokes[activeIdx];
    const p = (timeSec - s.startTime) / Math.max(0.001, s.endTime - s.startTime);

    // Continuous motion:
    // If there was a pause before this stroke (or this is stroke 1), swoop in from restPos;
    // otherwise glide seamlessly from the previous stroke end with no mid-painting jump.
    const prev = activeIdx > 0 ? plan.strokes[activeIdx - 1] : null;
    const next = activeIdx + 1 < plan.strokes.length ? plan.strokes[activeIdx + 1] : null;
    const hadPauseBefore = !prev || s.startTime - prev.endTime > 0.02;
    const hasPauseAfter = !next || next.startTime - s.endTime > 0.02;
    const fromPt = hadPauseBefore
      ? { x: restPos.x, y: restPos.y, z: restPos.z }
      : strokeNormToLocal(prev.x1, prev.y1, 0.08, canvasWorldW, canvasWorldH);
    const startPt = strokeNormToLocal(s.x0, s.y0, 0.0, canvasWorldW, canvasWorldH);
    const endPt = strokeNormToLocal(s.x1, s.y1, 0.0, canvasWorldW, canvasWorldH);
    const liftZ = hasPauseAfter ? 0.42 : 0.08;

    let bx: number;
    let by: number;
    let bz: number;
    let strokeDrawProgress = 0;
    let touchingCanvas = false;

    if (p < 0.16) {
      const t = smooth01(p / 0.16);
      bx = lerp(fromPt.x, startPt.x, t);
      by = lerp(fromPt.y, startPt.y, t);
      // Smooth arc off canvas
      bz = lerp(fromPt.z, startPt.z, t) + Math.sin(t * Math.PI) * (hadPauseBefore ? 0.18 : 0.045);
    } else if (p < 0.88) {
      const t = (p - 0.16) / 0.72;
      const nx = evalQuad(s.x0, s.cx, s.x1, t);
      const ny = evalQuad(s.y0, s.cy, s.y1, t);
      const curPt = strokeNormToLocal(nx, ny, 0.0, canvasWorldW, canvasWorldH);
      bx = curPt.x;
      by = curPt.y;
      bz = curPt.z;
      strokeDrawProgress = t;
      touchingCanvas = true;
    } else {
      const t = smooth01((p - 0.88) / 0.12);
      bx = endPt.x;
      by = endPt.y;
      bz = endPt.z + t * liftZ;
      strokeDrawProgress = 1;
    }

    const paintEnd = plan.strokes[plan.strokes.length - 1].endTime;
    const hasMidStagePauses = plan.pauses.some((pw) => pw.endTime < paintEnd - 1e-4);

    let approxPct: number;
    if (!hasMidStagePauses) {
      const span = Math.max(0.01, paintEnd - plan.introHoldSec);
      approxPct = Math.min(99, Math.max(0, Math.floor(((timeSec - plan.introHoldSec) / span) * 100)));
    } else {
      // Find contiguous stage span [stageStart, stageEnd) in O(log N) for smooth % progression across paused stages
      let sLo = 0;
      let sHi = activeIdx;
      while (sLo < sHi) {
        const mid = (sLo + sHi) >> 1;
        if (plan.strokes[mid].stageIndex < s.stageIndex) sLo = mid + 1;
        else sHi = mid;
      }
      const stageStart = sLo;

      let eLo = activeIdx;
      let eHi = plan.strokes.length;
      while (eLo < eHi) {
        const mid = (eLo + eHi) >> 1;
        if (plan.strokes[mid].stageIndex <= s.stageIndex) eLo = mid + 1;
        else eHi = mid;
      }
      const stageEnd = eLo;

      const stageBasePct =
        s.stageIndex === 1 ? 0 : s.stageIndex === 2 ? 10 : s.stageIndex === 3 ? 30 : s.stageIndex === 4 ? 55 : 80;
      const stageEndPct =
        s.stageIndex === 1 ? 10 : s.stageIndex === 2 ? 30 : s.stageIndex === 3 ? 55 : s.stageIndex === 4 ? 80 : 100;
      const localProgress = (activeIdx - stageStart + p) / Math.max(1, stageEnd - stageStart);
      approxPct = Math.min(99, Math.round(stageBasePct + (stageEndPct - stageBasePct) * localProgress));
    }

    return {
      phase: 'painting',
      completedCount: activeIdx,
      activeStroke: s,
      strokeDrawProgress,
      currentStageName: s.stageName,
      detailPct: approxPct,
      revealProgress: 0,
      milestonePop: 0,
      brushPose: {
        x: bx,
        y: by,
        z: bz,
        tiltX: touchingCanvas ? 0.32 : 0.42,
        tiltZ: -0.28 + (s.x1 - s.x0) * 0.4,
        spinY: (s.index * 0.23) % (Math.PI * 2),
        bristleColor: s.rgb,
        visible: true,
        touchingCanvas,
      },
    };
  }

  // Stage pause windows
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

      const retractDur = Math.min(0.35, pwDur * 0.42);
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
          bristleColor: (nextS ?? lastS)?.rgb ?? [90, 100, 110],
          visible: true,
          touchingCanvas: false,
        },
      };
    }
  }

  // Final completed artwork hold
  const lastStroke = plan.strokes[plan.strokes.length - 1];
  if (!lastStroke) {
    return {
      phase: 'reveal',
      completedCount: 0,
      activeStroke: null,
      strokeDrawProgress: 0,
      currentStageName: 'Obra terminada',
      detailPct: 100,
      revealProgress: 1,
      milestonePop: 0,
      brushPose: {
        x: offPos.x,
        y: offPos.y,
        z: offPos.z,
        tiltX: offPos.tiltX,
        tiltZ: offPos.tiltZ,
        spinY: 0,
        bristleColor: [90, 100, 110],
        visible: false,
        touchingCanvas: false,
      },
    };
  }
  const lastPause = plan.pauses[plan.pauses.length - 1];
  const hadPauseAtEnd = Boolean(lastPause && lastPause.endTime > lastStroke.endTime);
  const revealStart = hadPauseAtEnd ? lastPause!.endTime : lastStroke.endTime;
  const elapsed = Math.max(0, timeSec - revealStart);
  const exitT = smooth01(elapsed / 0.72);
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
    },
  };
}
