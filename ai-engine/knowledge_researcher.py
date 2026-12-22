"""
Self-Introspection, Server Telemetry, Query Reformulation & Live Multi-Candidate
Wikipedia Extractive Reading Comprehension Engine for Playard Game AI.
"""
import datetime
import json
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from language_nlu import fold_estonian, normalize_text, stem_word, words_match_intent
from transformer_engine import PlayardTransformer
from web_tools import (
    ensure_reply_language,
    fetch_duckduckgo_instant,
    fetch_google_news_rss,
    fetch_website_summary,
    fetch_wikidata_fact,
    translate_text,
    try_cross_lang_translate,
    try_weather_tool,
)

ET_WEEKDAYS = [
    "esmaspäev", "teisipäev", "kolmapäev", "neljapäev", "reede", "laupäev", "pühapäev",
]

_WIKI_CACHE: Dict[str, Tuple[float, Dict[str, str]]] = {}
_FULL_ARTICLE_CACHE: Dict[str, str] = {}

QUESTION_STOPWORDS = {
    "mis", "kes", "miks", "millal", "kuidas", "kus", "kuhu", "kust", "kelle", "mida",
    "palju", "mitu", "on", "oli", "ole", "see", "need", "üks", "kas", "aga", "ja", "või",
    "ning", "et", "kui", "siis", "mulle", "minu", "teie", "sa", "ta", "nad", "palun", "paluks",
    "ütle", "räägi", "seleta", "selgita", "täpselt", "lähemalt", "tegelt", "kohta", "tahaksin", "sooviksin",
    "ikka", "siiski", "vist", "äkki", "tegelikult", "päriselt", "lihtsalt", "üldse", "lihtsate", "sõnadega",
    "niisama", "midagi", "seal", "siin", "nüüd", "praegu", "veel", "juba", "ju", "küll", "aastasele",
    "väga", "päris", "nagu", "isegi", "ega", "noh", "aitäh", "tead",
    "what", "who", "whom", "whose", "why", "when", "where", "which", "how", "is", "are",
    "am", "was", "were", "do", "does", "did", "can", "could", "the", "a", "an", "in",
    "on", "of", "to", "for", "from", "with", "about", "tell", "me", "explain", "many",
    "much", "there", "just", "really", "actually", "something", "anything", "nothing", "even",
    "simple", "terms", "simply", "please", "give",
}

WH_CLUES = {
    "why": ("because", "due to", "caused by", "since", "scatter", "reason", "result of", "sest", "kuna", "tõttu", "põhjus", "põhjustab"),
    "how": ("mechanism", "works by", "process", "produces", "vibrat", "by ", "using", "through", "toimib", "töötab", "mehhanism", "tekib", "moodustub"),
    "when": ("century", "year", "born", "founded", "built", "discovered", "sündis", "aastal", "sajand", "loodi", "ehitati", "avastati"),
    "how_many": (),  # boosted by digits
    "what_do": ("oxygen", "carbon", "air", "inhale", "exhale", "respiration", "hapnik", "süsihappegaas", "õhk", "koosneb", "sisaldab"),
}


def try_time_tool(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).lower()
    if any(k in norm for k in ("mis kell", "kellaaeg", "palju kell", "mis kuupäev", "mis päev täna", "what time", "current time", "what date", "todays date", "today date")):
        now = datetime.datetime.now(ZoneInfo("Europe/Tallinn"))
        wd = ET_WEEKDAYS[now.weekday()]
        t_s, d_s = now.strftime("%H:%M"), now.strftime("%d.%m.%Y")
        reply = (
            f"Praegu on **{wd}, {d_s}**, kell on **{t_s}** (Eesti aeg)."
            if is_et
            else f"The current time in Estonia is **{t_s}** on **{d_s}**."
        )
        return {
            "tool": "time_now",
            "summary": f"{d_s} {t_s}",
            "thought": "2. Loen reaalajas serveri süsteemikella ajavööndis Europe/Tallinn.",
            "reply": reply,
        }
    return None


def _read_server_telemetry() -> Tuple[Optional[float], Optional[int], Optional[int]]:
    temp_c = None
    try:
        with open("/sys/class/thermal/thermal_zone0/temp", "r", encoding="utf-8") as f:
            temp_c = round(int(f.read().strip()) / 1000.0, 1)
    except Exception:
        pass
    mem_avail_mb = mem_total_mb = None
    try:
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("MemTotal:"):
                    mem_total_mb = int(line.split()[1]) // 1024
                elif line.startswith("MemAvailable:"):
                    mem_avail_mb = int(line.split()[1]) // 1024
    except Exception:
        pass
    return temp_c, mem_avail_mb, mem_total_mb


