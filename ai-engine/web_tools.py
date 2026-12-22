"""
Live Public Web Tools for Playard Game AI 1.1:
- Public Website Summarizer (HTML title + meta description + clean snippet; private IPs blocked)
- DuckDuckGo Instant Answer API Fallback Search
- Open-Meteo Live Weather Lookup (anywhere in the world)
- Wikipedia Cross-Lingual Translator (et <-> en)
Pure Python 3 stdlib, safe public endpoints only.
"""
from html.parser import HTMLParser
import ipaddress
import json
import re
import socket
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple
import xml.etree.ElementTree as ET

from language_nlu import WORLD_LANG_LABELS_ET, WORLD_LANG_NAMES, detect_language, normalize_text

UA = "PlayardGameAI/1.1 (https://playardgames.com; info@playardgames.com)"

WMO_CODES_ET = {
    0: "selge taevas ☀️", 1: "peamiselt selge 🌤️", 2: "vahelduv pilvisus ⛅", 3: "pilves ☁️",
    45: "udu 🌫️", 48: "härmatav udu 🌫️",
    51: "nõrk uduvihm 🌦️", 53: "mõõdukas uduvihm 🌦️", 55: "tihe uduvihm 🌧️",
    61: "kerge vihm 🌧️", 63: "mõõdukas vihm 🌧️", 65: "tugev vihm 🌧️",
    71: "kerge lumesadu 🌨️", 73: "mõõdukas lumesadu ❄️", 75: "tugev lumesadu ❄️",
    80: "hoovihm 🌦️", 81: "tugev hoovihm 🌧️", 85: "lörtsi-/lumeoog 🌨️",
    95: "äike ⛈️",
}
WMO_CODES_EN = {
    0: "clear sky ☀️", 1: "mainly clear 🌤️", 2: "partly cloudy ⛅", 3: "overcast ☁️",
    45: "foggy 🌫️", 48: "rime fog 🌫️",
    51: "light drizzle 🌦️", 53: "drizzle 🌦️", 55: "dense drizzle 🌧️",
    61: "light rain 🌧️", 63: "moderate rain 🌧️", 65: "heavy rain 🌧️",
    71: "light snow 🌨️", 73: "moderate snow ❄️", 75: "heavy snow ❄️",
    80: "rain showers 🌦️", 81: "heavy showers 🌧️", 85: "snow showers 🌨️",
    95: "thunderstorm ⛈️",
}


class _HtmlSummaryParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_title = False
        self.skip_depth = 0
        self.title_parts: List[str] = []
        self.meta_desc: str = ""
        self.text_parts: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t in ("script", "style", "noscript", "svg"):
            self.skip_depth += 1
        elif t == "title":
            self.in_title = True
        elif t == "meta":
            ad = {k.lower(): (v or "") for k, v in attrs}
            if ad.get("name", "").lower() in ("description", "og:description") or ad.get("property", "").lower() == "og:description":
                if ad.get("content") and not self.meta_desc:
                    self.meta_desc = ad["content"].strip()

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("script", "style", "noscript", "svg") and self.skip_depth > 0:
            self.skip_depth -= 1
        elif t == "title":
            self.in_title = False

    def handle_data(self, data: str) -> None:
        clean = re.sub(r"\s+", " ", data).strip()
        if not clean:
            return
        if self.in_title:
            self.title_parts.append(clean)
        elif self.skip_depth == 0 and len(" ".join(self.text_parts)) < 600:
            self.text_parts.append(clean)


def _is_public_host(host: str) -> bool:
    h = host.split(":")[0].strip().lower()
    if not h or h == "localhost" or h.endswith(".local") or h.endswith(".internal"):
        return False
    try:
        infos = socket.getaddrinfo(h, None)
        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        return bool(infos)
    except Exception:
        return False


