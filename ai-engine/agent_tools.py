"""
Gemini-style Reasoning, Memory & Tool Execution Engine for Playard Game AI.
Keeps last 15 messages (including actions taken & tool results) and runs:
  Think -> Tool Execution -> Neural Synthesis -> Online Learning.
"""
import ast
import datetime
import json
import operator
import os
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple, Union
from zoneinfo import ZoneInfo

from reasoning_engine import (
    normalize_casual_estonian,
    try_identity_deduction,
    try_logic_and_word_problem,
    try_reaction_or_everyday_chat,
    try_user_fact_or_correction,
    try_verify_followup,
)
from transformer_engine import PlayardTransformer

SAFE_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
SAFE_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

ET_WEEKDAYS = [
    "esmaspäev",
    "teisipäev",
    "kolmapäev",
    "neljapäev",
    "reede",
    "laupäev",
    "pühapäev",
]

ET_NUM_WORDS = {
    "null": "0",
    "üks": "1",
    "kaks": "2",
    "kolm": "3",
    "neli": "4",
    "viis": "5",
    "kuus": "6",
    "seitse": "7",
    "kaheksa": "8",
    "üheksa": "9",
    "kümme": "10",
    "üksteist": "11",
    "kaksteist": "12",
    "kolmteist": "13",
    "neliteist": "14",
    "viisteist": "15",
    "kakskümmend": "20",
    "kolmkümmend": "30",
    "nelikümmend": "40",
    "viiskümmend": "50",
    "sada": "100",
    "tuhat": "1000",
}

PLAYARD_GAMES = {
    "metro": "🚇 Last Metro (PC): Ellujäämismäng metroorongis — jälgi anomaaliaid, kogu vihjeid ja vali õige haru.",
    "gungame": "🔫 3D Gun Game Arena (PC & Mobile): 3D tulistamismäng mitme relvatasemega.",
    "floorislava": "🌋 3D The Floor Is Lava: Hüppa platvormidel ja väldi tõusvat laavat.",
    "snake": "🐍 2D Snake (Phone): Klassikaline ussimäng telefonile.",
    "breakout": "🟢 2D Breakout (Phone): Klotside purustamine palliga.",
    "tetris": "🧱 2D Tetris: Klassikaline klotsimäng.",
    "creator": "🛠️ 3D Game Creator Studio: Ehita ise 3D tasemeid (seinad, laava, mündid, NPC-d, skriptid) ja avalda Playardis!",
}

_WIKI_CACHE: Dict[str, Tuple[float, Dict[str, str]]] = {}


