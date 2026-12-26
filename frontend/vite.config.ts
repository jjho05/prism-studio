import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'youtu.be',
  'music.youtube.com',
  'youtube-nocookie.com',
]);

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const MAX_CONCURRENT_YT = 2;
const MAX_JSON_BODY_BYTES = 65_536;
const MAX_YT_INFO_STDOUT_BYTES = 8 * 1024 * 1024;
const DEV_CSP =
  "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' data: blob: https: http: ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none';";

let activeYtJobs = 0;

class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BadRequestError';
  }
}

class ExecAbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'ExecAbortedError';
  }
}

class ExecTimeoutError extends Error {
  constructor() {
    super('timeout');
    this.name = 'ExecTimeoutError';
  }
}

class OutputLimitError extends Error {
  constructor() {
    super('output limit exceeded');
    this.name = 'OutputLimitError';
  }
}

const EXTRA_BIN_DIRS = [
  '/Library/Frameworks/Python.framework/Versions/3.11/bin',
  '/opt/homebrew/bin',
  '/usr/local/bin',
  path.join(os.homedir(), '.local', 'bin'),
];

function findBinary(name: string): string | null {
  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of [...pathDirs, ...EXTRA_BIN_DIRS]) {
    const candidate = path.join(dir, name);
    try {
      const st = fs.statSync(candidate);
      if (!st.isFile()) continue;
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // continue searching
    }
  }
  return null;
}

function setApiSecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', DEV_CSP);
  res.setHeader('Cache-Control', 'no-store');
}

function extractCleanExecError(err: unknown, fallback: string): string {
  if (err instanceof ExecTimeoutError) {
    return 'Tiempo de espera agotado.';
  }
  if (err instanceof ExecAbortedError) {
    return 'Operación cancelada.';
  }
  if (err instanceof OutputLimitError) {
    return 'La respuesta del servicio excedió el límite permitido.';
  }
  if (err && typeof err === 'object') {
    const rec = err as { killed?: boolean; signal?: string; name?: unknown };
    if (rec.killed || rec.signal === 'SIGTERM' || rec.signal === 'SIGKILL' || rec.name === 'AbortError') {
      return 'Operación cancelada o tiempo de espera agotado.';
    }
  }
  return fallback;
}

function killProcessGroup(pid: number | undefined): void {
  if (!pid) return;
  try {
    if (process.platform !== 'win32') {
      process.kill(-pid, 'SIGKILL');
    } else {
      const killer = spawn('taskkill', ['/T', '/F', '/PID', String(pid)], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.on('error', () => {
        try {
          process.kill(pid, 'SIGKILL');
        } catch {
          // process already exited
        }
      });
      killer.unref();
    }
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // process group already exited
    }
  }
}

function runProcessWithGroupKill(
  command: string,
  args: string[],
  opts: {
    timeoutMs: number;
    captureStdout?: boolean;
    maxStdoutBytes?: number;
    signal?: AbortSignal;
  },
): Promise<{ stdout: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new ExecAbortedError());
      return;
    }

    const child = spawn(command, args, {
      stdio: ['ignore', opts.captureStdout ? 'pipe' : 'ignore', 'ignore'],
      detached: process.platform !== 'win32',
    });

    let settled = false;
    let exited = false;
    let terminating = false;
    let pendingErr: Error | null = null;
    let closeWaitTimer: ReturnType<typeof setTimeout> | null = null;
    let stdoutBytes = 0;
    const chunks: Buffer[] = [];

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (closeWaitTimer) {
        clearTimeout(closeWaitTimer);
        closeWaitTimer = null;
      }
      opts.signal?.removeEventListener('abort', onAbort);
      fn();
    };

    const terminate = (err: Error) => {
      if (terminating || settled) return;
      terminating = true;
      pendingErr = err;
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      if (child.stdout && !child.stdout.destroyed) {
        child.stdout.destroy();
      }
      if (exited) {
        finish(() => reject(err));
        return;
      }
      killProcessGroup(child.pid);
      closeWaitTimer = setTimeout(() => {
        finish(() => reject(err));
      }, 2000);
    };

    const onAbort = () => terminate(new ExecAbortedError());
    const timer = setTimeout(() => terminate(new ExecTimeoutError()), opts.timeoutMs);
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    if (opts.captureStdout && child.stdout) {
      const limit = opts.maxStdoutBytes ?? MAX_YT_INFO_STDOUT_BYTES;
      child.stdout.on('data', (chunk: Buffer) => {
        if (terminating || settled) return;
        stdoutBytes += chunk.length;
        if (stdoutBytes > limit) {
          terminate(new OutputLimitError());
          return;
        }
        chunks.push(chunk);
      });
    }

    child.once('error', () => {
      exited = true;
      finish(() => reject(pendingErr ?? new Error('spawn_error')));
    });

    child.once('close', (code) => {
      exited = true;
      if (pendingErr) {
        finish(() => reject(pendingErr!));
        return;
      }
      finish(() => {
        if (code !== 0) {
          reject(new Error('nonzero_exit'));
          return;
        }
        resolve({
          stdout: opts.captureStdout ? Buffer.concat(chunks).toString('utf8') : '',
          code,
        });
      });
    });
  });
}

function validateYoutubeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    throw new BadRequestError('URL vacía o demasiado larga.');
  }
  if (trimmed.includes('\\')) {
    throw new BadRequestError('La URL contiene caracteres no permitidos.');
  }
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code < 32 || code === 127) {
      throw new BadRequestError('La URL contiene caracteres no permitidos.');
    }
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestError('URL inválida.');
  }
  if (parsed.protocol !== 'https:') {
    throw new BadRequestError('El enlace debe comenzar con https://.');
  }
  const authority = trimmed.slice('https://'.length).split(/[/?#]/, 1)[0];
  if (authority.includes('@') || parsed.username || parsed.password || parsed.port) {
    throw new BadRequestError('No se permiten credenciales ni puertos personalizados en la URL.');
  }
  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);
  else if (host.startsWith('m.')) host = host.slice(2);
  if (!ALLOWED_YT_HOSTS.has(host)) {
    throw new BadRequestError('Solo se permiten enlaces válidos de YouTube o youtu.be.');
  }
  let decodedPath = parsed.pathname;
  for (let i = 0; i < 3; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decodedPath);
    } catch {
      break;
    }
    if (next === decodedPath) break;
    decodedPath = next;
  }
  const collapsedPath = decodedPath.replace(/\/+/g, '/').toLowerCase();
  if (collapsedPath.startsWith('/redirect')) {
    throw new BadRequestError('No se permiten enlaces de redirección de YouTube.');
  }
  return parsed.href;
}

function parseLocalHostHeader(hostHdr: string): URL | null {
  if (!hostHdr || /[\s/\\@?#]/.test(hostHdr)) return null;
  let parsed: URL;
  try {
    parsed = new URL(`http://${hostHdr}`);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== 'http:' ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    return null;
  }
  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  }
  if (!ALLOWED_LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }
  return parsed;
}

function validateLocalApiRequest(req: IncomingMessage, res: ServerResponse, requireJson: boolean): boolean {
  const hostHdr = String(req.headers.host || '').trim().toLowerCase();
  const parsedHost = parseLocalHostHeader(hostHdr);
  if (!parsedHost) {
    sendJson(res, 403, { ok: false, error: 'Host no permitido.' });
    return false;
  }
  const sfs = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (sfs && sfs !== 'same-origin' && sfs !== 'none') {
    sendJson(res, 403, { ok: false, error: 'Origen no permitido.' });
    return false;
  }
  const origin = String(req.headers.origin || '').trim().toLowerCase();
  if (origin) {
    try {
      const po = new URL(origin);
      const oh = po.hostname.toLowerCase();
      if (
        po.protocol !== 'http:' ||
        !ALLOWED_LOCAL_HOSTS.has(oh) ||
        po.host.toLowerCase() !== parsedHost.host.toLowerCase()
      ) {
        sendJson(res, 403, { ok: false, error: 'Origen cruzado bloqueado.' });
        return false;
      }
    } catch {
      sendJson(res, 403, { ok: false, error: 'Origen inválido.' });
      return false;
    }
  }
  if (requireJson) {
    const ctype = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (ctype !== 'application/json') {
      sendJson(res, 415, { ok: false, error: 'Se requiere Content-Type: application/json.' });
      return false;
    }
  }
  return true;
}

function formatSectionTs(seconds: number): string {
  const totalMs = Math.round(Math.max(0, seconds) * 1000);
  const hrs = Math.floor(totalMs / 3_600_000);
  const rem = totalMs % 3_600_000;
  const mins = Math.floor(rem / 60_000);
  const secRem = rem % 60_000;
  const secs = Math.floor(secRem / 1000);
  const ms = secRem % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.statusCode = status;
  setApiSecurityHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(body.length));
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_JSON_BODY_BYTES) {
      throw new BadRequestError('Cuerpo JSON demasiado grande.');
    }
    chunks.push(buf);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BadRequestError('JSON inválido.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new BadRequestError('Se esperaba un objeto JSON.');
  }
  return parsed as Record<string, unknown>;
}

