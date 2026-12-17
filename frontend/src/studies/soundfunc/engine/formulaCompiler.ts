import type {
  CompiledFormulaModel,
  FormulaEvalState,
  FormulaLine,
  FormulaToken,
  SoundScore,
} from '../types/soundfunc';

function pad2(n: number): string {
  const clamped = Math.max(0, Math.min(99, Math.round(n)));
  return clamped < 10 ? `0${clamped}` : String(clamped);
}

function buildCompactChunks(score: SoundScore): {
  chunks: CompiledFormulaModel['chunks'];
  melodyCodes: number[];
  melodyBaseShift: number;
} {
  const codes = score.melodyMidi.map((midi) => {
    if (midi === null) return 0;
    return Math.max(1, Math.min(95, Math.round(midi - score.baseMidiRef)));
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
    // Trim leading zero cleanly just like Desmos integer notation (0913... -> 913...)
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
  };
}

export function compileSoundScore(score: SoundScore): CompiledFormulaModel {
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

    // Line 1: y = piecewise((v < 0.81), M(k) - 0.858 + 1.1 * exp(-18 * v), 0/0) / scaleY
    const lineY: FormulaLine = {
      id: 'y',
      tokens: [
        { text: 'y = piecewise((v < 0.81), ', isActive: () => false },
        {
          text: `M(k) - ${shiftStr} + 1.1 · exp(-18 · v)`,
          isActive: (s) => s.melodyActive,
        },
        { text: ', ', isActive: () => false },
        { text: '0/0', isActive: (s) => !s.melodyActive },
        { text: `) / ${syStr}`, isActive: () => false },
      ],
    };

    // Window bass spans cleanly around current bassSpanIndex (max 6 clauses shown for clarity)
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

    // Line 2: y2 = piecewise(t < piecewise(...), -B - 0.858 + (B + 8.858) * exp(-8 * t), 0/0) / scaleY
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
    y2Tokens.push({ text: `, 0/0) / ${syStr}`, isActive: () => false });
    const lineY2: FormulaLine = { id: 'y2', tokens: y2Tokens };

    // Line 3: m = mod(stepsPerBeat * (x + halfSpanX), totalSteps)
    const lineM: FormulaLine = {
      id: 'm',
      tokens: [
        { text: `m = mod(${stepsPerBeat} · (x + ${hStr}), ${totalSteps})`, isActive: () => false },
      ],
    };

    // Line 4: t = piecewise(...)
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
        isActive: (s) => s.bassSpanIndex === globalIdx,
      });
      if (localIdx < visibleSpans.length - 1) {
        tTokens.push({ text: ', ', isActive: () => false });
      }
    });
    if (spanEndIdx < totalSpans) tTokens.push({ text: ', …', isActive: () => false });
    tTokens.push({ text: ')', isActive: () => false });
    const lineT: FormulaLine = { id: 't', tokens: tTokens };

    // Line 5: B = piecewise(...)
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

    // Line 6: M(i) = mod(floor(piecewise(...)/10^(14 - 2·mod(i, 8))), 100)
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

    // Line 7: k & v definitions compact
    const kOffset = Math.round(halfSpanX * stepsPerBeat);
    const lineKV: FormulaLine = {
      id: 'kv',
      tokens: [
        { text: `k = floor(${stepsPerBeat} · x) + ${kOffset}    `, isActive: () => false },
        { text: `v = mod(${stepsPerBeat} · x, 1)`, isActive: (s) => s.melodyActive },
      ],
    };

    return [lineY, lineY2, lineM, lineT, lineB, lineMi, lineKV];
  };

  const getStepRangeX = (stepIndex: number) => ({
    xStart: stepIndex / stepsPerBeat - halfSpanX,
    xEnd: (stepIndex + 1) / stepsPerBeat - halfSpanX,
  });

  const getDurationSec = (): number => {
    const stepsPerSec = (score.bpm * stepsPerBeat) / 60;
    return Math.max(2, totalSteps / stepsPerSec);
  };

  const timeToX = (timeSec: number): number => {
    const dur = getDurationSec();
    const u = Math.max(0, Math.min(1, timeSec / dur));
    return -halfSpanX + u * totalBeats;
  };

  return {
    score,
    totalBeats,
    halfSpanX,
    scaleY,
    chunks,
    melodyBaseShift,
    evalY,
    evalY2,
    evalStateAt,
    getFormulaLinesAt,
    getStepRangeX,
    timeToX,
    getDurationSec,
  };
}
