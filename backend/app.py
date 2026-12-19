#!/usr/bin/env python3
"""Nakshatra chat proxy — tiny stdlib service on cotax.

Calls Manu's FreeLLMAPI (loopback) server-side; the unified key is read
from the process env only and never reaches clients, logs, or responses.
Contract:
  GET  /api/health -> {"ok": true}
  POST /api/chat   -> {"reply": "...", "model": "...", "provider": "..."}
  POST /api/chat/stream -> SSE data: {"delta": "..."} ... {"done": true}
  POST /api/charts, /api/rectify, /api/panchang, /api/compat -> JSON
Both also answer under the /nakshatra prefix (Funnel may or may not strip).
Personal context from requests is never logged.
"""

import json
import os
import threading
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "8921"))
BASE_PATH = os.environ.get("BASE_PATH", "/nakshatra").rstrip("/")
LLM_BASE = os.environ.get("FREELLMAPI_URL", "http://127.0.0.1:3001/v1").rstrip("/")
LLM_KEY = os.environ.get("FREELLMAPI_KEY", "")
MODEL = os.environ.get("NAKSHATRA_MODEL", "auto")
MAX_TOKENS = 800
UPSTREAM_TIMEOUT = 45
MAX_BODY = 32 * 1024
MAX_MESSAGES = 20
MAX_MSG_CHARS = 2000
MAX_TOTAL_CHARS = 12000
MAX_CONTEXT_CHARS = 2000
RATE_PER_MIN_IP = 6
RATE_PER_DAY_TOTAL = 60
CAPS = {"chat": (6, 60), "charts": (12, 200), "rectify": (6, 60),
        "panchang": (12, 200), "compat": (12, 200)}
LANGUAGES = {"English", "Hindi", "Tamil"}

_state_lock = threading.Lock()
_ip_hits = defaultdict(deque)
_day = {"date": "", "count": 0, "charts": 0, "rectify": 0,
        "panchang": 0, "compat": 0}
_llm_sem = threading.Semaphore(2)
STATE_FILE = os.path.join(os.environ.get("STATE_DIRECTORY", "/tmp"), "nakshatra-state.json")


def _load_day():
    try:
        with open(STATE_FILE) as f:
            d = json.load(f)
        _day["date"] = str(d.get("date", ""))
        for k in ("count", "charts", "rectify", "panchang", "compat"):
            _day[k] = int(d.get(k, 0))
    except Exception:
        pass


def _save_day():
    try:
        tmp = STATE_FILE + ".tmp"
        with open(tmp, "w") as f:
            json.dump(_day, f)
        os.replace(tmp, STATE_FILE)
    except Exception:
        pass


_load_day()


def check_caps(ip, kind="chat"):
    """Returns (ok, error). Counts this request when ok."""
    per_min, per_day = CAPS[kind]
    now = time.time()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _state_lock:
        dq = _ip_hits[(kind, ip)]
        while dq and now - dq[0] > 60:
            dq.popleft()
        if len(dq) >= per_min:
            return False, "Rate limit: please wait a minute and try again."
        if _day["date"] != today:
            _day["date"] = today
            for k in ("count", "charts", "rectify", "panchang", "compat"):
                _day[k] = 0
        day_key = {"chat": "count"}.get(kind, kind)
        if _day[day_key] >= per_day:
            return False, "Daily limit reached for this personal app. Try again tomorrow."
        dq.append(now)
        _day[day_key] += 1
        _save_day()
        return True, ""


def system_prompt(mode, ctx):
    language = ctx.get("language") if ctx.get("language") in LANGUAGES else "English"
    parts = [
        "You are the AI guide inside Manu's Nakshatra, a private personal "
        "astrology app built only for Manu. You are a warm, wise, direct "
        "personal astro guide. You are an AI reflective guide, never a human "
        "astrologer, and you never claim otherwise.",
        "Ground every personal detail ONLY in the context supplied below. "
        "If something is not in the context, do not invent it — ask, or speak "
        "generally. Chart figures are approximate; say so if precision matters.",
        "No medical or financial guarantees or specific advice, no fear-based "
        "dosha selling, no remedies to buy, no certain predictions. Frame "
        "astrology as reflection and timing, with Manu's own effort decisive.",
        "Keep replies short: a few sentences, one concrete next step, and end "
        "with one follow-up question. No lists unless truly needed.",
        f"Reply in {language}.",
    ]
    for label, key in (("Profile", "profileSummary"), ("Today", "todaySummary"),
                       ("Journal", "journalSummary")):
        val = str(ctx.get(key) or "").strip()[:MAX_CONTEXT_CHARS]
        if val:
            parts.append(f"{label} context: {val}")
    if mode == "greeting":
        parts.append(
            "Talk first: greet Manu by name if it appears in the context, "
            "reference today from the context, give one concrete focus for "
            "the day, and end with one warm question about his energy or "
            "the decision on his mind.")
    return "\n\n".join(parts)