def _get_json(url: str, timeout: float = 3.0) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_website_summary(raw_url: str, is_et: bool) -> Optional[Dict[str, str]]:
    domain = raw_url.strip().rstrip(".,?!;:")
    url = domain if domain.startswith(("http://", "https://")) else f"https://{domain}"
    parsed = urllib.parse.urlparse(url)
    host = parsed.netloc
    fallback_note = ""

    if not _is_public_host(host):
        # Helpful typo recovery specifically for playardgame.com -> playardgames.com
        if "playardgame.com" in host.lower():
            host = "playardgames.com"
            url = "https://playardgames.com"
            if not _is_public_host(host):
                return None
            fallback_note = (
                "*(Märkus: ametlik Playardi domeen on `playardgames.com`, mitte `playardgame.com`)*\n"
                if is_et
                else "*(Note: official Playard domain is `playardgames.com`, not `playardgame.com`)*\n"
            )
        else:
            return None

    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=3.5) as resp:
            ctype = resp.headers.get("Content-Type", "").lower()
            if "html" not in ctype and "text" not in ctype:
                return None
            raw = resp.read(28000).decode("utf-8", errors="replace")
        p = _HtmlSummaryParser()
        p.feed(raw)
        title = " ".join(p.title_parts).strip() or host
        desc = p.meta_desc or " ".join(p.text_parts[:6])[:340]
        return {"url": url, "title": title, "summary": fallback_note + desc}
    except Exception:
        return None


def fetch_duckduckgo_instant(query: str) -> Optional[Dict[str, str]]:
    try:
        url = (
            "https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q="
            + urllib.parse.quote(query)
        )
        data = _get_json(url, timeout=2.8)
        abstract = (data.get("AbstractText") or data.get("Answer") or data.get("Definition") or "").strip()
        heading = (data.get("Heading") or query).strip()
        if not abstract:
            for item in data.get("RelatedTopics") or []:
                if isinstance(item, dict) and item.get("Text"):
                    abstract = item["Text"].strip()
                    break
        if abstract and len(abstract) >= 18:
            return {"title": heading, "summary": abstract[:420], "source": data.get("AbstractURL") or "DuckDuckGo"}
    except Exception:
        pass
    return None


def _clean_city_name(city: str) -> str:
    c = city.strip(" ?!.,")
    low = c.lower()
    if low.endswith("s") and len(low) >= 5 and low not in ("paris", "athens", "dallas", "los angeles"):
        # Estonian inessive city names: "tallinnas" -> "tallinn", "tartus" -> "tartu", "pärnus" -> "pärnu"
        if low == "tallinnas":
            return "Tallinn"
        if low.endswith(("tus", "nus", "vas", "las", "mas", "ras")):
            return c[:-1]
        return c[:-1]
    return c


