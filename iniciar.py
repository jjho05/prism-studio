#!/usr/bin/env python3
"""Lanzador directo de Prism Studio en localhost con puente opcional para YouTube."""

from __future__ import annotations

import functools
import http.server
import json
import math
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import urllib.parse
import webbrowser
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent

ALLOWED_YT_HOSTS = {
    "youtube.com",
    "youtu.be",
    "music.youtube.com",
    "youtube-nocookie.com",
}

EXTRA_BIN_DIRS = [
    "/Library/Frameworks/Python.framework/Versions/3.11/bin",
    "/opt/homebrew/bin",
    "/usr/local/bin",
    str(Path.home() / ".local" / "bin"),
]


def find_binary(name: str) -> str | None:
    """Locate a CLI executable on PATH or common macOS/Linux user binary locations."""
    found = shutil.which(name)
    if found:
        return found
    for directory in EXTRA_BIN_DIRS:
        candidate = Path(directory) / name
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return str(candidate)
    return None


def validate_youtube_url(raw_url: str) -> str:
    """Ensure URL uses http/https and points strictly to a known YouTube hostname."""
    trimmed = raw_url.strip()
    if not trimmed or len(trimmed) > 512:
        raise ValueError("URL vacía o demasiado larga.")
    parsed = urllib.parse.urlparse(trimmed)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("El enlace debe comenzar con http:// o https://.")
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    elif host.startswith("m."):
        host = host[2:]
    if host not in ALLOWED_YT_HOSTS:
        raise ValueError("Solo se permiten enlaces válidos de YouTube o youtu.be.")
    return trimmed


def format_section_ts(seconds: float) -> str:
    """Format seconds as HH:MM:SS.mmm for yt-dlp --download-sections."""
    total_ms = round(max(0.0, seconds) * 1000.0)
    hrs = total_ms // 3_600_000
    rem = total_ms % 3_600_000
    mins = rem // 60_000
    rem %= 60_000
    secs = rem // 1000
    ms = rem % 1000
    return f"{hrs:02d}:{mins:02d}:{secs:02d}.{ms:03d}"


