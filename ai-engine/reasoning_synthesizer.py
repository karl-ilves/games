"""
Deep Analytical Reasoning, Concept Comparison, Practical Question Synthesis,
Deep Topic Follow-up & Creative Composition Engine for Playard Game AI 1.1.
"""
import json
import re
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

from knowledge_researcher import _search_and_read_wiki
from language_nlu import normalize_text, stem_word
from web_tools import fetch_duckduckgo_instant, fetch_google_news_rss, fetch_wiktionary_def

_WIKI_UA = "PlayardGameAI/1.1 (https://playardgames.com)"
_TOPIC_EXTRACT_CACHE: Dict[str, str] = {}


def _short_wiki_def(term: str, is_et: bool, skip_bio: bool = False, prefer_tech: bool = False) -> Optional[Dict[str, str]]:
    langs = ["et", "en"] if is_et else ["en", "et"]
    raw_t = term.strip()
    candidates = [raw_t]
    st = stem_word(raw_t)
    if st not in candidates:
        candidates.append(st)
    if len(raw_t) >= 5:
        candidates.append(raw_t[: len(raw_t) - 2])
    if raw_t.lower().startswith("tähe"):
        candidates.insert(0, "Täht (astronoomia)")
        candidates.insert(1, "Täht")
    if raw_t.lower().startswith("planeed"):
        candidates.insert(0, "Planeet")
    if prefer_tech:
        tech_cands = [f"{st} (programmeerimiskeel)", f"{st} (programming language)"] if is_et else [f"{st} (programming language)"]
        candidates = tech_cands + candidates

    for lang in langs:
        for q_try in candidates[:3]:
            try:
                os_url = (
                    f"https://{lang}.wikipedia.org/w/api.php?action=opensearch&limit=6&namespace=0&format=json&search="
                    + urllib.parse.quote(q_try)
                )
                req = urllib.request.Request(os_url, headers={"User-Agent": _WIKI_UA})
                os_data = json.loads(urllib.request.urlopen(req, timeout=3.2).read().decode("utf-8"))
                titles = os_data[1] if len(os_data) >= 2 else []
                q_low = q_try.lower()
                st_low = st.lower()
                if prefer_tech:
                    titles = sorted(titles, key=lambda t: (0 if any(k in t.lower() for k in ("programmeer", "programming", "tarkvara", "software")) else 1))
                elif skip_bio and len(raw_t.split()) == 1:
                    def _rank_title(t: str) -> int:
                        tl = t.lower()
                        if tl == q_low or tl == st_low or any(s in tl for s in ("(astronoomia)", "(füüsika)", "(keemia)", "(bioloogia)", "(matemaatika)")):
                            return 0
                        if "(" in tl:
                            return 1
                        if len(t.split()) >= 2 and all(w[:1].isupper() for w in t.split()[:2]):
                            return 3
                        return 2
                    titles = sorted(titles, key=_rank_title)

                for title in titles:
                    t_low = title.lower()
                    if "(täpsustus)" in t_low or "loend" in t_low:
                        continue
                    if skip_bio and any(tag in t_low for tag in ("(muusik)", "(laulja)", "(näitleja)", "(ansambel)", "(band)", "(musician)", "(singer)", "(actor)", "(album)", "(film)")):
                        continue
                    if skip_bio and len(raw_t.split()) == 1 and "(" not in title and len(title.split()) >= 2 and all(w[:1].isupper() for w in title.split()[:2]):
                        continue
                    sum_url = f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"))
                    req2 = urllib.request.Request(sum_url, headers={"User-Agent": _WIKI_UA})
                    info = json.loads(urllib.request.urlopen(req2, timeout=3.2).read().decode("utf-8"))
                    ext = (info.get("extract") or "").strip()
                    ext_low = ext.lower()
                    if not ext or info.get("type") == "disambiguation" or "võib tähendada mitut" in ext_low or "may refer to" in ext_low:
                        continue
                    if skip_bio and re.search(r"\b(?:sündinud|born|võrkpallur|jalgpallur|laulja|näitleja|poliitik|kirjanik|kunstnik|muusik|produtsent|dj|helilooja|musician|singer|actor)\b", ext_low):
                        continue
                    if prefer_tech and any(m in ext_low for m in ("mütoloogia", "mythology", "draakon", "dragon", "serpent", "madu")):
                        continue
                    return {"title": info.get("title", title), "summary": ext, "lang": lang}
            except Exception:
                continue
        cand = _search_and_read_wiki([raw_t], [raw_t.lower()], "general", lang)
        if cand:
            ext = cand[1].get("summary", "")
            ext_low = ext.lower()
            if skip_bio and re.search(r"\b(?:sündinud|born|võrkpallur|jalgpallur|laulja|näitleja|poliitik|muusik|produtsent|dj)\b", ext_low):
                continue
            if prefer_tech and any(m in ext_low for m in ("mütoloogia", "mythology", "draakon", "madu")):
                continue
            return cand[1]
    return None


