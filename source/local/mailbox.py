"""LOCAL ONLY. A mailbox for Supabase Auth's emails during local testing.
SMTP on 127.0.0.1:2500 keeps every message; HTTP on 127.0.0.1:2501 serves
  GET /messages[?to=address]  newest first, as JSON
  DELETE /messages            clears the mailbox
  GET /templates/<file>       Cinna's email templates, which Supabase Auth fetches by URL
Usage: python3 mailbox.py <templates-dir>"""
import email, http.server, json, pathlib, sys, threading, time
from email import policy
from urllib.parse import parse_qs, urlparse
from aiosmtpd.controller import Controller

MESSAGES, LOCK = [], threading.Lock()
TEMPLATES = pathlib.Path(sys.argv[1]).resolve()

class Smtp:
    async def handle_DATA(self, server, session, envelope):
        msg = email.message_from_bytes(envelope.content, policy=policy.default)
        html = text = None
        for part in msg.walk():
            kind = part.get_content_type()
            if kind == "text/html" and html is None: html = part.get_content()
            elif kind == "text/plain" and text is None: text = part.get_content()
        with LOCK:
            MESSAGES.append({"id": len(MESSAGES) + 1, "to": [t.lower() for t in envelope.rcpt_tos], "from": envelope.mail_from,
                             "subject": str(msg["subject"] or ""), "html": html, "text": text, "at": time.time()})
        return "250 OK"

class Web(http.server.BaseHTTPRequestHandler):
    def _send(self, code, body, kind="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code); self.send_header("content-type", kind); self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/messages":
            to = (parse_qs(url.query).get("to") or [None])[0]
            with LOCK: items = [m for m in MESSAGES if not to or to.lower() in m["to"]]
            return self._send(200, items[::-1])
        if url.path.startswith("/templates/"):
            f = (TEMPLATES / url.path[len("/templates/"):]).resolve()
            if f.is_file() and f.parent == TEMPLATES: return self._send(200, f.read_bytes(), "text/html; charset=utf-8")
        self._send(404, {"error": "not found"})
    def do_DELETE(self):
        with LOCK: MESSAGES.clear()
        self._send(200, {"ok": True})
    def log_message(self, *args): pass

Controller(Smtp(), hostname="127.0.0.1", port=2500).start()
print("mailbox: smtp 127.0.0.1:2500, http 127.0.0.1:2501", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", 2501), Web).serve_forever()
