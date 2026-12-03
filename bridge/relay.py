#!/usr/bin/env python3
"""Shift brief bridge: serves the prototype and passes simulator events to it.

  python3 relay.py                 then open http://127.0.0.1:8787/?live

The simulator (Unreal, or fake_sim.py) POSTs JSON to http://127.0.0.1:8787/events,
either one event object or a list of them. The page listens on /stream.
/health says how many events have arrived, /log returns them all.
Standard library only, nothing to install.

To reach it from another computer on the same network, start it with
HOST=0.0.0.0 python3 relay.py   and open http://<this computer's IP>:8787/?live
"""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8787"))
HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(HERE, "shift-brief-concept.html")

log = []        # every event since the last reset, replayed to a page that connects late
viewers = []    # one mailbox per open page
lock = threading.Lock()


class Mailbox:
    def __init__(self):
        self.items = []
        self.cv = threading.Condition()

    def put(self, batch):
        with self.cv:
            self.items.append(batch)
            self.cv.notify()

    def take(self, timeout):
        with self.cv:
            if not self.items:
                self.cv.wait(timeout)
            out, self.items = self.items, []
            return out


def broadcast(batch):
    with lock:
        for box in viewers:
            box.put(batch)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def reply(self, code, body=b"", ctype="text/plain; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html", "/shift-brief-concept.html"):
            try:
                with open(PAGE, "rb") as f:
                    body = f.read()
            except FileNotFoundError:
                return self.reply(404, b"Put shift-brief-concept.html in the same folder as relay.py")
            return self.reply(200, body, "text/html; charset=utf-8")
        if path == "/stream":
            return self.stream()
        if path == "/log":
            with lock:
                body = json.dumps(log).encode()
            return self.reply(200, body, "application/json")
        if path == "/health":
            with lock:
                info = {"events": len(log), "viewers": len(viewers)}
            return self.reply(200, json.dumps(info).encode(), "application/json")
        self.reply(404, b"Not found")

    def do_POST(self):
        path = self.path.split("?")[0]
        size = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(size) if size else b""
        if path == "/reset":
            with lock:
                log.clear()
            broadcast([{"type": "reset"}])
            return self.reply(200, b"ok")
        if path != "/events":
            return self.reply(404, b"Not found")
        try:
            data = json.loads(raw.decode("utf-8") or "null")
        except ValueError as err:
            return self.reply(400, f"Not valid JSON: {err}".encode())
        batch = data if isinstance(data, list) else [data]
        batch = [e for e in batch if isinstance(e, dict) and "type" in e]
        if not batch:
            return self.reply(400, b"Expected an event object with a type, or a list of them")
        with lock:
            for e in batch:
                if e["type"] == "reset":
                    log.clear()
                else:
                    log.append(e)
        broadcast(batch)
        self.reply(200, json.dumps({"ok": True, "received": len(batch)}).encode(), "application/json")

    def stream(self):
        box = Mailbox()
        with lock:
            backlog = list(log)
            viewers.append(box)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        try:
            first = [{"type": "reset", "replay": True}] + backlog
            self.wfile.write(b"data: " + json.dumps(first).encode() + b"\n\n")
            self.wfile.flush()
            while True:
                batches = box.take(15)
                if not batches:
                    self.wfile.write(b": still here\n\n")
                for batch in batches:
                    self.wfile.write(b"data: " + json.dumps(batch).encode() + b"\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with lock:
                if box in viewers:
                    viewers.remove(box)


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    shown = "127.0.0.1" if HOST in ("127.0.0.1", "0.0.0.0") else HOST
    print(f"Bridge running. Open http://{shown}:{PORT}/?live")
    print(f"The simulator posts events to http://{shown}:{PORT}/events   (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
