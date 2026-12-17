import type {
  CompiledFormulaModel,
  DrumMode,
  FormulaEvalState,
  FormulaLine,
  FormulaToken,
  SoundScore,
} from '../types/soundfunc';
import { compileMathFormulaProgram, type EvalTraceContext } from './mathParser';

function pad2(n: number): string {
  const clamped = Math.max(0, Math.min(99, Math.round(n)));
  return clamped < 10 ? `0${clamped}` : String(clamped);
}

function buildCompactChunks(score: SoundScore): {
  chunks: CompiledFormulaModel['chunks'];
  melodyCodes: number[];
  melodyBaseShift: number;
  effectiveBaseMidiRef: number;
} {
  // Keeping each 2-digit code <= 89 guarantees 16-digit M(i) chunks stay below Number.MAX_SAFE_INTEGER (9.007e15).
  let maxMidi = score.baseMidiRef;
  for (const m of score.melodyMidi) {
    if (m !== null && m > maxMidi) maxMidi = m;
  }
  const effectiveBaseMidiRef = Math.max(score.baseMidiRef, maxMidi - 89);

  const codes = score.melodyMidi.map((midi) => {
    if (midi === null) return 0;
    return Math.max(1, Math.min(89, Math.round(midi - effectiveBaseMidiRef)));
  });

  const chunkCount = Math.max(1, Math.ceil(score.totalSteps / 8));
  const chunks: CompiledFormulaModel['chunks'] = [];

  for (let c = 0; c < chunkCount; c++) {
    const startStep = c * 8;
    const endStep = startStep + 8;
    const stepCodes: number[] = [];
    let digitStr = '';
    for (let j = 0; j < 8; j++) {
      const idx = startStep + j;
      const code = idx < codes.length ? codes[idx] : 0;
      stepCodes.push(code);
      digitStr += pad2(code);
    }
    const cleanedLiteral = digitStr.replace(/^0+(?=\d)/, '') || '0';
    chunks.push({
      startStep,
      endStep,
      digitsLiteral: cleanedLiteral,
      codes: stepCodes,
    });
  }

  return {
    chunks,
    melodyCodes: codes,
    melodyBaseShift: 0.858,
    effectiveBaseMidiRef,
  };
}