def try_weather_tool(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).lower()
    if not any(k in norm for k in ("ilm", "ilma", "weather", "temperatuur on õues", "kas sajab", "sajab ", "palju sooja", "palju külma", "prognoos", "forecast")):
        return None
    if "server" in norm or "cpu" in norm:
        return None

    m_city = re.search(
        r"(?:ilm\w*|weather|sajab)(?:\s+(?:like|today|tomorrow|now|currently|outside|praegu|täna|homme|ülehomme|nädalavahetusel|väljas|õues))?(?:\s+(?:linnas|kohas|in|at))?\s+(?:on\s+)?([a-zõäöüA-ZÕÄÖÜ-]{3,28})",
        norm,
        re.IGNORECASE,
    )
    wx_stop = {
        "mis", "kas", "kuidas", "palju", "kui", "on", "ole", "teeb", "ilm", "ilma",
        "weather", "praegu", "täna", "homme", "ülehomme", "eile", "väljas", "õues", "sooja", "külma",
        "sajab", "vihma", "lund", "linnas", "kohas", "today", "tomorrow", "weekend", "week", "now", "like", "outside",
        "tallinn", "in", "at", "the", "what", "whats", "how", "where", "tell", "please", "will",
        "currently", "forecast", "temperature", "rain", "snow", "prognoos", "ennustus", "nädal", "nädalavahetus",
        "nädalavahetusel", "is", "are", "for", "next", "days",
    }
    city = "Tallinn"
    if m_city and m_city.group(1).strip(" ?!.,").lower() not in wx_stop:
        city = _clean_city_name(m_city.group(1))
    else:
        for tok in re.findall(r"[a-zõäöüA-ZÕÄÖÜ-]{3,28}", norm):
            tl = tok.lower()
            if tl not in wx_stop and not tl.startswith("ilm"):
                city = _clean_city_name(tok)
                break

    wants_forecast = any(k in norm for k in ("homme", "ülehomme", "nädal", "nädalavahetus", "prognoos", "ennustus", "tomorrow", "weekend", "forecast", "next days"))

    try:
        geo = _get_json(f"https://geocoding-api.open-meteo.com/v1/search?name={urllib.parse.quote(city)}&count=5&language=en", timeout=2.8)
        results = geo.get("results") or []
        if not results:
            return None
        city_low = city.lower()
        results = sorted(
            results,
            key=lambda r: (
                0 if (r.get("name") or "").lower() == city_low and (not is_et or r.get("country_code") == "EE") else
                1 if (r.get("name") or "").lower() == city_low else
                2 if (is_et and r.get("country_code") == "EE") else 3
            ),
        )
        loc = results[0]
        lat, lon = loc["latitude"], loc["longitude"]
        name = loc.get("name", city)
        country = loc.get("country", "")
        wx = _get_json(
            f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
            "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"
            "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=5&timezone=auto",
            timeout=3.2,
        )
        cur = wx.get("current") or {}
        temp = cur.get("temperature_2m")
        hum = cur.get("relative_humidity_2m")
        wind = cur.get("wind_speed_10m")
        code = int(cur.get("weather_code", 0))
        code_map = WMO_CODES_ET if is_et else WMO_CODES_EN
        cond = code_map.get(code, "muutlik ilm" if is_et else "variable weather")

        daily = wx.get("daily") or {}
        dates = daily.get("time") or []
        t_max = daily.get("temperature_2m_max") or []
        t_min = daily.get("temperature_2m_min") or []
        p_prob = daily.get("precipitation_probability_max") or []
        d_codes = daily.get("weather_code") or []

        if wants_forecast and len(dates) >= 2:
            rows = []
            for idx in range(min(4, len(dates))):
                lbl = ("Täna" if idx == 0 else ("Homme" if idx == 1 else dates[idx])) if is_et else ("Today" if idx == 0 else ("Tomorrow" if idx == 1 else dates[idx]))
                dc = code_map.get(int(d_codes[idx]), "muutlik" if is_et else "variable")
                pr = p_prob[idx] if idx < len(p_prob) else "?"
                rows.append(f"- **{lbl}** (`{dates[idx]}`): {t_min[idx]}…{t_max[idx]} °C · {dc} · sademevõimalus **{pr}%**" if is_et else f"- **{lbl}** (`{dates[idx]}`): {t_min[idx]}…{t_max[idx]} °C · {dc} · precip **{pr}%**")
            if "homme" in norm or "tomorrow" in norm:
                tm_prob = p_prob[1] if len(p_prob) > 1 else 0
                tm_min = t_min[1] if len(t_min) > 1 else temp
                tm_max = t_max[1] if len(t_max) > 1 else temp
                tm_cond = code_map.get(int(d_codes[1]), cond) if len(d_codes) > 1 else cond
                verdict = ("Tõenäoliselt sajab" if tm_prob and tm_prob >= 50 else "Suurt sadu ei paista") if is_et else ("Precipitation is likely" if tm_prob and tm_prob >= 50 else "Likely mostly dry")
                reply = (
                    f"Ilmaprognoos kohas **{name}** ({country}) — **{verdict}** (homme sademevõimalus **{tm_prob}%**):\n"
                    f"- **Homme:** {tm_min}…{tm_max} °C · {tm_cond}\n"
                    f"- **Praegu:** {temp} °C · {cond}\n"
                    + "\n".join(rows[2:4])
                    if is_et
                    else (
                        f"Forecast for **{name}** ({country}) — **{verdict}** (tomorrow precip chance **{tm_prob}%**):\n"
                        f"- **Tomorrow:** {tm_min}…{tm_max} °C · {tm_cond}\n"
                        f"- **Right now:** {temp} °C · {cond}"
                    )
                )
            else:
                reply = (
                    f"Mitmepäevane ilmaprognoos kohas **{name}** ({country}):\n" + "\n".join(rows)
                    if is_et
                    else f"Multi-day weather forecast for **{name}** ({country}):\n" + "\n".join(rows)
                )
            return {
                "tool": "live_weather",
                "topic": f"Weather {name}",
                "summary": f"{name} forecast ({len(rows)}d)",
                "thought": f"2. Pärin Open-Meteo mitmepäevase prognoosi asukohale {name}.",
                "reply": reply,
            }

        reply = (
            f"Reaalaja ilm kohas **{name}** ({country}):\n"
            f"- **Olukord:** {cond}\n"
            f"- **Temperatuur:** **{temp} °C**\n"
            f"- **Tuul:** {wind} km/h · **Niiskus:** {hum}%"
            if is_et
            else (
                f"Live weather in **{name}** ({country}):\n"
                f"- **Condition:** {cond}\n"
                f"- **Temperature:** **{temp} °C**\n"
                f"- **Wind:** {wind} km/h · **Humidity:** {hum}%"
            )
        )
        return {
            "tool": "live_weather",
            "topic": f"Weather {name}",
            "summary": f"{name}: {temp}C, wind {wind}km/h",
            "thought": f"2. Pärin Open-Meteo reaalaja ilmateenistusest asukoha {name} andmed.",
            "reply": reply,
        }
    except Exception:
        return None


