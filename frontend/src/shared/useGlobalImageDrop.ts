import { useEffect, useRef, useState } from 'react';
import { extractDroppedImage, unwrapClientImageUrl } from './dropHelper';

function hasSupportedDragPayload(dt: DataTransfer | null): boolean {
  if (!dt) return false;
  const types = Array.from(dt.types || []);
  return types.some((t) => t === 'Files' || t === 'text/uri-list' || t === 'text/html');
}

export function useGlobalImageDrop(params: {
  enabled?: boolean;
  onFile: (file: File) => Promise<void> | void;
  onUrl?: (url: string) => Promise<void> | void;
  ignoreUrlInputId?: string;
}): {
  isDraggingOver: boolean;
  dropError: string | null;
  clearDropError: () => void;
  setDropError: (msg: string | null) => void;
} {
  const { enabled = true, onFile, onUrl, ignoreUrlInputId } = params;
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const onFileRef = useRef(onFile);
  const onUrlRef = useRef(onUrl);
  onFileRef.current = onFile;
  onUrlRef.current = onUrl;

  useEffect(() => {
    if (!enabled) {
      setIsDraggingOver(false);
      return undefined;
    }

    const onPaste = (e: ClipboardEvent) => {
      const dt = e.clipboardData;
      if (!dt) return;

      // 1. Direct file copy (e.g. Finder Cmd+C on an image file)
      if (dt.files && dt.files.length > 0) {
        for (const file of Array.from(dt.files)) {
          if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(file.name)) {
            e.preventDefault();
            setDropError(null);
            Promise.resolve(onFileRef.current(file)).catch(() => {
              setDropError('No se pudo leer la imagen del portapapeles.');
            });
            return;
          }
        }
      }

      // 2. Clipboard image bitmap / screenshot / browser "Copy Image"
      if (dt.items) {
        for (const item of Array.from(dt.items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              setDropError(null);
              Promise.resolve(onFileRef.current(file)).catch(() => {
                setDropError('No se pudo leer la imagen del portapapeles.');
              });
              return;
            }
          }
        }
      }

      // 3. URL or <img src="..."> from clipboard (never hijack typing inside inputs/textareas)
      if (onUrlRef.current) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isIgnoredInput = Boolean(ignoreUrlInputId && activeEl?.id === ignoreUrlInputId);
        const isTextInput =
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.isContentEditable ||
            isIgnoredInput);
        if (isTextInput) return;

        const html = dt.getData('text/html');
        if (html) {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const imgSrc = doc.querySelector('img[src]')?.getAttribute('src')?.trim();
          if (imgSrc && /^(https?:\/\/|data:image\/)/i.test(imgSrc)) {
            const clean = unwrapClientImageUrl(imgSrc);
            if (!clean) {
              setDropError('El enlace pegado no es válido o fue bloqueado por seguridad.');
              return;
            }
            e.preventDefault();
            setDropError(null);
            Promise.resolve(onUrlRef.current(clean)).catch(() => {
              setDropError('El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.');
            });
            return;
          }
        }

        const txt = dt.getData('text/plain')?.trim() || dt.getData('text')?.trim();
        if (txt && /^(https?:\/\/|data:image\/)/i.test(txt)) {
          const clean = unwrapClientImageUrl(txt);
          if (!clean) {
            setDropError('El enlace pegado no es válido o fue bloqueado por seguridad.');
            return;
          }
          e.preventDefault();
          setDropError(null);
          Promise.resolve(onUrlRef.current(clean)).catch(() => {
            setDropError('El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.');
          });
        }
      }
    };

    let dragCounter = 0;

    const resetDrag = () => {
      dragCounter = 0;
      setIsDraggingOver(false);
    };

    const onDragEnter = (e: DragEvent) => {
      if (!hasSupportedDragPayload(e.dataTransfer)) return;
      e.preventDefault();
      dragCounter++;
      setIsDraggingOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasSupportedDragPayload(e.dataTransfer)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setIsDraggingOver(true);
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasSupportedDragPayload(e.dataTransfer) && dragCounter === 0) return;
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) {
        setIsDraggingOver(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      const dt = e.dataTransfer;
      if (!hasSupportedDragPayload(dt) && dragCounter === 0) return;
      e.preventDefault();
      resetDrag();
      setDropError(null);
      const { file, url } = extractDroppedImage(dt);
      if (file) {
        Promise.resolve(onFileRef.current(file)).catch(() => {
          setDropError('No se pudo leer esa imagen.');
        });
        return;
      }
      if (url && onUrlRef.current) {
        Promise.resolve(onUrlRef.current(url)).catch(() => {
          setDropError('El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.');
        });
        return;
      }
      if (dt?.files && dt.files.length > 0) {
        setDropError('Formato no compatible. Suelta una imagen PNG, JPG, WebP o SVG.');
      }
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('blur', resetDrag);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('blur', resetDrag);
    };
  }, [enabled, ignoreUrlInputId]);

  return {
    isDraggingOver,
    dropError,
    clearDropError: () => setDropError(null),
    setDropError,
  };
}
