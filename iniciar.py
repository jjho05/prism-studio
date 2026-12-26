#!/usr/bin/env python3
"""Lanzador directo de Prism Studio en localhost con puente opcional para YouTube."""

from __future__ import annotations

import http.server
import json
import math
import os
import re
import shutil
import signal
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


YT_CONCURRENCY_SEM = threading.Semaphore(2)
MAX_YT_INFO_STDOUT_BYTES = 8 * 1024 * 1024
_ACTIVE_PROCS_LOCK = threading.Lock()
_ACTIVE_PROCS: set[subprocess.Popen[bytes]] = set()
_SHUTDOWN_EVENT = threading.Event()


class _MetadataTooLargeError(Exception):
    """Raised when yt-dlp metadata stdout exceeds the safety limit."""


class _ServerShutdownError(Exception):
    """Raised when active subprocesses are interrupted during server shutdown."""


def _register_proc(proc: subprocess.Popen[bytes]) -> None:
    with _ACTIVE_PROCS_LOCK:
        _ACTIVE_PROCS.add(proc)


def _unregister_proc(proc: subprocess.Popen[bytes]) -> None:
    with _ACTIVE_PROCS_LOCK:
        _ACTIVE_PROCS.discard(proc)


def _kill_process_group(proc: subprocess.Popen[bytes]) -> None:
    """Terminate the spawned process and any child processes (e.g. ffmpeg)."""
    try:
        if os.name == "posix":
            os.killpg(proc.pid, signal.SIGKILL)
        elif os.name == "nt":
            if proc.poll() is not None:
                return
            subprocess.run(
                ["taskkill", "/T", "/F", "/PID", str(proc.pid)],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=5,
                check=False,
            )
        else:
            if proc.poll() is None:
                proc.kill()
    except (OSError, subprocess.SubprocessError):
        try:
            proc.kill()
        except OSError:
            pass


def _terminate_all_procs() -> None:
    with _ACTIVE_PROCS_LOCK:
        procs = list(_ACTIVE_PROCS)
    for proc in procs:
        _kill_process_group(proc)
        try:
            proc.wait(timeout=1.5)
        except (OSError, subprocess.TimeoutExpired):
            pass


def _run_process_group(
    cmd: list[str],
    *,
    timeout: float,
    capture_stdout: bool = False,
    max_stdout_bytes: int = MAX_YT_INFO_STDOUT_BYTES,
) -> tuple[int, str]:
    """Run a command in its own process group with optional bounded stdout capture."""
    if _SHUTDOWN_EVENT.is_set():
        raise _ServerShutdownError("El servidor se está cerrando.")
    proc = subprocess.Popen(
        cmd,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE if capture_stdout else subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=(os.name == "posix"),
    )
    _register_proc(proc)
    chunks: list[bytes] = []
    overflow = threading.Event()
    reader: threading.Thread | None = None

    if capture_stdout and proc.stdout is not None:
        pipe = proc.stdout

        def _drain_stdout() -> None:
            total = 0
            while True:
                chunk = pipe.read(65536)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_stdout_bytes:
                    overflow.set()
                    _kill_process_group(proc)
                    break
                chunks.append(chunk)

        reader = threading.Thread(target=_drain_stdout, daemon=True)
        reader.start()

    try:
        remaining = timeout
        while True:
            if _SHUTDOWN_EVENT.is_set():
                raise _ServerShutdownError("El servidor se está cerrando.")
            step = min(0.25, remaining)
            try:
                returncode = proc.wait(timeout=step)
                break
            except subprocess.TimeoutExpired:
                remaining -= step
                if remaining <= 0.0:
                    raise subprocess.TimeoutExpired(cmd, timeout) from None
    except BaseException:
        _kill_process_group(proc)
        try:
            proc.wait(timeout=2.0)
        except subprocess.TimeoutExpired:
            pass
        if reader is not None:
            reader.join(timeout=2.0)
        raise
    finally:
        _unregister_proc(proc)
        if reader is not None:
            reader.join(timeout=2.0)
        if proc.stdout is not None:
            proc.stdout.close()

    if overflow.is_set():
        raise _MetadataTooLargeError("Los metadatos de YouTube exceden el límite permitido.")
    stdout_text = b"".join(chunks).decode("utf-8", errors="replace") if capture_stdout else ""
    return returncode, stdout_text