def try_cross_lang_translate(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=False).lower().strip(" ?!.")
    lang_keys = "|".join(sorted((re.escape(k) for k in WORLD_LANG_NAMES.keys()), key=len, reverse=True))
    m = re.match(
        rf"^(?:mis\s+on|kuidas\s+on|kuidas\s+öelda|tõlgi(?:\s+sõna|\s+lause)?|translate|how\s+(?:do\s+you\s+say|to\s+say))\s+[\"']?(.+?)[\"']?\s+(?:in\s+|to\s+|into\s+)?({lang_keys})(?:\s+keeles|\s+keelde)?$",
        norm,
    )
    if not m:
        return None
    phrase = m.group(1).strip(" \"'")
    tgt_name = m.group(2).strip()
    tgt_lang = WORLD_LANG_NAMES.get(tgt_name)
    if not phrase or not tgt_lang:
        return None

    src_lang = detect_language(phrase)
    if src_lang == "unknown":
        src_lang = "et" if is_et else "en"
    if src_lang == tgt_lang:
        src_lang = "en" if tgt_lang != "en" else "et"

    # Try Wikipedia langlinks first for short encyclopedia terms between languages
    if len(phrase.split()) <= 2:
        try:
            search_data = _get_json(
                f"https://{src_lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&search={urllib.parse.quote(phrase)}",
                timeout=2.2,
            )
            if search_data and len(search_data) >= 2 and search_data[1]:
                title = search_data[1][0]
                ll_data = _get_json(
                    f"https://{src_lang}.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang={urllib.parse.quote(tgt_lang)}&format=json&titles={urllib.parse.quote(title)}",
                    timeout=2.2,
                )
                pages = (ll_data.get("query") or {}).get("pages") or {}
                for page in pages.values():
                    lls = page.get("langlinks") or []
                    if lls and lls[0].get("*"):
                        tr_word = lls[0]["*"]
                        tgt_lbl = f"{WORLD_LANG_LABELS_ET.get(tgt_lang, tgt_lang)} keeles" if is_et else tgt_lang
                        reply = f"**{title}** ({src_lang}) → **{tr_word}** ({tgt_lbl})"
                        return {
                            "tool": "wiki_translate",
                            "topic": tr_word,
                            "summary": f"{title} -> {tr_word} ({tgt_lang})",
                            "thought": f"2. Kasutan Wikipedia keeltevahelist linki (`{src_lang}->{tgt_lang}`) mõiste \"{title}\" täpseks tõlkimiseks.",
                            "reply": reply,
                        }
        except Exception:
            pass

    tr_phrase, ok = translate_text(phrase, src_lang, tgt_lang)
    if ok and tr_phrase:
        tgt_lbl = f"{WORLD_LANG_LABELS_ET.get(tgt_lang, tgt_lang)} keeles" if is_et else tgt_lang
        return {
            "tool": "wiki_translate",
            "topic": tr_phrase,
            "summary": f"Translated '{phrase[:20]}' ({src_lang}->{tgt_lang})",
            "thought": f"2. Tõlkisin fraasi `{phrase}` keelest `{src_lang}` keelde `{tgt_lang}`.",
            "reply": f"**{phrase}** ({src_lang}) → **{tr_phrase}** ({tgt_lbl})",
        }
    return None


def fetch_google_news_rss(query: str, is_et: bool, limit: int = 3) -> List[Dict[str, str]]:
    """Fetch real-time Google News RSS headlines (no CAPTCHA, clean public XML)."""
    hl, gl, ceid = ("et", "EE", "EE:et") if is_et else ("en", "US", "US:en")
    url = f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&hl={hl}&gl={gl}&ceid={ceid}"
    out: List[Dict[str, str]] = []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        raw = urllib.request.urlopen(req, timeout=3.0).read()
        root = ET.fromstring(raw)
        for it in root.findall(".//item")[:limit]:
            title = (it.findtext("title") or "").strip()
            src = (it.findtext("source") or "").strip()
            pub = (it.findtext("pubDate") or "")[:16].strip()
            if title:
                out.append({"title": title, "source": src or "News", "date": pub})
    except Exception:
        pass
    return out