def try_self_and_system_introspection(
    msg: str,
    transformer: PlayardTransformer,
    memory_count: int,
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).lower().strip(" ?!.")

    # Avoid colliding with conversational memory questions
    if any(k in norm for k in ("mida sa mäletad", "mida sa enne", "mitu sõnumit meil", "eelmine vastus", "näed ajalugu", "vestluse ajalugu")):
        return None

    # Direct AI language / capability / identity checks (prevent alien neural gibberish!)
    if any(k in norm for k in ("kas sa räägid", "do you speak", "kas oskad eesti", "kas räägid eesti", "ütle äöüõ", "äöüõ", "kas sa oled tark", "kas sa mõtled", "mis sa teha oskad", "what can you do", "mis keeli", "mis keeles", "igat keelt", "kõiki keeli", "what languages", "which languages", "every language")):
        if "äöüõ" in norm or "täpitäh" in norm:
            reply = "Jah, oskan eesti täpitähti vabalt: **ä, ö, ü, õ** (näiteks sõnades *öö, töö, jää, külm, õun, rõõm*)."
        elif any(k in norm for k in ("teha oskad", "what can you do")):
            reply = (
                "Oskan suhelda **peaaegu igas maailma keeles** vastavalt sellele, mis keeles küsid (eesti, inglise, soome, saksa, prantsuse, hispaania, jaapani, vene jne), "
                "saan aru kirjavigadest, lahendan matemaatikat ja loogikat, otsin reaalajas fakte Wikipediast ja veebist, "
                "aitan Pythoni/JS koodi ja Playard Creator Studioga, kirjutan luuletusi ning pean meeles viimased **60 sõnumit**!"
                if is_et
                else "I can converse in **practically any language in the world** (Estonian, English, Finnish, German, French, Spanish, Japanese, Russian, and more), handle typos smartly, solve math and logic puzzles, research Wikipedia live, write Python/JS code, help with Playard Creator Studio, and remember 60 messages!"
            )
        else:
            reply = (
                "Jah! Räägin ja mõistan **peaaegu igat maailma keelt** (eesti, inglise, soome, saksa, prantsuse, hispaania, vene, ukraina, jaapani, hiina, araabia jne) vastavalt sellele, mis keeles minult küsid, ning parandan ka kirjavead! "
                f"Selleks kasutan {getattr(transformer, 'n_layers', 2)}-kihilist Transformerit, nutikat keelemootorit ja reaalajas tõlkesilda."
                if is_et
                else f"Yes! I understand and reply in **practically every language in the world** depending on the language you ask in, and I recover from typos automatically using my {getattr(transformer, 'n_layers', 2)}-layer Transformer, symbolic solvers, and live translation bridge."
            )
        return {
            "tool": "self_introspect",
            "summary": "Answered AI capability/language query",
            "thought": "2. Vastan küsimusele minu enda keeleoskuse ja võimekuse kohta.",
            "reply": reply,
        }

    # Explain cleanly if user requests image generation or drawing after its removal
    has_img_noun = words_match_intent(norm, ("pilt", "pildi", "pilti", "pilte", "joonis", "graafik", "fraktaal", "piksel", "image", "picture", "drawing", "artwork", "pixel", "fractal"), max_d=1)
    has_draw_verb = words_match_intent(norm, ("joonista", "genereeri", "loo", "tee", "teha", "tegid", "teeksid", "oskad", "draw", "generate", "create", "make", "paint", "sketch", "plot"), max_d=1)
    if (has_img_noun and has_draw_verb) or norm.startswith(("joonista ", "draw ", "pilt ", "generate image")):
        if not any(k in norm for k in ("mis on ", "what is ", "kuidas töötab")):
            return {
                "tool": "self_introspect",
                "summary": "Explained that image generation is removed",
                "thought": "2. Teavitan kasutajat viisakalt, et pildi genereerimine on eemaldatud.",
                "reply": (
                    "Pildi genereerimine on sellest AI-st eemaldatud. Saan sind aga hea meelega aidata matemaatika, loogika, koodi, ilma, Wikipedia otsingute, luuletuste või Playardi küsimustega!"
                    if is_et
                    else "Image generation has been removed from this AI. I would be happy to help you with math, logic, code, weather, Wikipedia lookups, creative writing, or Playard questions!"
                ),
            }

    if any(k in norm for k in ("otsid netist", "kasutad internet", "sul on internet", "otsid internetist", "search the web", "search online", "browse the internet", "internet access")):
        reply = (
            "Jah! Kasutan internetti reaalajas mitme tööriista kaudu:\n"
            "- **Wikipedia (`et` + `en`)**: teadus-, ajaloo-, loodus- ja kultuurifaktid\n"
            "- **Veebilehtede lugemine**: saate öelda nt `otsi netist playardgames.com`\n"
            "- **Veebiotsing (DuckDuckGo)** ja **reaalajas ilm (Open-Meteo)**: nt `mis ilm on Tallinnas?`\n"
            "- **Tõlkimine**: nt `mis on koer inglise keeles?`"
            if is_et
            else "Yes! I fetch live data from Wikipedia (`en` + `et`), public websites (e.g. `playardgames.com`), DuckDuckGo Instant Answers, Open-Meteo live weather, and cross-language definitions!"
        )
        return {
            "tool": "self_introspect",
            "summary": "Explained live internet & search capabilities",
            "thought": "2. Kasutaja küsib, kas ma otsin infot internetist — selgitan oma reaalajas otsinguvõimekusi.",
            "reply": reply,
        }

    asks_tokens_or_arch = any(
        k in norm
        for k in (
            "how do you work", "how you work", "kuidas sa töötad", "kuidas sa mõtled",
            "how many tokens", "mitu token", "sõnavara", "vocab", "parameetrit",
            "kes sa oled", "kes sina oled", "kes te olete", "mis sa oled", "mis mudel",
            "who are you", "what are you", "what model", "kas sa oled chatgpt",
            "kas sa oled gemini", "kas sa oled andmebaas", "mis keeles sa oled",
            "kas sa oled tehisintellekt", "are you an ai", "are you ai",
            "sinu mudel", "sinu arhitektuur", "kuidas sinu ai",
        )
    ) or (
        any(k in norm for k in ("pi 5", "rpi", "transformer"))
        and any(p in norm for p in ("sa ", "sul", "sinu", "you", "your", "server", "playard"))
    )
    asks_hardware = bool(
        re.search(r"\b(?:server\w*|temperatuur\w*|ram|cpu|s\.2|status)\b|\bmälu on alles|\bserveri olek", norm)
    )

    if not asks_tokens_or_arch and not asks_hardware:
        return None

    temp_c, mem_avail, mem_total = _read_server_telemetry()
    param_count = transformer.estimate_param_count()
    layers = getattr(transformer, "n_layers", 2)

    if asks_hardware and not asks_tokens_or_arch:
        reply = (
            f"Minu praeguse serveri (`s.2`) reaalaja olek:\n"
            f"- **AI mootor:** `Playard Game AI 1.1` ({transformer.profile}, **{layers}-kihiline**, `D={transformer.d_model}`, `{transformer.n_heads}` tähelepanupead)\n"
            f"- **Õpitud sõnavara:** **{len(transformer.stoi)}** tokenit (~{param_count:,} kaaluparameetrit, `{transformer.train_steps_total}` treeningusammu)\n"
            f"- **Vaba RAM:** {mem_avail if mem_avail is not None else '--'} MB / {mem_total if mem_total is not None else '--'} MB\n"
            f"- **CPU temperatuur:** {temp_c if temp_c is not None else '--'} °C"
            if is_et
            else (
                f"Live server (`s.2`) telemetry:\n"
                f"- **Engine:** `Playard Game AI 1.1` ({transformer.profile}, **{layers} layers**, `D={transformer.d_model}`, `{transformer.n_heads}` heads)\n"
                f"- **Vocabulary:** **{len(transformer.stoi)}** tokens (~{param_count:,} parameters, `{transformer.train_steps_total}` training steps)\n"
                f"- **Available RAM:** {mem_avail if mem_avail is not None else '--'} MB / {mem_total if mem_total is not None else '--'} MB\n"
                f"- **CPU Temp:** {temp_c if temp_c is not None else '--'} °C"
            )
        )
        return {
            "tool": "system_status",
            "summary": f"vocab={len(transformer.stoi)}, mem={mem_avail}MB, temp={temp_c}C",
            "thought": "2. Loen serveri s.2 tegeliku vaba mälu, temperatuuri ja AI mudeli parameetrid.",
            "reply": reply,
        }

    # Detailed cognitive self-explanation ("how do you work", "how many tokens you hav")
    if is_et:
        reply = (
            f"Mina olen **Playard Game AI 1.1** — spetsiaalselt selle serveri (`s.2`) jaoks nullist ehitatud mõtlev ja iseõppiv tehisintellekt (mitte valmis andmebaas ega väline ChatGPT).\n"
            f"- **Minu närvivõrk:** **{layers}-kihiline Causal Multi-Head Transformer** (`D={transformer.d_model}`, `{transformer.n_heads}` tähelepanupead, kontekstiaken `{transformer.context_len}` tokenit)\n"
            f"- **Sõnavara & mälu:** hetkel **{len(transformer.stoi)}** õpitud tokenit (`~{param_count:,}` parameetrit, `{transformer.train_steps_total}` treeningusammu) + **60-sõnumiline töömälu** (`{memory_count}/60`)\n"
            f"- **Mõtlemisprotsess:**\n"
            f"  1. Esmalt parandan kirjavead ja analüüsin tähendust (*eesti + inglise* morfoloogia).\n"
            f"  2. Kontrollin meie 60 sõnumi konteksti, fakte ja eelmisi tehteid.\n"
            f"  3. Arvutuste, võrrandite, jada-mustrite ja loogika jaoks kasutan täpset sümboolset arutlusmootorit koos järelkontrolliga.\n"
            f"  4. Maailmafaktide jaoks otsin ja loen reaalajas Wikipedia artiklitest sobivaima vastuse.\n"
            f"  5. Pi 5 peale kolides saan lihtsalt `PLAYARD_AI_PROFILE=pi5` abil kordades suurema mudeli (`D=128`, `3` kihti, `6000` tokenit)!"
        )
    else:
        reply = (
            f"I am **Playard Game AI 1.1** — a custom thinking AI built from scratch in Python on this server (`s.2`), not a static database or external LLM API.\n"
            f"- **Live Token Stats:** I currently have **{len(transformer.stoi)} learned tokens** (max `{transformer.max_vocab}` in `{transformer.profile}` mode), **`{transformer.context_len}`-token context window**, **{layers} Transformer layers**, **`{transformer.n_heads}` attention heads**, `D={transformer.d_model}` (`~{param_count:,}` parameters, `{transformer.train_steps_total}` training steps).\n"
            f"- **How I Think (Step-by-Step):**\n"
            f"  1. **Language & Typo Understanding:** Fixes shorthand/typos and analyzes Estonian/English word stems.\n"
            f"  2. **60-Message Working Memory:** Tracks active topics, personal facts, and previous math/answers (`{memory_count}/60` active).\n"
            f"  3. **Symbolic & Logic Reasoning:** Solves math, powers/roots, equations, number sequences, riddles, and double-checks itself (`are you sure?`).\n"
            f"  4. **Live Research & Reading:** Searches Wikipedia with multi-sentence scoring when factual info is needed.\n"
            f"  5. **Neural Transformer Core:** Learns online from conversations and `õpi:` teachings."
        )
    return {
        "tool": "self_introspect",
        "summary": f"Explained AI architecture (vocab={len(transformer.stoi)}, L={layers}, D={transformer.d_model})",
        "thought": f"2. Vastan enesereflektsiooniga — loen oma elavad parameetrid ({len(transformer.stoi)} tokenit, {layers} kihti, {memory_count}/60 mälu).",
        "reply": reply,
    }