def try_compare_concepts(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    raw_low = msg.lower().strip(" ?!.")
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    pat = r"(?:mis vahe on|mis on vahe|erinevus|võrdle|compare|difference between)\s+(.+?)\s+(?:ja|ning|vs|and|with)\s+(.+?)(?:\s+vahel)?$"
    m = re.search(pat, raw_low) or re.search(pat, norm)
    if not m:
        return None
    a = m.group(1).strip(" \"'")
    b = m.group(2).strip(" \"'")
    if len(a) < 2 or len(b) < 2:
        return None

    tech_kws = ("python", "javascript", "js", "typescript", "html", "css", "sql", "java", "c++")
    da = _short_wiki_def(a, is_et, skip_bio=True, prefer_tech=any(k in a for k in tech_kws))
    db = _short_wiki_def(b, is_et, skip_bio=True, prefer_tech=any(k in b for k in tech_kws))
    if not da and not db:
        return None

    def first_sent(pack: Optional[Dict[str, str]], fallback: str) -> str:
        if not pack:
            return f"Mõiste *{fallback}* kohta ei leitud täpset artiklit."
        s = re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ])", pack["summary"])[0]
        return f"**{pack['title']}:** {s}"

    a_lbl = da["title"] if da else a.capitalize()
    b_lbl = db["title"] if db else b.capitalize()
    reply = (
        f"Võrdlus — **{a_lbl}** vs **{b_lbl}**:\n"
        f"- {first_sent(da, a)}\n"
        f"- {first_sent(db, b)}"
        if is_et
        else f"Comparison — **{a_lbl}** vs **{b_lbl}**:\n- {first_sent(da, a)}\n- {first_sent(db, b)}"
    )
    return {
        "tool": "logic_compare_concepts",
        "topic": f"{a_lbl} vs {b_lbl}",
        "summary": f"Compared {a_lbl} vs {b_lbl}",
        "thought": f"2. Uurisin mõlemat mõistet (`{a_lbl}` ja `{b_lbl}`) eraldi ja tõin välja nende peamise erinevuse.",
        "reply": reply,
    }


