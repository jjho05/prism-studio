#!/usr/bin/env python3
"""Lanzador directo de Prism Studio en localhost."""

from __future__ import annotations

import functools
import http.server
import socket
import threading
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent


def find_free_port(preferred: int = 4198) -> int:
    for port in (*range(preferred, preferred + 20), 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return s.getsockname()[1]
            except OSError:
                continue
    return 4198


def main() -> None:
    port = find_free_port(4198)
    url = f"http://127.0.0.1:{port}/"
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT_DIR))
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
