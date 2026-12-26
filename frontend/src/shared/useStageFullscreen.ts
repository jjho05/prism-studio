import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getActiveFullscreenEl(): Element | null {
  const fdoc = document as FullscreenDocument;
  return document.fullscreenElement || fdoc.webkitFullscreenElement || null;
}

export function useStageFullscreen(containerRef: RefObject<HTMLElement | null>) {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isFallbackFullscreen, setIsFallbackFullscreen] = useState(false);
  const attemptSeqRef = useRef(0);
  const wasNativeRef = useRef(false);

  const isFullscreen = isNativeFullscreen || isFallbackFullscreen;

  useEffect(() => {
    const syncNative = () => {
      const activeEl = getActiveFullscreenEl();
      const matches = Boolean(containerRef.current && activeEl === containerRef.current);
      const wasNative = wasNativeRef.current;
      wasNativeRef.current = matches;
      setIsNativeFullscreen(matches);
      if (matches || wasNative) {
        setIsFallbackFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', syncNative);
    document.addEventListener('webkitfullscreenchange', syncNative);
    return () => {
      document.removeEventListener('fullscreenchange', syncNative);
      document.removeEventListener('webkitfullscreenchange', syncNative);
    };
  }, [containerRef]);

  useEffect(() => {
    if (!isFallbackFullscreen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        attemptSeqRef.current++;
        setIsFallbackFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFallbackFullscreen]);

  const enterFullscreen = useCallback(async () => {
    const el = containerRef.current as FullscreenElement | null;
    if (!el) return;
    const myAttempt = ++attemptSeqRef.current;

    if (document.fullscreenEnabled !== false) {
      const reqMethod = el.requestFullscreen
        ? () => Promise.resolve(el.requestFullscreen!())
        : el.webkitRequestFullscreen
          ? () => Promise.resolve(el.webkitRequestFullscreen!())
          : null;

      if (reqMethod) {
        let timerId: number | undefined;
        try {
          // Embedded webviews / headless browsers can resolve to undefined OR hang indefinitely without entering :fullscreen
          await Promise.race([
            reqMethod(),
            new Promise<void>((resolve) => {
              timerId = window.setTimeout(resolve, 220);
            }),
          ]);
          if (attemptSeqRef.current !== myAttempt) return;
          if (getActiveFullscreenEl() === el) {
            return;
          }
        } catch {
          // Fall through to viewport CSS fullscreen fallback
        } finally {
          if (timerId !== undefined) window.clearTimeout(timerId);
        }
      }
    }

    if (attemptSeqRef.current !== myAttempt) return;
    setIsFallbackFullscreen(true);
  }, [containerRef]);

  const exitFullscreen = useCallback(async () => {
    attemptSeqRef.current++;
    setIsFallbackFullscreen(false);
    const fdoc = document as FullscreenDocument;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        return;
      }
      if (fdoc.webkitFullscreenElement && fdoc.webkitExitFullscreen) {
        await fdoc.webkitExitFullscreen();
      }
    } catch {
      // ignore exit errors
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen, isFullscreen]);

  return {
    isFullscreen,
    isFallbackFullscreen,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
  };
}