export function compileSoundScore(
  score: SoundScore,
  drumMode: DrumMode = 'off',
): CompiledFormulaModel {
  const { chunks, melodyCodes, melodyBaseShift } = buildCompactChunks(score);
  const totalSteps = Math.max(8, score.totalSteps);
  const stepsPerBeat = score.stepsPerBeat;
  const totalBeats = totalSteps / stepsPerBeat;
  const halfSpanX = totalBeats * 0.5;

  const nonZeroCodes = melodyCodes.filter((c) => c > 0);
  const maxMelodyCode = nonZeroCodes.length > 0 ? Math.max(...nonZeroCodes) : 18;
  const maxBassCode =
    score.bassSpans.length > 0 ? Math.max(...score.bassSpans.map((b) => b.code)) : 18;
  const maxMagnitude = Math.max(maxMelodyCode + 1.2, maxBassCode + 1.2, 12);
  const scaleY = Number((maxMagnitude / 4.15).toFixed(2));

  const findBassIndexAt = (m: number): number => {
    for (let i = 0; i < score.bassSpans.length; i++) {
      const sp = score.bassSpans[i];
      if (m >= sp.startStep && m < sp.endStep) return i;
    }
    return -1;
  };

  const xToStepPos = (x: number): number | null => {
    const pos = stepsPerBeat * (x + halfSpanX);
    if (pos < 0 || pos >= totalSteps) return null;
    return pos;
  };

  const evalY = (x: number): number | null => {
    const pos = xToStepPos(x);
    if (pos === null) return null;
    const k = Math.floor(pos);
    const v = pos - k;
    const code = melodyCodes[k] ?? 0;
    if (code <= 0 || v >= 0.81) return null;
    const val = code - melodyBaseShift + 1.1 * Math.exp(-18 * v);
    return val / scaleY;
  };

  const evalY2 = (x: number): number | null => {
    const pos = xToStepPos(x);
    if (pos === null) return null;
    const bi = findBassIndexAt(pos);
    if (bi < 0) return null;
    const span = score.bassSpans[bi];
    const spanLen = Math.max(0.25, span.endStep - span.startStep);
    const t = pos - span.startStep;
    const gate = Number((spanLen * 0.91).toFixed(3));
    if (t >= gate) return null;
    const B = span.code;
    const val = -B - melodyBaseShift + (B + 8.858) * Math.exp(-8 * t);
    return val / scaleY;
  };

  const evalDrumY =
    drumMode === 'off'
      ? undefined
      : (x: number): number | null => {
          const pos = xToStepPos(x);
          if (pos === null) return null;
          const k = Math.floor(pos);
          const u = pos - k;
          const subIdx = k % (stepsPerBeat * 4);
          if (drumMode === 'groove') {
            // 4-step pattern per 2 beats: Kick, Hat, Snare, Hat
            const beatSlot = k % 4;
            if (beatSlot === 0 && u < 0.88) {
              return (-15 + 22 * Math.exp(-9 * u)) / 7.79;
            }
            if (beatSlot === 2 && u < 0.82) {
              return (2 + 5.5 * Math.exp(-10 * u) + 2.6 * Math.sin(85 * Math.PI * u)) / 7.79;
            }
            if ((beatSlot === 1 || beatSlot === 3) && u < 0.36) {
              return (18.5 + 2.4 * Math.sin(150 * Math.PI * u)) / 7.79;
            }
            return null;
          }
          // 'drop' energetic electronic pattern
          if ((subIdx === 0 || subIdx === 3 || subIdx === 6) && u < 0.88) {
            return (-16 + 24 * Math.exp(-8 * u)) / 7.79;
          }
          if ((subIdx === 2 || (stepsPerBeat === 4 && subIdx === 10)) && u < 0.84) {
            return (3 + 6 * Math.exp(-8 * u) + 2.8 * Math.sin(92 * Math.PI * u)) / 7.79;
          }
          if (u < 0.34) {
            return (19 + 2.8 * Math.sin(160 * Math.PI * u)) / 7.79;
          }
          return null;
        };

  const evalStateAt = (x: number): FormulaEvalState => {
    const pos = xToStepPos(x);
    if (pos === null) {
      return {
        stepPos: 0,
        stepIndex: 0,
        v: 0,
        melodyActive: false,
        melodyCode: 0,
        chunkIndex: 0,
        bassSpanIndex: -1,
        bassActive: false,
        bassCode: 0,
      };
    }
    const stepIndex = Math.min(totalSteps - 1, Math.max(0, Math.floor(pos)));
    const v = pos - Math.floor(pos);
    const code = melodyCodes[stepIndex] ?? 0;
    const melodyActive = code > 0 && v < 0.81;
    const chunkIndex = Math.min(chunks.length - 1, Math.floor(stepIndex / 8));
    const bassSpanIndex = findBassIndexAt(pos);
    let bassActive = false;
    let bassCode = 0;
    if (bassSpanIndex >= 0) {
      const span = score.bassSpans[bassSpanIndex];
      const t = pos - span.startStep;
      bassActive = t < (span.endStep - span.startStep) * 0.91;
      bassCode = span.code;
    }
    return {
      stepPos: pos,
      stepIndex,
      v,
      melodyActive,
      melodyCode: code,
      chunkIndex,
      bassSpanIndex,
      bassActive,
      bassCode,
    };
  };

  const getFormulaLinesAt = (state: FormulaEvalState): FormulaLine[] => {
    const syStr = scaleY.toFixed(2);
    const shiftStr = melodyBaseShift.toFixed(3);
    const hStr = Number.isInteger(halfSpanX) ? String(halfSpanX) : halfSpanX.toFixed(1);

    const lineY: FormulaLine = {
      id: 'y',
      tokens: [
        { text: 'y = piecewise(M(k) > 0 ∧ v < 0.81, ', isActive: () => false },
        {
          text: `M(k) - ${shiftStr} + 1.1 · exp(-18 · v)`,
          isActive: (s) => s.melodyActive,
        },
        { text: ', ', isActive: () => false },
        { text: '0/0', isActive: (s) => !s.melodyActive },
        { text: `) / ${syStr}`, isActive: () => false },
      ],
    };

    const spans = score.bassSpans;
    const totalSpans = spans.length;
    const maxShowSpans = 6;
    const centerBi = state.bassSpanIndex >= 0 ? state.bassSpanIndex : 0;
    const spanStartIdx = Math.max(
      0,
      Math.min(Math.max(0, totalSpans - maxShowSpans), centerBi - 2),
    );
    const spanEndIdx = Math.min(totalSpans, spanStartIdx + maxShowSpans);
    const visibleSpans = spans.slice(spanStartIdx, spanEndIdx);

    const y2Tokens: FormulaToken[] = [{ text: 'y₂ = piecewise(t < piecewise(', isActive: () => false }];
    if (spanStartIdx > 0) y2Tokens.push({ text: '…, ', isActive: () => false });
    visibleSpans.forEach((sp, localIdx) => {
      const globalIdx = spanStartIdx + localIdx;
      const gateStr = ((sp.endStep - sp.startStep) * 0.91).toFixed(2).replace(/\.?0+$/, '');
      const isLastOverall = globalIdx === totalSpans - 1;
      if (!isLastOverall) {
        y2Tokens.push({ text: `m < ${sp.endStep}, `, isActive: () => false });
      }
      y2Tokens.push({
        text: gateStr,
        isActive: (s) => s.bassSpanIndex === globalIdx && s.bassActive,
      });
      if (localIdx < visibleSpans.length - 1) {
        y2Tokens.push({ text: ', ', isActive: () => false });
      }
    });
    if (spanEndIdx < totalSpans) y2Tokens.push({ text: ', …', isActive: () => false });
    y2Tokens.push({ text: '), ', isActive: () => false });
    y2Tokens.push({
      text: `-B - ${shiftStr} + (B + 8.858) · exp(-8 · t)`,
      isActive: (s) => s.bassActive,
    });
    y2Tokens.push({ text: ', ', isActive: () => false });
    y2Tokens.push({ text: '0/0', isActive: (s) => !s.bassActive });
    y2Tokens.push({ text: `) / ${syStr}`, isActive: () => false });
    const lineY2: FormulaLine = { id: 'y2', tokens: y2Tokens };

    const lineM: FormulaLine = {
      id: 'm',
      tokens: [
        { text: `m = mod(${stepsPerBeat} · (x + ${hStr}), ${totalSteps})`, isActive: () => false },
      ],
    };

    const tTokens: FormulaToken[] = [{ text: 't = piecewise(', isActive: () => false }];
    if (spanStartIdx > 0) tTokens.push({ text: '…, ', isActive: () => false });
    visibleSpans.forEach((sp, localIdx) => {
      const globalIdx = spanStartIdx + localIdx;
      const isLastOverall = globalIdx === totalSpans - 1;
      if (!isLastOverall) {
        tTokens.push({ text: `m < ${sp.endStep}, `, isActive: () => false });
      }
      const exprText = sp.startStep === 0 ? 'm' : `m - ${sp.startStep}`;
      tTokens.push({
        text: exprText,
        isActive: (s) => s.bassActive && s.bassSpanIndex === globalIdx,
      });
      if (localIdx < visibleSpans.length - 1) {
        tTokens.push({ text: ', ', isActive: () => false });
      }
    });
    if (spanEndIdx < totalSpans) tTokens.push({ text: ', …', isActive: () => false });
    tTokens.push({ text: ')', isActive: () => false });
    const lineT: FormulaLine = { id: 't', tokens: tTokens };

    const bTokens: FormulaToken[] = [{ text: 'B = piecewise(', isActive: () => false }];
    if (spanStartIdx > 0) bTokens.push({ text: '…, ', isActive: () => false });
    visibleSpans.forEach((sp, localIdx) => {
      const globalIdx = spanStartIdx + localIdx;
      const isLastOverall = globalIdx === totalSpans - 1;
      if (!isLastOverall) {
        bTokens.push({ text: `m < ${sp.endStep}, `, isActive: () => false });
      }
      bTokens.push({
        text: String(sp.code),
        isActive: (s) => s.bassSpanIndex === globalIdx && s.bassActive,
      });
      if (localIdx < visibleSpans.length - 1) {
        bTokens.push({ text: ', ', isActive: () => false });
      }
    });
    if (spanEndIdx < totalSpans) bTokens.push({ text: ', …', isActive: () => false });
    bTokens.push({ text: ')', isActive: () => false });
    const lineB: FormulaLine = { id: 'B', tokens: bTokens };

    const maxShowChunks = 4;
    const chunkStartIdx = Math.max(
      0,
      Math.min(Math.max(0, chunks.length - maxShowChunks), state.chunkIndex - 1),
    );
    const chunkEndIdx = Math.min(chunks.length, chunkStartIdx + maxShowChunks);
    const visibleChunks = chunks.slice(chunkStartIdx, chunkEndIdx);

    const mTokens: FormulaToken[] = [{ text: 'M(i) = mod(floor(piecewise(', isActive: () => false }];
    if (chunkStartIdx > 0) mTokens.push({ text: '…, ', isActive: () => false });
    visibleChunks.forEach((ch, localIdx) => {
      const globalIdx = chunkStartIdx + localIdx;
      const isLastOverall = globalIdx === chunks.length - 1;
      if (!isLastOverall) {
        mTokens.push({ text: `i < ${ch.endStep}, `, isActive: () => false });
      }
      mTokens.push({
        text: ch.digitsLiteral,
        isActive: (s) => s.melodyActive && s.chunkIndex === globalIdx,
      });
      if (localIdx < visibleChunks.length - 1) {
        mTokens.push({ text: ', ', isActive: () => false });
      }
    });
    if (chunkEndIdx < chunks.length) mTokens.push({ text: ', …', isActive: () => false });
    mTokens.push({ text: ') / 10^(14 - 2 · mod(i, 8))), 100)', isActive: () => false });
    const lineMi: FormulaLine = { id: 'Mi', tokens: mTokens };

    const kOffset = Math.round(halfSpanX * stepsPerBeat);
    const lineKV: FormulaLine = {
      id: 'kv',
      tokens: [
        { text: `k = floor(${stepsPerBeat} · x) + ${kOffset}    `, isActive: () => false },
        { text: `v = mod(${stepsPerBeat} · x, 1)`, isActive: (s) => s.melodyActive },
      ],
    };

    const lines = [lineY, lineY2, lineM, lineT, lineB, lineMi, lineKV];
    if (drumMode !== 'off') {
      lines.push({
        id: 'drum',
        tokens: [
          {
            text:
              drumMode === 'drop'
                ? 'd = kick(-16+24·exp(-8u)) + snare(3+6·exp(-8u)+2.8sin(92πu)) + hat(19+2.8sin(160πu))'
                : 'd = groove(kick + snare + hat) / 7.79',
            isActive: () => false,
          },
        ],
      });
    }
    return lines;
  };

  const getStepRangeX = (stepIndex: number) => ({
    xStart: stepIndex / stepsPerBeat - halfSpanX,
    xEnd: (stepIndex + 1) / stepsPerBeat - halfSpanX,
  });

  const getDurationSec = (): number => {
    const stepsPerSec = (score.bpm * stepsPerBeat) / 60;
    return Math.max(0.5, totalSteps / stepsPerSec);
  };

  const timeToX = (timeSec: number): number => {
    const dur = getDurationSec();
    const u = Math.max(0, Math.min(1, timeSec / dur));
    return -halfSpanX + u * totalBeats;
  };

  return {
    kind: 'score',
    score,
    totalBeats,
    halfSpanX,
    scaleY,
    drumMode,
    chunks,
    melodyBaseShift,
    evalY,
    evalY2,
    evalDrumY,
    evalStateAt,
    getFormulaLinesAt,
    getStepRangeX,
    timeToX,
    getDurationSec,
  };
}