def fetch_wiktionary_def(word: str, is_et: bool) -> Optional[Dict[str, str]]:
    """Look up a concise dictionary definition via Wikimedia Wiktionary REST API."""
    lang = "en" if not is_et else "et"
    for try_lang in ([lang, "en"] if lang != "en" else ["en"]):
        try:
            url = f"https://{try_lang}.wiktionary.org/api/rest_v1/page/definition/{urllib.parse.quote(word.lower())}"
            data = _get_json(url, timeout=2.5)
            entries = data.get(try_lang) or data.get("en") or []
            for entry in entries:
                pos = entry.get("partOfSpeech", "")
                for df in entry.get("definitions") or []:
                    txt = re.sub(r"<[^>]+>", "", df.get("definition") or "").strip()
                    if len(txt) >= 12:
                        return {"word": word, "pos": pos, "definition": txt, "lang": try_lang}
        except Exception:
            continue
    return None


_TRANS_CACHE: Dict[Tuple[str, str, str], str] = {}


def _mymemory_fetch(text: str, src_lang: str, tgt_lang: str) -> Tuple[List[str], bool, bool]:
    """Return (candidates, has_mt, dropped_words) from MyMemory for a snippet."""
    url = (
        f"https://api.mymemory.translated.net/get?q={urllib.parse.quote(text)}"
        f"&langpair={urllib.parse.quote(src_lang)}|{urllib.parse.quote(tgt_lang)}"
    )
    data = _get_json(url, timeout=4.2)
    if data.get("responseStatus") != 200:
        return [], False, False
    matches = data.get("matches") or []
    mt_cands: List[str] = []
    for m in matches:
        if (m.get("created-by") or "").upper() == "MT!" and m.get("translation"):
            mt_cands.append(str(m["translation"]).strip())
    cands = list(mt_cands)
    main_tr = ((data.get("responseData") or {}).get("translatedText") or "").strip()
    if main_tr and main_tr not in cands:
        cands.append(main_tr)
    for m in matches:
        tr_m = (m.get("translation") or "").strip()
        if tr_m and tr_m not in cands:
            cands.append(tr_m)
    top_seg = (matches[0].get("segment") or "").strip() if matches else ""
    dropped_words = bool(
        not mt_cands
        and top_seg
        and len(re.findall(r"\w+", text)) > len(re.findall(r"\w+", top_seg))
    )
    return cands, bool(mt_cands), dropped_words


def _translate_chunk(chunk: str, src_lang: str, tgt_lang: str) -> Optional[str]:
    """Translate a <=460-char snippet via MyMemory first, then TartuNLP Neurotõlge."""
    clean = chunk.strip()
    if not clean or src_lang == tgt_lang:
        return clean

    # 1. MyMemory (faithful literal translation, <=500 chars limit)
    if len(clean) <= 460:
        try:
            cands, _has_mt, dropped = _mymemory_fetch(clean, src_lang, tgt_lang)
            added_dot = False
            if dropped and not clean.endswith((".", "!", "?", ";", ":")):
                retry_cands, retry_mt, _ = _mymemory_fetch(clean + ".", src_lang, tgt_lang)
                if retry_cands and (retry_mt or len(retry_cands[0]) > len(cands[0] if cands else "")):
                    cands = retry_cands
                    added_dot = True
            for tr in cands:
                up = tr.upper()
                if not tr or "MYMEMORY WARNING" in up or "QUERY LENGTH LIMIT" in up or "PLEASE SELECT TWO" in up:
                    continue
                # Reject corrupt non-English glyphs (e.g. ẞ spam on Japanese->English)
                if tgt_lang == "en" and any(ch in tr for ch in ("ß", "ẞ")):
                    continue
                if not clean.startswith(("-", "•")) and tr.startswith(("- ", "• ")):
                    tr = tr[2:].strip()
                if added_dot and tr.endswith("."):
                    tr = tr[:-1].strip()
                if tr:
                    return tr
        except Exception:
            pass

    # 2. TartuNLP Neurotõlge fallback (supports et <-> en reliably per sentence)
    if {src_lang, tgt_lang} <= {"en", "et"}:
        try:
            sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if s.strip()]
            out_sents: List[str] = []
            for sent in sents or [clean]:
                req = urllib.request.Request(
                    "https://api.tartunlp.ai/translation/v2",
                    data=json.dumps({"text": sent, "src": src_lang, "tgt": tgt_lang, "domain": "general"}).encode("utf-8"),
                    headers={"Content-Type": "application/json", "User-Agent": UA},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=4.5) as resp:
                    tr_s = (json.loads(resp.read().decode("utf-8")).get("result") or "").strip()
                    out_sents.append(tr_s or sent)
            joined = " ".join(out_sents).strip()
            if joined:
                return joined
        except Exception:
            pass
    return None


