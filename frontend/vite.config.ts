import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const execFileAsync = promisify(execFile);

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'youtu.be',
  'music.youtube.com',
  'youtube-nocookie.com',
]);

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

function extractCleanExecError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const rec = err as { stderr?: unknown; killed?: boolean; signal?: string; message?: unknown };
    if (rec.killed || rec.signal === 'SIGTERM') {
      return 'Operación cancelada o tiempo de espera agotado.';
    }
    if (typeof rec.stderr === 'string' && rec.stderr.trim()) {
      const lines = rec.stderr.trim().split(/\r?\n/).filter(Boolean);
      if (lines.length > 0) return lines[lines.length - 1];
    }
    if (typeof rec.message === 'string' && rec.message.trim()) {
      return rec.message.replace(/^Command failed:\s*[^\n]+\n?/i, '').trim() || fallback;
    }
  }
  return fallback;
}

function validateYoutubeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    throw new Error('URL vacía o demasiado larga.');
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'https:') {
    throw new Error('El enlace debe comenzar con https://.');
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new Error('No se permiten credenciales ni puertos personalizados en la URL.');
  }
  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);
  else if (host.startsWith('m.')) host = host.slice(2);
  if (!ALLOWED_YT_HOSTS.has(host)) {
    throw new Error('Solo se permiten enlaces válidos de YouTube o youtu.be.');
  }
  if (parsed.pathname.toLowerCase().startsWith('/redirect')) {
    throw new Error('No se permiten enlaces de redirección de YouTube.');
  }
  return trimmed;
}

function validateLocalApiRequest(req: IncomingMessage, res: ServerResponse, requireJson: boolean): boolean {
  const hostHdr = String(req.headers.host || '').trim().toLowerCase();
  const hostOnly = hostHdr.split(':')[0];
  if (hostOnly !== '127.0.0.1' && hostOnly !== 'localhost') {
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
      if ((oh !== '127.0.0.1' && oh !== 'localhost') || po.host.toLowerCase() !== hostHdr) {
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
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(body.length));
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 65536) {
      throw new Error('Cuerpo JSON demasiado grande.');
    }
    chunks.push(buf);
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Se esperaba un objeto JSON.');
  }
  return parsed as Record<string, unknown>;
}

function rootToAppHtmlPlugin(): Plugin {
  return {
    name: 'root-to-app-html',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const reqPath = (req.url || '').split('?')[0];

        if (reqPath === '/api/yt-status' && req.method === 'GET') {
          if (!validateLocalApiRequest(req, res, false)) return;
          const ytDlp = findBinary('yt-dlp');
          const ffmpeg = findBinary('ffmpeg');
          sendJson(res, 200, {
            ok: Boolean(ytDlp && ffmpeg),
            ytDlp: Boolean(ytDlp),
            ffmpeg: Boolean(ffmpeg),
          });
          return;
        }

        if (reqPath === '/api/yt-info' && req.method === 'POST') {
          if (!validateLocalApiRequest(req, res, true)) return;
          const ytDlp = findBinary('yt-dlp');
          if (!ytDlp) {
            sendJson(res, 503, { ok: false, error: 'No se encontró yt-dlp en este equipo.' });
            return;
          }
          const reqAbort = new AbortController();
          res.on('close', () => {
            if (!res.writableEnded) reqAbort.abort();
          });
          try {
            const body = await readJsonBody(req);
            const url = validateYoutubeUrl(String(body.url || ''));
            const { stdout } = await execFileAsync(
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
              { timeout: 30000, maxBuffer: 8 * 1024 * 1024, signal: reqAbort.signal },
            );
            const info = JSON.parse(stdout) as Record<string, unknown>;
            if (!res.writableEnded) {
              sendJson(res, 200, {
                ok: true,
                title: String(info.title || 'YouTube Audio'),
                duration: Number(info.duration || 0),
                uploader: String(info.uploader || info.channel || ''),
              });
            }
          } catch (err) {
            if (!res.writableEnded) {
              sendJson(res, 422, {
                ok: false,
                error: extractCleanExecError(err, 'Error consultando YouTube.'),
              });
            }
          }
          return;
        }

        if (reqPath === '/api/yt-audio' && req.method === 'POST') {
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
          const reqAbort = new AbortController();
          res.on('close', () => {
            if (!res.writableEnded) reqAbort.abort();
          });
          const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism_yt_'));
          try {
            const body = await readJsonBody(req);
            const url = validateYoutubeUrl(String(body.url || ''));
            const rawStart = Number(body.startSec ?? 0);
            const rawDur = Number(body.durationSec ?? 16);
            const startSec = Number.isFinite(rawStart) ? Math.max(0, Math.min(36000, rawStart)) : 0;
            const durationSec = Number.isFinite(rawDur) ? Math.max(4, Math.min(35, rawDur)) : 16;
            const sectionArg = `*${formatSectionTs(startSec)}-${formatSectionTs(startSec + durationSec)}`;
            const outTpl = path.join(tmpDir, 'src.%(ext)s');

            await execFileAsync(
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
              { timeout: 75000, maxBuffer: 4 * 1024 * 1024, signal: reqAbort.signal },
            );

            const files = fs
              .readdirSync(tmpDir)
              .filter(
                (f) =>
                  f.startsWith('src.') &&
                  !f.endsWith('.part') &&
                  !f.endsWith('.ytdl') &&
                  !f.includes('.temp.'),
              )
              .sort();
            if (files.length === 0) {
              if (!res.writableEnded) {
                sendJson(res, 422, { ok: false, error: 'No se pudo descargar el fragmento de audio.' });
              }
              return;
            }

            const wavPath = path.join(tmpDir, 'clip.wav');
            await execFileAsync(
              ffmpeg,
              [
                '-y',
                '-v',
                'error',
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
              { timeout: 35000, signal: reqAbort.signal },
            );

            const wavBytes = fs.readFileSync(wavPath);
            if (!res.writableEnded) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'audio/wav');
              res.setHeader('Content-Length', String(wavBytes.length));
              res.setHeader('Cache-Control', 'no-store');
              res.end(wavBytes);
            }
          } catch (err) {
            if (!res.headersSent && !res.writableEnded) {
              sendJson(res, 422, {
                ok: false,
                error: extractCleanExecError(err, 'Error descargando audio de YouTube.'),
              });
            }
          } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
          }
          return;
        }

        if (req.url === '/' || req.url?.startsWith('/?')) {
          req.url = '/app.html' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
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