def _safe_eval_node(node: ast.AST) -> Union[int, float]:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in SAFE_BIN_OPS:
        left = _safe_eval_node(node.left)
        right = _safe_eval_node(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 12:
            raise ValueError("Exponent too large")
        if isinstance(node.op, ast.Div) and isinstance(left, int) and isinstance(right, int) and right != 0 and left % right == 0:
            return left // right
        return SAFE_BIN_OPS[type(node.op)](left, right)
    if isinstance(node, ast.UnaryOp) and type(node.op) in SAFE_UNARY_OPS:
        return SAFE_UNARY_OPS[type(node.op)](_safe_eval_node(node.operand))
    raise ValueError("Unsupported expression")


def try_math_tool(text: str, last_number: Optional[Union[int, float, str]]) -> Optional[Dict[str, Any]]:
    low = normalize_casual_estonian(text)
    has_math_kw = any(
        k in low
        for k in (
            "pluss",
            "miinus",
            "korda",
            "jagatud",
            "jagada",
            "liida",
            "lahuta",
            "korruta",
            "plus",
            "minus",
            "times",
            "divided",
            "+",
            "-",
            "*",
            "/",
            "×",
            "÷",
        )
    )
    if not has_math_kw:
        return None

    expr = low
    for w, d in ET_NUM_WORDS.items():
        expr = re.sub(rf"\b{w}\b", d, expr)

    # Handle follow-up calculations ("liida veel 5", "ja see miinus 3")
    if last_number is not None:
        if isinstance(last_number, int):
            last_str = str(last_number)
        elif isinstance(last_number, float) and last_number.is_integer():
            last_str = str(int(last_number))
        else:
            last_str = str(last_number)
        if any(ref in expr for ref in ("sellele", "sellest", "seda", "eelmisele", "eelmisest", "that", "it")):
            expr = re.sub(r"\b(sellele|sellest|seda|eelmisele|eelmisest|that|it)\b", last_str, expr)
        elif re.search(r"\b(liida|lisa|pane)\s+(veel\s+)?juurde\s+\d", expr) or re.match(r"^(ja\s+)?(pluss|miinus|korda|jagatud|\+|\-|\*|\/)\s*\d", expr):
            expr = f"{last_str} " + expr

    expr = (
        expr.replace(",", ".")
        .replace("×", "*")
        .replace("÷", "/")
        .replace("pluss", "+")
        .replace("plus", "+")
        .replace("liida juurde", "+")
        .replace("liida", "+")
        .replace("miinus", "-")
        .replace("minus", "-")
        .replace("lahuta", "-")
        .replace("korda", "*")
        .replace("times", "*")
        .replace("korruta", "*")
        .replace("jagatud", "/")
        .replace("jagada", "/")
        .replace("divided by", "/")
    )
    cleaned = "".join(ch if ch in "0123456789.+-*/() " else " " for ch in expr)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not re.search(r"\d", cleaned) or not any(op in cleaned for op in "+-*/"):
        return None
    cleaned = cleaned.strip("+-*/. ")
    if not cleaned:
        return None

    try:
        tree = ast.parse(cleaned, mode="eval")
        res = _safe_eval_node(tree.body)
        if isinstance(res, int):
            res_display = str(res)
        elif isinstance(res, float) and res.is_integer() and abs(res) < 9e15:
            res_display = str(int(res))
        else:
            res_display = f"{res:.6g}"
        return {
            "tool": "math_calc",
            "expression": cleaned,
            "result": res_display,
            "result_str": res_display,
        }
    except Exception:
        return None


def try_time_tool(text: str) -> Optional[Dict[str, Any]]:
    low = text.lower()
    if any(k in low for k in ("mis kell", "kellaaeg", "mis kuupäev", "mis päev", "what time", "what date", "today's date")):
        now = datetime.datetime.now(ZoneInfo("Europe/Tallinn"))
        wd = ET_WEEKDAYS[now.weekday()]
        return {
            "tool": "time_now",
            "time": now.strftime("%H:%M"),
            "date": now.strftime("%d.%m.%Y"),
            "weekday": wd,
        }
    return None


def try_system_tool(text: str) -> Optional[Dict[str, Any]]:
    low = text.lower()
    if not any(k in low for k in ("server", "temperatuur", "ram", "mälu on alles", "s.1", "s.2", "olek")):
        return None
    # Distinguish memory of conversation vs server RAM
    if "sõnum" in low or "vestlus" in low or "enne" in low:
        return None
    temp_c = None
    try:
        with open("/sys/class/thermal/thermal_zone0/temp", "r", encoding="utf-8") as f:
            temp_c = round(int(f.read().strip()) / 1000.0, 1)
    except Exception:
        pass
    mem_avail_mb = None
    mem_total_mb = None
    try:
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("MemTotal:"):
                    mem_total_mb = int(line.split()[1]) // 1024
                elif line.startswith("MemAvailable:"):
                    mem_avail_mb = int(line.split()[1]) // 1024
    except Exception:
        pass
    return {
        "tool": "system_status",
        "temp_c": temp_c,
        "mem_avail_mb": mem_avail_mb,
        "mem_total_mb": mem_total_mb,
    }


def _fetch_wiki_summary(query: str, lang: str) -> Optional[Dict[str, str]]:
    cache_key = f"{lang}:{query.lower()}"
    now_ts = datetime.datetime.now().timestamp()
    cached = _WIKI_CACHE.get(cache_key)
    if cached and now_ts - cached[0] < 600:
        return cached[1]

    headers = {"User-Agent": "PlayardGameAI/1.1 (https://playardgames.com; info@playardgames.com)"}
    q_clean = re.sub(r"[?!.,'\"]", "", query.lower()).strip()
    adj_noun = re.sub(r"^(?:maailma|eesti|euroopa)\s+", "", q_clean).strip()
    is_attributive = len(q_clean.split()) >= 2

    title = None
    matched_snip = ""

    # Simple single-noun topic -> exact opensearch lookup first
    if not is_attributive:
        search_url = (
            f"https://{lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&search="
            + urllib.parse.quote(query)
        )
        req = urllib.request.Request(search_url, headers=headers)
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if data and len(data) >= 2 and data[1]:
            title = data[1][0]

    # Full-text ranked snippet search for multi-word / superlative questions
    if not title:
        queries = [adj_noun, q_clean] if (is_attributive and adj_noun != q_clean) else [q_clean]
        best_score = -999
        seen_titles = set()
        for q_try in queries:
            q_url = (
                f"https://{lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=8&srprop=snippet&format=json&srsearch="
                + urllib.parse.quote(q_try)
            )
            req_q = urllib.request.Request(q_url, headers=headers)
            with urllib.request.urlopen(req_q, timeout=2.5) as resp_q:
                qdata = json.loads(resp_q.read().decode("utf-8"))
            for idx, h in enumerate(qdata.get("query", {}).get("search", [])):
                cand = h.get("title", "")
                if not cand or cand in seen_titles:
                    continue
                seen_titles.add(cand)
                c_low = cand.lower()
                snip = re.sub(r"<[^>]+>", "", h.get("snippet", "")).strip()
                s_low = snip.lower()
                score = 8 - idx
                if "loend" in c_low or c_low.startswith("list of"):
                    score -= 18
                if is_attributive and c_low in q_clean.split():
                    score -= 12
                if adj_noun and adj_noun in s_low:
                    score += 14
                if q_clean in s_low:
                    score += 8
                # Prefer current world-record articles over historical ("kuni 1983. aastani oli ... suurim")
                if re.search(r"(?:aastani|kuni \d+|väljaspool\s+aasiat|\boli\b[^.]{0,40}\b(?:suurim|kõrgeim|kiireim|pikim))", s_low):
                    score -= 14
                for kw in q_clean.split():
                    if len(kw) < 3 or kw in ("mis", "kes", "on", "see"):
                        continue
                    stem = kw[:5] if len(kw) >= 6 else (kw[:4] if len(kw) >= 5 else kw)
                    if stem in s_low:
                        score += 4
                    if stem in c_low:
                        score += 2
                if score > best_score:
                    best_score = score
                    title = cand
                    matched_snip = snip

    if not title:
        return None
    sum_url = f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"))
    req2 = urllib.request.Request(sum_url, headers=headers)
    with urllib.request.urlopen(req2, timeout=2.5) as resp2:
        info = json.loads(resp2.read().decode("utf-8"))
    extract = (info.get("extract") or "").strip()
    if not extract:
        return None
    sentences = re.split(r"(?<=[.!?])\s+", extract)
    short_extract = " ".join(sentences[:2]).strip()
    if is_attributive and matched_snip and matched_snip[:30].lower() not in short_extract.lower():
        clean_snip = matched_snip.replace("&quot;", '"')
        short_extract = f"{short_extract}\n> ... {clean_snip} ..."
    res = {"title": info.get("title", title), "summary": short_extract, "lang": lang}
    _WIKI_CACHE[cache_key] = (now_ts, res)
    return res


def try_wiki_tool(text: str, is_estonian: bool, memory: Optional[List[Dict[str, Any]]] = None) -> Optional[Dict[str, Any]]:
    low = normalize_casual_estonian(text).strip(" ?!.")

    # Handle topic correction like "lennuk mitte kirves" / "lennuk mitte i"
    m_fix = re.match(r"^([a-zõäöü0-9-]{3,})\s+mitte\s+.+$", low)
    if m_fix and memory:
        wanted_noun = m_fix.group(1)
        prev_u = next(
            (
                normalize_casual_estonian(m["text"])
                for m in reversed(memory)
                if m.get("role") == "User" and "mitte" not in m["text"].lower()
            ),
            "",
        )
        m_sup = re.search(r"\b(maailma\s+\w+|suurim|kõrgeim|kiireim|pikim|väikseim|vanim|kuulsaim)\b", prev_u)
        topic = f"{m_sup.group(1)} {wanted_noun}" if m_sup else wanted_noun
    else:
        m = re.match(
            r"^(?:(?:aga|ja|kuule|ütle)\s+)?(?:kes on|kes tegi|kes lõi|kes leiutas|mis on|mis tähendab|millal loodi|millal|miks|kuidas töötab|räägi(?: mulle)?(?: lähemalt)?|selgita|who is|who made|what is|why is|how does|tell me about|explain)\s+(.+)$",
            low,
        )
        if not m:
            return None
        topic = m.group(1).strip()

    topic = re.sub(r"^(?:sellest|asjast|on|see)\s+", "", topic).strip()

    # Handle incomplete follow-up like "aga mis on maailma suurim" (carry over noun from recent user question)
    if memory and re.search(r"\b(suurim|kõrgeim|kiireim|pikim|väikseim|vanim|kuulsaim|parim)$", topic):
        for m_turn in reversed(memory):
            if m_turn.get("role") != "User":
                continue
            prev_words = re.findall(r"[a-zõäöü]{4,}", normalize_casual_estonian(m_turn.get("text", "")))
            prev_nouns = [
                w
                for w in prev_words
                if w not in ("maailma", "suurim", "kõrgeim", "kiireim", "pikim", "väikseim", "vanim", "kuulsaim", "parim", "kuidas", "miks", "millal", "kelle", "mida")
            ]
            if prev_nouns:
                topic = f"{topic} {prev_nouns[-1]}"
                break

    skip_words = ("sa", "sina", "te", "teie", "playard", "see", "kell", "elu", "nimi", "ma", "mina", "ta", "tema")
    if len(topic) < 2 or topic in skip_words or any(g in topic for g in PLAYARD_GAMES):
        return None

    langs = ["et", "en"] if is_estonian else ["en", "et"]
    for lang in langs:
        try:
            res = _fetch_wiki_summary(topic, lang)
            if res:
                return {"tool": "wiki_search", **res}
        except Exception:
            continue
    return None


def try_playard_tool(text: str) -> Optional[Dict[str, Any]]:
    low = text.lower()
    if "playard" in low or "creator studio" in low or "last metro" in low or any(g in low for g in PLAYARD_GAMES):
        matched = []
        for k, desc in PLAYARD_GAMES.items():
            if k in low or (k == "metro" and "metro" in low) or (k == "floorislava" and "lava" in low) or (k == "gungame" and "gun" in low):
                matched.append(desc)
        if "creator" in low or "ehita" in low or "kaart" in low or "objekt" in low:
            return {
                "tool": "playard_creator_blueprint",
                "games": matched or list(PLAYARD_GAMES.values()),
                "blueprint": {
                    "sky": "cyber",
                    "objects": [
                        {"kind": "box", "name": "Start_Platform", "x": 0, "y": 1, "z": 0},
                        {"kind": "jumppad", "name": "Boost_Pad", "x": 0, "y": 1.5, "z": -6},
                        {"kind": "lava", "name": "Lava_Pit", "x": 0, "y": 0.2, "z": -12},
                        {"kind": "coin", "name": "Bonus_Coin", "x": 0, "y": 3, "z": -12},
                        {"kind": "goal", "name": "Finish_Gate", "x": 0, "y": 2, "z": -20},
                    ],
                },
            }
        return {"tool": "playard_info", "games": matched or list(PLAYARD_GAMES.values())}
    return None


def try_memory_tool(text: str, memory: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    low = text.lower()
    if any(
        k in low
        for k in (
            "mida sa enne tegid",
            "mida sa viimati tegid",
            "mida sa mäletad",
            "mitu sõnumit",
            "mis oli mu eelmine",
            "eelmine vastus",
            "what did you do",
            "what do you remember",
        )
    ):
        user_msgs = [m["text"] for m in memory if m.get("role") == "User"]
        ai_turns = [m for m in memory if m.get("role") == "AI"]
        recent_actions = []
        for turn in ai_turns[-5:]:
            for a in turn.get("actions") or []:
                recent_actions.append(f"{a.get('tool')}: {a.get('summary')}")
        return {
            "tool": "memory_reflect",
            "total_messages": len(memory),
            "last_user_questions": user_msgs[-4:],
            "recent_actions": recent_actions[-5:],
            "last_ai_reply": ai_turns[-1]["text"] if ai_turns else None,
        }
    return None


def detect_estonian(text: str) -> bool:
    low = text.lower()
    if any(ch in low for ch in "äöüõ"):
        return True
    et_hints = (
        "tere",
        "kuidas",
        "mis",
        "kes",
        "palju",
        "pluss",
        "miinus",
        "korda",
        "jagatud",
        "aitäh",
        "palun",
        "miks",
        "kus",
        "millal",
        "kas",
        "mida",
        "saab",
        "on",
        "ja",
        "ei",
    )
    en_hints = ("hello", "hi", "what", "who", "how", "why", "when", "please", "thank", "can you", "tell me")
    words = set(re.findall(r"\w+", low))
    et_score = sum(1 for w in et_hints if w in words)
    en_score = sum(1 for w in en_hints if w in words)
    if en_score > et_score:
        return False
    return True


def _get_last_math_number(memory: List[Dict[str, Any]]) -> Optional[str]:
    for turn in reversed(memory):
        for act in turn.get("actions") or []:
            if "value" in act and act["value"] is not None:
                return str(act["value"])
    return None


def run_gemini_cycle(
    prompt_text: str,
    memory: List[Dict[str, Any]],
    transformer: PlayardTransformer,
) -> Tuple[str, str, List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Execute Think -> Reason/Verify -> Tools -> Confidence-Gated Neural Synthesis -> Learning.
    Returns (reply, thought_text, actions_list, updated_memory).
    """
    msg = prompt_text.strip()
    is_et = detect_estonian(msg)
    thoughts: List[str] = []
    actions: List[Dict[str, Any]] = []

    thoughts.append(
        f"1. Analüüsin sõnumit (keel: {'eesti' if is_et else 'inglise'}) ning kontrollin viimast {len(memory)}/15 sõnumit mälust."
    )

    last_num = _get_last_math_number(memory)
    reply = ""
    allow_online_learn = False

    # 1. Self-introduction, teaching ("õpi: X -> Y") or explicit user corrections/challenges
    fact_res = try_user_fact_or_correction(msg, memory, transformer, is_et)
    if fact_res:
        thoughts.append(fact_res["thought"])
        actions.append({"tool": fact_res["tool"], "summary": fact_res["summary"]})
        reply = fact_res["reply"]

    # 2. Natural reactions, slang, boredom/jokes & constructive quality feedback
    if not reply:
        react_res = try_reaction_or_everyday_chat(msg, memory, is_et)
        if react_res:
            thoughts.append(react_res["thought"])
            actions.append({"tool": react_res["tool"], "summary": react_res["summary"]})
            reply = react_res["reply"]

    # 3. Verification & "oled kindel / miks?" reasoning on previous AI output
    if not reply:
        ver_res = try_verify_followup(msg, memory, transformer, is_et)
        if ver_res:
            thoughts.append(ver_res["thought"])
            actions.append({"tool": ver_res["tool"], "summary": ver_res["summary"]})
            reply = ver_res["reply"]

    # 3. Memory reflection tool ("mida sa enne tegid / mäletad?")
    if not reply:
        mem_res = try_memory_tool(msg, memory)
        if mem_res:
            thoughts.append("2. Kasutaja küsib vestluse või minu varasemate tegevuste kohta — loen 15-sõnumilist tegevusmälu.")
            actions.append({"tool": "memory_reflect", "summary": f"{mem_res['total_messages']} messages in context"})
            if is_et:
                acts_txt = ", ".join(mem_res["recent_actions"]) if mem_res["recent_actions"] else "tavavestlus"
                prev_q = mem_res["last_user_questions"][-1] if mem_res["last_user_questions"] else "puudub"
                reply = (
                    f"Mäletan meie vestlusest praegu **{mem_res['total_messages']} sõnumit** (maksimaalselt 15).\n"
                    f"- **Teie eelmine sõnum:** \"{prev_q}\"\n"
                    f"- **Minu hiljutised tegevused:** {acts_txt}"
                )
                if mem_res["last_ai_reply"]:
                    reply += f"\n- **Minu eelmine vastus:** \"{mem_res['last_ai_reply'][:120]}\""
            else:
                acts_txt = ", ".join(mem_res["recent_actions"]) if mem_res["recent_actions"] else "conversation"
                reply = (
                    f"I currently keep **{mem_res['total_messages']}/15 messages** in context memory.\n"
                    f"- **Recent actions taken:** {acts_txt}"
                )

    # 4. User identity deduction ("kes ma olen / paku")
    if not reply:
        id_res = try_identity_deduction(msg, memory, is_et)
        if id_res:
            thoughts.append(id_res["thought"])
            actions.append({"tool": id_res["tool"], "summary": id_res["summary"]})
            reply = id_res["reply"]

    # 5. Comparisons, parity, unit conversions, and word math problems
    if not reply:
        logic_res = try_logic_and_word_problem(msg, memory, is_et)
        if logic_res:
            thoughts.append(logic_res["thought"])
            act_entry: Dict[str, Any] = {"tool": logic_res["tool"], "summary": logic_res["summary"]}
            if "value" in logic_res:
                act_entry["value"] = logic_res["value"]
            actions.append(act_entry)
            reply = logic_res["reply"]

    # 6. Arithmetic Math tool
    if not reply:
        math_res = try_math_tool(msg, last_num)
        if math_res:
            thoughts.append(f"2. Tuvastasin matemaatilise avaldise: `{math_res['expression']}`. Arvutan täpse tulemuse.")
            actions.append({
                "tool": "math_calc",
                "summary": f"{math_res['expression']} = {math_res['result_str']}",
                "value": math_res["result"],
            })
            if is_et:
                reply = f"Arvutuse **{math_res['expression']}** vastus on **{math_res['result_str']}**."
            else:
                reply = f"The result of **{math_res['expression']}** is **{math_res['result_str']}**."

    # 7. Time/Date tool
    if not reply:
        time_res = try_time_tool(msg)
        if time_res:
            thoughts.append("2. Kasutaja küsib kellaaega või kuupäeva — küsin Eesti ajavööndi (Europe/Tallinn) aja.")
            actions.append({"tool": "time_now", "summary": f"{time_res['date']} {time_res['time']}"})
            if is_et:
                reply = f"Praegu on **{time_res['weekday']}, {time_res['date']}**, kell on **{time_res['time']}** (Eesti aeg)."
            else:
                reply = f"It is currently **{time_res['time']}** on **{time_res['date']}** (Estonia time)."

    # 8. System / Cluster status tool
    if not reply:
        sys_res = try_system_tool(msg)
        if sys_res:
            thoughts.append("2. Kontrollin selle serveri (s.2) tegelikku mälu, temperatuuri ja AI sõnavara mahtu.")
            actions.append({
                "tool": "system_status",
                "summary": f"vocab={len(transformer.stoi)}, avail={sys_res['mem_avail_mb']}MB, temp={sys_res['temp_c']}C",
            })
            reply = (
                f"Minu praegune server (`s.2`) olek:\n"
                f"- **AI mootor:** `Playard Game AI 1.1` ({transformer.profile}, `D={transformer.d_model}`, `{transformer.n_heads}` tähelepanupead)\n"
                f"- **Õpitud sõnavara:** {len(transformer.stoi)} tokenit ({transformer.train_steps_total} treeningusammu)\n"
                f"- **Vaba RAM:** {sys_res['mem_avail_mb']} MB / {sys_res['mem_total_mb']} MB\n"
                f"- **Temperatuur:** {sys_res['temp_c'] if sys_res['temp_c'] is not None else '--'} °C"
            )

    # 9. Playard Games / Creator Studio tool
    if not reply:
        pg_res = try_playard_tool(msg)
        if pg_res:
            if pg_res["tool"] == "playard_creator_blueprint":
                thoughts.append("2. Kasutaja soovib abi 3D Game Creator Studio taseme ehitamisel — koostan stseenimalli.")
                actions.append({"tool": "playard_creator_blueprint", "summary": "Generated 3D parkour starter objects"})
                bp = json.dumps(pg_res["blueprint"], ensure_ascii=False, indent=2)
                reply = (
                    "Siin on **3D Game Creator Studio** alustaseme näidisplaan, mida saate stuudios kohe kokku panna:\n"
                    "- Lisage **Start Platform**, seejärel **Jump Pad**, üle **Lava Pit**-i asetage **Coin** ja lõppu **Goal Gate**.\n"
                    f"```json\n{bp}\n```"
                )
            else:
                thoughts.append("2. Kasutaja küsib Playard Games mängude kohta — võtan mängude kataloogi andmed.")
                actions.append({"tool": "playard_info", "summary": f"Matched {len(pg_res['games'])} Playard games"})
                games_list = "\n".join(f"- {g}" for g in pg_res["games"])
                reply = f"Siin on info **Playard Games** mängude kohta:\n{games_list}"

    # 10. Wikipedia Knowledge Search with follow-up topic carry-over
    if not reply:
        wiki_res = try_wiki_tool(msg, is_et, memory=memory)
        if wiki_res:
            thoughts.append(f"2. Otsin täpseid fakte Wikipedia artiklist: \"{wiki_res['title']}\" ({wiki_res['lang']}).")
            actions.append({"tool": "wiki_search", "summary": f"{wiki_res['lang']}: {wiki_res['title']}"})
            reply = f"**{wiki_res['title']}**\n{wiki_res['summary']}"

    # 11. Neural Transformer with Strict Confidence Gate (Zero Gibberish!)
    if not reply:
        known_ratio = transformer.known_token_ratio(msg)
        context_prompt = f"user : {msg} \n ai :"
        neural_reply, avg_conf = transformer.generate_with_confidence(
            context_prompt, max_tokens=28, temperature=0.2, top_k=1
        )

        if is_et and known_ratio >= 0.65 and avg_conf >= 0.45 and len(neural_reply) >= 4:
            thoughts.append(
                f"2. Käivitan {transformer.n_heads}-pealise Self-Attention Transformeri (tuntud sõnu {int(known_ratio * 100)}%, kindlus {int(avg_conf * 100)}%)."
            )
            neural_reply = re.sub(r"\bplayard game ai\b", "Playard Game AI", neural_reply, flags=re.IGNORECASE)
            neural_reply = re.sub(r"\bplayard\b", "Playard", neural_reply, flags=re.IGNORECASE)
            neural_reply = neural_reply[0].upper() + neural_reply[1:]
            neural_reply = re.sub(r"([.!?]\s+)([a-zõäöü])", lambda m: m.group(1) + m.group(2).upper(), neural_reply)
            actions.append({
                "tool": "neural_transformer",
                "summary": f"Self-Attention (conf={int(avg_conf * 100)}%)",
            })
            reply = neural_reply
            allow_online_learn = True
        else:
            thoughts.append(
                f"2. Analüüsin küsimust (tuntud sõnu {int(known_ratio * 100)}%, kindlus {int(avg_conf * 100)}%) — väldin umbes oletamist ja palun täpsustust."
            )
            actions.append({"tool": "reasoning_clarify", "summary": f"Low conf ({int(avg_conf * 100)}%), asked cleanly"})
            if is_et:
                reply = (
                    f"Sain teie sõnumist aru (*\"{msg}\"*), kuid pole kindel, mida täpselt mõtlete "
                    "(või see teema on mu väikesele RPi 3B mudelile veel võõras).\n"
                    "Võite küsida näiteks *„Mis on ...?“*, *„Kes on ...?“*, *„Arvuta ...“*, *„Kumb on suurem ...?“* "
                    "või õpetada mulle kohe: `õpi: küsimus -> vastus`"
                )
            else:
                reply = (
                    f"I read your message (*\"{msg}\"*), and rather than guessing randomly with a small RPi 3B prototype "
                    f"(`{len(transformer.stoi)}` tokens), could you rephrase or teach me directly with `õpi: question -> answer`?"
                )

    thoughts.append("3. Salvestan vestluse ja tegevused 15-sõnumilisse kontekstimällu.")

    # Only update neural weights on clean plain-text verified interactions (never markdown noise!)
    if allow_online_learn and msg and len(msg) <= 140 and len(reply) <= 140 and "*" not in reply:
        transformer.train_on_text(f"user : {msg} \n ai : {reply} \n", epochs=1, max_steps=12, lr_scale=0.15)

    now_iso = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).strftime("%H:%M:%S")
    updated = list(memory)
    updated.append({"role": "User", "text": msg, "ts": now_iso})
    updated.append({
        "role": "AI",
        "text": reply,
        "thought": "\n".join(thoughts),
        "actions": actions,
        "ts": now_iso,
    })
    updated = updated[-15:]

    return reply, "\n".join(thoughts), actions, updated
