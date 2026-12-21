import type { MuralCameraPose, MuralTimelinePlan, StudioConfig } from '../types/mural';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
}

export function buildMuralTimeline(config: StudioConfig, houseCount: number): MuralTimelinePlan {
  const speed = Math.max(0.4, Math.min(2.5, config.animSpeed || 1.0));
  const holdSec = Math.max(1.2, Math.min(7.5, config.revealHoldSec || 4.0));

  let orbitStartSec = 0;
  let orbitEndSec = 0;
  let paintStartSec = 0;
  let paintEndSec = 0;

  if (config.muralMode === 'orbit') {
    orbitStartSec = 0;
    orbitEndSec = 6.2 / speed;
    paintStartSec = 0;
    paintEndSec = 0;
  } else if (config.muralMode === 'paint') {
    paintStartSec = 0;
    paintEndSec = 6.8 / speed;
    orbitStartSec = 0;
    orbitEndSec = 6.8 / speed;
  } else {
    // 'combo' — start oblique unpainted, paint sweeps across hillside as camera aligns
    paintStartSec = 0.25 / speed;
    paintEndSec = 6.6 / speed;
    orbitStartSec = 0;
    orbitEndSec = 7.2 / speed;
  }

  const holdStartSec = Math.max(orbitEndSec, paintEndSec);
  const totalDurationSec = holdStartSec + holdSec;

  const paintPulseTimes: number[] = [];
  if (config.muralMode !== 'orbit') {
    const pulses = Math.min(48, Math.max(18, Math.round((paintEndSec - paintStartSec) * 6.5)));
    for (let i = 0; i < pulses; i++) {
      const f = i / Math.max(1, pulses - 1);
      paintPulseTimes.push(paintStartSec + f * (paintEndSec - paintStartSec));
    }
  } else {
    // Subtle whoosh pulses during orbit approach
    for (let i = 0; i < 6; i++) {
      const f = (i + 0.5) / 6;
      paintPulseTimes.push(orbitStartSec + f * orbitEndSec);
    }
  }

  return {
    mode: config.muralMode,
    orbitSide: config.orbitSide,
    paintStartSec,
    paintEndSec,
    orbitStartSec,
    orbitEndSec,
    holdStartSec,
    totalDurationSec,
    houseCount,
    paintPulseTimes,
  };
}

export function evaluateMuralTimelineAt(
  plan: MuralTimelinePlan,
  timeSec: number,
): MuralCameraPose {
  const t = Math.max(0, Math.min(plan.totalDurationSec, timeSec));
  const sign = plan.orbitSide === 'left' ? -1 : 1;

  let alignProgress = 1;
  let paintProgress = 1;
  let yawOffsetRad = 0;
  let pitchOffsetRad = 0;
  let distScale = 1;

  if (plan.mode === 'orbit') {
    const raw = plan.orbitEndSec > 0 ? t / plan.orbitEndSec : 1;
    alignProgress = easeInOutCubic(raw);
    paintProgress = 1.0;
    // Start far oblique (~38 deg side angle, lower street elevation, slightly closer) -> exact sweet spot
    yawOffsetRad = sign * (1 - alignProgress) * 0.66;
    pitchOffsetRad = -(1 - alignProgress) * 0.14;
    distScale = 1 + (1 - alignProgress) * 0.18;
  } else if (plan.mode === 'paint') {
    const rawPaint =
      plan.paintEndSec > plan.paintStartSec
        ? (t - plan.paintStartSec) / (plan.paintEndSec - plan.paintStartSec)
        : 1;
    paintProgress = easeInOutCubic(rawPaint);
    alignProgress = paintProgress;
    // Gentle forward establishing glide while hillside gets painted
    yawOffsetRad = sign * (1 - easeOutQuart(rawPaint)) * 0.16;
    pitchOffsetRad = (1 - easeOutQuart(rawPaint)) * 0.04;
    distScale = 1.0 + (1 - easeOutQuart(rawPaint)) * 0.22;
  } else {
    // 'combo'
    const rawPaint =
      plan.paintEndSec > plan.paintStartSec
        ? (t - plan.paintStartSec) / (plan.paintEndSec - plan.paintStartSec)
        : 1;
    const rawOrbit =
      plan.orbitEndSec > plan.orbitStartSec
        ? (t - plan.orbitStartSec) / (plan.orbitEndSec - plan.orbitStartSec)
        : 1;
    paintProgress = easeInOutCubic(rawPaint);
    alignProgress = easeInOutCubic(rawOrbit);
    yawOffsetRad = sign * (1 - alignProgress) * 0.56;
    pitchOffsetRad = -(1 - alignProgress) * 0.11;
    distScale = 1.0 + (1 - alignProgress) * 0.22;
  }

  const holdDur = Math.max(0.01, plan.totalDurationSec - plan.holdStartSec);
  const inReveal = t >= plan.holdStartSec - 0.02;
  const holdDrift = inReveal ? clamp01((t - plan.holdStartSec) / holdDur) : 0;

  // Tiny subtle settle zoom during reveal hold so final shot feels alive like a drone shot
  if (inReveal) {
    distScale *= 1.0 - easeInOutCubic(holdDrift) * 0.055;
  }

  // Celebratory counter pop right as lock-in happens
  let milestonePop = 0;
  if (inReveal) {
    const dt = t - plan.holdStartSec;
    if (dt >= 0 && dt < 0.7) {
      milestonePop = Math.sin((dt / 0.7) * Math.PI);
    }
  }

  const phase: MuralCameraPose['phase'] = inReveal
    ? 'reveal'
    : plan.mode === 'paint'
      ? 'paint'
      : 'orbit';

  const headlinePct = Math.round(
    (plan.mode === 'orbit' ? alignProgress : plan.mode === 'paint' ? paintProgress : Math.min(alignProgress, paintProgress)) * 100,
  );

  return {
    alignProgress,
    paintProgress,
    holdDrift,
    phase,
    headlinePct,
    milestonePop,
    yawOffsetRad,
    pitchOffsetRad,
    distScale,
  };
}
