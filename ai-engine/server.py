#!/usr/bin/env python3
"""
Playard Game AI 1.1 Server (RPi 3B live prototype & Pi 5 ready).
Serves JSON API over HTTP on 127.0.0.1:5010 (proxied at /ai-api/).
"""
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from agent_tools import run_gemini_cycle
from corpus import build_seed_text
from transformer_engine import PlayardTransformer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
CHECKPOINT_PATH = os.path.join(DATA_DIR, "checkpoint.json")
MEMORY_PATH = os.path.join(DATA_DIR, "memory.json")

MEMORY_LIMIT = 60
PROFILE = os.environ.get("PLAYARD_AI_PROFILE", "rpi3b").strip().lower()
PORT = int(os.environ.get("PLAYARD_AI_PORT", "5010"))

STATE_LOCK = threading.Lock()
TRANSFORMER = PlayardTransformer(profile=PROFILE)
MEMORY = []


def _load_memory() -> list:
    if not os.path.exists(MEMORY_PATH):
        return []
    try:
        with open(MEMORY_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, list):
                return data[-MEMORY_LIMIT:]
    except Exception:
        pass
    return []


def _save_memory(mem: list) -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = MEMORY_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(mem[-MEMORY_LIMIT:], f, ensure_ascii=False, indent=1)
    os.replace(tmp, MEMORY_PATH)


def _save_worker() -> None:
    last_saved_steps = TRANSFORMER.train_steps_total
    while True:
        time.sleep(15)
        try:
            if TRANSFORMER.train_steps_total != last_saved_steps:
                with STATE_LOCK:
                    TRANSFORMER.save_checkpoint(CHECKPOINT_PATH)
                    last_saved_steps = TRANSFORMER.train_steps_total
        except Exception:
            pass


def init_engine() -> None:
    global MEMORY
    loaded = TRANSFORMER.load_checkpoint(CHECKPOINT_PATH)
    if not loaded:
        seed = build_seed_text()
        TRANSFORMER.train_on_text(seed, epochs=5, max_steps=3200, lr_scale=1.0)
        TRANSFORMER.save_checkpoint(CHECKPOINT_PATH)
    MEMORY = _load_memory()
    threading.Thread(target=_save_worker, daemon=True).start()


class PlayardAiHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(min(length, 65536)) or b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            self._json({"error": "invalid json"}, 400)
            return

        if self.path.endswith("/chat"):
            msg = str(body.get("message", "")).strip()
            if not msg:
                self._json({"error": "empty message"}, 400)
                return
            t0 = time.monotonic()
            with STATE_LOCK:
                global MEMORY
                reply, thought, actions, updated_mem = run_gemini_cycle(msg, MEMORY, TRANSFORMER)
                MEMORY = updated_mem[-MEMORY_LIMIT:]
                _save_memory(MEMORY)
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            self._json({
                "reply": reply,
                "thought": thought,
                "actions": actions,
                "memory": MEMORY,
                "timing_ms": elapsed_ms,
                "model": f"Playard Game AI 1.1 ({TRANSFORMER.profile})",
            })
        elif self.path.endswith("/train"):
            text = str(body.get("text", "")).strip()
            if text:
                with STATE_LOCK:
                    TRANSFORMER.train_on_text(text, epochs=2, max_steps=220, lr_scale=0.8)
                    TRANSFORMER.save_checkpoint(CHECKPOINT_PATH)
            self._json({"status": "trained", "vocab": len(TRANSFORMER.stoi), "steps": TRANSFORMER.train_steps_total})
        elif self.path.endswith("/clear"):
            with STATE_LOCK:
                MEMORY = []
                _save_memory(MEMORY)
                img_dir = os.path.join(DATA_DIR, "images")
                try:
                    for fn in os.listdir(img_dir):
                        os.remove(os.path.join(img_dir, fn))
                except Exception:
                    pass
            self._json({"ok": True, "memory_count": 0})
        else:
            self._json({"error": "not found"}, 404)

    def do_GET(self):
        if "/images/" in self.path:
            import re as _re
            fname = self.path.split("/images/", 1)[1].split("?", 1)[0]
            if not _re.match(r"^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|svg)$", fname):
                self._json({"error": "invalid image path"}, 400)
                return
            fpath = os.path.join(DATA_DIR, "images", fname)
            if not os.path.isfile(fpath):
                self._json({"error": "image not found"}, 404)
                return
            ext = fname.rsplit(".", 1)[1].lower()
            ctype = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "svg": "image/svg+xml"}[ext]
            with open(fpath, "rb") as f:
                raw = f.read()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", "public, max-age=604800")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        elif self.path.endswith("/status"):
            with STATE_LOCK:
                self._json({
                    "ok": True,
                    "model": "Playard Game AI 1.1",
                    "profile": TRANSFORMER.profile,
                    "layers": TRANSFORMER.n_layers,
                    "vocab": len(TRANSFORMER.stoi),
                    "d_model": TRANSFORMER.d_model,
                    "heads": TRANSFORMER.n_heads,
                    "context_len": TRANSFORMER.context_len,
                    "params": TRANSFORMER.estimate_param_count(),
                    "train_steps": TRANSFORMER.train_steps_total,
                    "memory_count": len(MEMORY),
                    "memory_limit": MEMORY_LIMIT,
                    "tools": [
                        "language_nlu", "math_solver", "math_algebra", "math_sequence",
                        "logic_deduce", "logic_verify", "context_calc", "live_currency",
                        "applied_finance", "applied_physics", "applied_health",
                        "decision_matrix", "science_reasoning", "time_now", "wiki_search",
                        "playard_info", "code_helper", "neural_image_gen", "local_image_gen",
                        "self_introspect", "memory_reflect", "system_status", "neural_transformer",
                    ],
                })
        elif self.path.endswith("/memory"):
            with STATE_LOCK:
                self._json({"memory": MEMORY})
        else:
            self._json({"error": "not found"}, 404)

    def _json(self, obj, code=200):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    init_engine()
    ThreadingHTTPServer(("127.0.0.1", PORT), PlayardAiHandler).serve_forever()


if __name__ == "__main__":
    main()
