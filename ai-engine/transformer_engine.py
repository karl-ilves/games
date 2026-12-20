"""
Playard Causal Multi-Head Transformer Engine (Pure Python, RPi 3B & Pi 5 ready).
Includes positional embeddings, 2-head causal self-attention, RMSNorm,
feed-forward block, online SGD learning, top-k decoding with repetition penalty,
and JSON checkpoint persistence.
"""
import json
import math
import os
import random
import re
import time
from typing import Dict, List, Optional, Tuple

PROFILES = {
    "rpi3b": {
        "d_model": 32,
        "n_heads": 2,
        "ff_dim": 64,
        "context_len": 24,
        "lr": 0.14,
        "max_vocab": 700,
    },
    "pi5": {
        "d_model": 96,
        "n_heads": 4,
        "ff_dim": 192,
        "context_len": 64,
        "lr": 0.08,
        "max_vocab": 4000,
    },
}

TOKEN_RE = re.compile(r"\d+\.\d+|\w+|[.,!?;:\n+\-*/=()]")


def tokenize(text: str) -> List[str]:
    if not text:
        return []
    return TOKEN_RE.findall(text.lower())


def normalize_et(word: str) -> str:
    return (
        word.replace("ä", "a")
        .replace("ö", "o")
        .replace("ü", "u")
        .replace("õ", "o")
    )


def rand_vec(n: int, scale: float = 0.04) -> List[float]:
    return [(random.random() * 2.0 - 1.0) * scale for _ in range(n)]


def rand_mat(rows: int, cols: int, scale: float = 0.04) -> List[List[float]]:
    return [rand_vec(cols, scale) for _ in range(rows)]


