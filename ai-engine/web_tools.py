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
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple
import xml.etree.ElementTree as ET

from language_nlu import detect_language, normalize_text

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
    if not any(k in norm for k in ("ilm", "ilma", "weather", "temperatuur on õues", "kas sajab", "palju sooja", "palju külma")):
        return None
    if "server" in norm or "cpu" in norm:
        return None

    m_city = re.search(r"(?:ilm\w*|weather)(?:\s+(?:linnas|kohas|in|at))?\s+(?:on\s+)?([a-zõäöüA-ZÕÄÖÜ-]{3,28})", norm, re.IGNORECASE)
    wx_stop = {
        "mis", "kas", "kuidas", "palju", "kui", "on", "ole", "teeb", "ilm", "ilma",
        "weather", "praegu", "täna", "homme", "eile", "väljas", "õues", "sooja", "külma",
        "sajab", "vihma", "lund", "linnas", "kohas", "today", "now", "like", "outside",
        "tallinn", "in", "at", "the", "what", "how",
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
            f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
            timeout=2.8,
        )
        cur = wx.get("current") or {}
        temp = cur.get("temperature_2m")
        hum = cur.get("relative_humidity_2m")
        wind = cur.get("wind_speed_10m")
        code = int(cur.get("weather_code", 0))
        cond = (WMO_CODES_ET if is_et else WMO_CODES_EN).get(code, "muutlik ilm" if is_et else "variable weather")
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
    m = re.match(r"^(?:mis on|kuidas on|tõlgi(?:\s+sõna)?|translate|how do you say)\s+[\"']?([a-zõäöüA-ZÕÄÖÜ -]{2,40}?)[\"']?\s+(?:inglise|eesti|in english|in estonian|to english|to estonian)(?:\s+keeles|\s+keelde)?$", norm)
    if not m:
        return None
    phrase = m.group(1).strip()
    to_en = ("inglise" in norm or "english" in norm)
    src_lang = "et" if to_en else "en"
    tgt_lang = "en" if to_en else "et"
    try:
        search_data = _get_json(
            f"https://{src_lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&search={urllib.parse.quote(phrase)}",
            timeout=2.5,
        )
        if not search_data or len(search_data) < 2 or not search_data[1]:
            return None
        title = search_data[1][0]
        ll_data = _get_json(
            f"https://{src_lang}.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang={tgt_lang}&format=json&titles={urllib.parse.quote(title)}",
            timeout=2.5,
        )
        pages = (ll_data.get("query") or {}).get("pages") or {}
        for page in pages.values():
            lls = page.get("langlinks") or []
            if lls and lls[0].get("*"):
                tr_word = lls[0]["*"]
                reply = (
                    f"**{title}** ({src_lang}) → **{tr_word}** ({'inglise keeles' if to_en else 'eesti keeles'})"
                    if is_et
                    else f"**{title}** ({src_lang}) → **{tr_word}** ({tgt_lang})"
                )
                return {
                    "tool": "wiki_translate",
                    "topic": tr_word,
                    "summary": f"{title} -> {tr_word} ({tgt_lang})",
                    "thought": f"2. Kasutan Wikipedia keeltevahelist linki (`{src_lang}->{tgt_lang}`) mõiste \"{title}\" täpseks tõlkimiseks.",
                    "reply": reply,
                }
    except Exception:
        pass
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


def _translate_chunk(chunk: str, src_lang: str, tgt_lang: str) -> Optional[str]:
    """Translate a <=460-char snippet via MyMemory first, then TartuNLP Neurotõlge."""
    clean = chunk.strip()
    if not clean or src_lang == tgt_lang:
        return clean

    # 1. MyMemory (faithful literal translation, <=500 chars limit)
    if len(clean) <= 460:
        try:
            url = (
                f"https://api.mymemory.translated.net/get?q={urllib.parse.quote(clean)}"
                f"&langpair={urllib.parse.quote(src_lang)}|{urllib.parse.quote(tgt_lang)}"
            )
            data = _get_json(url, timeout=4.2)
            if data.get("responseStatus") == 200:
                tr = ((data.get("responseData") or {}).get("translatedText") or "").strip()
                up = tr.upper()
                if tr and "MYMEMORY WARNING" not in up and "QUERY LENGTH LIMIT" not in up and "PLEASE SELECT TWO" not in up:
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


def ensure_reply_language(text: str, is_et: bool, source_lang: Optional[str] = None) -> Tuple[str, bool]:
    """Translate fetched external snippets to match the user's language (Estonian or English)."""
    raw = (text or "").strip()
    if not raw:
        return raw, False
    tgt = "et" if is_et else "en"
    src = source_lang or detect_language(raw)
    if src == tgt:
        return raw, False
    return translate_text(raw, src, tgt)