def translate_text(text: str, src_lang: str, tgt_lang: str) -> Tuple[str, bool]:
    """Translate multi-sentence text cleanly, returning (text, did_translate)."""
    raw = (text or "").strip()
    if not raw or src_lang == tgt_lang:
        return raw, False

    cache_k = (src_lang, tgt_lang, raw)
    if cache_k in _TRANS_CACHE:
        cached = _TRANS_CACHE[cache_k]
        return cached, cached != raw

    # Split into sentence batches <= 440 chars for crisp literal accuracy
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", raw) if s.strip()]
    batches: List[str] = []
    cur = ""
    for sent in sents or [raw]:
        cand = f"{cur} {sent}".strip() if cur else sent
        if len(cand) <= 440:
            cur = cand
        else:
            if cur:
                batches.append(cur)
            cur = sent[:440]
    if cur:
        batches.append(cur)

    translated_parts: List[str] = []
    any_ok = False
    for b in batches[:3]:
        tr = _translate_chunk(b, src_lang, tgt_lang)
        if tr:
            translated_parts.append(tr)
            any_ok = True
        else:
            translated_parts.append(b)

    result = " ".join(translated_parts).strip() if any_ok else raw
    if len(_TRANS_CACHE) >= 300:
        _TRANS_CACHE.clear()
    if any_ok:
        _TRANS_CACHE[cache_k] = result
    return result, any_ok


_DETECT_CACHE: Dict[str, Optional[str]] = {}


def detect_world_language_remote(text: str) -> Optional[str]:
    """Auto-detect any world language via MyMemory autodetect|en, pre-caching the English translation."""
    clean = (text or "").strip()[:240]
    if not clean:
        return None
    if clean in _DETECT_CACHE:
        return _DETECT_CACHE[clean]
    try:
        url = (
            "https://api.mymemory.translated.net/get?q="
            + urllib.parse.quote(clean)
            + "&langpair=autodetect|en"
        )
        data = _get_json(url, timeout=4.0)
        if data.get("responseStatus") == 200:
            rd = data.get("responseData") or {}
            det = (rd.get("detectedLanguage") or "").strip().lower()
            tr_en = (rd.get("translatedText") or "").strip()
            if det and det != "autodetect":
                norm_code = "zh-CN" if det.startswith("zh") else det.split("-", 1)[0]
                if len(_DETECT_CACHE) >= 300:
                    _DETECT_CACHE.clear()
                _DETECT_CACHE[clean] = norm_code
                if tr_en and "MYMEMORY WARNING" not in tr_en.upper() and norm_code != "en":
                    _TRANS_CACHE[(norm_code, "en", text.strip())] = tr_en
                return norm_code
    except Exception:
        pass
    _DETECT_CACHE[clean] = None
    return None


def translate_preserving_markdown(text: str, src_lang: str, tgt_lang: str) -> Tuple[str, bool]:
    """Translate natural prose lines while preserving fenced code blocks, inline code, and URLs untouched."""
    raw = (text or "").strip()
    if not raw or src_lang == tgt_lang:
        return raw, False

    segments = re.split(r"(```[\s\S]*?```)", raw)
    out_segments: List[str] = []
    any_tr = False
    for idx, seg in enumerate(segments):
        if idx % 2 == 1:
            # Fenced code block -> keep verbatim
            out_segments.append(seg)
            continue

        preserved: List[str] = []

        def _stash(m: re.Match) -> str:
            token = f"[{9000 + len(preserved)}]"
            preserved.append(m.group(0))
            return token

        masked = re.sub(r"`[^`\n]+`|https?://[^\s)]+", _stash, seg)
        out_lines: List[str] = []
        for line in masked.split("\n"):
            s_line = line.strip()
            if not s_line:
                out_lines.append("")
                continue
            lead_m = re.match(r"^([-*•]\s+|\d+[.)]\s+)", line)
            prefix = lead_m.group(1) if lead_m else ""
            body = line[len(prefix):].strip()
            if not body:
                out_lines.append(prefix)
                continue
            tr_body, ok = translate_text(body, src_lang, tgt_lang)
            if ok:
                any_tr = True
            for p_idx, orig_tok in enumerate(preserved):
                tr_body = re.sub(rf"\[{9000 + p_idx}\]", lambda _m, _o=orig_tok: _o, tr_body)
            out_lines.append(prefix + tr_body)
        out_segments.append("\n".join(out_lines))

    return "".join(out_segments).strip(), any_tr