def validate_youtube_url(raw_url: str) -> str:
    """Ensure URL uses https://, has no userinfo or custom port, and points strictly to YouTube."""
    if not isinstance(raw_url, str):
        raise ValueError("URL inválida.")
    trimmed = raw_url.strip()
    if not trimmed or len(trimmed) > 512:
        raise ValueError("URL vacía o demasiado larga.")
    if "\\" in trimmed or any(ord(ch) < 32 or ord(ch) == 127 for ch in trimmed):
        raise ValueError("La URL contiene caracteres no permitidos.")
    parsed = urllib.parse.urlparse(trimmed)
    if parsed.scheme.lower() != "https":
        raise ValueError("El enlace debe comenzar con https://.")
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("Puerto inválido en la URL.") from exc
    if "@" in parsed.netloc or parsed.username is not None or parsed.password is not None:
        raise ValueError("No se permiten credenciales en la URL.")
    if port is not None and port != 443:
        raise ValueError("No se permiten puertos personalizados en la URL.")
    raw_host = (parsed.hostname or "").lower()
    if not raw_host or any(ch.isspace() for ch in parsed.netloc):
        raise ValueError("Host inválido en la URL.")
    host = raw_host
    if host.startswith("www."):
        host = host[4:]
    elif host.startswith("m."):
        host = host[2:]
    if host not in ALLOWED_YT_HOSTS:
        raise ValueError("Solo se permiten enlaces válidos de YouTube o youtu.be.")

    decoded_path = parsed.path
    for _ in range(3):
        next_decoded = urllib.parse.unquote(decoded_path)
        if next_decoded == decoded_path:
            break
        decoded_path = next_decoded
    collapsed_path = re.sub(r"/+", "/", decoded_path).lower()
    if collapsed_path.startswith("/redirect"):
        raise ValueError("No se permiten enlaces de redirección de YouTube.")

    return urllib.parse.urlunparse(("https", raw_host, parsed.path or "/", parsed.params, parsed.query, ""))


def _parse_local_host_header(host_hdr: str) -> tuple[str, int | None] | None:
    if not host_hdr or any(ch.isspace() or ord(ch) < 32 or ord(ch) == 127 for ch in host_hdr):
        return None
    if any(ch in host_hdr for ch in ("/", "\\", "@", "?", "#")):
        return None
    if ":" in host_hdr:
        host_only, port_str = host_hdr.split(":", 1)
        if ":" in port_str or not port_str or not port_str.isascii() or not port_str.isdigit():
            return None
        port = int(port_str)
        if port < 1 or port > 65535:
            return None
    else:
        host_only = host_hdr
        port = None
    if host_only not in ("127.0.0.1", "localhost"):
        return None
    return host_only, port


def _inject_yt_meta(raw: bytes) -> bytes:
    """Inject prism-yt-api meta tag before the real document </head> (never inside JS literals)."""
    tag = b'<meta name="prism-yt-api" content="1" />\n'
    parts = raw.rsplit(b"</head>", 1)
    if len(parts) == 2 and parts[1].lstrip().lower().startswith(b"<body"):
        return parts[0] + tag + b"</head>" + parts[1]
    head_end = len(raw)
    while True:
        idx = raw.rfind(b"</head>", 0, head_end)
        if idx == -1:
            break
        after = raw[idx + len(b"</head>") :]
        if re.match(rb"\s*(?:<!--[\s\S]*?-->\s*)*<body\b", after, re.IGNORECASE):
            return raw[:idx] + tag + raw[idx:]
        head_end = idx
    return raw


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
    raise RuntimeError("No se encontró un puerto local disponible.")


