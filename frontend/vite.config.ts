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
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // continue searching
    }
  }
  return null;
}

function validateYoutubeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    throw new Error('URL vacía o demasiado larga.');
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('El enlace debe comenzar con http:// o https://.');
  }
  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);
  else if (host.startsWith('m.')) host = host.slice(2);
  if (!ALLOWED_YT_HOSTS.has(host)) {
    throw new Error('Solo se permiten enlaces válidos de YouTube o youtu.be.');
  }
  return trimmed;
}

function formatSectionTs(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = (clamped % 60).toFixed(3).padStart(6, '0');
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${secs}`;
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
          const ytDlp = findBinary('yt-dlp');
          if (!ytDlp) {
            sendJson(res, 503, { ok: false, error: 'No se encontró yt-dlp en este equipo.' });
            return;
          }
          try {
            const body = await readJsonBody(req);
            const url = validateYoutubeUrl(String(body.url || ''));
            const { stdout } = await execFileAsync(
              ytDlp,
              ['--dump-single-json', '--no-playlist', '--no-warnings', '--', url],
              { timeout: 30000, maxBuffer: 8 * 1024 * 1024 },
            );
            const info = JSON.parse(stdout) as Record<string, unknown>;
            sendJson(res, 200, {
              ok: true,
              title: String(info.title || 'YouTube Audio'),
              duration: Number(info.duration || 0),
              uploader: String(info.uploader || info.channel || ''),
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error consultando YouTube.';
            sendJson(res, 422, { ok: false, error: msg });
          }
          return;
        }

        if (reqPath === '/api/yt-audio' && req.method === 'POST') {
          const ytDlp = findBinary('yt-dlp');
          const ffmpeg = findBinary('ffmpeg');
          if (!ytDlp || !ffmpeg) {
            sendJson(res, 503, {
              ok: false,
              error: 'Se requieren yt-dlp y ffmpeg instalados para extraer audio de YouTube.',
            });
            return;
          }
          const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism_yt_'));
          try {
            const body = await readJsonBody(req);
            const url = validateYoutubeUrl(String(body.url || ''));
            const startSec = Math.max(0, Math.min(36000, Number(body.startSec || 0)));
            const durationSec = Math.max(4, Math.min(35, Number(body.durationSec || 16)));
            const sectionArg = `*${formatSectionTs(startSec)}-${formatSectionTs(startSec + durationSec)}`;
            const outTpl = path.join(tmpDir, 'src.%(ext)s');

            await execFileAsync(
              ytDlp,
              [
                '--no-playlist',
                '--no-warnings',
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
              { timeout: 75000, maxBuffer: 4 * 1024 * 1024 },
            );

            const files = fs
              .readdirSync(tmpDir)
              .filter((f) => f.startsWith('src.') && !f.endsWith('.part'))
              .sort();
            if (files.length === 0) {
              sendJson(res, 422, { ok: false, error: 'No se pudo descargar el fragmento de audio.' });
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
              { timeout: 35000 },
            );

            const wavBytes = fs.readFileSync(wavPath);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Content-Length', String(wavBytes.length));
            res.setHeader('Cache-Control', 'no-store');
            res.end(wavBytes);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error descargando audio de YouTube.';
            if (!res.headersSent) {
              sendJson(res, 422, { ok: false, error: msg });
            }
          } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
          }
          return;
        }

        if (req.url === '/' || req.url?.startsWith('/?')) {
          req.url = req.url.replace('/', '/app.html');
        }
        next();
      });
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