def dot(a: List[float], b: List[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def rms_norm(v: List[float], eps: float = 1e-6) -> List[float]:
    ms = sum(x * x for x in v) / (len(v) or 1)
    inv = 1.0 / math.sqrt(ms + eps)
    return [x * inv for x in v]


def softmax(logits: List[float]) -> List[float]:
    if not logits:
        return []
    m = max(logits)
    exps = [math.exp(max(-30.0, min(30.0, x - m))) for x in logits]
    s = sum(exps) or 1.0
    return [e / s for e in exps]


def clip(val: float, limit: float = 1.0) -> float:
    if val > limit:
        return limit
    if val < -limit:
        return -limit
    return val


class PlayardTransformer:
    def __init__(self, profile: str = "rpi3b"):
        cfg = PROFILES.get(profile, PROFILES["rpi3b"])
        self.profile = profile if profile in PROFILES else "rpi3b"
        self.d_model: int = cfg["d_model"]
        self.n_heads: int = cfg["n_heads"]
        self.head_dim: int = self.d_model // self.n_heads
        self.ff_dim: int = cfg["ff_dim"]
        self.context_len: int = cfg["context_len"]
        self.lr: float = cfg["lr"]
        self.max_vocab: int = cfg["max_vocab"]

        self.stoi: Dict[str, int] = {}
        self.itos: Dict[int, str] = {}
        self.norm_map: Dict[str, int] = {}
        self.train_steps_total: int = 0

        self.W_emb: List[List[float]] = []
        self.W_pos: List[List[float]] = rand_mat(self.context_len, self.d_model, 0.03)
        self.W_q: List[List[float]] = rand_mat(self.d_model, self.d_model, 0.06)
        self.W_k: List[List[float]] = rand_mat(self.d_model, self.d_model, 0.06)
        self.W_v: List[List[float]] = rand_mat(self.d_model, self.d_model, 0.06)
        self.W_proj: List[List[float]] = rand_mat(self.d_model, self.d_model, 0.05)
        self.W_ff1: List[List[float]] = rand_mat(self.d_model, self.ff_dim, 0.05)
        self.W_ff2: List[List[float]] = rand_mat(self.ff_dim, self.d_model, 0.05)
        self.W_out: List[List[float]] = [[] for _ in range(self.d_model)]
        self.b_out: List[float] = []

        self.ensure_token("<unk>")

    def ensure_token(self, tok: str, allow_grow: bool = True) -> int:
        if tok in self.stoi:
            return self.stoi[tok]
        if not allow_grow or len(self.stoi) >= self.max_vocab:
            norm = normalize_et(tok)
            if norm in self.norm_map:
                return self.norm_map[norm]
            return self.stoi["<unk>"]
        idx = len(self.stoi)
        self.stoi[tok] = idx
        self.itos[idx] = tok
        norm = normalize_et(tok)
        if norm not in self.norm_map:
            self.norm_map[norm] = idx
        self.W_emb.append(rand_vec(self.d_model, 0.05))
        for r in range(self.d_model):
            self.W_out[r].append((random.random() * 2.0 - 1.0) * 0.03)
        self.b_out.append(0.0)
        return idx

    def lookup_ids(self, tokens: List[str], allow_grow: bool = False) -> List[int]:
        ids: List[int] = []
        for tok in tokens:
            if tok in self.stoi:
                ids.append(self.stoi[tok])
            elif allow_grow:
                ids.append(self.ensure_token(tok, allow_grow=True))
            else:
                norm = normalize_et(tok)
                ids.append(self.norm_map.get(norm, self.stoi["<unk>"]))
        return ids or [self.stoi["<unk>"]]

    def _mat_mul_vec(self, M: List[List[float]], v: List[float]) -> List[float]:
        # M is (in_dim x out_dim), v is (in_dim)
        out_dim = len(M[0]) if M else 0
        out = [0.0] * out_dim
        for i, vi in enumerate(v):
            if vi == 0.0:
                continue
            row = M[i]
            for j in range(out_dim):
                out[j] += vi * row[j]
        return out

    def forward_step(self, token_ids: List[int]) -> Tuple[List[float], List[float], List[float], List[float], List[float]]:
        ctx = token_ids[-self.context_len :]
        T = len(ctx)
        xs = []
        for pos, tid in enumerate(ctx):
            emb = self.W_emb[tid]
            pe = self.W_pos[pos]
            xs.append(rms_norm([emb[j] + pe[j] for j in range(self.d_model)]))

        # Multi-head causal self-attention at final position T-1
        x_last = xs[-1]
        q_full = self._mat_mul_vec(self.W_q, x_last)
        k_list = [self._mat_mul_vec(self.W_k, x) for x in xs]
        v_list = [self._mat_mul_vec(self.W_v, x) for x in xs]

        attn_concat = [0.0] * self.d_model
        mean_weights = [0.0] * T
        scale = 1.0 / math.sqrt(self.head_dim or 1)
        for h_idx in range(self.n_heads):
            s0 = h_idx * self.head_dim
            s1 = s0 + self.head_dim
            qh = q_full[s0:s1]
            scores = [dot(qh, k_list[t][s0:s1]) * scale for t in range(T)]
            weights = softmax(scores)
            for t in range(T):
                wt = weights[t]
                mean_weights[t] += wt / self.n_heads
                vt = v_list[t]
                for d in range(s0, s1):
                    attn_concat[d] += wt * vt[d]

        # Context-weighted representation excluding structural role delimiters (user, ai, :, \n)
        delim_ids = {
            self.stoi.get("user", -1),
            self.stoi.get("ai", -1),
            self.stoi.get(":", -1),
            self.stoi.get("\n", -1),
        }
        ctx_blend = [0.0] * self.d_model
        content_weight = 0.0
        for t, x in enumerate(xs):
            if ctx[t] in delim_ids:
                continue
            wt = mean_weights[t] + 1.0 / (T or 1)
            content_weight += wt
            for d in range(self.d_model):
                ctx_blend[d] += wt * x[d]
        if content_weight > 0.0:
            inv_cw = 1.6 / content_weight
            ctx_blend = [v * inv_cw for v in ctx_blend]

        attn_out = self._mat_mul_vec(self.W_proj, attn_concat)
        h1 = rms_norm([0.6 * x_last[j] + 0.6 * attn_out[j] + ctx_blend[j] for j in range(self.d_model)])

        # Feed-forward block (ReLU)
        ff_pre = self._mat_mul_vec(self.W_ff1, h1)
        ff_act = [v if v > 0.0 else 0.0 for v in ff_pre]
        ff_out = self._mat_mul_vec(self.W_ff2, ff_act)
        h2 = rms_norm([h1[j] + ff_out[j] for j in range(self.d_model)])

        # Output logits
        vocab_size = len(self.stoi)
        logits = list(self.b_out[:vocab_size])
        for r in range(self.d_model):
            hr = h2[r]
            row = self.W_out[r]
            for c in range(vocab_size):
                logits[c] += hr * row[c]
        return logits, h1, h2, ff_act, mean_weights

    def _split_dialogue_turns(self, text: str) -> List[str]:
        # Keep individual "user : ... ai : ..." segments separate so context doesn't bleed across unrelated seed pairs
        raw_parts = re.split(r"(?=\buser\s*:)", text)
        turns = [p.strip() for p in raw_parts if p.strip()]
        return turns if turns else [text]

    def train_on_text(self, text: str, epochs: int = 1, max_steps: int = 500, lr_scale: float = 1.0) -> int:
        turns = self._split_dialogue_turns(text)
        # Pre-tokenize all turns and ensure vocab
        parsed_turns: List[Tuple[List[int], List[bool]]] = []
        for turn in turns:
            toks = tokenize(turn)
            if len(toks) < 2:
                continue
            ids = [self.ensure_token(t, allow_grow=True) for t in toks]
            in_ai_span: List[bool] = [False] * len(toks)
            speaking_ai = False
            has_role_markers = ("ai" in toks and "user" in toks)
            for idx, tok in enumerate(toks):
                if tok == "ai" and idx + 1 < len(toks) and toks[idx + 1] == ":":
                    speaking_ai = True
                    continue
                if tok == "user" and idx + 1 < len(toks) and toks[idx + 1] == ":":
                    speaking_ai = False
                    continue
                in_ai_span[idx] = speaking_ai if has_role_markers else True
                if tok == "\n" and speaking_ai:
                    speaking_ai = False
            parsed_turns.append((ids, in_ai_span))

        if not parsed_turns:
            return 0

        vocab_size = len(self.stoi)
        steps = 0
        lr = self.lr * lr_scale
        for _ in range(epochs):
            random.shuffle(parsed_turns)
            for ids, in_ai_span in parsed_turns:
                for i in range(len(ids) - 1):
                    if not in_ai_span[i + 1]:
                        continue
                    ctx = ids[max(0, i - self.context_len + 1) : i + 1]
                    target = ids[i + 1]
                    logits, h1, h2, ff_act, mean_weights = self.forward_step(ctx)
                    probs = softmax(logits)

                    d_h2 = [0.0] * self.d_model
                    for c in range(vocab_size):
                        grad = probs[c] - (1.0 if c == target else 0.0)
                        if abs(grad) < 0.0025:
                            continue
                        self.b_out[c] -= lr * 0.06 * grad
                        for r in range(self.d_model):
                            w_rc = self.W_out[r][c]
                            d_h2[r] += grad * w_rc
                            self.W_out[r][c] -= lr * clip(grad * h2[r])

                    # Update FFN2, FFN1, positional embedding, and content token embeddings
                    ff_lr = lr * 0.22
                    d_ff = [0.0] * self.ff_dim
                    for f_idx, f_val in enumerate(ff_act):
                        if f_val > 0.0:
                            row = self.W_ff2[f_idx]
                            g_f = 0.0
                            for r in range(self.d_model):
                                g_f += d_h2[r] * row[r]
                                row[r] -= ff_lr * clip(d_h2[r] * f_val)
                            d_ff[f_idx] = clip(g_f)

                    for r in range(self.d_model):
                        hr = h1[r]
                        if abs(hr) < 1e-6:
                            continue
                        ff1_row = self.W_ff1[r]
                        for f_idx, gf in enumerate(d_ff):
                            if gf != 0.0:
                                ff1_row[f_idx] -= ff_lr * 0.7 * clip(gf * hr)

                    clipped_dh = [clip(d_h2[r]) for r in range(self.d_model)]
                    delim_ids = {
                        self.stoi.get("user", -1),
                        self.stoi.get("ai", -1),
                        self.stoi.get(":", -1),
                        self.stoi.get("\n", -1),
                    }
                    T = len(ctx)
                    for pos, tid in enumerate(ctx):
                        if tid in delim_ids:
                            scale_t = lr * 0.04
                        else:
                            scale_t = lr * (0.45 + 0.55 * mean_weights[pos])
                        emb_row = self.W_emb[tid]
                        pos_row = self.W_pos[pos]
                        for r in range(self.d_model):
                            g = clipped_dh[r]
                            emb_row[r] -= scale_t * g
                            if pos == T - 1:
                                pos_row[r] -= lr * 0.15 * g

                    steps += 1
                    self.train_steps_total += 1
                    if steps >= max_steps:
                        return steps
        return steps

    def known_token_ratio(self, text: str) -> float:
        toks = [t for t in tokenize(text) if t.isalnum()]
        if not toks:
            return 1.0
        known = 0
        for t in toks:
            if t in self.stoi or normalize_et(t) in self.norm_map:
                known += 1
        return known / len(toks)

    def generate_text(
        self,
        context_text: str,
        max_tokens: int = 26,
        temperature: float = 0.65,
        top_k: int = 5,
    ) -> str:
        reply, _ = self.generate_with_confidence(
            context_text, max_tokens=max_tokens, temperature=temperature, top_k=top_k
        )
        return reply

    def generate_with_confidence(
        self,
        context_text: str,
        max_tokens: int = 26,
        temperature: float = 0.65,
        top_k: int = 5,
    ) -> Tuple[str, float]:
        ids = self.lookup_ids(tokenize(context_text), allow_grow=False)
        out: List[str] = []
        probs_chosen: List[float] = []
        seen_counts: Dict[int, int] = {}
        unk_id = self.stoi.get("<unk>", 0)
        colon_id = self.stoi.get(":", -1)
        user_id = self.stoi.get("user", -1)
        ai_id = self.stoi.get("ai", -1)
        ban_ids = {unk_id, user_id}
        leading_ban_ids = {
            self.stoi.get("\n", -1),
            colon_id,
            self.stoi.get(",", -1),
            self.stoi.get(".", -1),
            self.stoi.get("!", -1),
            self.stoi.get("?", -1),
            self.stoi.get(";", -1),
        }

        for step_idx in range(max_tokens):
            logits, _, _, _, _ = self.forward_step(ids)
            raw_probs = softmax(logits)
            scaled = []
            for idx, val in enumerate(logits):
                if idx in ban_ids or (step_idx == 0 and idx in leading_ban_ids):
                    scaled.append(-1e9)
                    continue
                if idx == ai_id and len(out) == 0:
                    scaled.append(-1e9)
                    continue
                rep = seen_counts.get(idx, 0)
                penalized = val / (1.35 ** rep) if val > 0 else val * (1.35 ** rep)
                scaled.append(penalized / max(0.15, temperature))

            top = sorted(enumerate(scaled), key=lambda x: x[1], reverse=True)[: max(1, top_k)]
            top_indices = [t[0] for t in top]
            top_probs = softmax([t[1] for t in top])

            r = random.random()
            cum = 0.0
            nxt = top_indices[0]
            for idx, p in zip(top_indices, top_probs):
                cum += p
                if r <= cum:
                    nxt = idx
                    break

            tok = self.itos.get(nxt, "")
            if (not tok or tok in ("\n", "user")) and len(out) == 0 and len(top_indices) > 1:
                nxt = top_indices[1]
                tok = self.itos.get(nxt, "")
            if not tok or tok in ("\n", "user"):
                if len(out) >= 1:
                    break
                continue
            if out and out[-1] == ":" and tok in (".", "!", "?"):
                out.pop()
            out.append(tok)
            if nxt < len(raw_probs):
                probs_chosen.append(raw_probs[nxt])
            seen_counts[nxt] = seen_counts.get(nxt, 0) + 1
            ids.append(nxt)
            if tok in (".", "!", "?") and step_idx >= 2:
                break

        reply = " ".join(out)
        for punct in (",", ".", "!", "?", ";", ":"):
            reply = reply.replace(f" {punct}", punct)
        avg_conf = (sum(probs_chosen) / len(probs_chosen)) if probs_chosen else 0.0
        return reply.strip(), avg_conf

    def save_checkpoint(self, path: str) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        payload = {
            "profile": self.profile,
            "d_model": self.d_model,
            "n_heads": self.n_heads,
            "ff_dim": self.ff_dim,
            "context_len": self.context_len,
            "train_steps_total": self.train_steps_total,
            "tokens": [self.itos[i] for i in range(len(self.stoi))],
            "W_emb": [[round(x, 5) for x in row] for row in self.W_emb],
            "W_pos": [[round(x, 5) for x in row] for row in self.W_pos],
            "W_q": [[round(x, 5) for x in row] for row in self.W_q],
            "W_k": [[round(x, 5) for x in row] for row in self.W_k],
            "W_v": [[round(x, 5) for x in row] for row in self.W_v],
            "W_proj": [[round(x, 5) for x in row] for row in self.W_proj],
            "W_ff1": [[round(x, 5) for x in row] for row in self.W_ff1],
            "W_ff2": [[round(x, 5) for x in row] for row in self.W_ff2],
            "W_out": [[round(x, 5) for x in row] for row in self.W_out],
            "b_out": [round(x, 5) for x in self.b_out],
        }
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, path)

    def load_checkpoint(self, path: str) -> bool:
        if not os.path.exists(path):
            return False
        try:
            with open(path, "r", encoding="utf-8") as f:
                p = json.load(f)
            if p.get("d_model") != self.d_model or p.get("n_heads") != self.n_heads or p.get("context_len") != self.context_len:
                return False
            tokens = p["tokens"]
            self.stoi = {tok: i for i, tok in enumerate(tokens)}
            self.itos = {i: tok for i, tok in enumerate(tokens)}
            self.norm_map = {}
            for i, tok in enumerate(tokens):
                nm = normalize_et(tok)
                if nm not in self.norm_map:
                    self.norm_map[nm] = i
            self.train_steps_total = int(p.get("train_steps_total", 0))
            self.W_emb = p["W_emb"]
            self.W_pos = p["W_pos"]
            self.W_q = p["W_q"]
            self.W_k = p["W_k"]
            self.W_v = p["W_v"]
            self.W_proj = p["W_proj"]
            self.W_ff1 = p["W_ff1"]
            self.W_ff2 = p["W_ff2"]
            self.W_out = p["W_out"]
            self.b_out = p["b_out"]
            return True
        except Exception:
            return False
