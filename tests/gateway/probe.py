"""Runs inside the sealed gateway container. Exercises the real gateway against the stub and
prints one JSON document with what happened."""
import json
import os
import socket
import urllib.error
import urllib.request

KEY = os.environ["LITELLM_MASTER_KEY"]


def calls():
    with urllib.request.urlopen("http://127.0.0.1:9999/calls", timeout=10) as response:
        return json.load(response)


def chat(model, case, stream=False, timeout=60):
    body = {"model": model, "messages": [{"role": "user", "content": f"case:{case}"}],
            "max_tokens": 64, "stream": stream, "num_retries": 0, "disable_fallbacks": True}
    if stream:
        body["stream_options"] = {"include_usage": True}
    request = urllib.request.Request(
        "http://127.0.0.1:4000/v1/chat/completions", json.dumps(body).encode(),
        {"authorization": f"Bearer {KEY}", "content-type": "application/json"})
    before = len(calls())
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status, headers, text = response.status, response.headers, response.read().decode()
    except urllib.error.HTTPError as error:
        status, headers, text = error.code, error.headers, error.read().decode()
    new = calls()[before:]
    return {"model": model, "case": case, "stream": stream, "status": status,
            "upstream": len(new), "retryAfter": headers.get("retry-after"),
            "body": text, "sent": new[0]["body"] if new else None,
            "keyInUrl": any(call["keyInUrl"] for call in new),
            "path": new[0]["path"] if new else None}


try:
    socket.create_connection(("1.1.1.1", 443), timeout=3).close()
    egress = "open"
except OSError:
    egress = "blocked"

results = []
for model in ("kisan-chat", "kisan-chat-backup"):
    for case in ("ok", "401", "429", "429-daily", "500", "503", "high-demand"):
        results.append(chat(model, case))
    for case in ("ok", "429", "500", "high-demand", "drop", "eof"):
        results.append(chat(model, case, stream=True))
results += [chat("probe-limited", "ok"), chat("probe-limited", "ok")]
results.append(chat("gemini/gemini-3.8-pro", "ok"))
print(json.dumps({"egress": egress, "results": results}, ensure_ascii=False))
