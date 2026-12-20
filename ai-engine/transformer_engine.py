"""
Playard Deep Causal Multi-Layer Transformer Engine (Pure Python 3 stdlib, RPi 3B & Pi 5 ready).
Architecture:
- 2 Transformer blocks (rpi3b: L=2, D=48, H=4, FF=96, ctx=36) / 3 blocks (pi5: L=3, D=128, H=8)
- C-accelerated vector dot products via sum(map(mul, ...)) on [out_dim x in_dim] weights
- Morphological stem + Estonian täpitäht fold fallback in vocabulary & embeddings
- Mean-pooled neural Thought Embedding (`encode_thought`) for semantic similarity & confidence
- Top-k/temperature decoding with repetition penalty & JSON checkpoint persistence
"""
import json
import math
import os
import random
import re
from operator import mul
from typing import Any, Dict, List, Optional, Tuple

from language_nlu import fold_estonian, stem_word, tokenize

PROFILES = {
    "rpi3b": {
        "n_layers": 2,
        "d_model": 48,
        "n_heads": 4,
        "ff_dim": 96,
        "context_len": 36,
        "lr": 0.095,
        "max_vocab": 1400,
    },
    "pi5": {
        "n_layers": 3,
        "d_model": 128,
        "n_heads": 8,
        "ff_dim": 256,
        "context_len": 96,
        "lr": 0.055,
        "max_vocab": 6000,
    },
}


def rand_vec(n: int, scale: float = 0.05) -> List[float]:
    return [(random.random() * 2.0 - 1.0) * scale for _ in range(n)]


def rand_mat(rows: int, cols: int, scale: float = 0.05) -> List[List[float]]:
    return [rand_vec(cols, scale) for _ in range(rows)]


def vec_dot(a: List[float], b: List[float]) -> float:
    return sum(map(mul, a, b))


def mat_mul_vec_T(M_T: List[List[float]], v: List[float]) -> List[float]:
    """Multiply transposed matrix [out_dim][in_dim] by vector v [in_dim]. Runs inner loop in C."""
    return [sum(map(mul, row, v)) for row in M_T]


def rms_norm(v: List[float], eps: float = 1e-6) -> List[float]:
    ms = sum(map(mul, v, v)) / (len(v) or 1)
    inv = 1.0 / math.sqrt(ms + eps)
    return [x * inv for x in v]


def l2_norm(v: List[float]) -> List[float]:
    s = math.sqrt(sum(map(mul, v, v)) + 1e-9)
    return [x / s for x in v]


def softmax(logits: List[float]) -> List[float]:
    if not logits:
        return []
    m = max(logits)
    exps = [math.exp(max(-28.0, min(28.0, x - m))) for x in logits]
    s = sum(exps) or 1.0
    inv = 1.0 / s
    return [e * inv for e in exps]


def clip(val: float, limit: float = 1.0) -> float:
    if val > limit:
        return limit
    if val < -limit:
        return -limit
    return val