def try_topic_followup(msg: str, memory: List[Dict[str, Any]], frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    if norm not in ("räägi veel", "räägi lähemalt", "veel", "more", "tell me more", "explain more", "edasi", "continue"):
        return None
    topic = frame.get("last_wiki_title") or frame.get("active_topic")
    if not topic:
        return {
            "tool": "conversation_react",
            "summary": "Clarified topic for follow-up",
            "thought": "2. Kontrollin töömälu — eelnev kindel teema puudub, küsin täpsustust.",
            "reply": (
                "Millest täpsemalt soovite, et räägiksin? Öelge näiteks teema või küsimus (nt *\"Elon Musk\"*, *\"mustad augud\"* või *\"Tallinn\"*)!"
                if is_et
                else "What topic would you like me to expand on? Name any subject or question!"
            ),
        }

    prev_ai = (frame.get("last_ai_reply") or "").lower()
    langs = ["et", "en"] if is_et else ["en", "et"]
    for lang in langs:
        cache_k = f"{lang}:{topic.lower()}"
        ext = _TOPIC_EXTRACT_CACHE.get(cache_k, "")
        if not ext:
            try:
                url = (
                    f"https://{lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1"
                    f"&exchars=3800&format=json&titles={urllib.parse.quote(topic)}"
                )
                req = urllib.request.Request(url, headers={"User-Agent": _WIKI_UA})
                data = json.loads(urllib.request.urlopen(req, timeout=4.2).read().decode("utf-8"))
                pages = (data.get("query") or {}).get("pages") or {}
                for p in pages.values():
                    ext = (p.get("extract") or "").strip()
                    if ext:
                        _TOPIC_EXTRACT_CACHE[cache_k] = ext
                        break
            except Exception:
                ext = ""
        if ext:
            sents = [
                s.strip()
                for s in re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ\"„(0-9])", ext)
                if len(s.strip()) > 22
                and not s.strip().startswith("==")
                and not s.strip().endswith("...")
                and s.strip()[-1:] in ".!?"
            ]
            fresh = [s for s in sents if s[:35].lower() not in prev_ai]
            chosen_sents = fresh[:3] if fresh else sents[2:5]
            if chosen_sents:
                more = " ".join(chosen_sents)
                return {
                    "tool": "wiki_search",
                    "title": topic,
                    "topic": topic,
                    "summary": f"Deepened topic: {topic}",
                    "thought": f"2. Süvenen aktiivsesse teemasse (`{topic}`) ja toon välja uued faktid, mida eelmises vastuses veel polnud.",
                    "reply": f"**Lisainfo — {topic}:**\n{more}" if is_et else f"**More about {topic}:**\n{more}",
                }

    # Resilient fallback via DuckDuckGo Instant / Live Google News if Wikipedia is rate-limited
    ddg = fetch_duckduckgo_instant(topic)
    if ddg and ddg.get("summary") and ddg["summary"][:35].lower() not in prev_ai:
        return {
            "tool": "web_search",
            "topic": topic,
            "summary": f"Follow-up DDG: {topic}",
            "thought": f"2. Süvenen teemasse `{topic}` täiendava veebiallika kaudu.",
            "reply": f"**Lisainfo — {topic}:**\n{ddg['summary']}",
        }
    news = fetch_google_news_rss(topic, is_et, limit=3)
    if news:
        bullets = "\n".join(f"- **{n['title']}** *({n['source']})*" for n in news[:2])
        return {
            "tool": "web_search",
            "topic": topic,
            "summary": f"Follow-up news: {topic}",
            "thought": f"2. Otsin teema `{topic}` kohta värskeid uudiseid ja sündmusi.",
            "reply": f"**Värskem info — {topic}:**\n{bullets}" if is_et else f"**Latest on {topic}:**\n{bullets}",
        }
    return {
        "tool": "conversation_react",
        "topic": topic,
        "summary": f"Focused follow-up prompt for {topic}",
        "thought": f"2. Hoian fookuses aktiivse teema (`{topic}`) ja palun täpsustada huvipakkuvat tahku.",
        "reply": (
            f"Teema **{topic}** kohta saan rääkida täpsemalt — kas teid huvitab selle ajalugu, praegused uudised või mõni kindel detail?"
            if is_et
            else f"Regarding **{topic}**, which angle would you like next — background, recent news, or a specific detail?"
        ),
    }


