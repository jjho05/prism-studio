import { useEffect, useState } from 'react';
import { extractDroppedImage } from './dropHelper';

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

  useEffect(() => {
    if (!enabled) return;

    const onPaste = (e: ClipboardEvent) => {
      const dt = e.clipboardData;
      if (!dt) return;

      // 1. Direct file copy (e.g. Finder Cmd+C on an image file)
      if (dt.files && dt.files.length > 0) {
        for (const file of Array.from(dt.files)) {
          if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i.test(file.name)) {
            e.preventDefault();
            setDropError(null);
            Promise.resolve(onFile(file)).catch(() => {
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
              Promise.resolve(onFile(file)).catch(() => {
                setDropError('No se pudo leer la imagen del portapapeles.');
              });
              return;
            }
          }
        }
      }

      // 3. URL or <img src="..."> from clipboard (do not hijack normal typing inside inputs)
      if (onUrl) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isTextInput =
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.isContentEditable ||
            (ignoreUrlInputId && activeEl.id === ignoreUrlInputId));
        if (isTextInput) return;

        const html = dt.getData('text/html');
        if (html) {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const imgSrc = doc.querySelector('img[src]')?.getAttribute('src')?.trim();
          if (imgSrc && /^(https?:\/\/|data:image\/)/i.test(imgSrc)) {
            e.preventDefault();
            setDropError(null);
            Promise.resolve(onUrl(imgSrc)).catch(() => {
              setDropError('El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.');
            });
            return;
          }
        }

        const txt = dt.getData('text/plain')?.trim() || dt.getData('text')?.trim();
        if (txt && /^(https?:\/\/|data:image\/)/i.test(txt)) {
          e.preventDefault();
          setDropError(null);
          Promise.resolve(onUrl(txt)).catch(() => {
            setDropError('El enlace bloquea CORS; descarga la foto o pégala con Cmd/Ctrl+V.');
          });
        }
      }
    };

    let dragCounter = 0;

    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer) return;
      e.preventDefault();
      dragCounter++;
      setIsDraggingOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setIsDraggingOver(true);
    };

    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0 || e.relatedTarget === null) {
        dragCounter = 0;
        setIsDraggingOver(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDraggingOver(false);
      setDropError(null);
      const { file, url } = extractDroppedImage(e.dataTransfer);
      if (file) {
        Promise.resolve(onFile(file)).catch(() => {
          setDropError('No se pudo leer esa imagen.');
        });
        return;
      }
      if (url && onUrl) {
        Promise.resolve(onUrl(url)).catch(() => {
          setDropError('El enlace bloquea CORS; descarga la foto o pégala con Ctrl+V.');
        });
      }
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [enabled, ignoreUrlInputId, onFile, onUrl]);

  return {
    isDraggingOver,
    dropError,
    clearDropError: () => setDropError(null),
    setDropError,
  };
}