class TransformerBlock:
    """One causal multi-head self-attention + ReLU feed-forward block with transposed weights."""

    def __init__(self, d_model: int, n_heads: int, ff_dim: int):
        self.d_model = d_model
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        self.ff_dim = ff_dim

        self.W_q_T: List[List[float]] = rand_mat(d_model, d_model, 0.06)
        self.W_k_T: List[List[float]] = rand_mat(d_model, d_model, 0.06)
        self.W_v_T: List[List[float]] = rand_mat(d_model, d_model, 0.06)
        self.W_proj_T: List[List[float]] = rand_mat(d_model, d_model, 0.05)
        self.W_ff1_T: List[List[float]] = rand_mat(ff_dim, d_model, 0.05)
        self.W_ff2_T: List[List[float]] = rand_mat(d_model, ff_dim, 0.05)

    def forward_last(self, seq_x: List[List[float]], delim_mask: List[bool]) -> Tuple[List[float], List[float], List[float], List[float], Dict[str, Any]]:
        """Forward attention + FFN at the final token, returning activations cache."""
        h2_seq, last_cache = self.forward_sequence(seq_x, delim_mask, need_all_outputs=False)
        h1, h2, ff_act, mw = last_cache["h1"], h2_seq[-1], last_cache["ff_act"], last_cache["mw"]
        return h1, h2, ff_act, mw, last_cache

    def forward_sequence(
        self,
        seq_x: List[List[float]],
        delim_mask: List[bool],
        need_all_outputs: bool = True,
    ) -> Tuple[List[List[float]], Dict[str, Any]]:
        """
        Compute K and V projections once for all T tokens (O(T) instead of O(T^2)),
        then compute causal attention and FFN for either all positions or final position.
        """
        T = len(seq_x)
        D = self.d_model
        H = self.n_heads
        hd = self.head_dim
        scale = 1.0 / math.sqrt(hd or 1)

        k_list = [mat_mul_vec_T(self.W_k_T, x) for x in seq_x]
        v_list = [mat_mul_vec_T(self.W_v_T, x) for x in seq_x]
        start_t = 0 if need_all_outputs else T - 1
        q_slice = [mat_mul_vec_T(self.W_q_T, seq_x[t]) for t in range(start_t, T)]

        out_seq: List[List[float]] = []
        last_cache: Dict[str, Any] = {}

        for idx_q, pos_t in enumerate(range(start_t, T)):
            q_full = q_slice[idx_q]
            x_t = seq_x[pos_t]
            attn_concat = [0.0] * D
            span = pos_t + 1
            mw = [0.0] * span
            head_weights: List[List[float]] = []
            inv_h = 1.0 / H

            for h_idx in range(H):
                s0 = h_idx * hd
                s1 = s0 + hd
                qh = q_full[s0:s1]
                scores = [sum(map(mul, qh, k_list[j][s0:s1])) * scale for j in range(span)]
                weights = softmax(scores)
                head_weights.append(weights)
                for j in range(span):
                    wt = weights[j]
                    mw[j] += wt * inv_h
                    vj = v_list[j]
                    for d in range(s0, s1):
                        attn_concat[d] += wt * vj[d]

            ctx_blend = [0.0] * D
            cw = 0.0
            inv_span = 1.0 / span
            for j in range(span):
                if delim_mask[j]:
                    continue
                wt = mw[j] + inv_span
                cw += wt
                xj = seq_x[j]
                for d in range(D):
                    ctx_blend[d] += wt * xj[d]
            if cw > 0.0:
                s_cw = 1.2 / cw
                ctx_blend = [v * s_cw for v in ctx_blend]

            attn_out = mat_mul_vec_T(self.W_proj_T, attn_concat)
            h1 = rms_norm([0.65 * x_t[j] + 0.55 * attn_out[j] + ctx_blend[j] for j in range(D)])
            ff_pre = mat_mul_vec_T(self.W_ff1_T, h1)
            ff_act = [v if v > 0.0 else 0.0 for v in ff_pre]
            ff_out = mat_mul_vec_T(self.W_ff2_T, ff_act)
            h2 = rms_norm([h1[j] + ff_out[j] for j in range(D)])
            out_seq.append(h2)

            if pos_t == T - 1:
                last_cache = {
                    "h1": h1,
                    "ff_act": ff_act,
                    "mw": mw,
                    "attn_concat": attn_concat,
                    "q_last": q_full,
                    "k_list": k_list,
                    "v_list": v_list,
                    "head_weights": head_weights,
                    "seq_x": seq_x,
                }
        return out_seq, last_cache

    def backward_step(
        self,
        d_h2: List[float],
        cache: Dict[str, Any],
        lr: float,
    ) -> List[float]:
        """Train FFN2, FFN1, W_proj, W_v, W_q, and W_k and propagate residual gradient."""
        ff_lr = lr * 0.22
        attn_lr = lr * 0.16
        D = self.d_model
        F = self.ff_dim
        H = self.n_heads
        hd = self.head_dim

        h1: List[float] = cache["h1"]
        ff_act: List[float] = cache["ff_act"]
        attn_concat: List[float] = cache["attn_concat"]
        q_last: List[float] = cache["q_last"]
        k_list: List[List[float]] = cache["k_list"]
        v_list: List[List[float]] = cache["v_list"]
        head_weights: List[List[float]] = cache["head_weights"]
        seq_x: List[List[float]] = cache["seq_x"]
        T = len(seq_x)

        # 1. FFN backward
        d_ff = [0.0] * F
        for r in range(D):
            g_r = clip(d_h2[r])
            if abs(g_r) < 1e-6:
                continue
            row = self.W_ff2_T[r]
            for f_idx in range(F):
                fv = ff_act[f_idx]
                if fv > 0.0:
                    d_ff[f_idx] += g_r * row[f_idx]
                    row[f_idx] -= ff_lr * clip(g_r * fv)

        d_h1 = list(d_h2)
        for f_idx in range(F):
            gf = clip(d_ff[f_idx])
            if abs(gf) < 1e-6 or ff_act[f_idx] <= 0.0:
                continue
            row1 = self.W_ff1_T[f_idx]
            step_gf = ff_lr * 0.7 * gf
            for r in range(D):
                d_h1[r] += gf * row1[r]
                row1[r] -= step_gf * h1[r]

        # 2. Output projection W_proj_T backward (0.55 residual coeff)
        d_attn_concat = [0.0] * D
        for r in range(D):
            g = clip(0.55 * d_h1[r])
            if abs(g) < 1e-5:
                continue
            row_p = self.W_proj_T[r]
            step_p = attn_lr * g
            for c in range(D):
                d_attn_concat[c] += g * row_p[c]
                row_p[c] -= clip(step_p * attn_concat[c], 0.08)

        # 3. Attention heads W_v_T, W_q_T, W_k_T updates over significant positions
        x_last = seq_x[-1]
        scale = 1.0 / math.sqrt(hd or 1)
        d_x_last = list(d_h1)
        mw = cache["mw"]

        for h_idx in range(H):
            s0 = h_idx * hd
            s1 = s0 + hd
            weights = head_weights[h_idx]
            d_ac_h = [clip(d_attn_concat[d], 0.5) for d in range(s0, s1)]
            d_w = [sum(map(mul, d_ac_h, v_list[t][s0:s1])) for t in range(T)]
            mean_dw = sum(wt * dw for wt, dw in zip(weights, d_w))

            for t in range(T):
                wt = weights[t]
                if wt < 0.03:
                    continue
                xt = seq_x[t]
                # Update W_v_T[s0:s1]
                v_step = attn_lr * wt
                for loc_d in range(hd):
                    gd = d_ac_h[loc_d]
                    if abs(gd) < 1e-5:
                        continue
                    rv = self.W_v_T[s0 + loc_d]
                    sg = clip(v_step * gd, 0.06)
                    for r in range(D):
                        rv[r] -= sg * xt[r]

                # Softmax score gradient for Q and K
                ds = wt * (d_w[t] - mean_dw) * scale
                if abs(ds) < 1e-5:
                    continue
                kt_h = k_list[t][s0:s1]
                qh = q_last[s0:s1]
                qk_lr = attn_lr * 0.55 * clip(ds, 0.4)
                for loc_d in range(hd):
                    rq = self.W_q_T[s0 + loc_d]
                    rk = self.W_k_T[s0 + loc_d]
                    g_q = clip(qk_lr * kt_h[loc_d], 0.05)
                    g_k = clip(qk_lr * qh[loc_d], 0.05)
                    for r in range(D):
                        rq[r] -= g_q * x_last[r]
                        rk[r] -= g_k * xt[r]

        return [clip(x) for x in d_x_last]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "W_q_T": [[round(x, 5) for x in row] for row in self.W_q_T],
            "W_k_T": [[round(x, 5) for x in row] for row in self.W_k_T],
            "W_v_T": [[round(x, 5) for x in row] for row in self.W_v_T],
            "W_proj_T": [[round(x, 5) for x in row] for row in self.W_proj_T],
            "W_ff1_T": [[round(x, 5) for x in row] for row in self.W_ff1_T],
            "W_ff2_T": [[round(x, 5) for x in row] for row in self.W_ff2_T],
        }

    def load_dict(self, d: Dict[str, Any]) -> None:
        self.W_q_T = d["W_q_T"]
        self.W_k_T = d["W_k_T"]
        self.W_v_T = d["W_v_T"]
        self.W_proj_T = d["W_proj_T"]
        self.W_ff1_T = d["W_ff1_T"]
        self.W_ff2_T = d["W_ff2_T"]


