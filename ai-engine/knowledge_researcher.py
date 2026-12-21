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
    try_cross_lang_translate,
    try_weather_tool,
)

ET_WEEKDAYS = [
    "esmaspäev", "teisipäev", "kolmapäev", "neljapäev", "reede", "laupäev", "pühapäev",
]

_WIKI_CACHE: Dict[str, Tuple[float, Dict[str, str]]] = {}

QUESTION_STOPWORDS = {
    "mis", "kes", "miks", "millal", "kuidas", "kus", "kuhu", "kust", "kelle", "mida",
    "palju", "mitu", "on", "oli", "ole", "see", "need", "üks", "kas", "aga", "ja", "või",
    "ning", "et", "kui", "siis", "mulle", "minu", "teie", "sa", "ta", "nad", "palun",
    "ütle", "räägi", "seleta", "selgita", "täpselt", "lähemalt", "tegelt", "kohta",
    "ikka", "siiski", "vist", "äkki", "tegelikult", "päriselt", "lihtsalt", "üldse",
    "niisama", "midagi", "seal", "siin", "nüüd", "praegu", "veel", "juba", "ju", "küll",
    "väga", "päris", "nagu", "isegi", "ega", "noh",
    "what", "who", "whom", "whose", "why", "when", "where", "which", "how", "is", "are",
    "am", "was", "were", "do", "does", "did", "can", "could", "the", "a", "an", "in",
    "on", "of", "to", "for", "from", "with", "about", "tell", "me", "explain", "many",
    "much", "there", "just", "really", "actually", "something", "anything", "nothing", "even",
}

WH_CLUES = {
    "why": ("because", "due to", "caused by", "since", "scatter", "sest", "kuna", "tõttu", "põhjus"),
    "when": ("century", "year", "born", "founded", "built", "sündis", "aastal", "sajand", "loodi", "ehitati"),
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
            "pi 5", "rpi", "tehisintellekt", "transformer",
        )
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
    elif any(low.startswith(w) for w in ("millal ", "when ")) or " mis aastal " in low:
        q_kind = "when"
    elif any(w in low for w in ("mitu ", "how many ", "kui palju ", "how old ", "kui vana ")):
        q_kind = "how_many"
    elif any(w in low for w in ("hingab", "hingavad", "breathe", "breath", "koosneb", "made of", "eat", "sööb", "söövad")):
        q_kind = "what_do"

    # Strip question frames & expand pronouns using active_topic
    expanded = low
    if active_topic and re.search(r"\b(see|seda|selle|sellest|selles|seal|sealt|ta|tema|teda|tal|talle|it|they|its|this|that|there)\b", low) and len(low.split()) <= 8:
        expanded = re.sub(r"\b(see|seda|selle|sellest|selles|seal|sealt|ta|tema|teda|tal|talle|it|this|that|there)\b", active_topic.lower(), low)

    words = [w for w in re.findall(r"[a-zõäöü0-9-]+", expanded) if w not in QUESTION_STOPWORDS and len(w) >= 2]
    # Domain hints for tricky colloquial queries like "what humans breath" -> breathing/respiration
    if "breath" in expanded or "breathe" in expanded or "hinga" in expanded:
        if any(w in expanded for w in ("human", "people", "inimene", "inimesed")):
            words = ["breathing", "respiration", "oxygen", "humans"] if "human" in expanded else ["hingamine", "hapnik", "inimene"]

    content_query = " ".join(words[:6]).strip()
    queries = []
    if content_query:
        queries.append(content_query)
    # Also try stripped "maailma/eesti ..." or last 2-3 nouns as backup
    if len(words) >= 3:
        queries.append(" ".join(words[:3]))
    if len(words) >= 2 and words[0] in ("maailma", "eesti", "euroopa", "world", "biggest", "largest", "highest"):
        queries.append(" ".join(words[1:]))

    # Deduplicate keeping order
    dedup: List[str] = []
    for q in queries:
        if q and q not in dedup:
            dedup.append(q)
    return dedup, q_kind, [w for w in words if len(w) >= 3]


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
    if q_kind == "why" and any(c in s_low for c in WH_CLUES["why"]):
        score += 3.5
    if q_kind == "when" and re.search(r"\b\d{3,4}\b", s_low):
        score += 3.0
    if q_kind == "how_many" and re.search(r"\b\d+\b", s_low):
        score += 3.5
    if q_kind == "what_do" and any(c in s_low for c in WH_CLUES["what_do"]):
        score += 4.5
    # Penalize vague boilerplate/disambiguation sentences
    if "võib tähendada mitut" in s_low or "may refer to" in s_low or len(sent) < 25:
        score -= 10.0
    return score


