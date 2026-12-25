import React, { useEffect, useId, useRef } from 'react';
import { CloseIcon } from './brandIcons';

export interface PendingSourceAction {
  kind: 'replace' | 'clear';
  label: string;
  execute: () => Promise<void> | void;
}

interface ConfirmReplaceModalProps {
  pending: PendingSourceAction | null;
  currentImageName: string;
  videoFormat: 'mp4' | 'mov' | 'webm';
  subjectNoun?: string;
  isBusy: boolean;
  onCancel: () => void;
  onDiscardAndContinue: () => void;
  onSavePngAndContinue: () => void;
  onExportVideoInstead: () => void;
}

/** Shared confirmation dialog protecting unsaved generated results before replacing or removing an image. */
export const ConfirmReplaceModal: React.FC<ConfirmReplaceModalProps> = ({
  pending,
  currentImageName,
  videoFormat,
  subjectNoun = 'simulación',
  isBusy,
  onCancel,
  onDiscardAndContinue,
  onSavePngAndContinue,
  onExportVideoInstead,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const isBusyRef = useRef(isBusy);
  const onCancelRef = useRef(onCancel);
  isBusyRef.current = isBusy;
  onCancelRef.current = onCancel;
  const isOpen = Boolean(pending);

  useEffect(() => {
    if (!isOpen) return undefined;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = (): HTMLElement[] => {
      if (!dialogRef.current) return [];
      return Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        if (!isBusyRef.current) {
          onCancelRef.current();
        }
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogRef.current?.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    // Capture phase ensures Escape closes the confirmation modal before background fullscreen handlers
    window.addEventListener('keydown', onKeyDown, true);
    const focusables = getFocusable();
    const primaryBtn = dialogRef.current?.querySelector<HTMLElement>('[data-primary-confirm="true"]');
    const targetFocus =
      primaryBtn && !primaryBtn.hasAttribute('disabled') ? primaryBtn : focusables[0] || dialogRef.current;
    targetFocus?.focus();

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [isOpen]);

  if (!pending) return null;

  const isClear = pending.kind === 'clear';
  const isImageSubject = subjectNoun === 'imagen';
  const title = isClear ? `¿Quitar la ${subjectNoun} actual?` : `¿Reemplazar la ${subjectNoun} actual?`;

  return (
    <div
      className="confirm-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="confirm-modal"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="confirm-modal-header">
          <div className="confirm-modal-title-wrap">
            <span className="confirm-modal-badge" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <line x1="12" y1="8" x2="12" y2="12.5" />
                <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <h2 id={titleId} className="confirm-modal-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="confirm-close-x"
            aria-label="Cerrar aviso"
            disabled={isBusy}
            onClick={onCancel}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <p id={descId} className="confirm-modal-desc">
          Ya generaste la {subjectNoun} de <strong>{currentImageName || (isImageSubject ? 'la imagen actual' : 'la pista actual')}</strong> y aún no has guardado PNG ni video.{' '}
          {isClear ? (
            isImageSubject ? (
              <>Si quitas la foto volverás al lienzo vacío y se perderá este resultado.</>
            ) : (
              <>Si quitas esta {subjectNoun} volverás al estado vacío y se perderá este resultado.</>
            )
          ) : (
            <>
              Si cargas <strong>{pending.label}</strong>, la {subjectNoun} anterior se reemplazará.
            </>
          )}
        </p>

        <div className="confirm-modal-actions">
          <button
            type="button"
            data-primary-confirm="true"
            className="macos-cta-btn is-primary"
            autoFocus
            disabled={isBusy}
            onClick={onSavePngAndContinue}
          >
            {isClear ? (isImageSubject ? 'Guardar PNG y quitar foto' : 'Guardar PNG y quitar') : 'Guardar PNG y continuar'}
          </button>

          <button
            type="button"
            className="btn btn-export-primary confirm-video-btn"
            disabled={isBusy}
            onClick={onExportVideoInstead}
          >
            Exportar {videoFormat.toUpperCase()} antes
          </button>

          <div className="confirm-modal-secondary-row">
            <button
              type="button"
              className="macos-btn is-danger-ghost"
              disabled={isBusy}
              onClick={onDiscardAndContinue}
            >
              {isClear ? 'Quitar sin guardar' : 'Reemplazar sin guardar'}
            </button>
            <button
              type="button"
              className="macos-btn"
              disabled={isBusy}
              onClick={onCancel}
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