def _http_get_json(url: str, timeout: float = 2.8) -> Any:
    headers = {"User-Agent": "PlayardGameAI/1.1 (https://playardgames.com; info@playardgames.com)"}
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _reformulate_search_queries(msg: str, active_topic: Optional[str]) -> Tuple[List[str], str, List[str]]:
    """Turn arbitrary natural question (even broken grammar/typos) into sharp queries + intent type + keywords."""
    norm = normalize_text(msg, repair_typos=True)
    low = norm.strip(" ?!.")

    # Handle "lennuk mitte kirves" topic switch
    m_fix = re.match(r"^([a-zõäöü0-9-]{3,})\s+mitte\s+.+$", low)
    if m_fix:
        kw = m_fix.group(1)
        return [kw], "general", [kw]

    # Handle comparative switch follow-up like "aga Bill Gates?" / "what about Mars?"
    m_switch = re.match(r"^(?:aga|ja|ent|what about|how about)\s+([a-zõäöü0-9 -]{2,36})$", low)
    if m_switch and active_topic:
        tgt = m_switch.group(1).strip()
        return [tgt], "general", [w for w in tgt.split() if len(w) >= 2] or [tgt]

    # Classify question intent type
    q_kind = "general"
    if any(low.startswith(w) for w in ("miks ", "why ")) or " miks " in low or " why " in low:
        q_kind = "why"
    elif any(low.startswith(w) for w in ("kuidas ", "how ")) or " kuidas " in low or " how " in low:
        q_kind = "how"
    elif any(low.startswith(w) for w in ("millal ", "when ")) or " mis aastal " in low:
        q_kind = "when"
    elif any(w in low for w in ("mitu ", "how many ", "kui palju ", "how old ", "kui vana ", "kui kõrge", "kui sügav", "kui pikk", "kui suur", "kui kaugel")):
        q_kind = "how_many"
    elif any(w in low for w in ("hingab", "hingavad", "breathe", "breath", "koosneb", "made of", "eat", "sööb", "söövad")):
        q_kind = "what_do"

    # Strip question frames & expand pronouns using active_topic
    expanded = low
    if active_topic and re.search(r"\b(see|seda|selle|sellest|selles|seal|sealt|ta|tema|teda|tal|talle|it|they|its|this|that|there)\b", low) and len(low.split()) <= 8:
        expanded = re.sub(r"\b(see|seda|selle|sellest|selles|seal|sealt|ta|tema|teda|tal|talle|it|this|that|there)\b", active_topic.lower(), low)

    words = [w for w in re.findall(r"[a-zõäöü0-9-]+", expanded) if w not in QUESTION_STOPWORDS and len(w) >= 2]
    if "breath" in expanded or "breathe" in expanded or "hinga" in expanded:
        if any(w in expanded for w in ("human", "people", "inimene", "inimesed")):
            words = ["breathing", "respiration", "oxygen", "humans"] if "human" in expanded else ["hingamine", "hapnik", "inimene"]

    content_query = " ".join(words[:6]).strip()
    attr_adjs = {"maailma", "eesti", "euroopa", "world", "biggest", "largest", "highest", "kõrge", "kõrgune", "suur", "pikk", "sügav", "tall", "high", "deep", "long"}
    entity_words = [w for w in words if w not in attr_adjs]
    queries = []
    if entity_words and entity_words != words and len(entity_words) >= 1:
        queries.append(" ".join(entity_words[:5]))
    if content_query:
        queries.append(content_query)
    if len(words) >= 3:
        queries.append(" ".join(words[:3]))

    dedup: List[str] = []
    for q in queries:
        if q and q not in dedup:
            dedup.append(q)
    return dedup, q_kind, [w for w in (entity_words or words) if len(w) >= 3]