def _search_and_read_wiki(queries: List[str], keywords: List[str], q_kind: str, lang: str) -> Optional[Tuple[float, Dict[str, str]]]:
    for q in queries[:2]:
        try:
            s_url = (
                f"https://{lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=5"
                f"&srprop=snippet&srinfo=suggestion&format=json&srsearch=" + urllib.parse.quote(q)
            )
            s_data = _http_get_json(s_url, timeout=2.5)
            hits = s_data.get("query", {}).get("search", []) or []
            # If weak/empty results and Wikipedia offers a spell suggestion ("Pythagorus" -> "Pythagoras"), follow it!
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

            # Batched intro extract lookup (1 HTTP call for top 3 titles!)
            titles_param = "|".join(titles)
            ex_url = (
                f"https://{lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1"
                f"&exchars=1600&format=json&titles=" + urllib.parse.quote(titles_param)
            )
            ex_data = _http_get_json(ex_url, timeout=2.6)
            pages = (ex_data.get("query") or {}).get("pages") or {}

            best_score = -999.0
            best_pack: Optional[Dict[str, str]] = None
            for page in pages.values():
                title = page.get("title", "")
                extract = (page.get("extract") or "").strip()
                if not extract or len(extract) < 35:
                    continue
                if "võib tähendada mitut" in extract.lower() or "may refer to:" in extract.lower():
                    continue
                sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ\"„(])", extract) if len(s.strip()) > 15]
                if not sents:
                    continue
                # Score individual sentences + title overlap
                scored_sents = []
                title_bonus = 0.0
                tl = fold_estonian(title.lower())
                for kw in keywords:
                    st = fold_estonian(stem_word(kw))
                    if len(st) >= 3 and st in tl:
                        title_bonus += 2.5
                for idx, s in enumerate(sents[:10]):
                    sc = _score_sentence(s, keywords, q_kind) + (1.2 if idx == 0 else 0.0)
                    scored_sents.append((sc, idx, s))
                scored_sents.sort(key=lambda x: x[0], reverse=True)
                top_sc = scored_sents[0][0] + title_bonus
                # Pick first sentence (context) + highest-scoring answering sentence if different
                picked_idxs = {0}
                for _, idx, _ in scored_sents[:2]:
                    picked_idxs.add(idx)
                chosen = " ".join(sents[i] for i in sorted(picked_idxs)[:3])
                if top_sc > best_score:
                    best_score = top_sc
                    best_pack = {"title": title, "summary": chosen, "lang": lang}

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

    # Never send AI-directed conversational questions, idioms, or bare follow-up phrases to Wikipedia/News!
    casual_blocks = (
        "räägi veel", "räägi lähemalt", "veel", "edasi", "more", "tell me more", "explain more", "continue",
        "mis ikka", "mis seal ikka", "mis mõttes", "mis asja", "mis värk", "kuidas nii", "miks nii",
        "kes teab", "mis siis", "kui lahe", "kui äge", "kui tore", "ei küsinud",
    )
    if norm in casual_blocks or any(cb in norm for cb in ("mis ikka", "ei küsinud", "mis mõttes", "mis värk")):
        return None
    if re.search(r"\b(?:kas sa|kas te|oled sa|oskad sa|räägi midagi|ütle midagi|mida sa arvad|mis sa arvad|can you|do you)\b", norm):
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
                if adj_sc >= 9.0:
                    break
        if not best_overall:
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
        reply = f"**{res['title']}** *({src_note})*\n{summary}"
    elif (not is_et) and res["lang"] != "en":
        src_note = f"translated from {res['lang']}.wikipedia" if did_tr else f"source: {res['lang']}.wikipedia"
        reply = f"**{res['title']}** *({src_note})*\n{summary}"
    else:
        reply = f"**{res['title']}**\n{summary}"

    return {
        "tool": "wiki_search",
        "title": res["title"],
        "topic": res["title"],
        "summary": f"{res['lang']}: {res['title']}",
        "thought": f"2. Sõnastasin otsingu (`{queries[0]}`), hindasin kandidaatide lauseid ja leidsin täpse vastuse artiklist \"{res['title']}\" ({res['lang']}).",
        "reply": reply,
    }
