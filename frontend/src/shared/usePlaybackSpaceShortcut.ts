import { useEffect, useRef } from 'react';

function isEditableElement(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    // Allow Space on range sliders (scrubber / parameter sliders) to toggle playback
    return type !== 'range';
  }
  if (el.isContentEditable) return true;
  const role = el.getAttribute('role');
  return role === 'textbox' || role === 'searchbox' || role === 'combobox';
}

function isInteractiveKeyboardControl(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === 'A' || tag === 'SUMMARY') return true;
  const role = el.getAttribute('role');
  if (
    role === 'menuitem' ||
    role === 'option' ||
    role === 'switch' ||
    role === 'checkbox' ||
    role === 'radio'
  ) {
    return true;
  }
  const isButtonLike = tag === 'BUTTON' || role === 'button' || role === 'tab';
  if (!isButtonLike) return false;
  // Preserve native Space activation only when the user intentionally tabbed via keyboard.
  // When clicked with the mouse (focus-visible is false), Space should toggle playback cleanly.
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

export function usePlaybackSpaceShortcut(opts: {
  enabled: boolean;
  onTogglePlay: () => void;
}): void {
  const { enabled, onTogglePlay } = opts;
  const handlerRef = useRef(onTogglePlay);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    handlerRef.current = onTogglePlay;
  }, [onTogglePlay]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!enabledRef.current) return;

      // Never intercept Space while a modal dialog is open
      if (document.querySelector('[aria-modal="true"], [role="dialog"]')) return;

      const target = (e.target instanceof HTMLElement ? e.target : document.activeElement) as HTMLElement | null;
      if (target) {
        if (isEditableElement(target)) return;
        const ce = target.closest('[contenteditable]');
        if (ce && (ce.getAttribute('contenteditable') || '').toLowerCase() !== 'false') return;
        if (isInteractiveKeyboardControl(target)) return;
      }

      e.preventDefault();
      handlerRef.current();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