def _score_sentence(sent: str, keywords: List[str], q_kind: str) -> float:
    s_low = sent.lower()
    s_fold = fold_estonian(s_low)
    score = 0.0
    for kw in keywords:
        st = stem_word(kw)
        if kw in s_low or fold_estonian(kw) in s_fold:
            score += 4.0
        elif len(st) >= 3 and (st in s_low or fold_estonian(st) in s_fold):
            score += 2.5
    if q_kind in ("why", "how") and any(c in s_low for c in WH_CLUES.get(q_kind, ())):
        score += 3.5
    if q_kind == "when" and re.search(r"\b\d{3,4}\b", s_low):
        score += 3.0
    if q_kind == "how_many" and re.search(r"\b\d+\b", s_low):
        score += 3.5
    if q_kind == "what_do" and any(c in s_low for c in WH_CLUES["what_do"]):
        score += 4.5
    if "võib tähendada mitut" in s_low or "may refer to" in s_low or len(sent) < 25:
        score -= 10.0
    return score


def _fetch_wiki_full_article(title: str, lang: str) -> str:
    cache_k = f"{lang}:{title.lower()}"
    if cache_k in _FULL_ARTICLE_CACHE:
        return _FULL_ARTICLE_CACHE[cache_k]
    try:
        url = (
            f"https://{lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1"
            f"&format=json&titles={urllib.parse.quote(title)}"
        )
        data = _http_get_json(url, timeout=3.4)
        pages = (data.get("query") or {}).get("pages") or {}
        for p in pages.values():
            ext = (p.get("extract") or "").strip()
            if ext:
                if len(_FULL_ARTICLE_CACHE) > 80:
                    _FULL_ARTICLE_CACHE.clear()
                _FULL_ARTICLE_CACHE[cache_k] = ext
                return ext
    except Exception:
        pass
    return ""


def _split_wiki_sentences(text: str) -> List[str]:
    return [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ\"„(0-9])", text)
        if len(s.strip()) > 22
        and not s.strip().startswith("==")
        and not s.strip().endswith("...")
        and s.strip()[-1:] in ".!?"
    ]


