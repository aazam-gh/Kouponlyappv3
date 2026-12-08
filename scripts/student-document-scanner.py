"""HTTP adapter for a local ClamAV daemon. Serve behind Kouponly's HTTPS proxy."""

import hmac
import json
import os
import socket
import struct
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BYTES = 5 * 1024 * 1024
MIME_TYPES = {"image/jpeg", "image/png", "image/heic", "application/pdf"}


def scan(body, length, socket_path):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(10)
        connection.connect(socket_path)
        connection.sendall(b"zINSTREAM\0")
        while length:
            chunk = body.read(min(length, 65536))
            if not chunk:
                raise ValueError("Incomplete upload")
            connection.sendall(struct.pack(">I", len(chunk)) + chunk)
            length -= len(chunk)
        connection.sendall(b"\0\0\0\0")
        with connection.makefile("rb") as reply:
            message = reply.read(4096).rstrip(b"\0\r\n")
        if message == b"stream: OK":
            return True
        if message.endswith(b" FOUND"):
            return False
        raise OSError("ClamAV did not return a scan result")


class Scanner(BaseHTTPRequestHandler):
    def respond(self, status, value):
        payload = json.dumps(value).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path != "/health":
            self.respond(404, {"error": "Not found"})
            return
        try:
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
                connection.settimeout(2)
                connection.connect(self.server.clamd_socket)
                connection.sendall(b"zPING\0")
                if connection.recv(32).rstrip(b"\0\r\n") == b"PONG":
                    self.respond(200, {"ready": True})
                    return
        except OSError:
            pass
        self.respond(503, {"ready": False})

    def do_POST(self):
        self.connection.settimeout(10)
        if self.path != "/scan":
            self.respond(404, {"error": "Not found"})
            return
        if not hmac.compare_digest(self.headers.get("Authorization", ""), self.server.authorization):
            self.respond(401, {"error": "Unauthorized"})
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            length = 0
        if not 0 < length <= MAX_BYTES or self.headers.get_content_type() not in MIME_TYPES:
            self.respond(400, {"error": "Unsupported document"})
            return
        try:
            clean = scan(self.rfile, length, self.server.clamd_socket)
        except (OSError, ValueError):
            self.respond(503, {"error": "Scan unavailable"})
            return
        self.respond(200, {"clean": clean})

    def log_message(self, *_):
        # Request metadata and original documents are never written to disk here.
        pass


if __name__ == "__main__":
    token = os.environ["KOUPONLY_DOCUMENT_SCAN_TOKEN"]
    if len(token) < 32:
        raise SystemExit("KOUPONLY_DOCUMENT_SCAN_TOKEN must be at least 32 characters")
    host = os.getenv("KOUPONLY_DOCUMENT_SCAN_HOST", "127.0.0.1")
    port = int(os.getenv("PORT", os.getenv("KOUPONLY_DOCUMENT_SCAN_PORT", "8091")))
    server = ThreadingHTTPServer((host, port), Scanner)
    server.authorization = "Bearer " + token
    server.clamd_socket = os.environ["KOUPONLY_CLAMD_SOCKET"]
    server.serve_forever()