def try_practical_or_economic_synthesis(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    low = norm.lower()

    # 1. Word definitions ("mida tähendab X", "mis sõna on X", "what does X mean")
    m_def = re.match(r"^(?:mida tähendab|mis sõna on|define|what does)\s+[\"']?([a-zõäöüA-ZÕÄÖÜ-]+)[\"']?(?:\s+mean)?$", low)
    if m_def:
        w = m_def.group(1)
        wk = fetch_wiktionary_def(w, is_et)
        if wk:
            return {
                "tool": "wiktionary_def",
                "topic": w,
                "summary": f"Defined '{w}' ({wk['lang']})",
                "thought": f"2. Otsin sõna `{w}` tähenduse Wiktionary sõnaraamatust.",
                "reply": f"**{w}** *({wk['pos'] or wk['lang']})*: {wk['definition']}",
            }

    # 2. Salaries, wages, prices, costs ("mis on personaaltreeneri palk", "palju teenib...", "kui palju maksab...")
    salary_kws = ("palk", "palgad", "teenib", "teenivad", "tasu", "hind", "maksab", "maksumus", "salary", "wage", "pay", "cost", "price")
    if any(re.search(rf"\b{k}\b", low) for k in salary_kws):
        stop = {"mis", "on", "keskmine", "kui", "palju", "maksab", "teenib", "palk", "palgad", "eestis", "hind", "tasu", "what", "is", "average", "salary", "of", "a", "in", "how", "much", "does", "cost"}
        subj_words = [w for w in re.findall(r"[a-zõäöü0-9-]+", low) if w not in stop and len(w) >= 3]
        subj = stem_word(" ".join(subj_words[:2])) if subj_words else norm
        subj_nom = stem_word(subj_words[0]) if subj_words else subj

        news = fetch_google_news_rss(norm, is_et, limit=3)
        wiki_bg = _short_wiki_def(subj_nom, is_et, skip_bio=True)
        lines: List[str] = []
        if is_et:
            lines.append(f"Analüüs teemal **{subj}** ({'palk/tasu' if 'palk' in low or 'teenib' in low else 'hind/maksumus'}):")
            if news:
                lines.append("- **Värsked veebiallikad leidsid seotud teemad:**")
                for n in news[:2]:
                    lines.append(f"  - *{n['title']}* ({n['source']})")
            if wiki_bg:
                first_s = re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ])", wiki_bg["summary"])[0]
                lines.append(f"- **Taust ({wiki_bg['title']}):** {first_s}")
            lines.append(
                "- **Kuidas see kujuneb (loogiline jaotus):**\n"
                "  1. Sissetulek/hind sõltub tugevalt sellest, kas tegu on **palgatöö**, **tunnitasupõhise teenuse** (nt personaaltreeneri eratund või ettevõtlus FIE/OÜ alt) või suurema projektiga.\n"
                "  2. Täpne summa sõltub asukohast (Tallinn vs teised linnad), kogemusest ja koormusest.\n"
                "  3. Kui ütlete mulle tunnihinna ja tundide arvu kuus (nt *\"35 eurot tund, 80 tundi kuus\"*), arvutan teile täpse kuu- ja aastakäibe kohe välja!"
            )
        else:
            lines.append(f"Analysis for **{subj}**:")
            if news:
                lines.append(f"- **Related public reports:** {news[0]['title']} ({news[0]['source']})")
            if wiki_bg:
                lines.append(f"- **Background ({wiki_bg['title']}):** {wiki_bg['summary']}")
            lines.append("- Actual rates depend on experience, city, full-time employment vs freelance hourly billing. Share an hourly rate and monthly hours and I'll calculate exact totals!")

        return {
            "tool": "analytical_research",
            "topic": subj,
            "summary": f"Synthesized analysis + live news ({len(news)}) for '{subj}'",
            "thought": f"2. Lagundan reaalse maailma küsimuse (`{subj}`), kontrollin veebiuudiseid/tausta ja koostan struktureeritud analüüsi.",
            "reply": "\n".join(lines),
        }

    # 3. Advice / How-to / Planning / Recommendations ("kuidas saada...", "kuidas õppida...", "soovita...")
    if re.match(r"^(?:kuidas saada|kuidas õppida|kuidas alustada|kuidas parandada|kuidas teha|mida teha kui|tee plaan|aita valida|soovita|how to|how can i|how do i|recommend)\b", low):
        subj = re.sub(r"^(?:kuidas saada|kuidas õppida|kuidas alustada|kuidas parandada|kuidas teha|mida teha kui|tee plaan|aita valida|soovita|how to|how can i|how do i|recommend)\s+", "", low).strip()
        if len(subj) >= 3:
            tech_kws = ("python", "javascript", "typescript", "java", "c++", "rust", "html", "css", "sql", "git", "programmeer", "kodeer", "kood", "coding", "programming")
            is_tech = any(k in subj for k in tech_kws)
            wiki_hint = _short_wiki_def(stem_word(subj.split()[-1]), is_et, skip_bio=True, prefer_tech=is_tech) or _short_wiki_def(subj.split()[0], is_et, skip_bio=True, prefer_tech=is_tech)
            bg_first = re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ])", wiki_hint["summary"])[0] if wiki_hint else ""
            bg_line = f"\n- **Mõiste taust:** {bg_first}" if bg_first else ""
            reply = (
                f"Praktiline plaan teemal **{subj}**:{bg_line}\n"
                f"1. **Eesmärk ja alus:** Määrake kindlaks üks konkreetne tulemus, mida soovite saavutada (nädalaks või kuuks).\n"
                f"2. **Väiksed sammud:** Jagage tegevus 15–30 min pikkusteks korduvateks sammudeks — järjepidevus võidab alati ühekordse pingutuse.\n"
                f"3. **Tagasiside ja parandus:** Testige kohe praktikas ja küsige minult julgelt järgmist sammu või koodi/arvutuse kontrolli!"
                if is_et
                else f"Practical plan for **{subj}**:\n1. **Define one clear target.**\n2. **Break into daily 20-minute steps.**\n3. **Test & iterate** — ask me any follow-up step!"
            )
            return {
                "tool": "strategic_plan",
                "topic": subj,
                "summary": f"Action plan for '{subj[:30]}'",
                "thought": f"2. Jaotan eesmärgi (`{subj}`) loogilisteks sammudeks ja koostan tegevusplaani.",
                "reply": reply,
            }
    return None