def _pick_best_sentences(extract: str, title: str, keywords: List[str], q_kind: str, full_sections: bool = False) -> Tuple[float, str]:
    title_bonus = 0.0
    tl = fold_estonian(title.lower())
    tl_words = set(re.findall(r"[a-z0-9-]+", tl))
    kw_set = {fold_estonian(kw) for kw in keywords}
    if kw_set and tl_words == kw_set:
        title_bonus += 5.0
    for kw in keywords:
        st = fold_estonian(stem_word(kw))
        if len(st) >= 3 and st in tl:
            title_bonus += 2.5
    if any(b in tl_words for b in ("disaster", "accident", "film", "song", "album", "novel", "murder", "1996") if b not in kw_set):
        title_bonus -= 5.0

    intro_sents = _split_wiki_sentences(extract.split("\n==")[0])
    first_ctx = intro_sents[0] if intro_sents else ""

    if not full_sections:
        scored = []
        for idx, s in enumerate(intro_sents[:10]):
            scored.append((_score_sentence(s, keywords, q_kind) + (1.2 if idx == 0 else 0.0), idx, s))
        if not scored:
            return -999.0, ""
        scored.sort(key=lambda x: x[0], reverse=True)
        picked = {0}
        for _, idx, _ in scored[:2]:
            picked.add(idx)
        chosen = " ".join(intro_sents[i] for i in sorted(picked)[:3])
        return scored[0][0] + title_bonus, chosen

    sec_parts = re.split(r"\n==+\s*([^=\n]+?)\s*==+\n", extract)
    sec_clues = (
        "mechanism", "cause", "causes", "biology", "physiology", "history", "etymology",
        "origin", "properties", "structure", "function", "composition", "effect", "effects",
        "põhjus", "ajalugu", "tööpõhimõte", "ehitus", "koostis", "päritolu", "ülevaade",
    )
    all_scored: List[Tuple[float, int, str]] = []
    pos_idx = 0
    for s in intro_sents[:8]:
        all_scored.append((_score_sentence(s, keywords, q_kind) + (1.0 if pos_idx == 0 else 0.0), pos_idx, s))
        pos_idx += 1

    idx_s = 1
    body_scored: List[Tuple[float, int, str]] = []
    while idx_s + 1 < len(sec_parts):
        sec_hdr = sec_parts[idx_s].lower().strip()
        sec_body = sec_parts[idx_s + 1]
        idx_s += 2
        if any(skip in sec_hdr for skip in ("see also", "references", "external links", "notes", "vaata ka", "viited", "välislingid")):
            continue
        is_causal_hdr = any(c in sec_hdr for c in ("mechanism", "cause", "causes", "physiology", "purpose", "function", "põhjus", "tööpõhimõte"))
        sec_boost = (4.5 if (q_kind in ("why", "how") and is_causal_hdr) else 2.0) if (any(c in sec_hdr for c in sec_clues) or any(stem_word(kw) in sec_hdr for kw in keywords if len(kw) >= 3)) else 0.0
        for s in _split_wiki_sentences(sec_body)[:12]:
            sc = _score_sentence(s, keywords, q_kind) + sec_boost
            all_scored.append((sc, pos_idx, s))
            body_scored.append((sc, pos_idx, s))
            pos_idx += 1

    if not all_scored:
        return -999.0, ""
    all_scored.sort(key=lambda x: x[0], reverse=True)
    body_scored.sort(key=lambda x: x[0], reverse=True)
    top_sc = all_scored[0][0] + title_bonus
    chosen_list: List[str] = []
    if first_ctx:
        chosen_list.append(first_ctx)
    if q_kind in ("why", "how") and body_scored and body_scored[0][2] not in chosen_list:
        chosen_list.append(body_scored[0][2])
    for _, _, cand_s in all_scored[:5]:
        if cand_s not in chosen_list:
            chosen_list.append(cand_s)
        if len(chosen_list) >= 3:
            break
    return top_sc, " ".join(chosen_list)


def _search_and_read_wiki(queries: List[str], keywords: List[str], q_kind: str, lang: str) -> Optional[Tuple[float, Dict[str, str]]]:
    for q in queries[:2]:
        try:
            s_url = (
                f"https://{lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=5"
                f"&srprop=snippet&srinfo=suggestion&format=json&srsearch=" + urllib.parse.quote(q)
            )
            s_data = _http_get_json(s_url, timeout=2.5)
            hits = s_data.get("query", {}).get("search", []) or []
            sug = (s_data.get("query", {}).get("searchinfo") or {}).get("suggestion")
            if sug and (len(hits) == 0 or len(keywords) >= 1):
                s_url2 = (
                    f"https://{lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=4"
                    f"&srprop=snippet&format=json&srsearch=" + urllib.parse.quote(sug)
                )
                s_data2 = _http_get_json(s_url2, timeout=2.2)
                hits2 = s_data2.get("query", {}).get("search", []) or []
                if hits2:
                    hits = hits2 + hits

            titles: List[str] = []
            for h in hits:
                t = h.get("title", "")
                t_low = t.lower()
                if not t or "loend" in t_low or t_low.startswith("list of") or "(täpsustus)" in t_low or "(disambiguation)" in t_low:
                    continue
                if t not in titles:
                    titles.append(t)
                if len(titles) >= 3:
                    break
            if not titles:
                continue

            titles_param = "|".join(titles)
            ex_url = (
                f"https://{lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1"
                f"&exchars=1200&format=json&titles=" + urllib.parse.quote(titles_param)
            )
            ex_data = _http_get_json(ex_url, timeout=2.6)
            pages = (ex_data.get("query") or {}).get("pages") or {}

            best_score = -999.0
            best_pack: Optional[Dict[str, str]] = None
            ranked_titles: List[Tuple[float, str]] = []
            for page in pages.values():
                title = page.get("title", "")
                extract = (page.get("extract") or "").strip()
                if not extract or len(extract) < 35:
                    continue
                if "võib tähendada mitut" in extract.lower() or "may refer to:" in extract.lower():
                    continue
                sc, chosen = _pick_best_sentences(extract, title, keywords, q_kind, full_sections=False)
                if chosen:
                    ranked_titles.append((sc, title))
                if sc > best_score and chosen:
                    best_score = sc
                    best_pack = {"title": title, "summary": chosen, "lang": lang}

            # Read full plain-text sections for causal/how/quantitative queries or weak intro scores
            need_deep = q_kind in ("why", "how", "what_do", "when", "how_many") or best_score < 9.0
            if need_deep and ranked_titles:
                ranked_titles.sort(key=lambda x: x[0], reverse=True)
                for _sc0, top_title in ranked_titles[:1]:
                    full_ext = _fetch_wiki_full_article(top_title, lang)
                    if full_ext and len(full_ext) > 300:
                        f_sc, f_chosen = _pick_best_sentences(full_ext, top_title, keywords, q_kind, full_sections=True)
                        if f_chosen and f_sc >= best_score:
                            best_score = f_sc
                            best_pack = {"title": top_title, "summary": f_chosen, "lang": lang}

            if best_pack and best_score >= 4.5:
                return best_score, best_pack
        except Exception:
            continue
    return None