function tryAcquireYtSlot(): (() => void) | null {
  if (activeYtJobs >= MAX_CONCURRENT_YT) return null;
  activeYtJobs += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeYtJobs = Math.max(0, activeYtJobs - 1);
  };
}

function rootToAppHtmlPlugin(): Plugin {
  return {
    name: 'root-to-app-html',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const reqPath = (req.url || '').split('?')[0];

        if (reqPath === '/api/yt-status') {
          if (!validateLocalApiRequest(req, res, false)) return;
          if (req.method !== 'GET') {
            res.setHeader('Allow', 'GET');
            sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
            return;
          }
          const ytDlp = findBinary('yt-dlp');
          const ffmpeg = findBinary('ffmpeg');
          sendJson(res, 200, {
            ok: Boolean(ytDlp && ffmpeg),
            ytDlp: Boolean(ytDlp),
            ffmpeg: Boolean(ffmpeg),
          });
          return;
        }

        if (reqPath === '/api/yt-info') {
          if (req.method !== 'POST') {
            if (!validateLocalApiRequest(req, res, false)) return;
            res.setHeader('Allow', 'POST');
            sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
            return;
          }
          if (!validateLocalApiRequest(req, res, true)) return;
          const ytDlp = findBinary('yt-dlp');
          if (!ytDlp) {
            sendJson(res, 503, { ok: false, error: 'No se encontró yt-dlp en este equipo.' });
            return;
          }
          let url: string;
          try {
            const body = await readJsonBody(req);
            if (typeof body.url !== 'string') {
              throw new BadRequestError('URL inválida.');
            }
            url = validateYoutubeUrl(body.url);
          } catch (err) {
            if (!res.writableEnded) {
              const error = err instanceof BadRequestError ? err.message : 'Cuerpo JSON inválido.';
              sendJson(res, 400, { ok: false, error });
            }
            return;
          }
          const releaseSlot = tryAcquireYtSlot();
          if (!releaseSlot) {
            sendJson(res, 429, {
              ok: false,
              error: 'Hay otra consulta de YouTube en curso. Espera un momento.',
            });
            return;
          }
          const reqAbort = new AbortController();
          res.on('close', () => {
            if (!res.writableEnded) reqAbort.abort();
          });
          try {
            const { stdout } = await runProcessWithGroupKill(
              ytDlp,
              [
                '--ignore-config',
                '--no-exec',
                '--use-extractors',
                'youtube',
                '--socket-timeout',
                '15',
                '--dump-single-json',
                '--no-playlist',
                '--no-warnings',
                '--',
                url,
              ],
              {
                timeoutMs: 30000,
                captureStdout: true,
                maxStdoutBytes: MAX_YT_INFO_STDOUT_BYTES,
                signal: reqAbort.signal,
              },
            );
            const infoRaw: unknown = JSON.parse(stdout);
            if (!infoRaw || typeof infoRaw !== 'object' || Array.isArray(infoRaw)) {
              throw new Error('invalid_metadata');
            }
            const info = infoRaw as Record<string, unknown>;
            const rawDur =
              typeof info.duration === 'number' || typeof info.duration === 'string'
                ? Number(info.duration)
                : 0;
            if (!res.writableEnded) {
              sendJson(res, 200, {
                ok: true,
                title: String(info.title || 'YouTube Audio'),
                duration: Number.isFinite(rawDur) && rawDur >= 0 ? rawDur : 0,
                uploader: String(info.uploader || info.channel || ''),
              });
            }
          } catch (err) {
            if (!res.writableEnded) {
              const status =
                err instanceof BadRequestError
                  ? 400
                  : err instanceof ExecTimeoutError
                    ? 504
                    : 422;
              const error =
                err instanceof BadRequestError
                  ? err.message
                  : extractCleanExecError(err, 'Error consultando YouTube.');
              sendJson(res, status, { ok: false, error });
            }
          } finally {
            releaseSlot();
          }
          return;
        }

        if (reqPath === '/api/yt-audio') {
          if (req.method !== 'POST') {
            if (!validateLocalApiRequest(req, res, false)) return;
            res.setHeader('Allow', 'POST');
            sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
            return;
          }
          if (!validateLocalApiRequest(req, res, true)) return;
          const ytDlp = findBinary('yt-dlp');
          const ffmpeg = findBinary('ffmpeg');
          if (!ytDlp || !ffmpeg) {
            sendJson(res, 503, {
              ok: false,
              error: 'Se requieren yt-dlp y ffmpeg instalados para extraer audio de YouTube.',
            });
            return;
          }
          let url: string;
          let startSec: number;
          let durationSec: number;
          try {
            const body = await readJsonBody(req);
            if (typeof body.url !== 'string') {
              throw new BadRequestError('URL inválida.');
            }
            url = validateYoutubeUrl(body.url);
            const rawStart = body.startSec === undefined ? 0 : body.startSec;
            const rawDur = body.durationSec === undefined ? 16 : body.durationSec;
            if (typeof rawStart !== 'number' || !Number.isFinite(rawStart)) {
              throw new BadRequestError('startSec debe ser un número finito.');
            }
            if (typeof rawDur !== 'number' || !Number.isFinite(rawDur)) {
              throw new BadRequestError('durationSec debe ser un número finito.');
            }
            startSec = Math.max(0, Math.min(36000, rawStart));
            durationSec = Math.max(4, Math.min(35, rawDur));
          } catch (err) {
            if (!res.writableEnded) {
              const error = err instanceof BadRequestError ? err.message : 'Cuerpo JSON inválido.';
              sendJson(res, 400, { ok: false, error });
            }
            return;
          }
          const releaseSlot = tryAcquireYtSlot();
          if (!releaseSlot) {
            sendJson(res, 429, {
              ok: false,
              error: 'Hay otra extracción de YouTube en curso. Espera un momento.',
            });
            return;
          }
          const reqAbort = new AbortController();
          res.on('close', () => {
            if (!res.writableEnded) reqAbort.abort();
          });
          const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism_yt_'));
          let cleaned = false;
          let streamed = false;
          const cleanupTmp = () => {
            if (cleaned) return;
            cleaned = true;
            fs.rmSync(tmpDir, { recursive: true, force: true });
          };
          try {
            const sectionArg = `*${formatSectionTs(startSec)}-${formatSectionTs(startSec + durationSec)}`;
            const outTpl = path.join(tmpDir, 'src.%(ext)s');

            await runProcessWithGroupKill(
              ytDlp,
              [
                '--ignore-config',
                '--no-exec',
                '--use-extractors',
                'youtube',
                '--max-filesize',
                '60M',
                '--socket-timeout',
                '15',
                '--no-playlist',
                '--no-warnings',
                '--force-keyframes-at-cuts',
                '--ffmpeg-location',
                path.dirname(ffmpeg),
                '-f',
                'bestaudio/best',
                '--download-sections',
                sectionArg,
                '-o',
                outTpl,
                '--',
                url,
              ],
              { timeoutMs: 75000, signal: reqAbort.signal },
            );

            const files = fs
              .readdirSync(tmpDir)
              .filter((f) => {
                if (
                  !f.startsWith('src.') ||
                  f.endsWith('.part') ||
                  f.endsWith('.ytdl') ||
                  f.includes('.temp.')
                ) {
                  return false;
                }
                try {
                  const full = path.join(tmpDir, f);
                  return !fs.lstatSync(full).isSymbolicLink() && fs.statSync(full).isFile();
                } catch {
                  return false;
                }
              })
              .sort();
            if (files.length === 0) {
              if (!res.writableEnded) {
                sendJson(res, 422, { ok: false, error: 'No se pudo descargar el fragmento de audio.' });
              }
              return;
            }

            const wavPath = path.join(tmpDir, 'clip.wav');
            await runProcessWithGroupKill(
              ffmpeg,
              [
                '-y',
                '-v',
                'error',
                '-protocol_whitelist',
                'file',
                '-i',
                path.join(tmpDir, files[0]),
                '-t',
                durationSec.toFixed(3),
                '-vn',
                '-ac',
                '2',
                '-ar',
                '44100',
                '-c:a',
                'pcm_s16le',
                wavPath,
              ],
              { timeoutMs: 35000, signal: reqAbort.signal },
            );

            if (res.writableEnded || reqAbort.signal.aborted) {
              return;
            }

            if (fs.lstatSync(wavPath).isSymbolicLink() || !fs.statSync(wavPath).isFile()) {
              sendJson(res, 500, { ok: false, error: 'Archivo de audio inválido.' });
              return;
            }
            const wavStat = fs.statSync(wavPath);
            res.statusCode = 200;
            setApiSecurityHeaders(res);
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Content-Length', String(wavStat.size));

            const stream = fs.createReadStream(wavPath);
            streamed = true;
            const onResClose = () => {
              if (!stream.destroyed) stream.destroy();
              cleanupTmp();
            };
            res.once('close', onResClose);
            stream.once('error', () => {
              res.off('close', onResClose);
              if (!res.headersSent && !res.writableEnded) {
                sendJson(res, 500, { ok: false, error: 'Error leyendo el audio generado.' });
              } else if (!res.writableEnded) {
                res.destroy();
              }
              cleanupTmp();
            });
            stream.once('close', () => {
              res.off('close', onResClose);
              cleanupTmp();
            });
            stream.pipe(res);
          } catch (err) {
            if (!res.headersSent && !res.writableEnded) {
              const status =
                err instanceof BadRequestError
                  ? 400
                  : err instanceof ExecTimeoutError
                    ? 504
                    : 422;
              const error =
                err instanceof BadRequestError
                  ? err.message
                  : extractCleanExecError(err, 'Error descargando audio de YouTube.');
              sendJson(res, status, { ok: false, error });
            }
          } finally {
            releaseSlot();
            if (!streamed) cleanupTmp();
          }
          return;
        }

        if (req.url === '/' || req.url?.startsWith('/?')) {
          res.setHeader('Content-Security-Policy', DEV_CSP);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('X-Frame-Options', 'DENY');
          res.setHeader('Referrer-Policy', 'no-referrer');
          req.url = '/app.html' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
        } else if (reqPath === '/app.html' || reqPath === '/index.html') {
          res.setHeader('Content-Security-Policy', DEV_CSP);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('X-Frame-Options', 'DENY');
          res.setHeader('Referrer-Policy', 'no-referrer');
        }
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!ctx.server) return html;
        return html.replace('</head>', '  <meta name="prism-yt-api" content="1" />\n  </head>');
      },
    },
  };
}

export default defineConfig({
  plugins: [
    rootToAppHtmlPlugin(),
    react(),
    viteSingleFile({
      removeViteModuleLoader: true,
      outputFileName: 'index.html',
    }),
  ],
  base: './',
  server: {
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': DEV_CSP,
    },
  },
  build: {
    outDir: '..',
    emptyOutDir: false,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 10000,
    rollupOptions: {
      input: 'app.html',
    },
  },
});