def _clean_poem_topic_et(raw_topic: str) -> str:
    t = raw_topic.strip()
    low = t.lower()
    elative_map = {
        "kosmosest": "kosmos",
        "maailmast": "maailm",
        "armastusest": "armastus",
        "loodusest": "loodus",
        "muusikast": "muusika",
        "koolist": "kool",
        "elust": "elu",
        "eestist": "Eesti",
        "tallinnast": "Tallinn",
        "talvest": "talv",
        "suvest": "suvi",
        "kevadest": "kevad",
        "sügisest": "sügis",
        "merest": "meri",
        "ööst": "öö",
        "tähtedest": "tähed",
        "sõprusest": "sõprus",
    }
    if low in elative_map:
        return elative_map[low]
    if low.endswith("est") and len(low) >= 6:
        return t[:-3]
    if low.endswith("st") and len(low) >= 6 and low[-3] in "aeiouõäöü":
        return t[:-2]
    return t


def try_creative_writer(msg: str, is_et: bool, memory: Optional[List[Dict[str, Any]]] = None) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    low = norm.lower()

    m_poem = re.match(r"^(?:kirjuta|tee|loo)\s+(?:üks\s+|lühike\s+)?luuletus(?:\s+(?:teemal|kohta))?\s*(.*)$|^write a (?:short )?poem(?: about)?\s*(.*)$", low)
    if m_poem:
        raw_topic = (m_poem.group(1) or m_poem.group(2) or ("tähed" if is_et else "stars")).strip() or ("tähed" if is_et else "stars")
        topic = _clean_poem_topic_et(raw_topic) if is_et else raw_topic
        if is_et:
            poems = [
                (
                    f"✍️ Lühike luuletus teemal **{topic}**:\n"
                    f"- *Vaikses öös kui mõte lendab üle taeva laia,*\n"
                    f"- *kannab **{topic}** endas sädet, mida meil on vaja.*\n"
                    f"- *Iga küsimus loob silla, iga samm viib edasi —*\n"
                    f"- *nõnda sünnib uus ja targem maailm tasapisi.* ✨"
                ),
                (
                    f"✍️ Teine salm teemal **{topic}**:\n"
                    f"- *Kuldses valguses on peidus **{topic}** ja tema vägi,*\n"
                    f"- *nagu tuul, mis üle merelainete ja mägede käib.*\n"
                    f"- *Tähed vilgutavad silma, mõte tormab kaugele —*\n"
                    f"- *jättes igavesti jälje meie hingeteele.* 🌌"
                ),
                (
                    f"✍️ Kolmas luuletus teemal **{topic}**:\n"
                    f"- *Hommik ärkab uue looga, hinges põleb selge leek,*\n"
                    f"- *kus **{topic}** loob imesid ja näitab, kuhu minna teek.*\n"
                    f"- *Väike säde saab kord tuleks, mõte vormib homse töö —*\n"
                    f"- *ning ka pimedamas paigas särab tähtedes me öö!* 🌟"
                ),
            ]
        else:
            poems = [
                (
                    f"✍️ A short poem about **{topic}**:\n"
                    f"- *Through quiet code and thinking bright,*\n"
                    f"- ***{topic.capitalize()}** shines with curious light.*\n"
                    f"- *Each question sparks another clue —*\n"
                    f"- *a sharper mind built fresh for you.* ✨"
                ),
                (
                    f"✍️ Another verse about **{topic}**:\n"
                    f"- *Beyond the horizon where wonders grow,*\n"
                    f"- ***{topic.capitalize()}** gleams with steady glow.*\n"
                    f"- *With every dream and bold design,*\n"
                    f"- *new galaxies of thought align!* 🌌"
                ),
            ]
        seen_ai = {((m.get("text") or "").strip()) for m in (memory or []) if m.get("role") == "AI"}
        reply = next((p for p in poems if not any(p.splitlines()[1] in prev for prev in seen_ai)), poems[len(seen_ai) % len(poems)])
        return {
            "tool": "creative_poem",
            "topic": topic,
            "summary": f"Composed poem on '{topic[:24]}'",
            "thought": f"2. Loon riimitud luuletuse teemal `{topic}`.",
            "reply": reply,
        }

    if any(k in low for k in ("mängu idee", "mõtle välja mäng", "new game idea", "game idea")):
        reply = (
            "**Playard 3D mänguidee — \"Gravity Shift Lab\":**\n"
            "- **Mängumehaanika:** Mängija saab igas toas vahetada gravitatsiooni suunda (põrand, seinad, lagi), et vältida tõusvat laavat ja koguda münte.\n"
            "- **Creator Studio ehitus:** Lisa `Start Platform`, `Jump Pad`, liikuvad laserid, ja skript, mis pöörab kaamera ning gravitatsiooni nupu vajutusel!\n"
            "- **Võit:** Jõua enne aja lõppu `Finish Gate`-ini!"
            if is_et
            else "**Playard 3D Game Concept — \"Gravity Shift Lab\":**\n- Flip gravity between floor, walls, and ceiling to outrun rising lava and reach the goal gate!"
        )
        return {
            "tool": "creative_brainstorm",
            "topic": "Game Idea",
            "summary": "Generated 3D game concept",
            "thought": "2. Kombineerin 3D mehaanika ja Playard Creator Studio võimalused uueks mänguideeks.",
            "reply": reply,
        }
    return None
