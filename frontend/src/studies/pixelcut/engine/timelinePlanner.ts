import type { CutEvent, KnifePose, PauseWindow, TimelinePhase, TimelinePlan } from '../types/pixelcut';

function smooth01(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

interface CutKeyPoses {
  rotY: number;
  start: { x: number; y: number; z: number; rotY: number; rotZ: number };
  chopBottom: { x: number; y: number; z: number; rotY: number; rotZ: number };
  sliceEnd: { x: number; y: number; z: number; rotY: number; rotZ: number };
  liftEnd: { x: number; y: number; z: number; rotY: number; rotZ: number };
}

function getCutKeyPoses(c: CutEvent, slabWidth: number, slabDepth: number): CutKeyPoses {
  const liftY = c.isRoundEnd ? 1.85 : 1.02;

  if (c.axis === 'x') {
    const lineCoord = (c.lineNorm - 0.5) * slabWidth;
    const rotY = -Math.PI / 2;
    return {
      rotY,
      start: { x: lineCoord, y: 1.02, z: 0.16, rotY, rotZ: 0.11 },
      chopBottom: { x: lineCoord, y: 0.03, z: 0.10, rotY, rotZ: 0.0 },
      sliceEnd: { x: lineCoord, y: 0.03, z: -0.22, rotY, rotZ: -0.05 },
      liftEnd: { x: lineCoord, y: liftY, z: -0.22, rotY, rotZ: -0.08 },
    };
  }

  const lineCoord = (c.lineNorm - 0.5) * slabDepth;
  const rotY = 0;
  return {
    rotY,
    start: { x: -0.16, y: 1.02, z: lineCoord, rotY, rotZ: 0.11 },
    chopBottom: { x: -0.10, y: 0.03, z: lineCoord, rotY, rotZ: 0.0 },
    sliceEnd: { x: 0.22, y: 0.03, z: lineCoord, rotY, rotZ: -0.05 },
    liftEnd: { x: 0.22, y: liftY, z: lineCoord, rotY, rotZ: -0.08 },
  };
}

function interpPose(
  a: { x: number; y: number; z: number; rotY: number; rotZ: number },
  b: { x: number; y: number; z: number; rotY: number; rotZ: number },
  t: number,
): KnifePose {
  const s = smooth01(t);
  return {
    x: lerp(a.x, b.x, s),
    y: lerp(a.y, b.y, s),
    z: lerp(a.z, b.z, s),
    rotY: lerpAngle(a.rotY, b.rotY, s),
    rotZ: lerp(a.rotZ, b.rotZ, s),
    visible: true,
  };
}

export function evaluateKnifePose(
  plan: TimelinePlan,
  timeSec: number,
  slabWidth = 3.0,
  slabDepth = 3.0,
): KnifePose {
  const restBase = { x: slabWidth * 0.65 + 0.1, y: 2.25, z: -slabDepth * 0.38, rotZ: 0.16 };
  const firstRotY =
    plan.cuts.length > 0 ? getCutKeyPoses(plan.cuts[0], slabWidth, slabDepth).rotY : -Math.PI / 2;

  if (plan.cuts.length === 0 || timeSec < plan.introHoldSec) {
    const enterDur = Math.min(0.45, plan.introHoldSec * 0.6);
    if (timeSec < enterDur) {
      const offEnter = { x: 3.2, y: 5.2, z: -2.2, rotY: firstRotY, rotZ: 0.25 };
      return interpPose(offEnter, { ...restBase, rotY: firstRotY }, timeSec / enterDur);
    }
    const floatY = Math.sin((timeSec - enterDur) * 2.2) * 0.03;
    const endFade = timeSec > plan.introHoldSec - 0.15 ? 1 - (timeSec - (plan.introHoldSec - 0.15)) / 0.15 : 1;
    return {
      x: restBase.x,
      y: restBase.y + floatY * Math.max(0, endFade),
      z: restBase.z,
      rotY: firstRotY,
      rotZ: restBase.rotZ,
      visible: true,
    };
  }

  // Active cut
  for (let i = 0; i < plan.cuts.length; i++) {
    const c = plan.cuts[i];
    if (timeSec >= c.startTime && timeSec < c.endTime) {
      const dur = Math.max(0.001, c.endTime - c.startTime);
      const p = (timeSec - c.startTime) / dur;
      const curr = getCutKeyPoses(c, slabWidth, slabDepth);
      const prevCut = i > 0 ? plan.cuts[i - 1] : null;
      const hasPauseBefore =
        i > 0 && plan.pauses.some((pw) => Math.abs(pw.endTime - c.startTime) < 0.02);
      const fromPose =
        i === 0 || (c.isRoundStart && hasPauseBefore)
          ? { ...restBase, rotY: curr.rotY }
          : getCutKeyPoses(prevCut!, slabWidth, slabDepth).liftEnd;

      // In ultra-dense rounds (dur < 0.07s), glide smoothly across the axis as a continuous sweeping chop
      if (dur < 0.07) {
        const span = c.axis === 'x' ? slabWidth : slabDepth;
        const currLineCoord = (c.lineNorm - 0.5) * span;
        const prevSameAxis = prevCut && !c.isRoundStart && prevCut.axis === c.axis;
        const startLineCoord = prevSameAxis ? (prevCut.lineNorm - 0.5) * span : currLineCoord;
        const glideCoord = lerp(startLineCoord, currLineCoord, p);
        const sawOffset = Math.sin(c.cutNumber * 0.85 + p * Math.PI) * 0.14;
        const sweepY = 0.08 + Math.sin(p * Math.PI) * 0.09;
        const sweepRotZ = -0.03 + Math.sin(p * Math.PI * 2) * 0.04;
        const sweepPose: KnifePose =
          c.axis === 'x'
            ? { x: glideCoord, y: sweepY, z: sawOffset, rotY: curr.rotY, rotZ: sweepRotZ, visible: true }
            : { x: -sawOffset, y: sweepY, z: glideCoord, rotY: curr.rotY, rotZ: sweepRotZ, visible: true };

        if (c.isRoundStart && p < 0.35) {
          return interpPose(fromPose, sweepPose, p / 0.35);
        }
        if (c.isRoundEnd && p > 0.65) {
          return interpPose(sweepPose, curr.liftEnd, (p - 0.65) / 0.35);
        }
        return sweepPose;
      }

      if (p < 0.28) {
        return interpPose(fromPose, curr.start, p / 0.28);
      }
      if (p < 0.48) {
        return interpPose(curr.start, curr.chopBottom, (p - 0.28) / 0.20);
      }
      if (p < 0.76) {
        return interpPose(curr.chopBottom, curr.sliceEnd, (p - 0.48) / 0.28);
      }
      return interpPose(curr.sliceEnd, curr.liftEnd, (p - 0.76) / 0.24);
    }
  }

  // Pause between rounds: lift smoothly from previous round's last cut to restPose,
  // and smoothly rotate toward next round's orientation while waiting at restPose.
  for (let i = 0; i < plan.pauses.length; i++) {
    const pw = plan.pauses[i];
    if (timeSec >= pw.startTime && timeSec < pw.endTime) {
      const pwDur = Math.max(0.05, pw.endTime - pw.startTime);
      const elapsed = timeSec - pw.startTime;

      let prevCut: CutEvent | null = null;
      let nextCut: CutEvent | null = null;
      for (let k = 0; k < plan.cuts.length; k++) {
        if (plan.cuts[k].endTime <= pw.startTime + 1e-4) prevCut = plan.cuts[k];
        if (!nextCut && plan.cuts[k].startTime >= pw.endTime - 1e-4) nextCut = plan.cuts[k];
      }

      const prevLift = prevCut
        ? getCutKeyPoses(prevCut, slabWidth, slabDepth).liftEnd
        : { ...restBase, rotY: firstRotY };
      const prevRotY = prevLift.rotY;
      const nextRotY = nextCut ? getCutKeyPoses(nextCut, slabWidth, slabDepth).rotY : prevRotY;

      const retractDur = Math.min(0.36, pwDur * 0.45);
      const restWithPrevRot = { ...restBase, rotY: prevRotY };

      if (elapsed < retractDur) {
        return interpPose(prevLift, restWithPrevRot, elapsed / retractDur);
      }

      const remElapsed = elapsed - retractDur;
      const remDur = Math.max(0.05, pwDur - retractDur);
      const rotProgress = smooth01(remElapsed / Math.min(0.38, remDur));
      return {
        x: restBase.x,
        y: restBase.y,
        z: restBase.z,
        rotY: lerpAngle(prevRotY, nextRotY, rotProgress),
        rotZ: restBase.rotZ,
        visible: true,
      };
    }
  }

  // Reveal phase: smoothly exit upward out of frame from restPose (or last liftEnd)
  const lastCut = plan.cuts[plan.cuts.length - 1];
  const lastPause = plan.pauses[plan.pauses.length - 1];
  const hasEndPause = Boolean(lastPause && lastPause.endTime > lastCut.endTime);
  const revealStart = hasEndPause ? lastPause.endTime : lastCut.endTime;
  const lastRotY = getCutKeyPoses(lastCut, slabWidth, slabDepth).rotY;
  const startExitPose = hasEndPause
    ? { ...restBase, rotY: lastRotY }
    : getCutKeyPoses(lastCut, slabWidth, slabDepth).liftEnd;
  const offFramePose = { x: 3.4, y: 5.5, z: -2.4, rotY: lastRotY, rotZ: 0.25 };

  const exitT = Math.min(1, Math.max(0, (timeSec - revealStart) / 0.75));
  const pose = interpPose(startExitPose, offFramePose, exitT);
  if (exitT >= 1) pose.visible = false;
  return pose;
}

function midpointsOf(edges: number[]): number[] {
  const mids: number[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    mids.push((edges[i] + edges[i + 1]) * 0.5);
  }
  return mids;
}

/**
 * Exact doubling progression with relaxed, ASMR-friendly pacing and clear pauses
 * after EVERY doubling round: 1 -> 2 -> 4 -> 8 -> 16 -> 32 -> 64 -> 128 -> 256 -> 512 -> 1024 -> 2048 -> 4096 -> 8192 -> 16384.
 */
export function buildTimelinePlan(
  maxPixelsTarget: number,
  cutSpeed: number,
  roundPauseSec: number,
  revealHoldSecOverride = 4.5,
): TimelinePlan {
  const targetPx = Math.max(16, Math.min(16384, maxPixelsTarget));
  const speed = Math.max(0.3, Math.min(3.0, cutSpeed));
  const pauseBase = Math.max(0, Math.min(3.0, roundPauseSec));

  const introHoldSec = Math.max(0.42, Math.min(0.80, pauseBase * 0.72));
  const revealHoldSec = Math.max(1.0, Math.min(10.0, revealHoldSecOverride));

  let xEdges = [0, 1];
  let zEdges = [0, 1];

  const cuts: CutEvent[] = [];
  const pauses: PauseWindow[] = [];
  let t = introHoldSec;
  let cutNumber = 0;
  let roundIndex = 0;

  const doublingRounds: Array<{
    axis: 'x' | 'z';
    targetTotalPx: number;
    durPerCut: number;
    pauseMul: number;
  }> = [
    { axis: 'x', targetTotalPx: 2, durPerCut: 0.42, pauseMul: 0.75 },
    { axis: 'z', targetTotalPx: 4, durPerCut: 0.40, pauseMul: 0.82 },
    { axis: 'x', targetTotalPx: 8, durPerCut: 0.35, pauseMul: 0.88 },
    { axis: 'z', targetTotalPx: 16, durPerCut: 0.33, pauseMul: 0.95 },
    { axis: 'x', targetTotalPx: 32, durPerCut: 0.24, pauseMul: 1.00 },
    { axis: 'z', targetTotalPx: 64, durPerCut: 0.22, pauseMul: 1.05 },
    { axis: 'x', targetTotalPx: 128, durPerCut: 0.16, pauseMul: 1.05 },
    { axis: 'z', targetTotalPx: 256, durPerCut: 0.145, pauseMul: 1.05 },
    { axis: 'x', targetTotalPx: 512, durPerCut: 0.108, pauseMul: 1.00 },
    { axis: 'z', targetTotalPx: 1024, durPerCut: 0.098, pauseMul: 0.95 },
    { axis: 'x', targetTotalPx: 2048, durPerCut: 0.076, pauseMul: 0.92 },
    { axis: 'z', targetTotalPx: 4096, durPerCut: 0.068, pauseMul: 0.92 },
    { axis: 'x', targetTotalPx: 8192, durPerCut: 0.052, pauseMul: 0.88 },
    { axis: 'z', targetTotalPx: 16384, durPerCut: 0.048, pauseMul: 0.88 },
  ];

  for (const dr of doublingRounds) {
    if (dr.targetTotalPx > targetPx) break;

    const linePositions = dr.axis === 'x' ? midpointsOf(xEdges) : midpointsOf(zEdges);
    if (linePositions.length === 0) continue;

    roundIndex++;
    const dur = dr.durPerCut / speed;

    for (let i = 0; i < linePositions.length; i++) {
      const lineNorm = linePositions[i];
      const xEdgesBefore = [...xEdges];
      const zEdgesBefore = [...zEdges];

      if (dr.axis === 'x') {
        xEdges = [...xEdges, lineNorm].sort((a, b) => a - b);
      } else {
        zEdges = [...zEdges, lineNorm].sort((a, b) => a - b);
      }

      cutNumber++;
      const cols = xEdges.length - 1;
      const rows = zEdges.length - 1;

      cuts.push({
        cutNumber,
        roundIndex,
        isRoundStart: i === 0,
        isRoundEnd: i === linePositions.length - 1,
        axis: dr.axis,
        lineNorm,
        xEdgesBefore,
        zEdgesBefore,
        xEdgesAfter: [...xEdges],
        zEdgesAfter: [...zEdges],
        cols,
        rows,
        totalPixels: cols * rows,
        startTime: t,
        endTime: t + dur,
      });

      t += dur;
    }

    const finalColsRound = xEdges.length - 1;
    const finalRowsRound = zEdges.length - 1;
    const finalPx = finalColsRound * finalRowsRound;
    const isFinalRound = finalPx >= targetPx;
    const pauseDur = isFinalRound ? Math.max(0.55, pauseBase * 0.75) : pauseBase * dr.pauseMul;

    if (pauseDur > 0.02) {
      pauses.push({
        startTime: t,
        endTime: t + pauseDur,
        cutsCount: cutNumber,
        cols: finalColsRound,
        rows: finalRowsRound,
        totalPixels: finalPx,
        xEdges: [...xEdges],
        zEdges: [...zEdges],
        isDoublingMilestone: true,
      });
      t += pauseDur;
    }
  }

  return {
    cuts,
    pauses,
    initialCols: 1,
    initialRows: 1,
    finalCols: xEdges.length - 1,
    finalRows: zEdges.length - 1,
    introHoldSec,
    revealHoldSec,
    totalDurationSec: t + revealHoldSec,
  };
}

export function evaluateTimelineAt(
  plan: TimelinePlan,
  timeSec: number,
  slabWidth = 3.0,
  slabDepth = 3.0,
): {
  phase: TimelinePhase;
  currentCuts: number;
  cols: number;
  rows: number;
  totalPixels: number;
  xEdges: number[];
  zEdges: number[];
  activeCut: CutEvent | null;
  cutProgress: number;
  kerfOpen: number;
  revealProgress: number;
  milestonePop: number;
  knifePose: KnifePose;
} {
  const knifePose = evaluateKnifePose(plan, timeSec, slabWidth, slabDepth);

  if (timeSec < plan.introHoldSec || plan.cuts.length === 0) {
    return {
      phase: 'intro',
      currentCuts: 0,
      cols: 1,
      rows: 1,
      totalPixels: 1,
      xEdges: [0, 1],
      zEdges: [0, 1],
      activeCut: null,
      cutProgress: 0,
      kerfOpen: 0,
      revealProgress: 0,
      milestonePop: 0,
      knifePose,
    };
  }

  for (let i = 0; i < plan.cuts.length; i++) {
    const c = plan.cuts[i];
    if (timeSec >= c.startTime && timeSec < c.endTime) {
      const p = (timeSec - c.startTime) / Math.max(0.001, c.endTime - c.startTime);
      // Smooth progressive kerf opening aligned to blade entering slab (~0.38-0.62, midpoint ~0.50)
      const kerfOpen = smooth01((p - 0.38) / 0.24);
      const sliced = p >= 0.45;
      const xEdges = sliced ? c.xEdgesAfter : c.xEdgesBefore;
      const zEdges = sliced ? c.zEdgesAfter : c.zEdgesBefore;
      const cols = xEdges.length - 1;
      const rows = zEdges.length - 1;
      return {
        phase: 'slicing',
        currentCuts: sliced ? c.cutNumber : c.cutNumber - 1,
        cols,
        rows,
        totalPixels: cols * rows,
        xEdges,
        zEdges,
        activeCut: c,
        cutProgress: p,
        kerfOpen,
        revealProgress: 0,
        milestonePop: 0,
        knifePose,
      };
    }
  }

  for (let i = 0; i < plan.pauses.length; i++) {
    const pw = plan.pauses[i];
    if (timeSec >= pw.startTime && timeSec < pw.endTime) {
      const elapsed = timeSec - pw.startTime;
      const popDur = 0.42;
      const milestonePop = pw.isDoublingMilestone && elapsed < popDur
        ? Math.sin((elapsed / popDur) * Math.PI)
        : 0;
      return {
        phase: 'pause',
        currentCuts: pw.cutsCount,
        cols: pw.cols,
        rows: pw.rows,
        totalPixels: pw.totalPixels,
        xEdges: pw.xEdges,
        zEdges: pw.zEdges,
        activeCut: null,
        cutProgress: 0,
        kerfOpen: 1,
        revealProgress: 0,
        milestonePop,
        knifePose,
      };
    }
  }

  // Slow, smooth reveal phase (~2.4s gradual crossfade from 2048 pixels to HD image)
  const lastCut = plan.cuts[plan.cuts.length - 1];
  const lastPause = plan.pauses[plan.pauses.length - 1];
  const revealStart = lastPause && lastPause.endTime > lastCut.endTime ? lastPause.endTime : lastCut.endTime;
  const revealElapsed = Math.max(0, timeSec - revealStart);
  const fadeDuration = Math.max(1.8, plan.revealHoldSec * 0.40);
  const linear = Math.min(1, revealElapsed / fadeDuration);
  const revealProgress = linear * linear * (3 - 2 * linear); // smoothstep

  return {
    phase: 'reveal',
    currentCuts: lastCut.cutNumber,
    cols: lastCut.cols,
    rows: lastCut.rows,
    totalPixels: lastCut.totalPixels,
    xEdges: lastCut.xEdgesAfter,
    zEdges: lastCut.zEdgesAfter,
    activeCut: null,
    cutProgress: 1,
    kerfOpen: 1,
    revealProgress,
    milestonePop: 0,
    knifePose,
  };
}