def validate(body):
    """Returns (mode, messages, context) or raises ValueError(message)."""
    if not isinstance(body, dict):
        raise ValueError("Body must be a JSON object.")
    mode = body.get("mode", "chat")
    if mode not in ("greeting", "chat"):
        raise ValueError("mode must be 'greeting' or 'chat'.")
    raw = body.get("messages") or []
    if not isinstance(raw, list) or len(raw) > MAX_MESSAGES:
        raise ValueError(f"messages must be a list of at most {MAX_MESSAGES}.")
    messages, total = [], 0
    for m in raw:
        if not isinstance(m, dict) or m.get("role") not in ("user", "assistant"):
            raise ValueError("Each message needs role 'user' or 'assistant'.")
        content = str(m.get("content") or "").strip()
        if not content or len(content) > MAX_MSG_CHARS:
            raise ValueError(f"Each message must be 1-{MAX_MSG_CHARS} characters.")
        total += len(content)
        messages.append({"role": m["role"], "content": content})
    if total > MAX_TOTAL_CHARS:
        raise ValueError("Conversation is too long; start a fresh chat.")
    if mode == "chat" and not any(m["role"] == "user" for m in messages):
        raise ValueError("chat mode needs at least one user message.")
    ctx = body.get("context") or {}
    if not isinstance(ctx, dict):
        raise ValueError("context must be an object.")
    return mode, messages, ctx


def _upstream_request(mode, messages, ctx, stream):
    upstream_messages = [{"role": "system", "content": system_prompt(mode, ctx)}]
    if mode == "greeting":
        upstream_messages.append(
            {"role": "user", "content": "Greet me first and open today's conversation."})
    else:
        upstream_messages += messages
    payload = json.dumps({
        "model": MODEL,
        "messages": upstream_messages,
        "temperature": 0.7,
        "max_tokens": MAX_TOKENS,
        "stream": bool(stream),
    }).encode()
    return urllib.request.Request(
        f"{LLM_BASE}/chat/completions", data=payload, method="POST",
        headers={"Authorization": f"Bearer {LLM_KEY}",
                 "Content-Type": "application/json"})


def parse_sse_line(line):
    """One upstream SSE line -> (delta_text, model, is_done).
    Tolerates non-JSON keepalives and delta/message content shapes."""
    line = line.strip()
    if not line.startswith("data:"):
        return "", None, False
    data = line[5:].strip()
    if data == "[DONE]":
        return "", None, True
    try:
        obj = json.loads(data)
    except ValueError:
        return "", None, False
    model = str(obj["model"]) if obj.get("model") else None
    choices = obj.get("choices") or []
    delta = ""
    if choices:
        part = choices[0].get("delta") or choices[0].get("message") or {}
        delta = str(part.get("content") or "")
    return delta, model, False


def stream_llm(mode, messages, ctx, emit):
    """Stream upstream SSE, calling emit(event_dict) per delta and once
    at the end ({done,model} or {error}). Same caps/prompt as /chat;
    caller enforces caps before calling. Logs status/model/latency only."""
    if not LLM_KEY:
        emit({"error": "AI is not configured on the server yet."})
        return
    req = _upstream_request(mode, messages, ctx, stream=True)
    started = time.monotonic()
    if not _llm_sem.acquire(timeout=10):
        emit({"error": "AI is busy right now; try again in a moment."})
        return
    model, got_any = None, False
    try:
        with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as r:
            for raw in r:
                delta, m, done = parse_sse_line(raw.decode("utf-8", "replace"))
                if m:
                    model = m
                if delta:
                    got_any = True
                    emit({"delta": delta})
                if done:
                    break
    except urllib.error.HTTPError as e:
        print(f"chat-stream mode={mode} upstream_http={e.code} "
              f"ms={int((time.monotonic()-started)*1000)}", flush=True)
        emit({"error": "AI routes are rate-limited right now; try again shortly."
              if e.code == 429 else
              "AI route unavailable right now; try again shortly."})
        return
    except Exception as e:  # timeout / connection / client disconnect
        print(f"chat-stream mode={mode} upstream_error={type(e).__name__} "
              f"ms={int((time.monotonic()-started)*1000)}", flush=True)
        if not got_any:
            emit({"error": "AI took too long to answer; try again."})
        else:
            emit({"done": True, "model": model, "truncated": True})
        return
    finally:
        _llm_sem.release()
    if not got_any:
        print(f"chat-stream mode={mode} upstream_empty "
              f"ms={int((time.monotonic()-started)*1000)}", flush=True)
        emit({"error": "AI returned an empty reply; try again."})
        return
    print(f"chat-stream mode={mode} ok model={model or '?'} "
          f"ms={int((time.monotonic()-started)*1000)}", flush=True)
    emit({"done": True, "model": model})