def try_web_and_weather_tools(msg: str, frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    """Handle explicit web searches ('otsi netist ...'), domain/URL checks, live weather, and translations."""
    # 1. Cross-language word translation via Wikipedia langlinks
    tr_res = try_cross_lang_translate(msg, is_et)
    if tr_res:
        return tr_res

    # 2. Live Weather via Open-Meteo (direct OR follow-up city switch like "aga Tartu?")
    wx_res = try_weather_tool(msg, is_et)
    if wx_res:
        return wx_res
    if frame.get("last_tool") in ("live_weather", "weather_live"):
        m_city_sw = re.match(r"^(?:aga|ja|ent|kuidas|what about|how about)\s+([a-zõäöüA-ZÕÄÖÜ -]{2,28})$", msg.strip(" ?!."), re.IGNORECASE)
        if m_city_sw:
            wx_sw = try_weather_tool(f"mis ilm on {m_city_sw.group(1).strip()}", is_et)
            if wx_sw:
                return wx_sw

    # 3. Direct URL or domain lookup ("otsi netist playardgame.com", "ava err.ee", "https://...")
    m_dom = re.search(r"(https?://[^\s]+|\b[a-z0-9-]{2,}\.(?:com|ee|org|net|io|dev|eu|edu|gov)\b(?:/[^\s]*)?)", msg.lower())
    if m_dom:
        target = m_dom.group(1)
        site = fetch_website_summary(target, is_et)
        if site:
            site_sum, _ = ensure_reply_language(site["summary"], is_et)
            return {
                "tool": "web_fetch",
                "topic": site["title"],
                "summary": f"Fetched {site['url']}",
                "thought": f"2. Laadisin avaliku veebilehe `{site['url']}` reaalajas alla ja võtsin selle sisu kokku.",
                "reply": f"**{site['title']}** (`{site['url']}`)\n{site_sum}",
            }
        # If site failed DNS cleanly
        return {
            "tool": "web_fetch",
            "topic": target,
            "summary": f"Unreachable domain: {target}",
            "thought": f"2. Proovisin avada aadressi `{target}`, kuid domeen ei vastanud või pole avalik.",
            "reply": (
                f"Proovisin veebilehte **`{target}`** avada, kuid see aadress ei vastanud (kontrollige domeeni kirjapilti, nt Playardi ametlik leht on `https://playardgames.com`)."
                if is_et
                else f"I tried reading **`{target}`**, but the domain could not be reached."
            ),
        }

    # 4. Explicit "otsi netist <query>" / "google <query>" / "uudised <query>"
    m_news = re.match(r"^(?:mis\s+uudised|uudised(?:\s+teemal)?|news(?:\s+about)?)\s*(.*)$", msg.strip(), re.IGNORECASE)
    m_web = re.match(r"^(?:otsi(?:\s+netist|\s+internetist|\s+veebist)?|google|search(?:\s+the)?\s+web(?:\s+for)?)\s+(.+)$", msg.strip(), re.IGNORECASE)
    if m_web or m_news:
        q = (m_web.group(1) if m_web else (m_news.group(1) or ("Eesti uudised" if is_et else "World news"))).strip(" ?!.")
        if not m_news:
            queries, q_kind, kws = _reformulate_search_queries(q, frame.get("active_topic"))
            langs = ["et", "en"] if is_et else ["en", "et"]
            for lang in langs:
                cand = _search_and_read_wiki(queries or [q], kws or [q.lower()], q_kind, lang)
                if cand:
                    res = cand[1]
                    w_sum, _ = ensure_reply_language(res["summary"], is_et, source_lang=res.get("lang"))
                    return {
                        "tool": "web_search",
                        "topic": res["title"],
                        "title": res["title"],
                        "summary": f"Web/Wiki ({lang}): {res['title']}",
                        "thought": f"2. Käivitasin reaalaja veebiotsingu päringule `{q}` -> leidsin allika \"{res['title']}\".",
                        "reply": f"**{res['title']}**\n{w_sum}",
                    }
        ddg = fetch_duckduckgo_instant(q) if not m_news else None
        if ddg:
            ddg_sum, _ = ensure_reply_language(ddg["summary"], is_et)
            return {
                "tool": "web_search",
                "topic": ddg["title"],
                "summary": f"DuckDuckGo: {ddg['title']}",
                "thought": f"2. Otsisin reaalajas veebist (`{q}`) ja sain kokkuvõtte allikast {ddg['source']}.",
                "reply": f"**{ddg['title']}**\n{ddg_sum}",
            }
        news = fetch_google_news_rss(q, is_et, limit=3)
        if news:
            bullets = "\n".join(f"- **{n['title']}** *({n['source']})*" for n in news)
            return {
                "tool": "web_search",
                "topic": q,
                "summary": f"Live news/web results ({len(news)})",
                "thought": f"2. Otsisin reaalajas Google News veebiallikatest teemal `{q}`.",
                "reply": f"Veebiotsingu tulemused teemal **{q}**:\n{bullets}" if is_et else f"Live web results for **{q}**:\n{bullets}",
            }
    return None


def try_live_research_qa(msg: str, frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    if len(norm) < 4:
        return None

    # Open-ended curiosity ("räägi midagi põnevat", "tell me something interesting") -> real Wikipedia curiosity lookup
    if any(k in norm for k in ("räägi midagi põnevat", "ütle midagi põnevat", "huvitav fakt", "tell me something interesting", "fun fact", "random fact")):
        topics = (
            ["Virmalised", "Must auk", "Välk", "Kuu", "DNA", "Kvantarvuti", "Ookean"]
            if is_et
            else ["Aurora", "Black hole", "Lightning", "Moon", "DNA", "Quantum computing"]
        )
        pick = topics[datetime.datetime.now().second % len(topics)]
        lang = "et" if is_et else "en"
        try:
            cand = _search_and_read_wiki([pick], [pick.lower()], "general", lang)
            if cand:
                res = cand[1]
                return {
                    "tool": "wiki_search",
                    "title": res["title"],
                    "topic": res["title"],
                    "summary": f"{lang}: {res['title']} (curiosity)",
                    "thought": f"2. Valisin põneva teadusliku teema (\"{res['title']}\") ja loen kontrollitud fakti Wikipediast.",
                    "reply": f"**Huvitav fakt — {res['title']}:**\n{res['summary']}" if is_et else f"**Interesting fact — {res['title']}:**\n{res['summary']}",
                }
        except Exception:
            pass

    # Never send AI-directed conversational questions, generative commands, idioms, or bare follow-up phrases to Wikipedia/News!
    casual_blocks = (
        "räägi veel", "räägi lähemalt", "veel", "edasi", "more", "tell me more", "explain more", "continue",
        "mis ikka", "mis seal ikka", "mis mõttes", "mis asja", "mis värk", "kuidas nii", "miks nii",
        "kes teab", "mis siis", "kui lahe", "kui äge", "kui tore", "ei küsinud",
    )
    if norm in casual_blocks or any(cb in norm for cb in ("mis ikka", "ei küsinud", "mis mõttes", "mis värk")):
        return None
    if re.search(r"\b(?:kas sa|kas te|oled sa|oskad sa|räägi midagi|ütle midagi|mida sa arvad|mis sa arvad|can you|do you)\b", norm):
        return None
    if re.match(r"^(?:kirjuta|loo|genereeri|koosta|tee|anna|paku|mõtle välja|write|create|compose|generate|make|give me)\b", norm):
        return None

    # Must look like an informational/science/world question OR contain "?" OR be 2+ meaningful words without pure smalltalk
    is_question = "?" in msg or any(
        re.match(rf"^(?:aga\s+|ja\s+|kuule\s+)?\b{w}\b", norm)
        for w in ("mis", "kes", "miks", "millal", "kuidas", "kus", "kuhu", "kust", "kas", "mitu", "kui", "räägi", "seleta", "selgita", "what", "who", "why", "when", "where", "how", "tell", "explain", "which", "does", "do", "are", "is")
    ) or len(norm.split()) >= 2

    if not is_question:
        return None

    # Skip pure personal/nonsense topics
    words_raw = norm.split()
    if norm in ("sa", "sina", "te", "teie", "ma", "mina") or (len(words_raw) == 1 and "?" not in msg):
        return None

    queries, q_kind, keywords = _reformulate_search_queries(msg, frame.get("active_topic"))
    if not queries or not keywords:
        return None

    attr_kws = (
        "kõrge", "kõrgus", "kui suur", "pindala", "rahvaarv", "elanik", "pealinn", "valem",
        "sündinud", "asutatud", "loodud", "kes maalis", "kes kirjutas", "kes leiutas", "kes asutas",
        "population", "capital", "elevation", "height", "tall", "area", "formula", "born", "founded",
        "who wrote", "who painted", "who invented", "who discovered", "who founded", "currency",
    )
    wants_attr = any(ak in norm for ak in attr_kws)
    wd_pack: Optional[Dict[str, Any]] = None
    if wants_attr:
        wd_q = re.sub(
            r"\b(?:kui kõrge|kõrgus|pindala|rahvaarv|pealinn|keemiline valem|valem|millal|sündinud|asutatud|loodud|kes maalis|kes kirjutas|kes leiutas|kes asutas|kui palju|on|oli|population of|capital of|elevation of|height of|area of|formula of|formula for|who wrote|who painted|who invented|who founded|what is the|whats the)\b",
            " ",
            queries[0],
        )
        wd_q = re.sub(r"\s+", " ", wd_q).strip() or queries[0]
        wd_pack = fetch_wikidata_fact(wd_q, is_et)

    cache_key = f"{'et' if is_et else 'en'}:{'|'.join(queries)}"
    now_ts = datetime.datetime.now().timestamp()
    cached = _WIKI_CACHE.get(cache_key)
    if cached and now_ts - cached[0] < 600:
        res = cached[1]
    else:
        langs = ["et", "en"] if is_et else ["en", "et"]
        best_overall: Optional[Tuple[float, Dict[str, str]]] = None
        for lang in langs:
            cand = _search_and_read_wiki(queries, keywords, q_kind, lang)
            if cand:
                adj_sc = cand[0] + (1.5 if (is_et and lang == "et") or (not is_et and lang == "en") else 0.0)
                if not best_overall or adj_sc > best_overall[0]:
                    best_overall = (adj_sc, cand[1])
                if adj_sc >= 11.0 and len(cand[1].get("summary", "")) >= 180:
                    break

        # Cross-lingual bridge: if Estonian query is causal/deep or Estonian Wiki was weak/stub, query English Wikipedia via translation
        need_en_bridge = is_et and (
            not best_overall
            or best_overall[0] < 10.5
            or (q_kind in ("why", "how", "what_do", "how_many") and len(best_overall[1].get("summary", "")) < 220)
        )
        if need_en_bridge:
            en_q, ok_tr = translate_text(msg.strip(), "et", "en")
            if ok_tr and en_q and en_q.lower() != msg.lower():
                en_queries, en_kind, en_kws = _reformulate_search_queries(en_q, None)
                if en_queries and en_kws:
                    en_cand = _search_and_read_wiki(en_queries, en_kws, en_kind, "en")
                    if en_cand:
                        en_sc = en_cand[0] + 1.0
                        if not best_overall or en_sc > best_overall[0]:
                            best_overall = (en_sc, en_cand[1])

        if not best_overall:
            if wd_pack and wd_pack.get("facts"):
                fact_lines = "\n".join(f"- **{k}:** {v}" for k, v in list(wd_pack["facts"].items())[:5])
                desc_line = f" *({wd_pack['description']})*" if wd_pack.get("description") else ""
                return {
                    "tool": "wiki_search",
                    "title": wd_pack["title"],
                    "topic": wd_pack["title"],
                    "summary": f"Wikidata: {wd_pack['title']}",
                    "thought": f"2. Leidsin täpsed entsüklopeedilised faktid Wikidata teadmusgraafist (`{wd_pack['title']}`).",
                    "reply": f"**{wd_pack['title']}**{desc_line}\n{fact_lines}",
                }
            ddg = fetch_duckduckgo_instant(queries[0])
            if ddg:
                ddg_sum, _ = ensure_reply_language(ddg["summary"], is_et)
                return {
                    "tool": "web_search",
                    "topic": ddg["title"],
                    "summary": f"DuckDuckGo: {ddg['title']}",
                    "thought": f"2. Wikipedia otsing ei andnud otsest vastust — pärin veebist (`DuckDuckGo`: \"{ddg['title']}\").",
                    "reply": f"**{ddg['title']}**\n{ddg_sum}",
                }
            has_news_cue = any(w in norm for w in ("uudis", "uudised", "täna", "eile", "eestis", "maailmas", "president", "news", "latest", "today"))
            is_explicit_q = "?" in msg and len(keywords) >= 1 and len(queries[0]) >= 4 and len(words_raw) >= 3
            if is_explicit_q or has_news_cue:
                news = fetch_google_news_rss(queries[0], is_et, limit=3)
                if news:
                    bullets = "\n".join(f"- **{n['title']}** *({n['source']})*" for n in news)
                    return {
                        "tool": "web_search",
                        "topic": queries[0],
                        "summary": f"Live Google News ({len(news)} hits)",
                        "thought": f"2. Otsin värskeid veebiallikaid küsimusele `{queries[0]}`.",
                        "reply": f"Leidsin veebist asjakohased artiklid:\n{bullets}" if is_et else f"Relevant live web sources:\n{bullets}",
                    }
            return None
        res = best_overall[1]
        _WIKI_CACHE[cache_key] = (now_ts, res)

    summary, did_tr = ensure_reply_language(res["summary"], is_et, source_lang=res.get("lang"))
    if is_et and res["lang"] == "en":
        src_note = "tõlgitud allikast en.wikipedia" if did_tr else "allikas: en.wikipedia"
        header = f"**{res['title']}** *({src_note})*"
    elif (not is_et) and res["lang"] != "en":
        src_note = f"translated from {res['lang']}.wikipedia" if did_tr else f"source: {res['lang']}.wikipedia"
        header = f"**{res['title']}** *({src_note})*"
    else:
        header = f"**{res['title']}**"

    wd_block = ""
    if wd_pack and wd_pack.get("facts"):
        fact_items = " · ".join(f"**{k}:** {v}" for k, v in list(wd_pack["facts"].items())[:4])
        wd_block = f"\n- {fact_items}"

    reply = f"{header}{wd_block}\n{summary}"

    return {
        "tool": "wiki_search",
        "title": res["title"],
        "topic": res["title"],
        "summary": f"{res['lang']}: {res['title']}",
        "thought": f"2. Sõnastasin otsingu (`{queries[0]}`), lugesin asjakohaseid lõike ning sünteesisin täpse vastuse allikast \"{res['title']}\" ({res['lang']}).",
        "reply": reply,
    }


def research_topic_context(topic_or_query: str, is_et: bool) -> Optional[Dict[str, str]]:
    """Fetch concise background facts on any topic (cached full-article / summary / Wikidata)."""
    clean = topic_or_query.strip()
    if len(clean) < 2:
        return None
    queries, q_kind, kws = _reformulate_search_queries(clean, None)
    if not queries:
        queries, kws = [clean], [clean.lower()]
    langs = ["et", "en"] if is_et else ["en", "et"]
    for lang in langs:
        cand = _search_and_read_wiki(queries, kws or [clean.lower()], q_kind, lang)
        if cand:
            res = cand[1]
            summary, _ = ensure_reply_language(res["summary"], is_et, source_lang=res.get("lang"))
            return {"title": res["title"], "summary": summary, "lang": res["lang"]}
    if is_et:
        en_q, ok_tr = translate_text(clean, "et", "en")
        if ok_tr and en_q:
            cand_en = _search_and_read_wiki([en_q], re.findall(r"[a-z]{3,}", en_q.lower()), "general", "en")
            if cand_en:
                res = cand_en[1]
                summary, _ = ensure_reply_language(res["summary"], True, source_lang="en")
                return {"title": res["title"], "summary": summary, "lang": "en"}
    ddg = fetch_duckduckgo_instant(queries[0])
    if ddg:
        summary, _ = ensure_reply_language(ddg["summary"], is_et)
        return {"title": ddg["title"], "summary": summary, "lang": "en"}
    return None

