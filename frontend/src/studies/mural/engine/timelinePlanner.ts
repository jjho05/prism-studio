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

/** Balanced paint progression: visible right from the first second, steady middle, silky finish with no end-slam. */
function easePaintFlow(t: number): number {
  const x = clamp01(t);
  return 0.76 * x + 0.24 * easeInOutCubic(x);
}

function easeOrbitFlow(t: number): number {
  const x = clamp01(t);
  return 0.4 * x + 0.6 * easeInOutCubic(x);
}

/**
 * Cinematic ~22–25s default pacing at 1.0x (more than double the old ~10.8s timeline)
 * so viewers can soak in the oblique hillside houses, paint sweep wave, and full reveal.
 */
export function buildMuralTimeline(config: StudioConfig, houseCount: number): MuralTimelinePlan {
  const speed = Math.max(0.4, Math.min(2.5, config.animSpeed || 1.0));
  const holdSec = Math.max(1.5, Math.min(10.0, config.revealHoldSec || 5.5));

  let orbitStartSec = 0;
  let orbitEndSec = 0;
  let paintStartSec = 0;
  let paintEndSec = 0;

  if (config.muralMode === 'orbit') {
    orbitStartSec = 0;
    orbitEndSec = 16.5 / speed;
    paintStartSec = 0;
    paintEndSec = 0;
  } else if (config.muralMode === 'paint') {
    paintStartSec = 0;
    paintEndSec = 18.5 / speed;
    orbitStartSec = 0;
    orbitEndSec = 18.5 / speed;
  } else {
    // 'combo' — continuous oblique sweep while houses paint smoothly from t=0 with zero dead intro or end pop
    paintStartSec = 0;
    paintEndSec = 19.0 / speed;
    orbitStartSec = 0;
    orbitEndSec = 19.5 / speed;
  }

  const holdStartSec = Math.max(orbitEndSec, paintEndSec);
  const totalDurationSec = holdStartSec + holdSec;

  const paintPulseTimes: number[] = [];
  if (config.muralMode !== 'orbit') {
    const pulses = Math.min(72, Math.max(24, Math.round((paintEndSec - paintStartSec) * 3.8)));
    for (let i = 0; i < pulses; i++) {
      const f = i / Math.max(1, pulses - 1);
      paintPulseTimes.push(paintStartSec + f * (paintEndSec - paintStartSec));
    }
  } else {
    // Gentle atmospheric drone pulses spaced across orbit arc
    for (let i = 0; i < 12; i++) {
      const f = (i + 0.5) / 12;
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
    // Start far oblique (~42 deg neighborhood view, lower street angle) -> exact sweet spot
    yawOffsetRad = sign * (1 - alignProgress) * 0.72;
    pitchOffsetRad = -(1 - alignProgress) * 0.14;
    distScale = 1 + (1 - alignProgress) * 0.22;
  } else if (plan.mode === 'paint') {
    const rawPaint =
      plan.paintEndSec > plan.paintStartSec
        ? (t - plan.paintStartSec) / (plan.paintEndSec - plan.paintStartSec)
        : 1;
    paintProgress = easePaintFlow(rawPaint);
    alignProgress = easeOrbitFlow(rawPaint);
    // Smooth establishing drone push while the entire hillside gets painted
    yawOffsetRad = sign * (1 - easeOutQuart(rawPaint)) * 0.22;
    pitchOffsetRad = (1 - easeOutQuart(rawPaint)) * 0.04;
    distScale = 1.0 + (1 - easeOutQuart(rawPaint)) * 0.26;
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
    paintProgress = easePaintFlow(rawPaint);
    alignProgress = easeOrbitFlow(rawOrbit);
    yawOffsetRad = sign * (1 - alignProgress) * 0.58;
    pitchOffsetRad = -(1 - alignProgress) * 0.11;
    distScale = 1.0 + (1 - alignProgress) * 0.22;
  }

  const holdDur = Math.max(0.01, plan.totalDurationSec - plan.holdStartSec);
  const inReveal = t >= plan.holdStartSec - 0.02;
  const holdDrift = inReveal ? clamp01((t - plan.holdStartSec) / holdDur) : 0;

  // Gentle cinematic drone push during reveal hold so final shot breathes naturally
  if (inReveal) {
    distScale *= 1.0 - easeInOutCubic(holdDrift) * 0.048;
  }

  let milestonePop = 0;
  if (inReveal) {
    const dt = t - plan.holdStartSec;
    if (dt >= 0 && dt < 0.85) {
      milestonePop = Math.sin((dt / 0.85) * Math.PI);
    }
  }

  const phase: MuralCameraPose['phase'] = inReveal
    ? 'reveal'
    : plan.mode === 'paint'
      ? 'paint'
      : 'orbit';

  const headlinePct = Math.round(
    (plan.mode === 'orbit' ? alignProgress : paintProgress) * 100,
  );

  return {
    alignProgress,
    paintProgress,
    holdDrift,
    timeSec: t,
    phase,
    headlinePct,
    milestonePop,
    yawOffsetRad,
    pitchOffsetRad,
    distScale,
  };
}
