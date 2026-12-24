const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|avif|ico)$/i;

const SAFE_IMAGE_URL_RE = /^(https?:\/\/|data:image\/)/i;
const MAX_SOURCE_DIM = 4096;

function sanitizeCandidateUrl(candidate: string): string | null {
  const clean = candidate.trim();
  if (!clean) return null;
  return SAFE_IMAGE_URL_RE.test(clean) ? clean : null;
}

export function unwrapClientImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^data:image\//i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const scheme = parsed.protocol.toLowerCase();
    if (scheme !== 'http:' && scheme !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    const isGoogle = host === 'google.com' || host.endsWith('.google.com') || /^([a-z0-9-]+\.)*google\.[a-z.]{2,6}$/.test(host);
    if (isGoogle && (parsed.pathname === '/imgres' || parsed.pathname === '/url')) {
      const candidate =
        parsed.searchParams.get('imgurl') ||
        parsed.searchParams.get('url') ||
        parsed.searchParams.get('q');
      if (candidate) {
        const safe = sanitizeCandidateUrl(candidate);
        if (safe) return safe;
      }
    }
    if ((host === 'bing.com' || host.endsWith('.bing.com')) && parsed.pathname.includes('/images/')) {
      const mediaUrl = parsed.searchParams.get('mediaurl');
      if (mediaUrl) {
        const safe = sanitizeCandidateUrl(mediaUrl);
        if (safe) return safe;
      }
    }
    if ((host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) && parsed.searchParams.has('uddg')) {
      const target = parsed.searchParams.get('uddg');
      if (target) {
        const safe = sanitizeCandidateUrl(target);
        if (safe) return safe;
      }
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function isSupportedImageFile(file: File | null | undefined): file is File {
  if (!file) return false;
  if (file.type && file.type.startsWith('image/')) return true;
  return IMAGE_EXT_RE.test(file.name);
}

export function extractDroppedImage(dt: DataTransfer | null): { file?: File; url?: string } {
  if (!dt) return {};

  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      if (isSupportedImageFile(dt.files[i])) {
        return { file: dt.files[i] };
      }
    }
  }

  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (isSupportedImageFile(f)) return { file: f };
      }
    }
  }

  const html = dt.getData('text/html');
  if (html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const imgEl = doc.querySelector('img[src]') as HTMLImageElement | null;
    const src = imgEl?.getAttribute('src')?.trim();
    if (src) return { url: unwrapClientImageUrl(src) };
  }

  const uriList = dt.getData('text/uri-list');
  if (uriList) {
    const line = uriList
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#'));
    if (line) return { url: unwrapClientImageUrl(line) };
  }

  const plain = dt.getData('text/plain')?.trim();
  if (plain && (/^https?:\/\//i.test(plain) || /^data:image\//i.test(plain))) {
    return { url: unwrapClientImageUrl(plain) };
  }

  return {};
}

export function cloneSourceToCanvas(source: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
  const rawW =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const rawH =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  const maxDim = Math.max(1, rawW, rawH);
  const scale = maxDim > MAX_SOURCE_DIM ? MAX_SOURCE_DIM / maxDim : 1;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(rawW * scale));
  c.height = Math.max(1, Math.round(rawH * scale));
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0, c.width, c.height);
  }
  return c;
}

export async function readClipboardImageOrUrl(params: {
  onBlob: (blob: Blob, mimeType: string) => Promise<void> | void;
  onUrl?: (url: string) => Promise<void> | void;
  onError: (msg: string) => void;
}): Promise<void> {
  const { onBlob, onUrl, onError } = params;
  if (!navigator.clipboard?.read) {
    onError('Acceso al portapapeles restringido. Presiona Cmd/Ctrl + V directo sobre la ventana.');
    return;
  }
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imgType = item.types.find((t) => t.startsWith('image/'));
      if (imgType) {
        const blob = await item.getType(imgType);
        await onBlob(blob, imgType);
        return;
      }
    }
    if (onUrl && navigator.clipboard.readText) {
      const clipText = (await navigator.clipboard.readText()).trim();
      if (/^(https?:\/\/|data:image\/)/i.test(clipText)) {
        await onUrl(unwrapClientImageUrl(clipText));
        return;
      }
    }
    onError('No se encontró ninguna imagen ni enlace válido en el portapapeles.');
  } catch {
    onError('El navegador bloqueó el botón Pegar o no se pudo cargar el elemento. Prueba Cmd/Ctrl + V directo.');
  }
}