/**
 * Exports a score as clean editable Sound Factory / Desmos formula source lines.
 */
export function scoreToEditableFormulaText(score: SoundScore): string {
  const { chunks, melodyCodes, melodyBaseShift, effectiveBaseMidiRef } = buildCompactChunks(score);
  const totalSteps = Math.max(8, score.totalSteps);
  const sb = score.stepsPerBeat;
  const h = (totalSteps / sb) * 0.5;
  const shift = effectiveBaseMidiRef - 53; // F3 = MIDI 53
  const maxCode = melodyCodes.length > 0 ? Math.max(...melodyCodes) : 18;
  const sy = Number(Math.max(7.79, (shift + maxCode + 1.2) / 6.2).toFixed(2));

  const mBranches: string[] = [];
  chunks.forEach((ch, idx) => {
    if (idx < chunks.length - 1) mBranches.push(`i < ${ch.endStep}, ${ch.digitsLiteral}`);
    else mBranches.push(ch.digitsLiteral);
  });

  const tBranches: string[] = [];
  const bBranches: string[] = [];
  const gateBranches: string[] = [];
  score.bassSpans.forEach((sp, idx) => {
    const gate = ((sp.endStep - sp.startStep) * 0.91).toFixed(2).replace(/\.?0+$/, '');
    const tExpr = sp.startStep === 0 ? 'm' : `m - ${sp.startStep}`;
    if (idx < score.bassSpans.length - 1) {
      gateBranches.push(`m < ${sp.endStep}, ${gate}`);
      tBranches.push(`m < ${sp.endStep}, ${tExpr}`);
      bBranches.push(`m < ${sp.endStep}, ${sp.code}`);
    } else {
      gateBranches.push(gate);
      tBranches.push(tExpr);
      bBranches.push(String(sp.code));
    }
  });

  const hasBass = score.bassSpans.length > 0;
  const lines = [
    `m = mod(${sb}*(x + ${h}), ${totalSteps})`,
    `k = floor(m)`,
    `v = mod(m, 1)`,
    `M(i) = mod(floor(piecewise(${mBranches.join(', ')})/10^(14 - 2*mod(i, 8))), 100)`,
  ];
  if (hasBass) {
    lines.push(
      `t = piecewise(${tBranches.join(', ')})`,
      `B = piecewise(${bBranches.join(', ')})`,
    );
  }
  lines.push(
    `y = piecewise(M(k) > 0, piecewise(v < 0.81, (${shift} + M(k) - ${melodyBaseShift} + 1.1*exp(-18*v))/${sy}, 0/0), 0/0)`,
  );
  if (hasBass) {
    lines.push(
      `y2 = piecewise(t < piecewise(${gateBranches.join(', ')}), (-B - ${melodyBaseShift} + (B + 8.858)*exp(-8*t))/${sy}, 0/0)`,
    );
  }
  return lines.join('\n');
}

