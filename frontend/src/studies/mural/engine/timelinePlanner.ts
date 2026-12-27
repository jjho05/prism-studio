import type { MuralCameraPose, MuralTimelinePlan, StudioConfig } from '../types/mural';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

/** Smooth C1 cubic Hermite segment on u in [0, 1] with explicit endpoint slopes (du units). */
function cubicHermite(u: number, p0: number, m0: number, p1: number, m1: number): number {
  const x = clamp01(u);
  const x2 = x * x;
  const x3 = x2 * x;
  return (
    (2 * x3 - 3 * x2 + 1) * p0 +
    (x3 - 2 * x2 + x) * m0 +
    (-2 * x3 + 3 * x2) * p1 +
    (x3 - x2) * m1
  );
}

/** Balanced paint progression: visible right from the first second, steady middle, silky finish with no end-slam. */
function easePaintFlow(t: number): number {
  const x = clamp01(t);
  return 0.76 * x + 0.24 * easeInOutCubic(x);
}

/** Smooth orbit flow with immediate presence at t=0 and exact zero velocity entering reveal hold (C1). */
function easeOrbitFlow(t: number): number {
  const x = clamp01(t);
  return 0.28 * easeOutCubic(x) + 0.72 * easeInOutCubic(x);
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
    const paintSpan = Math.max(0.1, paintEndSec - paintStartSec);
    // Keep gentle roller/spray wisps evenly paced even on slow speeds (no sparse 72-cap gaps)
    const pulses = Math.max(20, Math.round(paintSpan * 3.0));
    for (let i = 0; i < pulses; i++) {
      const f = i / Math.max(1, pulses - 1);
      paintPulseTimes.push(paintStartSec + f * paintSpan);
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
  let startDistScale = 1.22;

  if (plan.mode === 'orbit') {
    const raw = plan.orbitEndSec > 0 ? t / plan.orbitEndSec : 1;
    alignProgress = easeInOutCubic(raw);
    paintProgress = 1.0;
    // Start far oblique (~42 deg neighborhood view, lower street angle) -> exact sweet spot
    yawOffsetRad = sign * (1 - alignProgress) * 0.72;
    pitchOffsetRad = -(1 - alignProgress) * 0.14;
    startDistScale = 1.22;
  } else if (plan.mode === 'paint') {
    const rawPaint =
      plan.paintEndSec > plan.paintStartSec
        ? (t - plan.paintStartSec) / (plan.paintEndSec - plan.paintStartSec)
        : 1;
    paintProgress = easePaintFlow(rawPaint);
    alignProgress = easeOrbitFlow(rawPaint);
    // Smooth establishing drone push while the entire hillside gets painted
    yawOffsetRad = sign * (1 - alignProgress) * 0.22;
    pitchOffsetRad = (1 - alignProgress) * 0.04;
    startDistScale = 1.26;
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
    startDistScale = 1.22;
  }

  const holdDur = Math.max(0.01, plan.totalDurationSec - plan.holdStartSec);
  const inReveal = t >= plan.holdStartSec;
  const holdDrift = inReveal ? clamp01((t - plan.holdStartSec) / holdDur) : 0;

  // Unified C1 distance curve across [0, holdStartSec] -> [holdStartSec, totalDurationSec]
  // Exact value (1.0) and velocity match at holdStartSec with zero camera kink.
  const endDistScale = 1.0 - 0.048;
  const distScale =
    plan.holdStartSec <= 0.01
      ? cubicHermite(holdDrift, 1.0, 0, endDistScale, 0)
      : (() => {
          const sharedSlopePerSec = -Math.min(
            ((startDistScale - 1.0) * 0.85) / plan.holdStartSec,
            ((1.0 - endDistScale) * 1.15) / holdDur,
          );
          if (t < plan.holdStartSec) {
            return cubicHermite(
              t / plan.holdStartSec,
              startDistScale,
              0,
              1.0,
              sharedSlopePerSec * plan.holdStartSec,
            );
          }
          return cubicHermite(
            holdDrift,
            1.0,
            sharedSlopePerSec * holdDur,
            endDistScale,
            0,
          );
        })();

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