def find_free_port(preferred: int = 4198) -> int:
    for port in (*range(preferred, preferred + 20), 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return s.getsockname()[1]
            except OSError:
                continue
    return 4198


class PrismRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Static handler for Prism Studio plus local YouTube audio extraction API."""

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 65536:
            raise ValueError("Cuerpo JSON inválido o demasiado grande.")
        data = self.rfile.read(length)
        parsed = json.loads(data.decode("utf-8"))
        if not isinstance(parsed, dict):
            raise ValueError("Se esperaba un objeto JSON.")
        return parsed

    def do_GET(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/yt-status":
            yt_dlp = find_binary("yt-dlp")
            ffmpeg = find_binary("ffmpeg")
            self._send_json(
                200,
                {
                    "ok": bool(yt_dlp and ffmpeg),
                    "ytDlp": bool(yt_dlp),
                    "ffmpeg": bool(ffmpeg),
                },
            )
            return
        super().do_GET()

    def do_POST(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/yt-info":
            self._handle_yt_info()
            return
        if path == "/api/yt-audio":
            self._handle_yt_audio()
            return
        self._send_json(404, {"ok": False, "error": "Endpoint no encontrado."})

    def _handle_yt_info(self) -> None:
        yt_dlp = find_binary("yt-dlp")
        if not yt_dlp:
            self._send_json(503, {"ok": False, "error": "No se encontró yt-dlp en este equipo."})
            return
        try:
            body = self._read_json_body()
            url = validate_youtube_url(str(body.get("url", "")))
            proc = subprocess.run(
                [yt_dlp, "--dump-single-json", "--no-playlist", "--no-warnings", "--", url],
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            if proc.returncode != 0 or not proc.stdout.strip():
                err = (proc.stderr or "No se pudo consultar el video de YouTube.").strip().splitlines()
                self._send_json(422, {"ok": False, "error": err[-1] if err else "Error en yt-dlp."})
                return
            info = json.loads(proc.stdout)
            self._send_json(
                200,
                {
                    "ok": True,
                    "title": str(info.get("title") or "YouTube Audio"),
                    "duration": float(info.get("duration") or 0),
                    "uploader": str(info.get("uploader") or info.get("channel") or ""),
                },
            )
        except subprocess.TimeoutExpired:
            self._send_json(504, {"ok": False, "error": "Tiempo de espera agotado consultando YouTube."})
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Error interno: {exc}"})

    def _handle_yt_audio(self) -> None:
        yt_dlp = find_binary("yt-dlp")
        ffmpeg = find_binary("ffmpeg")
        if not yt_dlp or not ffmpeg:
            self._send_json(
                503,
                {"ok": False, "error": "Se requieren yt-dlp y ffmpeg instalados para extraer audio de YouTube."},
            )
            return
        try:
            body = self._read_json_body()
            url = validate_youtube_url(str(body.get("url", "")))
            raw_start = float(body.get("startSec", 0) or 0)
            raw_dur = float(body.get("durationSec", 16) or 16)
            if not math.isfinite(raw_start):
                raw_start = 0.0
            if not math.isfinite(raw_dur):
                raw_dur = 16.0
            start_sec = max(0.0, min(36000.0, raw_start))
            duration_sec = max(4.0, min(35.0, raw_dur))
            end_sec = start_sec + duration_sec
            section_arg = f"*{format_section_ts(start_sec)}-{format_section_ts(end_sec)}"

            with tempfile.TemporaryDirectory(prefix="prism_yt_") as tmp_dir:
                tmp_path = Path(tmp_dir)
                out_tpl = str(tmp_path / "src.%(ext)s")
                dl_cmd = [
                    yt_dlp,
                    "--no-playlist",
                    "--no-warnings",
                    "--force-keyframes-at-cuts",
                    "--ffmpeg-location",
                    str(Path(ffmpeg).parent),
                    "-f",
                    "bestaudio/best",
                    "--download-sections",
                    section_arg,
                    "-o",
                    out_tpl,
                    "--",
                    url,
                ]
                proc = subprocess.run(dl_cmd, capture_output=True, text=True, timeout=75, check=False)
                downloaded = sorted(
                    p
                    for p in tmp_path.glob("src.*")
                    if p.is_file()
                    and not p.name.endswith(".part")
                    and not p.name.endswith(".ytdl")
                    and ".temp." not in p.name
                )

                if proc.returncode != 0 or not downloaded:
                    err_lines = (proc.stderr or "").strip().splitlines()
                    msg = err_lines[-1] if err_lines else "No se pudo descargar el fragmento de YouTube."
                    self._send_json(422, {"ok": False, "error": msg})
                    return

                wav_path = tmp_path / "clip.wav"
                ff_cmd = [
                    ffmpeg,
                    "-y",
                    "-v",
                    "error",
                    "-i",
                    str(downloaded[0]),
                    "-t",
                    f"{duration_sec:.3f}",
                    "-vn",
                    "-ac",
                    "2",
                    "-ar",
                    "44100",
                    "-c:a",
                    "pcm_s16le",
                    str(wav_path),
                ]
                ff_proc = subprocess.run(ff_cmd, capture_output=True, text=True, timeout=35, check=False)
                if ff_proc.returncode != 0 or not wav_path.is_file():
                    self._send_json(500, {"ok": False, "error": "ffmpeg no pudo convertir el audio a WAV."})
                    return

                wav_bytes = wav_path.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(wav_bytes)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(wav_bytes)
        except (BrokenPipeError, ConnectionResetError):
            return
        except subprocess.TimeoutExpired:
            self._send_json(504, {"ok": False, "error": "Tiempo de espera agotado descargando el fragmento."})
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": f"Error interno: {exc}"})

    def log_message(self, format: str, *args: Any) -> None:
        # Suppress noisy static asset logs while keeping /api logs readable
        if args and isinstance(args[0], str) and "/api/" in args[0]:
            super().log_message(format, *args)


def main() -> None:
    port = find_free_port(4198)
    url = f"http://127.0.0.1:{port}/"
    handler = functools.partial(PrismRequestHandler, directory=str(ROOT_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"Prism Studio corriendo en {url} (Ctrl+C para salir)")
    timer = threading.Timer(0.5, lambda: webbrowser.open(url))
    timer.daemon = True
    timer.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        timer.cancel()
        server.server_close()


if __name__ == "__main__":
    main()