def call_llm(mode, messages, ctx):
    """Returns (status, payload_dict). Logs status/model/latency only."""
    if not LLM_KEY:
        return 503, {"error": "AI is not configured on the server yet."}
    req = _upstream_request(mode, messages, ctx, stream=False)
    started = time.monotonic()
    if not _llm_sem.acquire(timeout=10):
        return 429, {"error": "AI is busy right now; try again in a moment."}
    try:
        with urllib.request.urlopen(req, timeout=UPSTREAM_TIMEOUT) as r:
            data = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        print(f"chat mode={mode} upstream_http={e.code} "
              f"ms={int((time.monotonic()-started)*1000)}", flush=True)
        if e.code == 429:
            return 429, {"error": "AI routes are rate-limited right now; try again shortly."}
        return 502, {"error": "AI route unavailable right now; try again shortly."}
    except Exception as e:  # timeout / connection / bad JSON
        print(f"chat mode={mode} upstream_error={type(e).__name__} "
              f"ms={int((time.monotonic()-started)*1000)}", flush=True)
        return 504, {"error": "AI took too long to answer; try again."}
    finally:
        _llm_sem.release()
    choices = data.get("choices") or []
    reply = ""
    if choices:
        reply = str((choices[0].get("message") or {}).get("content") or "").strip()
    if not reply:
        print(f"chat mode={mode} upstream_empty ms={int((time.monotonic()-started)*1000)}",
              flush=True)
        return 502, {"error": "AI returned an empty reply; try again."}
    out = {"reply": reply}
    if data.get("model"):
        out["model"] = str(data["model"])
    provider = data.get("provider") or data.get("x_provider")
    if provider:
        out["provider"] = str(provider)
    print(f"chat mode={mode} ok model={out.get('model','?')} "
          f"ms={int((time.monotonic()-started)*1000)}", flush=True)
    return 200, out


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "nakshatra/1.0"

    def log_message(self, fmt, *args):  # no request lines with paths/queries
        pass

    def _path(self):
        p = self.path.split("?", 1)[0].rstrip("/") or "/"
        if BASE_PATH and (p == BASE_PATH or p.startswith(BASE_PATH + "/")):
            p = p[len(BASE_PATH):] or "/"
        return p

    def _send(self, status, obj=None):
        body = b"" if obj is None else json.dumps(obj).encode()
        self.send_response(status)
        origin = self.headers.get("Origin")
        self.send_header("Access-Control-Allow-Origin", origin or "*")
        if origin:
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(204)

    def do_GET(self):
        if self._path() == "/api/health":
            self._send(200, {"ok": True})
        else:
            self._send(404, {"error": "Not found."})

    def _compute(self, kind):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > 16384:
            self._send(413, {"error": "Request body too large or missing."})
            return
        try:
            body = json.loads(self.rfile.read(length).decode())
            if not isinstance(body, dict):
                raise ValueError("Body must be a JSON object.")
        except (ValueError, UnicodeDecodeError) as e:
            self._send(400, {"error": str(e) or "Invalid request."})
            return
        fwd = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
        ip = fwd or self.client_address[0]
        ok, err = check_caps(ip, kind)
        if not ok:
            self._send(429, {"error": err})
            return
        started = time.monotonic()
        try:
            if kind in ("panchang", "compat"):
                from upgrade import compute_compat, compute_panchang
                payload = (compute_panchang(body) if kind == "panchang"
                           else compute_compat(body))
            else:
                from charts import compute_charts, compute_rectify
                payload = (compute_charts(body) if kind == "charts"
                           else compute_rectify(body))
        except ValueError as e:
            self._send(400, {"error": str(e)})
            return
        except Exception as e:  # ephemeris missing etc; no personal data logged
            print(f"{kind} error={type(e).__name__} "
                  f"ms={int((time.monotonic()-started)*1000)}", flush=True)
            self._send(503, {"error": "Chart engine unavailable on the server."})
            return
        print(f"{kind} ok ms={int((time.monotonic()-started)*1000)}", flush=True)
        self._send(200, payload)

    def _send_sse_headers(self):
        self.send_response(200)
        origin = self.headers.get("Origin")
        self.send_header("Access-Control-Allow-Origin", origin or "*")
        if origin:
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

    def do_POST(self):
        if self._path() in ("/api/charts", "/api/rectify",
                            "/api/panchang", "/api/compat"):
            self._compute(self._path().rsplit("/", 1)[1])
            return
        if self._path() not in ("/api/chat", "/api/chat/stream"):
            self._send(404, {"error": "Not found."})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            self._send(413, {"error": "Request body too large or missing."})
            return
        try:
            body = json.loads(self.rfile.read(length).decode())
            mode, messages, ctx = validate(body)
        except (ValueError, UnicodeDecodeError) as e:
            self._send(400, {"error": str(e) or "Invalid request."})
            return
        fwd = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
        ip = fwd or self.client_address[0]
        ok, err = check_caps(ip)  # stream shares the chat caps
        if not ok:
            self._send(429, {"error": err})
            return
        if self._path() == "/api/chat/stream":
            self._send_sse_headers()

            def emit(event):
                try:
                    self.wfile.write(
                        f"data: {json.dumps(event)}\n\n".encode())
                    self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError):
                    raise
            try:
                stream_llm(mode, messages, ctx, emit)
            except (BrokenPipeError, ConnectionResetError):
                pass  # client went away; nothing logged with content
            return
        status, payload = call_llm(mode, messages, ctx)
        self._send(status, payload)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