def ensure_reply_language(text: str, is_et: bool, source_lang: Optional[str] = None) -> Tuple[str, bool]:
    """Translate fetched external snippets to match the user's language (Estonian or English)."""
    raw = (text or "").strip()
    if not raw:
        return raw, False
    tgt = "et" if is_et else "en"
    src = source_lang or detect_language(raw)
    if src == "unknown":
        src = detect_world_language_remote(raw) or tgt
    if src == tgt:
        return raw, False
    return translate_text(raw, src, tgt)


_WIKIDATA_CACHE: Dict[str, Tuple[float, Optional[Dict[str, Any]]]] = {}
_STACKEX_CACHE: Dict[str, Tuple[float, List[Dict[str, str]]]] = {}


def _wd_format_quantity(claim_list: list, unit_suffix: str = "") -> Optional[str]:
    if not claim_list:
        return None
    dv = (claim_list[0].get("mainsnak") or {}).get("datavalue") or {}
    val = dv.get("value")
    if isinstance(val, dict) and "amount" in val:
        try:
            num = float(str(val["amount"]).lstrip("+"))
            if abs(num - round(num)) < 1e-6 and abs(num) < 1e15:
                s = f"{int(round(num)):,}".replace(",", " ")
            else:
                s = f"{num:,.2f}".replace(",", " ")
            return f"{s}{unit_suffix}"
        except Exception:
            return None
    return None


def _wd_format_time(claim_list: list) -> Optional[str]:
    if not claim_list:
        return None
    dv = (claim_list[0].get("mainsnak") or {}).get("datavalue") or {}
    t_str = ((dv.get("value") or {}).get("time") or "").lstrip("+")
    m = re.match(r"(\d{3,4})-(\d{2})-(\d{2})", t_str)
    if not m:
        return None
    y, mo, d = m.groups()
    if mo == "00" or d == "00":
        return y
    return f"{d}.{mo}.{y}"


def _wd_entity_ids(claim_list: list, limit: int = 2) -> List[str]:
    ids: List[str] = []
    for cl in claim_list[:limit]:
        dv = (cl.get("mainsnak") or {}).get("datavalue") or {}
        qid = (dv.get("value") or {}).get("id")
        if isinstance(qid, str) and qid.startswith("Q"):
            ids.append(qid)
    return ids


