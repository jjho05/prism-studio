import React, { useLayoutEffect, useRef } from 'react';
import { PlayIcon, PauseIcon } from '../../../shared/brandIcons';
import { useI18n } from '../../../shared/i18nContext';
import type { SoundFuncStudioEngine } from '../engine/studioEngine';
import { trSoundFunc, trSoundFuncDyn } from '../i18n';
import type { SoundScore } from '../types/soundfunc';

const NOTE_LABELS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export function formatMidiNoteName(midi: number | null | undefined): string {
  if (midi === null || midi === undefined || !Number.isFinite(midi)) return '—';
  const rounded = Math.round(midi);
  const name = NOTE_LABELS[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

interface PianoRollEditorProps {
  engine: SoundFuncStudioEngine;
  score: SoundScore;
  playing: boolean;
  disabled?: boolean;
}

export const PianoRollEditor: React.FC<PianoRollEditorProps> = ({
  engine,
  score,
  playing,
  disabled = false,
}) => {
  const { locale } = useI18n();
  const tx = (s: string) => trSoundFunc(s, locale);
  const td = (s: string) => trSoundFuncDyn(s, locale);
  const isEn = locale === 'en';
  const gridRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    let prevStep = -1;
    const clearStep = (step: number) => {
      if (step < 0) return;
      grid.querySelector(`[data-sf-step-head="${step}"]`)?.classList.remove('is-current');
      grid.querySelectorAll(`[data-sf-step-cell="${step}"]`).forEach((el) => {
        el.classList.remove('is-now');
      });
    };
    const unsub = engine.subscribeProgress((p) => {
      if (p.currentStep === prevStep) return;
      clearStep(prevStep);
      prevStep = p.currentStep;
      if (prevStep < 0) return;
      grid.querySelector(`[data-sf-step-head="${prevStep}"]`)?.classList.add('is-current');
      grid.querySelectorAll(`[data-sf-step-cell="${prevStep}"]`).forEach((el) => {
        el.classList.add('is-now');
      });
    });
    return () => {
      unsub();
      clearStep(prevStep);
    };
  }, [engine, score]);
  const activeNotes = score.melodyMidi.filter((n): n is number => n !== null);
  let rawMin = 60;
  let rawMax = 76;
  if (activeNotes.length > 0) {
    rawMin = Infinity;
    rawMax = -Infinity;
    for (const n of activeNotes) {
      if (n < rawMin) rawMin = n;
      if (n > rawMax) rawMax = n;
    }
  }
  const minPitch = Math.max(24, Math.min(rawMin - 2, 60));
  const maxPitch = Math.min(108, Math.max(rawMax + 2, minPitch + 15));

  const pitchRows: number[] = [];
  for (let p = maxPitch; p >= minPitch; p--) {
    pitchRows.push(p);
  }

  return (
    <div className="sf-pianoroll-wrap" aria-label={tx('Editor interactivo de notas')}>
      <div className="sf-pianoroll-head">
        <div className="sf-pianoroll-title-row">
          <strong>Piano Roll · {td(score.subtitle)}</strong>
          <span className="macos-meta-label">
            {score.bpm} BPM · {score.totalSteps} {tx('pasos')} · {td(score.scaleLabel)}
          </span>
        </div>
        <div className="sf-pianoroll-actions">
          <button
            type="button"
            className="macos-btn macos-btn-xs is-accent"
            disabled={disabled}
            onClick={() => engine.togglePlay()}
          >
            {playing ? <PauseIcon size={11} /> : <PlayIcon size={11} />}
            <span>{playing ? tx('Pausar') : tx('Escuchar')}</span>
          </button>
          <button
            type="button"
            className="macos-btn macos-btn-xs"
            disabled={disabled}
            onClick={() => engine.setViewTab('simulation')}
          >
            {tx('Ver Gráfica')}
          </button>
        </div>
      </div>

      <p className="sf-pianoroll-hint">
        {isEn ? (
          <>
            Click any cell to toggle or move a melody note (<code>y</code>). Click an active note to mute it (<code>0/0</code>). Below you can tune the bass line (<code>y₂</code>).
          </>
        ) : (
          <>
            Haz clic en cualquier celda para activar o mover una nota de melodía (<code>y</code>). Clic sobre una nota activa para silenciarla (<code>0/0</code>). Abajo puedes afinar el bajo (<code>y₂</code>).
          </>
        )}
      </p>

      <div className="sf-pianoroll-scroll">
        <div
          ref={gridRef}
          className="sf-pianoroll-grid"
          style={{ '--sf-steps': score.totalSteps } as React.CSSProperties}
        >
          {/* Step header numbers */}
          <div className="sf-pr-corner">{tx('Nota')}</div>
          {score.melodyMidi.map((_, sIdx) => (
            <button
              key={`h-${sIdx}`}
              type="button"
              data-sf-step-head={sIdx}
              disabled={disabled}
              className={`sf-pr-step-head ${sIdx % (score.stepsPerBeat * 4) === 0 ? 'is-bar' : ''}`}
              title={isEn ? `Jump to step ${sIdx + 1}` : `Ir al paso ${sIdx + 1}`}
              onClick={() => {
                const stepsPerSec = (score.bpm * score.stepsPerBeat) / 60;
                engine.seek((sIdx + 0.05) / stepsPerSec);
              }}
            >
              {sIdx + 1}
            </button>
          ))}

          {/* Pitch lanes */}
          {pitchRows.map((midi) => {
            const pc = ((midi % 12) + 12) % 12;
            const isSharp = pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
            const label = formatMidiNoteName(midi);
            return (
              <React.Fragment key={`row-${midi}`}>
                <div className={`sf-pr-key ${isSharp ? 'is-sharp' : ''} ${pc === 0 ? 'is-c' : ''}`}>
                  {label}
                </div>
                {score.melodyMidi.map((stepMidi, sIdx) => {
                  const isActive = stepMidi === midi;
                  return (
                    <button
                      key={`c-${midi}-${sIdx}`}
                      type="button"
                      data-sf-step-cell={sIdx}
                      disabled={disabled}
                      className={`sf-pr-cell ${isSharp ? 'is-sharp-row' : ''} ${isActive ? 'is-note-on' : ''} ${sIdx % score.stepsPerBeat === 0 ? 'is-beat' : ''}`}
                      aria-label={isEn ? `Step ${sIdx + 1}, note ${label}` : `Paso ${sIdx + 1}, nota ${label}`}
                      aria-pressed={isActive}
                      onClick={() => engine.setMelodyStep(sIdx, isActive ? null : midi)}
                    />
                  );
                })}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Bass track quick tuner */}
      <div className="sf-bass-strip">
        <div className="sf-bass-strip-label">{tx('Bajo (y₂ / B):')}</div>
        <div className="sf-bass-pills">
          {score.bassSpans.map((sp, i) => (
            <div key={`b-${sp.startStep}-${i}`} className="sf-bass-pill">
              <button
                type="button"
                className="sf-bass-nudge"
                disabled={disabled}
                title={tx('Bajar 1 semitono')}
                onClick={() => engine.shiftBassSpanMidi(i, -1)}
              >
                −
              </button>
              <span className="sf-bass-note">
                {formatMidiNoteName(sp.midi)} <small>({isEn ? 's' : 'p'}{sp.startStep + 1}–{sp.endStep})</small>
              </span>
              <button
                type="button"
                className="sf-bass-nudge"
                disabled={disabled}
                title={tx('Subir 1 semitono')}
                onClick={() => engine.shiftBassSpanMidi(i, 1)}
              >
                +
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
