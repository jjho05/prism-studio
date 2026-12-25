import React, { useEffect, useId, useRef } from 'react';
import { CloseIcon } from './brandIcons';
import { useI18n } from './i18nContext';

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
  const { t, locale } = useI18n();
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
  const displaySubject =
    locale === 'en' && isImageSubject
      ? 'image'
      : locale === 'en' && subjectNoun === 'simulación'
        ? 'simulation'
        : locale === 'en' && subjectNoun === 'simulación 3D'
          ? '3D simulation'
          : locale === 'en' && subjectNoun === 'pintura 3D'
            ? '3D painting'
            : locale === 'en' && subjectNoun === 'macromural 3D'
              ? '3D macromural'
              : subjectNoun;
  const title = isClear
    ? t('confirm.titleClear', { subject: displaySubject })
    : t('confirm.titleReplace', { subject: displaySubject });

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
            aria-label={t('confirm.closeAria')}
            disabled={isBusy}
            onClick={onCancel}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <p id={descId} className="confirm-modal-desc">
          {t('confirm.bodyStart', { subject: displaySubject })}
          <strong>{currentImageName || (isImageSubject ? t('confirm.fallbackImage') : t('confirm.fallbackTrack'))}</strong>
          {t('confirm.bodyMid')}
          {isClear ? (
            isImageSubject ? (
              <>{t('confirm.clearImageBody')}</>
            ) : (
              <>{t('confirm.clearOtherBody', { subject: displaySubject })}</>
            )
          ) : (
            <>
              {t('confirm.replacePrefix')}
              <strong>{pending.label}</strong>
              {t('confirm.replaceSuffix', { subject: displaySubject })}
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
            {isClear
              ? isImageSubject
                ? t('confirm.savePngClearImage')
                : t('confirm.savePngClear')
              : t('confirm.savePngContinue')}
          </button>

          <button
            type="button"
            className="btn btn-export-primary confirm-video-btn"
            disabled={isBusy}
            onClick={onExportVideoInstead}
          >
            {t('confirm.exportVideoFirst', { fmt: videoFormat.toUpperCase() })}
          </button>

          <div className="confirm-modal-secondary-row">
            <button
              type="button"
              className="macos-btn is-danger-ghost"
              disabled={isBusy}
              onClick={onDiscardAndContinue}
            >
              {isClear ? t('confirm.discardClear') : t('confirm.discardReplace')}
            </button>
            <button
              type="button"
              className="macos-btn"
              disabled={isBusy}
              onClick={onCancel}
            >
              {t('confirm.cancel')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