def fetch_wikidata_fact(query: str, is_et: bool) -> Optional[Dict[str, Any]]:
    """Fetch structured encyclopedic facts (capital, population, elevation, formula, creator, dates) from Wikidata."""
    clean_q = re.sub(r"\s+", " ", query.strip(" ?!.,\"'"))
    if len(clean_q) < 2:
        return None
    ck = f"{'et' if is_et else 'en'}:{clean_q.lower()}"
    now = time.time()
    cached = _WIKIDATA_CACHE.get(ck)
    if cached and now - cached[0] < 600:
        return cached[1]

    lang_pref = "et" if is_et else "en"
    try:
        hits = []
        for s_lang in ([lang_pref, "en"] if lang_pref != "en" else ["en"]):
            s_url = (
                f"https://www.wikidata.org/w/api.php?action=wbsearchentities"
                f"&search={urllib.parse.quote(clean_q)}&language={s_lang}&uselang={s_lang}&format=json&limit=3"
            )
            data = _get_json(s_url, timeout=2.8)
            hits = data.get("search") or []
            if hits:
                break
        if not hits:
            _WIKIDATA_CACHE[ck] = (now, None)
            return None

        qid = hits[0].get("id")
        if not qid:
            return None
        e_url = (
            f"https://www.wikidata.org/w/api.php?action=wbgetentities"
            f"&ids={urllib.parse.quote(qid)}&props=labels|descriptions|claims&languages=et|en&format=json"
        )
        ed = _get_json(e_url, timeout=3.0)
        ent = (ed.get("entities") or {}).get(qid) or {}
        labels = ent.get("labels") or {}
        descs = ent.get("descriptions") or {}
        title = ((labels.get(lang_pref) or labels.get("en") or {}).get("value") or hits[0].get("label") or clean_q)
        desc = ((descs.get(lang_pref) or descs.get("en") or {}).get("value") or "")
        claims = ent.get("claims") or {}

        linked_props = [
            ("P36", "Pealinn" if is_et else "Capital"),
            ("P17", "Riik" if is_et else "Country"),
            ("P170", "Looja" if is_et else "Creator"),
            ("P50", "Autor" if is_et else "Author"),
            ("P61", "Avastaja/leiutaja" if is_et else "Discoverer/inventor"),
            ("P112", "Asutaja" if is_et else "Founder"),
            ("P38", "Valuuta" if is_et else "Currency"),
        ]
        need_qids: List[str] = []
        prop_qids: Dict[str, List[str]] = {}
        for pid, _lbl in linked_props:
            qids = _wd_entity_ids(claims.get(pid) or [], limit=2)
            if qids:
                prop_qids[pid] = qids
                need_qids.extend(qids)

        resolved_names: Dict[str, str] = {}
        if need_qids:
            uniq_q = "|".join(dict.fromkeys(need_qids[:12]))
            ref_url = f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={urllib.parse.quote(uniq_q)}&props=labels&languages=et|en&format=json"
            rd = _get_json(ref_url, timeout=2.5)
            for rq, r_ent in (rd.get("entities") or {}).items():
                r_lbls = r_ent.get("labels") or {}
                resolved_names[rq] = (r_lbls.get(lang_pref) or r_lbls.get("en") or {}).get("value") or rq

        facts: Dict[str, str] = {}
        for pid, lbl in linked_props:
            if pid in prop_qids:
                vals = [resolved_names.get(q_i, q_i) for q_i in prop_qids[pid]]
                if vals:
                    facts[lbl] = ", ".join(vals)

        pop = _wd_format_quantity(claims.get("P1082") or [])
        if pop:
            facts["Rahvaarv" if is_et else "Population"] = pop
        elev = _wd_format_quantity(claims.get("P2044") or [], " m")
        if elev:
            facts["Kõrgus merepinnast" if is_et else "Elevation"] = elev
        height = _wd_format_quantity(claims.get("P2048") or [], " m")
        if height and not elev:
            facts["Kõrgus" if is_et else "Height"] = height
        length = _wd_format_quantity(claims.get("P2043") or [], " km" if "river" in desc.lower() or "jõgi" in desc.lower() else "")
        if length:
            facts["Pikkus" if is_et else "Length"] = length
        area = _wd_format_quantity(claims.get("P2046") or [], " km²")
        if area:
            facts["Pindala" if is_et else "Area"] = area
        if claims.get("P274"):
            f_dv = (claims["P274"][0].get("mainsnak") or {}).get("datavalue") or {}
            if isinstance(f_dv.get("value"), str):
                facts["Keemiline valem" if is_et else "Chemical formula"] = f_dv["value"]
        born = _wd_format_time(claims.get("P569") or [])
        if born:
            facts["Sündinud" if is_et else "Born"] = born
        founded = _wd_format_time(claims.get("P571") or [])
        if founded:
            facts["Asutatud / loodud" if is_et else "Founded / inception"] = founded

        if not desc and not facts:
            _WIKIDATA_CACHE[ck] = (now, None)
            return None

        pack = {"title": title, "description": desc, "facts": facts, "qid": qid}
        _WIKIDATA_CACHE[ck] = (now, pack)
        return pack
    except Exception:
        return None


def search_stackoverflow(query: str) -> List[Dict[str, str]]:
    """Query StackExchange API for top programming answers without authentication or scraping."""
    clean_q = re.sub(r"\s+", " ", query.strip())
    if len(clean_q) < 4:
        return []
    ck = clean_q.lower()
    now = time.time()
    cached = _STACKEX_CACHE.get(ck)
    if cached and now - cached[0] < 600:
        return cached[1]
    try:
        url = (
            "https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance"
            f"&site=stackoverflow&pagesize=3&q={urllib.parse.quote(clean_q)}"
        )
        data = _get_json(url, timeout=3.0)
        items = data.get("items") or []
        out: List[Dict[str, str]] = []
        for it in items[:3]:
            title = (it.get("title") or "").strip()
            link = (it.get("link") or "").strip()
            tags = ", ".join((it.get("tags") or [])[:4])
            score = it.get("score", 0)
            if title and link:
                out.append({"title": title, "link": link, "tags": tags, "score": str(score)})
        _STACKEX_CACHE[ck] = (now, out)
        return out
    except Exception:
        return []