class PlayardTransformer:
    def __init__(self, profile: str = "rpi3b"):
        cfg = PROFILES.get(profile, PROFILES["rpi3b"])
        self.profile = profile if profile in PROFILES else "rpi3b"
        self.n_layers: int = cfg["n_layers"]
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
        self.stem_map: Dict[str, int] = {}
        self.train_steps_total: int = 0

        self.W_emb: List[List[float]] = []
        self.W_pos: List[List[float]] = rand_mat(self.context_len, self.d_model, 0.03)
        self.blocks: List[TransformerBlock] = [
            TransformerBlock(self.d_model, self.n_heads, self.ff_dim)
            for _ in range(self.n_layers)
        ]
        # W_out_T is [vocab_size][d_model] for C-fast dot-product logits!
        self.W_out_T: List[List[float]] = []
        self.b_out: List[float] = []

        self.ensure_token("<unk>")

    def estimate_param_count(self) -> int:
        v = len(self.stoi)
        emb_out = v * self.d_model * 2 + v
        pos = self.context_len * self.d_model
        per_block = 4 * (self.d_model * self.d_model) + 2 * (self.d_model * self.ff_dim)
        return emb_out + pos + self.n_layers * per_block

    def _register_aliases(self, tok: str, idx: int) -> None:
        norm = fold_estonian(tok)
        if norm not in self.norm_map:
            self.norm_map[norm] = idx
        st = stem_word(tok)
        if st not in self.stem_map:
            self.stem_map[st] = idx
        st_fold = fold_estonian(st)
        if st_fold not in self.stem_map:
            self.stem_map[st_fold] = idx

    def ensure_token(self, tok: str, allow_grow: bool = True) -> int:
        if tok in self.stoi:
            return self.stoi[tok]
        if not allow_grow or len(self.stoi) >= self.max_vocab:
            return self._resolve_fallback_id(tok)
        idx = len(self.stoi)
        self.stoi[tok] = idx
        self.itos[idx] = tok
        self._register_aliases(tok, idx)
        self.W_emb.append(rand_vec(self.d_model, 0.05))
        self.W_out_T.append(rand_vec(self.d_model, 0.03))
        self.b_out.append(0.0)
        return idx

    def _resolve_fallback_id(self, tok: str) -> int:
        norm = fold_estonian(tok)
        if norm in self.norm_map:
            return self.norm_map[norm]
        st = stem_word(tok)
        if st in self.stem_map:
            return self.stem_map[st]
        st_f = fold_estonian(st)
        if st_f in self.stem_map:
            return self.stem_map[st_f]
        return self.stoi["<unk>"]

    def lookup_ids(self, tokens: List[str], allow_grow: bool = False) -> List[int]:
        ids: List[int] = []
        for tok in tokens:
            if tok in self.stoi:
                ids.append(self.stoi[tok])
            elif allow_grow:
                ids.append(self.ensure_token(tok, allow_grow=True))
            else:
                ids.append(self._resolve_fallback_id(tok))
        return ids or [self.stoi["<unk>"]]

    def _build_initial_states(self, ctx: List[int]) -> Tuple[List[List[float]], List[bool]]:
        delim_ids = {
            self.stoi.get("user", -1),
            self.stoi.get("ai", -1),
            self.stoi.get(":", -1),
            self.stoi.get("\n", -1),
        }
        xs: List[List[float]] = []
        dmask: List[bool] = []
        for pos, tid in enumerate(ctx):
            emb = self.W_emb[tid]
            pe = self.W_pos[pos]
            xs.append(rms_norm([emb[j] + pe[j] for j in range(self.d_model)]))
            dmask.append(tid in delim_ids)
        return xs, dmask

    def forward_step(self, token_ids: List[int]) -> Tuple[List[float], List[Tuple[List[float], List[float], List[float], List[float], Dict[str, Any]]]]:
        ctx = token_ids[-self.context_len :]
        seq_x, dmask = self._build_initial_states(ctx)

        layer_caches: List[Tuple[List[float], List[float], List[float], List[float], Dict[str, Any]]] = []
        cur_seq = seq_x
        T = len(cur_seq)

        for l_idx, blk in enumerate(self.blocks):
            need_all = (l_idx < self.n_layers - 1 and T > 1)
            out_seq, last_cache = blk.forward_sequence(cur_seq, dmask, need_all_outputs=need_all)
            h2_last = out_seq[-1]
            layer_caches.append((last_cache["h1"], h2_last, last_cache["ff_act"], last_cache["mw"], last_cache))
            if need_all:
                cur_seq = out_seq

        h_final = layer_caches[-1][1]
        W_out_T = self.W_out_T
        b_out = self.b_out
        logits = [sum(map(mul, W_out_T[c], h_final)) + b_out[c] for c in range(len(self.stoi))]
        return logits, layer_caches

    def encode_thought(self, text: str) -> List[float]:
        """Encode user text into an L2-normalized neural thought vector using O(T) Block 0 contextual states."""
        toks = tokenize(text)
        ids = self.lookup_ids(toks, allow_grow=False)[-self.context_len :]
        seq_x, dmask = self._build_initial_states(ids)
        out_seq, _ = self.blocks[0].forward_sequence(seq_x, dmask, need_all_outputs=True)
        pooled = [0.0] * self.d_model
        cnt = 0
        for idx, h2 in enumerate(out_seq):
            if dmask[idx]:
                continue
            for d in range(self.d_model):
                pooled[d] += h2[d]
            cnt += 1
        if cnt == 0:
            pooled = out_seq[-1]
        return l2_norm(pooled)

    def _split_dialogue_turns(self, text: str) -> List[str]:
        raw_parts = re.split(r"(?=\buser\s*:)", text)
        turns = [p.strip() for p in raw_parts if p.strip()]
        return turns if turns else [text]

    def train_on_text(self, text: str, epochs: int = 1, max_steps: int = 500, lr_scale: float = 1.0) -> int:
        turns = self._split_dialogue_turns(text)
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
        D = self.d_model
        W_out_T = self.W_out_T
        b_out = self.b_out
        delim_ids = {
            self.stoi.get("user", -1),
            self.stoi.get("ai", -1),
            self.stoi.get(":", -1),
            self.stoi.get("\n", -1),
        }

        for _ in range(epochs):
            random.shuffle(parsed_turns)
            for ids, in_ai_span in parsed_turns:
                for i in range(len(ids) - 1):
                    if not in_ai_span[i + 1]:
                        continue
                    ctx = ids[max(0, i - self.context_len + 1) : i + 1]
                    target = ids[i + 1]
                    logits, caches = self.forward_step(ctx)
                    probs = softmax(logits)
                    h_final = caches[-1][1]

                    d_h = [0.0] * D
                    for c in range(vocab_size):
                        grad = probs[c] - (1.0 if c == target else 0.0)
                        if abs(grad) < 0.0025:
                            continue
                        b_out[c] -= lr * 0.06 * grad
                        row_c = W_out_T[c]
                        lr_g = lr * grad
                        for r in range(D):
                            d_h[r] += grad * row_c[r]
                            row_c[r] -= clip(lr_g * h_final[r], 0.14)

                    # Backpropagate through Transformer blocks top-down (FFN + Proj + QKV!)
                    cur_grad = [clip(x) for x in d_h]
                    for l_idx in range(self.n_layers - 1, -1, -1):
                        cur_cache = caches[l_idx][4]
                        cur_grad = self.blocks[l_idx].backward_step(cur_grad, cur_cache, lr)

                    # Update attended token embeddings & positional embeddings
                    top_mw = caches[-1][3]
                    T = len(ctx)
                    for pos, tid in enumerate(ctx):
                        scale_t = lr * (0.04 if tid in delim_ids else (0.45 + 0.55 * top_mw[pos]))
                        emb_row = self.W_emb[tid]
                        pos_row = self.W_pos[pos]
                        for r in range(D):
                            g = cur_grad[r]
                            emb_row[r] -= scale_t * g
                            if pos == T - 1:
                                pos_row[r] -= lr * 0.14 * g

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
            if (
                t in self.stoi
                or fold_estonian(t) in self.norm_map
                or stem_word(t) in self.stem_map
                or fold_estonian(stem_word(t)) in self.stem_map
            ):
                known += 1
        return known / len(toks)

    def generate_text(self, context_text: str, max_tokens: int = 26, temperature: float = 0.65, top_k: int = 5) -> str:
        reply, _ = self.generate_with_confidence(context_text, max_tokens=max_tokens, temperature=temperature, top_k=top_k)
        return reply

    def generate_with_confidence(
        self,
        context_text: str,
        max_tokens: int = 28,
        temperature: float = 0.5,
        top_k: int = 4,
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
            self.stoi.get("\n", -1), colon_id,
            self.stoi.get(",", -1), self.stoi.get(".", -1),
            self.stoi.get("!", -1), self.stoi.get("?", -1), self.stoi.get(";", -1),
        }

        for step_idx in range(max_tokens):
            logits, _ = self.forward_step(ids)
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
            if tok in (".", "!", "?") and step_idx >= 3:
                break

        reply = " ".join(out)
        for punct in (",", ".", "!", "?", ";", ":"):
            reply = reply.replace(f" {punct}", punct)
        avg_conf = (sum(probs_chosen) / len(probs_chosen)) if probs_chosen else 0.0
        return reply.strip(), avg_conf

    def save_checkpoint(self, path: str) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        payload = {
            "version": 2,
            "profile": self.profile,
            "n_layers": self.n_layers,
            "d_model": self.d_model,
            "n_heads": self.n_heads,
            "ff_dim": self.ff_dim,
            "context_len": self.context_len,
            "train_steps_total": self.train_steps_total,
            "tokens": [self.itos[i] for i in range(len(self.stoi))],
            "W_emb": [[round(x, 5) for x in row] for row in self.W_emb],
            "W_pos": [[round(x, 5) for x in row] for row in self.W_pos],
            "blocks": [b.to_dict() for b in self.blocks],
            "W_out_T": [[round(x, 5) for x in row] for row in self.W_out_T],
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
            if (
                p.get("version") != 2
                or p.get("n_layers") != self.n_layers
                or p.get("d_model") != self.d_model
                or p.get("n_heads") != self.n_heads
                or p.get("context_len") != self.context_len
            ):
                return False
            tokens = p["tokens"]
            self.stoi = {}
            self.itos = {}
            self.norm_map = {}
            self.stem_map = {}
            for i, tok in enumerate(tokens):
                self.stoi[tok] = i
                self.itos[i] = tok
                self._register_aliases(tok, i)
            self.train_steps_total = int(p.get("train_steps_total", 0))
            self.W_emb = p["W_emb"]
            self.W_pos = p["W_pos"]
            for blk, bd in zip(self.blocks, p["blocks"]):
                blk.load_dict(bd)
            self.W_out_T = p["W_out_T"]
            self.b_out = p["b_out"]
            return True
        except Exception:
            return False