class PrismRequestHandler(http.server.BaseHTTPRequestHandler):
    """Hardened static handler serving only index.html plus same-origin local YouTube API."""

    timeout = 120

    def _add_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' data: blob: https: http:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none';",
        )

    def _validate_local_request(self, require_json: bool = False) -> bool:
        host_hdr = (self.headers.get("Host") or "").strip().lower()
        parsed_host = _parse_local_host_header(host_hdr)
        if parsed_host is None:
            self._send_json(403, {"ok": False, "error": "Host no permitido."})
            return False
        host_only, host_port = parsed_host
        sfs = (self.headers.get("Sec-Fetch-Site") or "").strip().lower()
        if sfs and sfs not in ("same-origin", "none"):
            self._send_json(403, {"ok": False, "error": "Origen no permitido."})
            return False
        origin = (self.headers.get("Origin") or "").strip().lower()
        if origin:
            parsed_o = urllib.parse.urlparse(origin)
            try:
                o_port = parsed_o.port
            except ValueError:
                self._send_json(403, {"ok": False, "error": "Origen inválido."})
                return False
            o_host = (parsed_o.hostname or "").lower()
            if (
                parsed_o.scheme != "http"
                or parsed_o.username is not None
                or parsed_o.password is not None
                or o_host not in ("127.0.0.1", "localhost")
                or (o_host, o_port or 80) != (host_only, host_port or 80)
            ):
                self._send_json(403, {"ok": False, "error": "Origen cruzado bloqueado."})
                return False
        if require_json:
            ctype = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
            if ctype != "application/json":
                self._send_json(415, {"ok": False, "error": "Se requiere Content-Type: application/json."})
                return False
        return True

    def _send_json(
        self,
        status: int,
        payload: dict[str, Any],
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        raw = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self._add_security_headers()
        try:
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            return

    def _read_json_body(self) -> dict[str, Any]:
        if self.headers.get("Transfer-Encoding"):
            raise ValueError("Transfer-Encoding no soportado.")
        all_lens = self.headers.get_all("Content-Length") or []
        if len(all_lens) != 1:
            raise ValueError("Content-Length inválido.")
        raw_len = all_lens[0].strip()
        if not raw_len or not raw_len.isascii() or not raw_len.isdigit():
            raise ValueError("Content-Length inválido.")
        length = int(raw_len)
        if length <= 0 or length > 65536:
            raise ValueError("Cuerpo JSON inválido o demasiado grande.")
        data = self.rfile.read(length)
        if len(data) != length:
            raise ValueError("Cuerpo JSON incompleto.")
        parsed = json.loads(data.decode("utf-8"))
        if not isinstance(parsed, dict):
            raise ValueError("Se esperaba un objeto JSON.")
        return parsed

    def _handle_wrong_method(self) -> None:
        if not self._validate_local_request(False):
            return
        path = urllib.parse.urlparse(self.path).path
        if path in ("/api/yt-info", "/api/yt-audio"):
            self._send_json(405, {"ok": False, "error": "Método no permitido."}, {"Allow": "POST"})
            return
        if path in ("/", "/index.html", "/api/yt-status"):
            self._send_json(405, {"ok": False, "error": "Método no permitido."}, {"Allow": "GET"})
            return
        self._send_json(405, {"ok": False, "error": "Método no permitido."}, {"Allow": "GET"})

    def do_GET(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/yt-status":
            if not self._validate_local_request(False):
                return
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
        if path in ("/api/yt-info", "/api/yt-audio"):
            if not self._validate_local_request(False):
                return
            self._send_json(405, {"ok": False, "error": "Método no permitido."}, {"Allow": "POST"})
            return
        if path in ("/", "/index.html"):
            if not self._validate_local_request(False):
                return
            index_file = ROOT_DIR / "index.html"
            if not index_file.is_file():
                self._send_json(404, {"ok": False, "error": "index.html no encontrado."})
                return
            body = _inject_yt_meta(index_file.read_bytes())
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self._add_security_headers()
            try:
                self.end_headers()
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                return
            return
        self._send_json(404, {"ok": False, "error": "Recurso no encontrado."})

    def do_HEAD(self) -> None:
        self._handle_wrong_method()

    def do_PUT(self) -> None:
        self._handle_wrong_method()

    def do_DELETE(self) -> None:
        self._handle_wrong_method()

    def do_PATCH(self) -> None:
        self._handle_wrong_method()

    def do_OPTIONS(self) -> None:
        self._handle_wrong_method()

    def do_POST(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/yt-status":
            if not self._validate_local_request(False):
                return
            self._send_json(405, {"ok": False, "error": "Método no permitido."}, {"Allow": "GET"})
            return
        if path not in ("/api/yt-info", "/api/yt-audio"):
            if not self._validate_local_request(False):
                return
            self._send_json(404, {"ok": False, "error": "Endpoint no encontrado."})
            return
        if not self._validate_local_request(require_json=True):
            return
        if path == "/api/yt-info":
            self._handle_yt_info()
            return
        self._handle_yt_audio()

    def _handle_yt_info(self) -> None:
        yt_dlp = find_binary("yt-dlp")
        if not yt_dlp:
            self._send_json(503, {"ok": False, "error": "No se encontró yt-dlp en este equipo."})
            return
        try:
            body = self._read_json_body()
            raw_url = body.get("url")
            if not isinstance(raw_url, str):
                raise ValueError("URL inválida.")
            url = validate_youtube_url(raw_url)
        except (BrokenPipeError, ConnectionResetError):
            return
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return
        except Exception:
            self._send_json(400, {"ok": False, "error": "Cuerpo JSON inválido."})
            return

        if not YT_CONCURRENCY_SEM.acquire(blocking=False):
            self._send_json(429, {"ok": False, "error": "Hay otra consulta de YouTube en curso. Espera un momento."})
            return
        try:
            returncode, stdout_text = _run_process_group(
                [
                    yt_dlp,
                    "--ignore-config",
                    "--no-exec",
                    "--use-extractors",
                    "youtube",
                    "--socket-timeout",
                    "15",
                    "--dump-single-json",
                    "--no-playlist",
                    "--no-warnings",
                    "--",
                    url,
                ],
                timeout=30,
                capture_stdout=True,
                max_stdout_bytes=MAX_YT_INFO_STDOUT_BYTES,
            )
            if returncode != 0 or not stdout_text.strip():
                self._send_json(422, {"ok": False, "error": "No se pudo consultar el video de YouTube."})
                return
            info = json.loads(stdout_text)
            if not isinstance(info, dict):
                self._send_json(422, {"ok": False, "error": "Respuesta de metadatos de YouTube inválida."})
                return
            raw_dur_obj = info.get("duration")
            if isinstance(raw_dur_obj, bool) or raw_dur_obj is None:
                raw_dur = 0.0
            elif isinstance(raw_dur_obj, (int, float, str)):
                try:
                    parsed_dur = float(raw_dur_obj)
                    raw_dur = parsed_dur if math.isfinite(parsed_dur) and parsed_dur >= 0 else 0.0
                except ValueError:
                    raw_dur = 0.0
            else:
                raw_dur = 0.0
            self._send_json(
                200,
                {
                    "ok": True,
                    "title": str(info.get("title") or "YouTube Audio"),
                    "duration": raw_dur,
                    "uploader": str(info.get("uploader") or info.get("channel") or ""),
                },
            )
        except (BrokenPipeError, ConnectionResetError):
            return
        except _ServerShutdownError:
            return
        except _MetadataTooLargeError as exc:
            self._send_json(422, {"ok": False, "error": str(exc)})
        except subprocess.TimeoutExpired:
            self._send_json(504, {"ok": False, "error": "Tiempo de espera agotado consultando YouTube."})
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception:
            self._send_json(500, {"ok": False, "error": "Error interno consultando YouTube."})
        finally:
            YT_CONCURRENCY_SEM.release()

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
            raw_url = body.get("url")
            if not isinstance(raw_url, str):
                raise ValueError("URL inválida.")
            url = validate_youtube_url(raw_url)
            raw_start_obj = body.get("startSec", 0)
            raw_dur_obj = body.get("durationSec", 16)
            if isinstance(raw_start_obj, bool) or not isinstance(raw_start_obj, (int, float)):
                raise ValueError("startSec inválido.")
            if isinstance(raw_dur_obj, bool) or not isinstance(raw_dur_obj, (int, float)):
                raise ValueError("durationSec inválido.")
            raw_start = float(raw_start_obj)
            raw_dur = float(raw_dur_obj)
            if not math.isfinite(raw_start):
                raise ValueError("startSec debe ser un número finito.")
            if not math.isfinite(raw_dur):
                raise ValueError("durationSec debe ser un número finito.")
            start_sec = max(0.0, min(36000.0, raw_start))
            duration_sec = max(4.0, min(35.0, raw_dur))
        except (BrokenPipeError, ConnectionResetError):
            return
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return
        except Exception:
            self._send_json(400, {"ok": False, "error": "Cuerpo JSON inválido."})
            return

        if not YT_CONCURRENCY_SEM.acquire(blocking=False):
            self._send_json(429, {"ok": False, "error": "Hay otra extracción de YouTube en curso. Espera un momento."})
            return
        headers_sent = False
        try:
            end_sec = start_sec + duration_sec
            section_arg = f"*{format_section_ts(start_sec)}-{format_section_ts(end_sec)}"

            with tempfile.TemporaryDirectory(prefix="prism_yt_") as tmp_dir:
                tmp_path = Path(tmp_dir)
                out_tpl = str(tmp_path / "src.%(ext)s")
                dl_cmd = [
                    yt_dlp,
                    "--ignore-config",
                    "--no-exec",
                    "--use-extractors",
                    "youtube",
                    "--max-filesize",
                    "60M",
                    "--socket-timeout",
                    "15",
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
                dl_code, _ = _run_process_group(dl_cmd, timeout=75)
                downloaded = sorted(
                    p
                    for p in tmp_path.glob("src.*")
                    if not p.is_symlink()
                    and p.is_file()
                    and not p.name.endswith(".part")
                    and not p.name.endswith(".ytdl")
                    and ".temp." not in p.name
                )

                if dl_code != 0 or not downloaded:
                    self._send_json(422, {"ok": False, "error": "No se pudo descargar el fragmento de YouTube."})
                    return

                wav_path = tmp_path / "clip.wav"
                ff_cmd = [
                    ffmpeg,
                    "-y",
                    "-v",
                    "error",
                    "-protocol_whitelist",
                    "file",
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
                ff_code, _ = _run_process_group(ff_cmd, timeout=35)
                if ff_code != 0 or wav_path.is_symlink() or not wav_path.is_file():
                    self._send_json(500, {"ok": False, "error": "ffmpeg no pudo convertir el audio a WAV."})
                    return

                wav_size = wav_path.stat().st_size
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(wav_size))
                self.send_header("Cache-Control", "no-store")
                self._add_security_headers()
                headers_sent = True
                self.end_headers()
                with wav_path.open("rb") as wf:
                    while not _SHUTDOWN_EVENT.is_set():
                        chunk = wf.read(65536)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError):
            return
        except _ServerShutdownError:
            return
        except subprocess.TimeoutExpired:
            if not headers_sent:
                self._send_json(504, {"ok": False, "error": "Tiempo de espera agotado descargando el fragmento."})
        except ValueError as exc:
            if not headers_sent:
                self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception:
            if not headers_sent:
                self._send_json(500, {"ok": False, "error": "Error interno extrayendo audio de YouTube."})
        finally:
            YT_CONCURRENCY_SEM.release()

    def log_message(self, format: str, *args: Any) -> None:
        # Suppress noisy static asset logs while keeping /api logs readable
        if args and isinstance(args[0], str) and "/api/" in args[0]:
            super().log_message(format, *args)


class PrismHTTPServer(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> None:
    port = find_free_port(4198)
    url = f"http://127.0.0.1:{port}/"
    server = PrismHTTPServer(("127.0.0.1", port), PrismRequestHandler)
    print(f"Prism Studio corriendo en {url} (Ctrl+C para salir)")
    timer = threading.Timer(0.5, lambda: webbrowser.open(url))
    timer.daemon = True
    timer.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        _SHUTDOWN_EVENT.set()
        timer.cancel()
        _terminate_all_procs()
        server.server_close()


if __name__ == "__main__":
    main()
