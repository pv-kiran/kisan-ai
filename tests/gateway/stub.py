"""Fake Gemini and Groq endpoints inside the sealed gateway container. A "case:x" marker in the
prompt selects the behaviour. GET /calls returns what was received."""
import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CALLS = []
TEXT = ["നമസ്കാരം ", "किसान ", "hello"]


def gemini(text, finish=None, usage=False):
    parts = [{"text": "HIDDEN REASONING", "thought": True}] if not finish else []
    body = {"candidates": [{"content": {"parts": parts + [{"text": text}], "role": "model"}}],
            "modelVersion": "gemini-3.8-flash"}
    if finish:
        body["candidates"][0]["finishReason"] = finish
    if usage:
        body["usageMetadata"] = {"promptTokenCount": 12, "candidatesTokenCount": 5,
                                 "thoughtsTokenCount": 7, "totalTokenCount": 24}
    return body


def groq(delta, finish=None, usage=None, kind="chat.completion.chunk", key="delta"):
    body = {"id": "x", "object": kind, "created": 1, "model": "openai/gpt-oss-120b",
            "choices": [{"index": 0, key: delta, "finish_reason": finish}]}
    if usage:
        body["usage"] = usage
    body["service_tier"] = "on_demand"  # real Groq replies carry it
    return body


USAGE = {"prompt_tokens": 12, "completion_tokens": 12, "total_tokens": 24}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body, headers=()):
        data = json.dumps(body).encode()
        self.send_response(status)
        for name, value in [("content-type", "application/json"),
                            ("content-length", str(len(data))), *headers]:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200, CALLS)

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("content-length", 0))).decode()
        request = json.loads(raw)
        CALLS.append({"path": self.path.split("?")[0], "body": request,
                      "keyInUrl": "-key" in self.path})
        is_gemini = "GenerateContent" in self.path or "generateContent" in self.path
        stream = "streamGenerateContent" in self.path or request.get("stream")

        if "case:high-demand" in raw:  # what Google answered on 2026-12-29
            message = ("This model is currently experiencing high demand. Spikes in demand are "
                       "usually temporary. Please try again later.")
            return self.reply(503, {"error": {"code": 503, "message": message,
                                              "status": "UNAVAILABLE"}})

        for status in (401, 429, 500, 503):
            if f"case:{status}" in raw:
                daily = "case:429-daily" in raw
                message = "Quota exceeded per day" if daily else "stub failure"
                error = {"error": {"code": status, "message": message, "status": "X",
                                   "type": "x"}}
                return self.reply(status, error, [("retry-after", "2")] if status == 429 else [])
        if "case:slow" in raw:
            time.sleep(8)

        if not stream:
            if is_gemini:
                return self.reply(200, gemini("".join(TEXT), "STOP", True))
            message = {"role": "assistant", "content": "".join(TEXT), "reasoning": "HIDDEN REASONING"}
            return self.reply(200, groq(message, "stop", USAGE, "chat.completion", "message"))

        # Chunked, so that a broken connection differs from a finished body.
        self.protocol_version = "HTTP/1.1"
        self.close_connection = True
        self.send_response(200)
        self.send_header("content-type", "text/event-stream")
        self.send_header("transfer-encoding", "chunked")
        self.send_header("connection", "close")
        self.end_headers()

        def write(data):
            self.wfile.write(f"{len(data):x}\r\n".encode() + data + b"\r\n")
            self.wfile.flush()

        def send(body):
            write(f"data: {json.dumps(body, ensure_ascii=False)}\n\n".encode())
            time.sleep(0.05)

        for index, text in enumerate(TEXT):
            send(gemini(text) if is_gemini else
                 groq({"content": text, **({"reasoning": "HIDDEN REASONING"} if not index else {})}))
            if "case:drop" in raw:
                return  # no final chunk: the connection breaks
            if "case:eof" in raw:
                return write(b"")  # a complete body, but the model never said it finished
        if is_gemini:
            send(gemini("", "STOP", True))
        else:
            send(groq({}, "stop"))
            if request.get("stream_options", {}).get("include_usage"):
                send({**groq({}), "choices": [], "usage": USAGE})
            write(b"data: [DONE]\n\n")
        write(b"")


ThreadingHTTPServer(("127.0.0.1", 9999), Handler).serve_forever()