function prettifyMathText(raw: string): string {
  return raw
    .replace(/\bpi\b/g, 'π')
    .replace(/\*/g, ' · ');
}

export function compileFreeFormulaModel(params: {
  code: string;
  title: string;
  durationSec: number;
  subtitle?: string;
}): { model: CompiledFormulaModel | null; error: string | null } {
  const { code, title, durationSec, subtitle = 'Fórmula Libre' } = params;
  const program = compileMathFormulaProgram(code);
  if (program.error) {
    return { model: null, error: program.error };
  }

  const mSpanMatch = code.match(/\bm\s*=\s*mod\([^,]*\(x\s*\+\s*(\d+(?:\.\d+)?)\)/i);
  const parsedHalfSpan = mSpanMatch ? parseFloat(mSpanMatch[1]) : 8;
  const halfSpanX =
    Number.isFinite(parsedHalfSpan) && parsedHalfSpan >= 4 && parsedHalfSpan <= 36 ? parsedHalfSpan : 8;
  const totalBeats = halfSpanX * 2;
  const effectiveDuration = Math.max(3, Math.min(30, durationSec));
  const bpm = Number(((totalBeats * 60) / effectiveDuration).toFixed(1));

  // Measure typical magnitude across [-halfSpanX, halfSpanX] while ignoring tangent vertical blowups
  const magnitudes: number[] = [];
  for (let i = 0; i <= 240; i++) {
    const x = -halfSpanX + (i / 240) * totalBeats;
    const v1 = program.evalMain(x);
    const v2 = program.evalSecondary(x);
    if (v1 !== null && Math.abs(v1) < 35) magnitudes.push(Math.abs(v1));
    if (v2 !== null && Math.abs(v2) < 35) magnitudes.push(Math.abs(v2));
  }
  magnitudes.sort((a, b) => a - b);
  const p92 = magnitudes.length > 0 ? magnitudes[Math.floor(magnitudes.length * 0.92)] : 4;
  // Preserve 1:1 graph coordinate when comfortably inside vertical view, else scale smoothly
  const scaleY = p92 > 4.6 ? Number((p92 / 4.0).toFixed(2)) : 1.0;

  const evalY = (x: number): number | null => {
    const raw = program.evalMain(x);
    if (raw === null) return null;
    return raw / scaleY;
  };

  const evalY2 = (x: number): number | null => {
    const raw = program.evalSecondary(x);
    if (raw === null) return null;
    return raw / scaleY;
  };

  const evalStateAt = (x: number): FormulaEvalState => {
    const trace: EvalTraceContext = { activeSpans: new Set<number>() };
    const yVal = program.evalMain(x, trace);
    const y2Val = program.evalSecondary(x, trace);
    const stepPos = 2 * (x + halfSpanX);
    const stepIndex = Math.max(0, Math.min(31, Math.floor(stepPos)));
    return {
      stepPos,
      stepIndex,
      v: stepPos - Math.floor(stepPos),
      melodyActive: yVal !== null,
      melodyCode: yVal !== null ? Math.round(yVal * 10) : 0,
      chunkIndex: Math.floor(stepIndex / 8),
      bassSpanIndex: -1,
      bassActive: y2Val !== null,
      bassCode: y2Val !== null ? Math.round(y2Val * 10) : 0,
      activeSpanIds: trace.activeSpans,
    };
  };

  const getFormulaLinesAt = (_state: FormulaEvalState): FormulaLine[] => {
    const maxDisplayStmts = 8;
    const stmts = program.statements.slice(0, maxDisplayStmts);
    return stmts.map((stmt, stmtIdx) => {
      const lhsPrefix = stmt.paramName
        ? `${stmt.targetName}(${stmt.paramName}) = `
        : stmt.rawLine.includes('=')
          ? `${stmt.targetName === 'y2' ? 'y₂' : stmt.targetName} = `
          : 'y = ';

      const tokens: FormulaToken[] = [{ text: lhsPrefix, isActive: () => false }];

      // Pick innermost leaf spans (so nested piecewise highlights the active inner branch, not the whole outer expression)
      const leafSpans = stmt.branchSpans.filter(
        (sp) =>
          sp.end > sp.start &&
          !stmt.branchSpans.some(
            (other) =>
              other !== sp &&
              other.start >= sp.start &&
              other.end <= sp.end &&
              (other.start > sp.start || other.end < sp.end),
          ),
      );
      const sorted = [...leafSpans].sort((a, b) => a.start - b.start || (a.end - a.start) - (b.end - b.start));
      const disjoint: typeof sorted = [];
      let cursor = 0;
      for (const sp of sorted) {
        if (sp.start >= cursor && sp.end > sp.start) {
          disjoint.push(sp);
          cursor = sp.end;
        }
      }

      const rhs = stmt.rhsText.trimStart();
      const leadTrim = stmt.rhsText.length - rhs.length;
      let textCursor = leadTrim;
      const stmtKeyOffset = stmtIdx * 1000;

      for (const sp of disjoint) {
        if (sp.start > textCursor) {
          tokens.push({
            text: prettifyMathText(stmt.rhsText.slice(textCursor, sp.start)),
            isActive: () => false,
          });
        }
        const spanText = prettifyMathText(stmt.rhsText.slice(sp.start, sp.end));
        const expectedId = stmtKeyOffset + sp.spanId;
        tokens.push({
          text: spanText,
          isActive: (s) => Boolean(s.activeSpanIds?.has(expectedId)),
        });
        textCursor = sp.end;
      }

      if (textCursor < stmt.rhsText.length) {
        tokens.push({
          text: prettifyMathText(stmt.rhsText.slice(textCursor)),
          isActive: () => false,
        });
      }

      return { id: `stmt-${stmtIdx}`, tokens };
    });
  };

  const syntheticScore: SoundScore = {
    id: `formula_${Date.now()}`,
    title,
    subtitle,
    sourceKind: 'formula',
    sourceName: subtitle,
    bpm,
    stepsPerBeat: 2,
    totalSteps: 32,
    melodyMidi: new Array(32).fill(null),
    bassSpans: [],
    baseMidiRef: 60,
    scaleLabel: 'Fórmula Libre',
  };

  const model: CompiledFormulaModel = {
    kind: 'formula',
    score: syntheticScore,
    totalBeats,
    halfSpanX,
    scaleY,
    drumMode: 'off',
    chunks: [],
    melodyBaseShift: 0,
    evalY,
    evalY2,
    evalRawY: (x) => program.evalMain(x),
    evalRawY2: (x) => program.evalSecondary(x),
    evalStateAt,
    getFormulaLinesAt,
    getStepRangeX: (stepIndex) => ({
      xStart: stepIndex / 2 - halfSpanX,
      xEnd: (stepIndex + 1) / 2 - halfSpanX,
    }),
    timeToX: (timeSec) => -halfSpanX + Math.max(0, Math.min(1, timeSec / effectiveDuration)) * totalBeats,
    getDurationSec: () => effectiveDuration,
  };

  return { model, error: null };
}
