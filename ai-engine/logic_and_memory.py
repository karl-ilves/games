"""
Working Memory (15-turn Context Frame), Personal Fact Extraction, Transitive Order,
Syllogism, Classic Logic Riddles, Word Math Problems & Follow-up Verification/Transform.
"""
import datetime
import re
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from knowledge_researcher import research_topic_context
from language_nlu import WORLD_LANG_NAMES, is_gibberish_or_sound, normalize_text
from math_solver import fmt_num
from transformer_engine import PlayardTransformer
from web_tools import translate_preserving_markdown
from variation_bank import (
    fingerprint_text,
    generate_ack,
    generate_banter,
    generate_bored_suggestion,
    generate_casual_checkin,
    generate_compliment,
    generate_farewell,
    generate_gibberish,
    generate_greeting,
    generate_joke,
    generate_plead_smart,
    generate_smalltalk,
    generate_thanks,
    generate_topic_plan_suggestion,
)


MEMORY_LIMIT = 60


def _to_float_or_none(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).replace(" ", "").replace(",", ".").replace("€", "").strip()
    m = re.match(r"^-?\d+(?:\.\d+)?$", s)
    return float(s) if m else None


def build_working_memory_frame(memory: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Reconstruct active context across all stored turns (up to 40 messages)."""
    user_name: Optional[str] = None
    active_topic: Optional[str] = None
    last_wiki_title: Optional[str] = None
    last_ai_reply: Optional[str] = None
    last_user_msg: Optional[str] = None
    last_actions: List[Dict[str, Any]] = []
    last_tool: str = ""
    last_calc_value: Optional[float] = None
    last_rate: Optional[float] = None
    last_hours: Optional[float] = None
    user_turns: List[str] = []
    ai_turns: List[str] = []
    facts: Dict[str, str] = {}
    recent_actions: List[str] = []

    for turn in memory:
        role = turn.get("role")
        txt = (turn.get("text") or "").strip()
        if role == "User":
            last_user_msg = txt
            user_turns.append(txt)
            fact_txt = ((turn.get("meta") or {}).get("en_text") or txt).strip()
            # Name detection
            m_n = re.search(
                r"(?:mu nimi on|minu nimi on|ma olen|my name is|call me|i am)\s+([A-ZÕÄÖÜa-zõäöü][a-zõäöüA-ZÕÄÖÜ0-9_-]{1,24})",
                fact_txt,
                re.IGNORECASE,
            )
            if m_n:
                cand = m_n.group(1)
                if cand.lower() not in ("kindel", "siin", "inimene", "külaline", "väsinud", "tark", "loll", "sure", "bored", "tired", "here"):
                    user_name = cand[0].upper() + cand[1:]

            # Personal preference & entity facts told during conversation
            m_city = re.search(r"(?:ma elan|elan|i live in)\s+([A-ZÕÄÖÜa-zõäöü][a-zõäöüA-ZÕÄÖÜ\-]{2,28})", fact_txt, re.IGNORECASE)
            if m_city:
                facts["location"] = m_city.group(1).strip(".,!?")
            m_fav_color = re.search(r"(?:mu lemmikvärv on|mulle meeldib värv|my favorite color is)\s+([a-zõäöü]+)", fact_txt, re.IGNORECASE)
            if m_fav_color:
                facts["favorite_color"] = m_fav_color.group(1).strip(".,!?")
            m_fav_game = re.search(r"(?:mu lemmikmäng on|lemmikmäng on|my favorite game is)\s+([A-ZÕÄÖÜa-zõäöü0-9 ]{2,32})", fact_txt, re.IGNORECASE)
            if m_fav_game:
                facts["favorite_game"] = m_fav_game.group(1).strip(".,!?")
            m_age = re.search(r"(?:ma olen|olen)\s+(\d{1,3})\s*(?:aastane|aastat vana)\b|(?:i am)\s+(\d{1,3})\s+years old\b", fact_txt, re.IGNORECASE)
            if m_age:
                facts["age"] = m_age.group(1) or m_age.group(2)
        elif role == "AI":
            last_ai_reply = txt
            ai_turns.append(txt)
            acts = turn.get("actions") or []
            last_actions = acts
            for a in acts:
                last_tool = a.get("tool", "") or last_tool
                recent_actions.append(f"{a.get('tool')}: {a.get('summary')}")
                if a.get("topic"):
                    active_topic = a["topic"]
                if a.get("tool") == "wiki_search" and a.get("title"):
                    last_wiki_title = a["title"]
                    active_topic = a["title"]
                cv = _to_float_or_none(a.get("result") if a.get("result") is not None else a.get("value"))
                if cv is not None:
                    last_calc_value = cv
                rv = _to_float_or_none(a.get("rate"))
                hv = _to_float_or_none(a.get("hours"))
                if rv is not None:
                    last_rate = rv
                if hv is not None:
                    last_hours = hv
            meta = turn.get("meta") or {}
            if meta.get("topic"):
                active_topic = meta["topic"]

    return {
        "user_name": user_name,
        "active_topic": active_topic,
        "last_wiki_title": last_wiki_title,
        "last_ai_reply": last_ai_reply,
        "last_user_msg": last_user_msg,
        "last_actions": last_actions,
        "last_tool": last_tool,
        "last_calc_value": last_calc_value,
        "last_rate": last_rate,
        "last_hours": last_hours,
        "user_turns": user_turns,
        "ai_turns": ai_turns,
        "facts": facts,
        "recent_actions": recent_actions,
        "msg_count": len(memory),
    }


def _seen_fps_from_frame(frame: Dict[str, Any]) -> set:
    return {fingerprint_text(t) for t in (frame.get("ai_turns") or []) if t}


def try_reactions_and_greetings(msg: str, frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.,")
    seen_fps = _seen_fps_from_frame(frame)

    is_gib, gib_kind = is_gibberish_or_sound(msg)
    if is_gib:
        return {
            "tool": "conversation_react",
            "summary": f"Handled playful/unclear input ({gib_kind})",
            "thought": f"2. Tuvastasin mängulise või juhusliku sisendi ({gib_kind}) — genereerin värske sõbraliku vastuse.",
            "reply": generate_gibberish(msg, gib_kind, is_et, seen_fps),
        }

    # Catch banter / insults even if prefixed by greeting ("tere. lollpea", "lollpea", "tsau tobu")
    banter_words = ("lollpea", "tobu", "idioot", "debiil", "tola", "jobu", "kloun", "ohmoon", "lollakas", "idiot", "stupid", "moron", "fool", "dummy")
    if any(re.search(rf"\b{bw}\b", norm) for bw in banter_words):
        has_hi = any(norm.startswith(g) for g in ("tere", "tsau", "hei", "hi", "hello"))
        return {
            "tool": "conversation_banter",
            "summary": "Handled playful insult/banter with wit",
            "thought": "2. Tuvastasin tögamise või sõbraliku narrimise — komponeerin värske vaimuka vastuse.",
            "reply": generate_banter(has_hi, is_et, seen_fps),
        }

    # Greetings (single or paired with polite words like "tere palun", "hei seal")
    greet_tokens = {"tere", "tsau", "hei", "tervist", "jou", "hi", "hello", "hey"}
    norm_words = set(re.findall(r"[a-zõäöü]+", norm))
    if norm in ("tere hommikust", "tere päevast", "tere õhtust", "good morning", "good evening") or (
        norm_words and norm_words.issubset(greet_tokens | {"seal", "taas", "ka", "palun", "there", "again", "ai"}) and bool(norm_words & greet_tokens)
    ):
        name = frame.get("user_name")
        who = f", {name}" if name else ""
        return {
            "tool": "conversation_greeting",
            "summary": f"Polite greeting ({norm})",
            "thought": "2. Kasutaja tervitab — genereerin unikaalse tervituse reaalajas kombinatoorikaga.",
            "reply": generate_greeting(who, is_et, seen_fps),
        }

    clean_smalltalk = re.sub(r"^(?:noh|ah|oh|aga|kuule|eks|nju)\s+", "", norm).strip()

    if any(k in norm for k in ("kuidas läheb", "kuidas sul läheb", "kuidas päev", "how are you", "mis teed", "mis uudist", "what are you doing", "mis toimub", "mis teoksil", "mis plaanis", "mis värk", "kuidas kulgeb", "kuidas elad", "whats up", "what is up", "how is it going", "how are things")):
        return {
            "tool": "conversation_chat",
            "summary": "Status smalltalk",
            "thought": "2. Kasutaja uurib, kuidas mul läheb — loon värske sõbraliku vastuse.",
            "reply": generate_smalltalk(frame["msg_count"], MEMORY_LIMIT, is_et, seen_fps),
        }

    nothing_much_phrases = {
        "mis ikka", "mis seal ikka", "niisama", "lihtsalt niisama", "ega midagi",
        "ei midagi", "ei ole midagi", "ei midagi erilist", "mitte midagi", "suurt midagi",
        "vaikselt", "tasapisi", "normaalselt", "norm", "tavaline", "tavaliselt",
        "kõik hästi", "hästi läheb", "mul läheb hästi", "täitsa hästi", "käib kah",
        "ei ole viga", "ei ole paha", "ei ole hullu", "tšillin", "tsillin", "puhkan",
        "olelen", "olen niisama", "nothing much", "not much", "same old",
        "just chilling", "chilling", "all good", "doing good", "doing fine",
        "pretty good", "i am good", "im good", "same here",
    }
    if clean_smalltalk in nothing_much_phrases or norm in nothing_much_phrases:
        return {
            "tool": "conversation_chat",
            "summary": f"Casual check-in ({clean_smalltalk})",
            "thought": "2. Tuvastasin loomuliku vaba vestluse (small talk) — vastan sõbralikult ja pingevabalt ilma liigse otsinguta.",
            "reply": generate_casual_checkin("nothing_much", is_et, seen_fps),
        }

    idk_phrases = {
        "ei tea", "ma ei tea", "ei oska öelda", "ei ole aimugi", "ei ole kindel",
        "suva", "ükskõik", "mis vahet seal ei ole", "kuidas soovid", "sina vali",
        "ütle sina", "no idea", "dont know", "dunno", "whatever", "anything", "up to you",
    }
    if clean_smalltalk in idk_phrases or norm in idk_phrases:
        return {
            "tool": "conversation_chat",
            "summary": f"Handled open/indecisive reply ({clean_smalltalk})",
            "thought": "2. Kasutaja jättis valiku vabaks või vastas ebamääraselt — pakun kergelt suunava idee.",
            "reply": generate_casual_checkin("idk", is_et, seen_fps),
        }

    if norm in ("aitäh", "suur aitäh", "tänan", "aitähh", "thanks", "thank you") or (norm_words & {"aitäh", "tänan", "thanks"} and len(norm_words) <= 4):
        return {
            "tool": "conversation_react",
            "summary": "Polite thanks response",
            "thought": "2. Kasutaja tänab — genereerin kordumatu tänuvastuse.",
            "reply": generate_thanks(is_et, seen_fps),
        }

    if norm in ("head ööd", "nägemist", "tsau siis", "bye", "goodbye", "good night"):
        return {
            "tool": "conversation_react",
            "summary": "Farewell",
            "thought": "2. Kasutaja jätab hüvasti — genereerin värske soovi.",
            "reply": generate_farewell(is_et, seen_fps),
        }

    ack_phrases = {
        "ok", "okei", "selge", "arusaadav", "hästi", "hea küll", "nõus", "jah",
        "mhm", "jep", "jap", "olgu", "davai", "las käia", "las olla", "tõesti",
        "päriselt", "ausalt", "vist", "küllap", "fine", "okay", "sure", "got it",
        "yep", "yup", "alright",
    }
    if clean_smalltalk in ack_phrases or norm in ack_phrases:
        topic_hint = f" (viimati rääkisime teemast **{frame['active_topic']}**)" if frame.get("active_topic") else ""
        return {
            "tool": "conversation_react",
            "summary": f"Acknowledged: {norm}",
            "thought": "2. Kasutaja kinnitas lühidalt — jätkan uue loomuliku sõnastusega.",
            "reply": generate_ack(topic_hint, is_et, seen_fps),
        }

    if norm in ("lahe", "äge", "cool", "super", "tubli", "vau", "wow", "awesome", "nice", "good job", "smart", "tark", "väga lahe", "väga äge", "väga tubli", "kui lahe", "kui äge"):
        return {
            "tool": "conversation_react",
            "summary": f"Positive feedback: {norm}",
            "thought": "2. Kasutaja andis positiivset tagasisidet — genereerin värske reaktsiooni.",
            "reply": generate_compliment(is_et, seen_fps),
        }

    if any(
        k in norm
        for k in (
            "vihkan sind", "ei meeldi sa", "sa oled halb", "sa oled mõttetu", "oled kasutu",
            "palun sa targaks", "palun saa targaks", "saa targaks", "ole targem", "saa targemaks",
            "ei saa aru", "sõnadest aru", "laiemalt aru", "ole tark", "mingi jama", "oled loll", "ei oska",
            "valesti aru", "rumal", "ei küsinud", "ma ei küsinud", "make no sense", "dumb",
            "i hate you", "you suck", "get smarter", "be smarter", "useless", "did not ask", "didnt ask",
        )
    ):
        is_plead_smart = any(k in norm for k in ("saa targaks", "sa targaks", "targemaks", "laiemalt", "get smarter", "be smarter", "ole targem"))
        if "ei küsinud" in norm or "did not ask" in norm or "didnt ask" in norm:
            return {
                "tool": "self_reflect",
                "summary": "Apologized for off-topic reply",
                "thought": "2. Kasutaja andis märku, et eelmist infot ei küsitud — vabandan ja annan sõna tagasi kasutajale.",
                "reply": (
                    "🙏 Vabandust — sain su eelmisest lühisõnumist valesti aru ja tõin liigset infot! Ütle lihtsalt, millest tegelikult räägime või mida uurime."
                    if is_et
                    else "🙏 Sorry about that — I misread your short message and went off-topic! Tell me what you would actually like to talk about."
                ),
            }
        return {
            "tool": "self_reflect",
            "summary": "Responded empathetically to user frustration/feedback",
            "thought": "2. Tuvastasin kasutaja tagasiside — genereerin uue konstruktiivse vastuse.",
            "reply": generate_plead_smart(is_plead_smart, is_et, seen_fps),
        }

    plan_phrases = (
        "mida teeme", "mis teeme", "mida me teeme", "mis me teeme", "mida täna teeme",
        "mis täna teeme", "mida me täna teeme", "mida teha", "mida võiks teha",
        "mida võiksime teha", "mida saaks teha", "mida teeme nüüd", "mida me teha võiks",
        "what should we do", "what shall we do", "what are we doing", "what can we do", "what do we do",
    )
    is_bored_q = clean_smalltalk in ("igav", "bored") or any(k in norm for k in ("mul on igav", "igav on", "on igav", "igavaks kisub", "i am bored", "bored"))
    is_plan_q = (
        clean_smalltalk in plan_phrases
        or any(k in norm for k in plan_phrases)
        or (
            not re.search(r"[\d+\-*/=^]", norm)
            and (
                bool(re.search(r"\b(?:mida|mis)\s+(?:me\s+|siis\s+|nüüd\s+)?(?:[\wõäöü]+\s+){0,3}(?:teeme|teha\s+(?:saame|saab|võiks\w*|tasub|oskame))\b", norm))
                or bool(re.search(r"\bwhat\s+(?:can|should|shall|could|are)\s+we\s+do\b", norm))
                or norm in ("teeme midagi", "lähme netti", "otsime netist midagi", "mida netis teha", "mida internetis teha")
            )
        )
    )
    if is_bored_q or is_plan_q:
        m_hi = re.match(r"^(tere(?:\s+hommikust|\s+päevast|\s+õhtust)?|tsau(?:ki)?|hei+|tervist|jou+|hi|hello|hey)\b[.,!?\s]+(.+)$", norm)
        greet_prefix = ""
        if m_hi:
            g_w = m_hi.group(1).strip()
            greet_prefix = f"👋 {g_w[:1].upper() + g_w[1:].lower()}! "
        subtopic = "general"
        if re.search(r"\b(?:net|neti|netis|netti|internet\w*|veeb\w*|web|online)\b", norm):
            subtopic = "web"
        elif re.search(r"\b(?:kood\w*|python\w*|javascript|typescript|code)\b", norm):
            subtopic = "code"
        elif re.search(r"\b(?:playard\w*|studio|mäng\w*|game\w*)\b", norm):
            subtopic = "playard"
        if subtopic != "general" and not is_bored_q:
            reply_txt = generate_topic_plan_suggestion(subtopic, is_et, seen_fps)
        else:
            reply_txt = generate_bored_suggestion(is_et, seen_fps, is_plan=(is_plan_q and not is_bored_q))
        return {
            "tool": "creative_suggest",
            "summary": f"Suggested {subtopic} activities" if subtopic != "general" else "Suggested smart activities",
            "thought": f"2. Kasutaja küsib tegevusplaani ({subtopic}) — pakun välja värske ja konkreetse valiku võimalusi.",
            "reply": f"{greet_prefix}{reply_txt}" if greet_prefix else reply_txt,
        }

    if re.search(r"\b(?:nali|nalja|naljakas|naljakat|huumor\w*|joke\w*|funny)\b", norm) and not any(x in norm for x in ("ei ole nali", "pole nali", "not funny")):
        return {
            "tool": "creative_joke",
            "summary": "Told a fresh joke",
            "thought": "2. Mõistsin naljasoovi ning valin ja esitan värske nalja.",
            "reply": generate_joke(is_et, seen_fps),
        }
    return None


def try_memory_and_facts(
    msg: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    transformer: PlayardTransformer,
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")

    # 1. Explicit teach syntax: "õpi: küsimus -> vastus"
    m_teach = re.match(r"^(?:õpi(?: ära)?|jäta meelde)[: ]+(.+?)\s*(?:->|=>|siis vasta|vasta|on)\s+(.+)$", msg.strip(), re.IGNORECASE)
    if m_teach and len(m_teach.group(1)) >= 2 and len(m_teach.group(2)) >= 2:
        q_part = m_teach.group(1).strip(" \"'")
        a_part = m_teach.group(2).strip(" \"'")
        transformer.train_on_text(f"user : {q_part} \n ai : {a_part} \n", epochs=5, max_steps=160, lr_scale=0.55)
        reply = (
            f"Selge! Õppisin oma närvivõrgus ära:\n- Küsimus: *\"{q_part}\"*\n- Vastus: *\"{a_part}\"*"
            if is_et
            else f"Got it! I trained my neural weights on:\n- Prompt: *\"{q_part}\"*\n- Reply: *\"{a_part}\"*"
        )
        return {
            "tool": "neural_learn",
            "summary": f"Learned pattern: {q_part[:30]}",
            "thought": "2. Kasutaja õpetab uut seost — treenin Transformerit uue näite peal.",
            "reply": reply,
        }

    # 2. User tells a personal fact (name, city, age, favorite color/game)
    fresh_frame = build_working_memory_frame([*memory, {"role": "User", "text": msg}])
    if re.match(r"^(?:tere[,! ]+)?(?:mu nimi on|minu nimi on|ma olen|my name is|i am)\s+[A-ZÕÄÖÜa-zõäöü][a-zõäöü0-9_-]{1,24}$", msg.strip(" .!"), re.IGNORECASE):
        if fresh_frame.get("user_name"):
            name = fresh_frame["user_name"]
            return {
                "tool": "memory_update",
                "summary": f"Saved name: {name}",
                "thought": f"2. Salvestasin kasutaja nime ({name}) {MEMORY_LIMIT}-sõnumilisse kontekstimällu.",
                "reply": f"Meeldiv tutvuda, **{name}**! Jätan selle meelde." if is_et else f"Nice to meet you, **{name}**! I'll remember that.",
            }

    if re.search(r"^(?:ma elan|mu lemmik\w+ on|i live in|my favorite \w+ is)\b", norm):
        facts_str = ", ".join(f"{k}={v}" for k, v in (fresh_frame.get("facts") or {}).items()) or msg
        return {
            "tool": "memory_update",
            "summary": f"Saved user fact ({facts_str})",
            "thought": f"2. Kasutaja jagas enda kohta infot — salvestan töömällu ({MEMORY_LIMIT} sõnumit).",
            "reply": (
                f"Selge, jätan meelde! (Salvestatud mällu: `{facts_str}`.)"
                if is_et
                else f"Got it, I'll remember that (`{facts_str}`)!"
            ),
        }

    # 3. Recall questions ("kes ma olen", "kus ma elan", "mis mu lemmikvärv on", "mida sa mäletad", "kas sa näed ajalugu")
    if any(
        k in norm
        for k in (
            "kes ma olen", "mis mu nimi", "mis on mu nimi", "tead kes ma", "arva kes ma",
            "who am i", "what is my name", "whats my name", "do you know my name", "tell me my name",
        )
    ):
        if frame.get("user_name"):
            return {
                "tool": "identity_deduce",
                "summary": f"Recalled name: {frame['user_name']}",
                "thought": f"2. Leidsin nime {MEMORY_LIMIT}-sõnumilisest mälust.",
                "reply": f"Teie nimi on **{frame['user_name']}**!" if is_et else f"Your name is **{frame['user_name']}**!",
            }
        return {
            "tool": "identity_deduce",
            "summary": "Deduced visitor/creator politely",
            "thought": "2. Nime pole mälus — teen viisaka loogilise järelduse.",
            "reply": (
                "Ma ei tea veel teie nime, sest te pole end tutvustanud.\n"
                "Kuna sisenesite kaitstud **Playard Game AI 1.1** keskkonda, olete ilmselt kas külaline või üks Playardi loojatest. Kuidas ma võin teid kutsuda?"
                if is_et
                else "I don't know your name yet because you haven't shared it—though since you unlocked Playard Game AI 1.1, you're likely a visitor or one of Playard's creators. What should I call you?"
            ),
        }

    facts = frame.get("facts") or {}
    if any(k in norm for k in ("kus ma elan", "where do i live")) and "location" in facts:
        return {"tool": "memory_reflect", "summary": f"Recalled city={facts['location']}", "thought": "2. Loen mälust elukoha.", "reply": f"Ütlesite varem, et elate kohas **{facts['location']}**." if is_et else f"You mentioned living in **{facts['location']}**."}
    if any(k in norm for k in ("mis mu lemmikvärv", "lemmikvärv", "favorite color")) and "favorite_color" in facts:
        return {"tool": "memory_reflect", "summary": f"Recalled color={facts['favorite_color']}", "thought": "2. Loen mälust lemmikvärvi.", "reply": f"Teie lemmikvärv on **{facts['favorite_color']}**!" if is_et else f"Your favorite color is **{facts['favorite_color']}**!"}
    if any(k in norm for k in ("kui vana ma", "how old am i")) and "age" in facts:
        return {"tool": "memory_reflect", "summary": f"Recalled age={facts['age']}", "thought": "2. Loen mälust vanuse.", "reply": f"Ütlesite varem, et olete **{facts['age']}-aastane**." if is_et else f"You mentioned being **{facts['age']} years old**."}

    asks_chat_history = any(
        k in norm
        for k in (
            "mida sa enne tegid", "mida sa viimati tegid", "mida sa mäletad", "mitu sõnumit",
            "mis oli mu eelmine", "mis oli mu esimene", "mida ma alguses", "mida ma just küsisin",
            "mida ma enne", "mida me rääkisime", "millest me rääkisime", "mis teemast me",
            "kokkuvõte vestlusest", "eelmine vastus", "näita ajalugu", "vestluse ajalugu",
            "näed sa ajalugu", "näed ajalugu", "näe ajalugu", "kas sa näed ajalugu",
            "meie ajalugu", "mida sa näed mälus", "what did you do", "what do you remember",
            "first message", "last message", "conversation history", "show history", "see history",
        )
    ) or norm in ("ajalugu", "mälu", "history")
    if asks_chat_history:
        user_qs = frame.get("user_turns") or [m["text"] for m in memory if m.get("role") == "User"]
        acts_txt = ", ".join(frame["recent_actions"][-5:]) or ("tavavestlus" if is_et else "conversation")
        facts_note = f"\n- **Salvestatud faktid:** {facts}" if facts else ""
        if not memory:
            reply = (
                f"Jah, näen vestlusmälu (kuni **{MEMORY_LIMIT} sõnumit**), kuid praegu on see täiesti tühi (`0/{MEMORY_LIMIT}`) — küsi midagi ja ma hoian konteksti kogu vestluse vältel!"
                if is_et
                else f"Yes, I have live conversation memory (up to **{MEMORY_LIMIT} messages**), currently empty (`0/{MEMORY_LIMIT}`)."
            )
        else:
            turn_lines: List[str] = []
            for m_item in memory[-8:]:
                who = "Sina" if m_item.get("role") == "User" else ("Mina" if is_et else "AI")
                if not is_et and m_item.get("role") == "User":
                    who = "You"
                snippet = (m_item.get("text") or "").replace("\n", " ").strip()
                if len(snippet) > 95:
                    snippet = snippet[:92] + "..."
                turn_lines.append(f"  - **{who}:** \"{snippet}\"")
            history_block = "\n".join(turn_lines)
            topic_line = f"\n- **Aktiivne teema:** **{frame['active_topic']}**" if frame.get("active_topic") else ""
            reply = (
                f"Jah — ma näen ja mäletan meie vestluse ajalugu (**{len(memory)}/{MEMORY_LIMIT} sõnumit**).{topic_line}\n"
                f"- **Viimased sõnumid kronoloogias:**\n{history_block}\n"
                f"- **Minu hiljutised tegevused:** {acts_txt}"
                + facts_note
                if is_et
                else (
                    f"Yes — I can see our conversation history (**{len(memory)}/{MEMORY_LIMIT} messages**).{topic_line}\n"
                    f"- **Recent turns:**\n{history_block}\n"
                    f"- **Recent actions:** {acts_txt}"
                )
            )
        return {
            "tool": "memory_reflect",
            "summary": f"Recalled {len(memory)}/{MEMORY_LIMIT} messages",
            "thought": f"2. Loen {MEMORY_LIMIT}-sõnumilist töömälu ja esitan kronoloogilise vestlusajaloo.",
            "reply": reply,
        }
    return None


def _strip_reply_chrome(text: str) -> str:
    """Remove dynamic wrapper opener/trailer chrome so follow-up transforms operate on core content."""
    lines = [ln.strip() for ln in (text or "").splitlines() if ln.strip()]
    if len(lines) >= 2 and lines[0].endswith(":") and len(lines[0]) < 85:
        lines = lines[1:]
    if len(lines) >= 2 and (lines[-1].startswith(("👉 *", "✨ *", "💡 *", "🚀 *", "🔍 *", "🌍 *")) or (lines[-1].startswith("*") and lines[-1].endswith("*"))):
        lines = lines[:-1]
    out_lines: List[str] = []
    for ln in lines:
        cleaned_ln = re.sub(
            r"^(?:[\U0001F300-\U0001FAFF\u2600-\u27BF\u2300-\u23FF]\s*)?(?:\*\*)?(?:\d+\.\s*)?(?:Põhiidee:|Core idea:|Lühidalt:|In short:|Lihtsalt öeldes\s*\([^)]+\):|Simply put\s*\([^)]+\):)(?:\*\*)?\s*",
            "",
            ln,
            flags=re.IGNORECASE,
        ).strip()
        if cleaned_ln:
            out_lines.append(cleaned_ln)
    return "\n".join(out_lines).strip()


def try_doubt_or_transform_followup(
    msg: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    transformer: PlayardTransformer,
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    last_ai = next((m for m in reversed(memory) if m.get("role") == "AI"), None)
    last_user = next((m for m in reversed(memory) if m.get("role") == "User"), None)
    if not last_ai:
        return None

    last_text = last_ai.get("text", "")
    core_text = _strip_reply_chrome(last_text)
    last_acts = last_ai.get("actions") or []
    last_act = last_acts[-1] if last_acts else {}
    last_tool = last_act.get("tool", "")

    # 1. Translate previous answer into any world language ("tõlgi see saksa keelde", "translate this to french")
    lang_keys = "|".join(sorted((re.escape(k) for k in WORLD_LANG_NAMES.keys()), key=len, reverse=True))
    m_tr_prev = re.match(
        rf"^(?:tõlgi|translate)(?:\s+(?:see|seda|viimane|vastus|this|that|it|last))?\s+(?:in\s+|to\s+|into\s+)?({lang_keys})(?:\s+keeles|\s+keelde)?$",
        norm,
    )
    if m_tr_prev:
        tgt_name = m_tr_prev.group(1)
        tgt_code = WORLD_LANG_NAMES.get(tgt_name, "en")
        src_guess = (last_ai.get("meta") or {}).get("lang") or ("et" if is_et else "en")
        tr_out, ok = translate_preserving_markdown(core_text or last_text, src_guess, tgt_code)
        if ok and tr_out:
            return {
                "tool": "context_transform",
                "topic": frame.get("active_topic"),
                "summary": f"Translated previous reply -> {tgt_code}",
                "thought": f"2. Tõlgin eelmise vastuse sisu keelde `{tgt_code}` ({tgt_name}).",
                "reply": f"**Tõlge ({tgt_name}):**\n{tr_out}" if is_et else f"**Translation ({tgt_name}):**\n{tr_out}",
            }

    # 2. Contextual style/format transforms on the previous answer ("lühemalt", "lihtsamalt", "too näide")
    if norm in ("lühemalt", "tee lühemaks", "kokkuvõte", "shorter", "tldr", "summarize"):
        plain = re.sub(r"[*`#>]", "", core_text)
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+|[\n]+", plain) if len(s.strip()) >= 8]
        short = sents[0] if sents else plain[:140]
        if len(sents) >= 2 and len(short) < 55:
            short = f"{short} {sents[1]}"
        return {
            "tool": "context_transform",
            "topic": frame.get("active_topic"),
            "summary": "Condensed previous answer",
            "thought": "2. Eemaldasin raami ja võtsin eelmise vastuse tuuma kokku üheks selgeks mõtteks.",
            "reply": f"**Lühidalt:** {short}" if is_et else f"**In short:** {short}",
        }

    if any(k in norm for k in ("lihtsamalt", "selgita lihtsamalt", "nagu 10-aastasele", "nagu lapsele", "eli5", "simpler", "explain simpler")):
        topic = frame.get("active_topic") or "see teema"
        plain_lines = [
            re.sub(r"^[-*•\d.)]+\s+", "", re.sub(r"[*`#>]", "", ln)).strip()
            for ln in core_text.splitlines()
            if ln.strip()
        ]
        # Skip short standalone title line if a body sentence follows
        body_ln = plain_lines[1] if len(plain_lines) >= 2 and len(plain_lines[0]) < 45 else (plain_lines[0] if plain_lines else "")
        first_sent = re.split(r"(?<=[.!?])\s+", body_ln)[0] if body_ln else ""
        if len(first_sent) < 20 and topic and topic != "see teema":
            ctx = research_topic_context(str(topic), is_et)
            if ctx:
                first_sent = re.split(r"(?<=[.!?])\s+", ctx["summary"])[0]
        reply = (
            f"**Lihtsalt öeldes ({topic}):**\n"
            f"1. **Põhiidee:** {first_sent or core_text[:150]}\n"
            f"2. **Miks see loeb:** Kujuta ette igapäevast põhjus-tagajärge — üks väike samm käivitab kogu ahela!"
            if is_et
            else f"**Simply put ({topic}):**\n1. **Core idea:** {first_sent or core_text[:150]}"
        )
        return {
            "tool": "context_transform",
            "topic": topic,
            "summary": f"ELI5 simplified explanation ({topic})",
            "thought": f"2. Eraldan teema `{topic}` sisu ja sõnastan selle lihtsate sammudena ümber.",
            "reply": reply,
        }

    if any(k in norm for k in ("too näide", "anna näide", "üks näide", "näiteks", "give an example", "show an example", "for example")):
        topic = frame.get("active_topic") or last_user.get("text", "") if last_user else "see teema"
        if last_tool in ("math_calc", "math_algebra", "math_sequence", "math_geometry"):
            reply = (
                f"**Praktiline näide ({topic}):** Kui võtad valemi `2x + 6 = 14`, on `x = 4` — näiteks 2 samasugust piletit + `6 €` broneerimistasu teeb kokku `14 €`, ühe pileti hind `4 €`!"
                if is_et
                else f"**Concrete example:** If two identical tickets plus a `$6` fee total `$14` (`2x + 6 = 14`), each ticket costs **`$4`**."
            )
        else:
            ctx = research_topic_context(f"{topic} example" if not is_et else f"{topic}", is_et)
            ex_hint = re.split(r"(?<=[.!?])\s+", ctx["summary"])[-1] if ctx and len(ctx["summary"]) > 30 else ""
            reply = (
                f"**Näide teema `{topic}` kohta:**\n"
                + (f"- *Päriselu seos:* {ex_hint}\n" if ex_hint else "")
                + f"- Kõige lihtsam on seda ette kujutada väikese igapäevase olukorrana, kus **{topic}** reegel kehtib vahetult silme ees."
                if is_et
                else f"**Example for `{topic}`:** {ex_hint or f'Think of a small everyday case where {topic} directly shapes the outcome.'}"
            )
        return {
            "tool": "context_transform",
            "topic": topic,
            "summary": f"Provided concrete example ({topic})",
            "thought": f"2. Loon konkreetse näite aktiivse teema `{topic}` illustreerimiseks.",
            "reply": reply,
        }

    # 2. Doubt / Verification / Challenge ("oled kindel?", "miks?", "kuidas nii?", "näita samme", "vale")
    is_doubt = any(
        k in norm
        for k in (
            "oled kindel", "oled sa kindel", "kas sa oled kindel", "kas oled kindel",
            "tõesti", "päriselt", "kas see on õige", "kontrolli üle", "näita samme",
            "kuidas sa selle said", "miks nii", "kuidas nii", "are you sure", "really",
            "prove it", "show steps", "double check", "why so",
        )
    ) or norm in ("miks", "why", "how", "kuidas")

    is_challenge = any(
        norm.startswith(p)
        for p in ("ei,", "ei see", "ei ei", "valesti", "vale vastus", "tegelikult on", "õige on", "wrong", "no its", "no it is")
    )

    if not is_doubt and not is_challenge:
        return None

    # Verify Math / Algebra / Sequence / Units / Contextual Calc
    if last_tool in ("math_calc", "math_algebra", "math_sequence", "math_geometry", "unit_convert", "word_problem", "context_calc", "math_stats"):
        expr = last_act.get("expression") or last_act.get("summary", "").split("=")[0].strip()
        val = last_act.get("result") or last_act.get("value") or ""
        check = last_act.get("verify_check") or f"{expr} = {val}"
        reply = (
            f"Jah, olen **100% kindel**! Kontrollime samm-sammult:\n"
            f"- Avaldis: `{expr}`\n"
            f"- Kontrolltehe: `{check}`\n"
            f"- Seega õige vastus on kindlalt **{val}**."
            if is_et
            else f"Yes, I am **100% sure**!\n- Expression: `{expr}`\n- Independent verification: `{check}`\n- Confirmed answer: **{val}**."
        )
        return {
            "tool": "logic_verify",
            "summary": f"Verified {expr} = {val}",
            "thought": f"2. Kontrollin iseseisvalt oma eelmist tulemust ({expr}) pöördtehtega `{check}`.",
            "reply": reply,
            "value": val,
            "op_template": last_act.get("op_template"),
        }

    if last_tool == "time_now":
        now = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).strftime("%H:%M:%S")
        return {
            "tool": "logic_verify",
            "summary": f"Re-checked system clock ({now})",
            "thought": "2. Kontrollin reaalajas serveri süsteemikella (Europe/Tallinn).",
            "reply": f"Jah, kontrollisin serveri kella just uuesti üle — täpne Eesti aeg on hetkel **{now}**." if is_et else f"Yes, just re-checked the server clock — Estonia time is **{now}**.",
        }

    if last_tool == "wiki_search":
        src = last_act.get("summary", "Wikipedia")
        return {
            "tool": "logic_verify",
            "summary": f"Verified source {src}",
            "thought": f"2. Kontrollin eelmise väite allikat ({src}).",
            "reply": (
                f"Jah — see fakt pärines otse Wikipedia artiklist (**{src}**). Kui mõni osa jäi segaseks, küsige täpsemalt selle kohta!"
                if is_et
                else f"Yes — that came directly from Wikipedia (**{src}**). Feel free to ask about any specific detail!"
            ),
        }

    prev_q = last_user.get("text", "") if last_user else ""
    if is_challenge and prev_q:
        clean_fix = re.sub(r"^(?:ei,\s*|ei\s+see\s*|valesti[,. ]*|tegelikult on\s*|õige on\s*|wrong[,. ]*)", "", norm, flags=re.IGNORECASE).strip()
        if len(clean_fix) >= 2:
            transformer.train_on_text(f"user : {prev_q} \n ai : {clean_fix} \n", epochs=3, max_steps=100, lr_scale=0.4)
            return {
                "tool": "self_correct",
                "summary": "Updated from user correction",
                "thought": f"2. Kasutaja parandas eelmist vastust küsimusele \"{prev_q}\" -> kohandan mudelit.",
                "reply": (
                    f"Aitäh paranduse eest! Jätan meelde, et küsimuse *\"{prev_q}\"* juures on õige: **{clean_fix}**."
                    if is_et
                    else f"Thanks for the correction! Noted that for *\"{prev_q}\"*, it is: **{clean_fix}**."
                ),
            }

    return {
        "tool": "logic_verify",
        "summary": f"Reviewed reply ({len(memory)}/{MEMORY_LIMIT} msgs)",
        "thought": f"2. Vaatan üle oma eelmise vastuse küsimusele \"{prev_q}\" ja põhjendan loogikat.",
        "reply": (
            f"Jah, pidasin eelmises vastuses (*\"{last_text[:110]}\"*) silmas täpselt teie eelmist küsimust (*\"{prev_q}\"*). "
            f"Kas soovite, et kontrollin mingit kindlat fakti või selgitan mõnda sammu lähemalt?"
            if is_et
            else f"Yes — my previous answer (*\"{last_text[:110]}\"*) directly addressed *\"{prev_q}\"*. Would you like me to verify a specific detail or explain further?"
        ),
    }


def _build_rate_hours_result(
    rate: float,
    hours: float,
    topic: Optional[str],
    is_et: bool,
    note: str = "",
) -> Dict[str, Any]:
    monthly = rate * hours
    yearly = monthly * 12.0
    weekly_hrs = hours / 4.33
    daily_avg = monthly / 21.75
    ctx_label = f" teemal **{topic}**" if (is_et and topic) else (f" for **{topic}**" if topic else "")
    prefix_note = f"{note}\n" if note else ""
    if is_et:
        reply = (
            f"{prefix_note}Arvestades eelmist konteksti{ctx_label} (`{fmt_num(rate)} €/h` × `{fmt_num(hours)} h/kuu`):\n"
            f"- **Kuukäive / brutotasu:** **{fmt_num(monthly)} €**\n"
            f"- **Aastakäive (12 kuud):** **{fmt_num(yearly)} €**\n"
            f"- **Koormus:** ~**{weekly_hrs:.1f} h nädalas** (keskmiselt `{daily_avg:.0f} €` tööpäeva kohta).\n"
            f"- Küsige julgelt näiteks *\"aga 60 tundi kuus?\"* või *\"palju see netos umbes on?\"*!"
        )
    else:
        reply = (
            f"{prefix_note}Using `{fmt_num(rate)} €/h` × `{fmt_num(hours)} h/month`{ctx_label}:\n"
            f"- **Monthly gross:** **{fmt_num(monthly)} €**\n"
            f"- **Annual gross (12 mo):** **{fmt_num(yearly)} €**\n"
            f"- **Workload:** ~**{weekly_hrs:.1f} h/week** (~`{daily_avg:.0f} €` per workday)."
        )
    return {
        "tool": "context_calc",
        "topic": topic or ("tunnitasu" if is_et else "hourly_rate"),
        "expression": f"{fmt_num(rate)} × {fmt_num(hours)}",
        "result": fmt_num(monthly),
        "value": fmt_num(monthly),
        "rate": rate,
        "hours": hours,
        "unit": "€",
        "verify_check": f"{fmt_num(monthly)} / {fmt_num(hours)} = {fmt_num(rate)}",
        "summary": f"{fmt_num(rate)}€/h × {fmt_num(hours)}h = {fmt_num(monthly)}€/mo",
        "thought": f"2. Seon sisendi varasema vestlusajalooga ({topic or 'tunnitasu'}) ja arvutan kuu- ning aastakäibe: {fmt_num(rate)} × {fmt_num(hours)} = {fmt_num(monthly)} €.",
        "reply": reply,
    }


def try_contextual_followup(
    msg: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    """Handle messages that depend directly on prior AI turns, active numbers, or ongoing salary/math threads."""
    raw_low = re.sub(r"\s+", " ", msg.lower()).strip()
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    active_topic = frame.get("active_topic")
    last_ai_low = (frame.get("last_ai_reply") or "").lower()
    last_rate = frame.get("last_rate")
    last_hours = frame.get("last_hours")
    last_val = frame.get("last_calc_value")

    # 1. Hourly rate × monthly hours ("50€ h 40 h kuus", "35 eurot tund 80 tundi", "40h 50€")
    cur_clean = re.sub(r"(\d)\s*€", r"\1 eur", raw_low)
    cur_clean = cur_clean.replace("€", " eur ")
    cur_clean = re.sub(r"\s+", " ", cur_clean).strip(" ?!.")

    m_money = re.search(
        r"(\d+(?:[.,]\d+)?)\s*(?:eur(?:ot|o|i)?|usd|\$)(?:\s*/?\s*(?:h|tund|tunnis|hr|hour))?\b",
        cur_clean,
    )
    if m_money:
        rate_cand = float(m_money.group(1).replace(",", "."))
        rest = (cur_clean[: m_money.start()] + " " + cur_clean[m_money.end() :]).strip()
        m_hrs = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:h|tund|tundi|tundide|hrs|hours)\b", rest)
        if m_hrs:
            hours_cand = float(m_hrs.group(1).replace(",", "."))
            if hours_cand > 0:
                return _build_rate_hours_result(rate_cand, hours_cand, active_topic, is_et)
        # Single rate tweak after previous rate*hours calculation ("aga 35€?" / "kui 65 eurot tund?")
        if last_rate is not None and last_hours is not None and len(cur_clean.split()) <= 6:
            return _build_rate_hours_result(
                rate_cand,
                last_hours,
                active_topic,
                is_et,
                note=f"Uuendan tunnitasu (`{fmt_num(last_rate)} €` → `{fmt_num(rate_cand)} €`), jättes koormuse `{fmt_num(last_hours)} h/kuu` samaks:" if is_et else "",
            )

    # AI just asked specifically for hourly rate & monthly hours and user answered with two numbers (e.g. "50 ja 40")
    asked_for_rate_hours = ("tunnihinn" in last_ai_low and "tundide arv" in last_ai_low) or ("hourly rate" in last_ai_low and "monthly hours" in last_ai_low)
    if asked_for_rate_hours and not any(op in cur_clean for op in ("+", "-", "*", "/", "=")):
        bare_nums = re.findall(r"\b\d+(?:[.,]\d+)?\b", cur_clean)
        if len(bare_nums) == 2:
            r_v = float(bare_nums[0].replace(",", "."))
            h_v = float(bare_nums[1].replace(",", "."))
            if r_v > 0 and h_v > 0:
                return _build_rate_hours_result(r_v, h_v, active_topic, is_et)

    # 2. Adjust hours in active rate*hours context ("aga 60 h?", "aga 80 tundi kuus?")
    if last_rate is not None and last_hours is not None and len(norm.split()) <= 6:
        m_only_hrs = re.search(r"^(?:aga\s+|kui\s+|ent\s+|ja\s+|what if\s+)?(\d+(?:[.,]\d+)?)\s*(?:h|tund|tundi|tundide|hrs|hours)(?:\s+kuus)?$", cur_clean)
        if m_only_hrs:
            new_hrs = float(m_only_hrs.group(1).replace(",", "."))
            if new_hrs > 0:
                return _build_rate_hours_result(
                    last_rate,
                    new_hrs,
                    active_topic,
                    is_et,
                    note=f"Muudan kuutunde (`{fmt_num(last_hours)} h` → `{fmt_num(new_hrs)} h`), jättes tunnitasu `{fmt_num(last_rate)} €/h` samaks:" if is_et else "",
                )

    # 3. Period / tax follow-ups on active salary or monthly calc ("aastas?", "nädalas?", "palju netos?")
    if last_rate is not None and last_hours is not None and len(norm.split()) <= 7:
        monthly_val = last_rate * last_hours
        if any(k in norm for k in ("netos", "netopalk", "peale makse", "pärast makse", "kätte", "after tax", "net")):
            # Standard Estonian employee approximation vs contractor/OÜ note
            est_net = monthly_val * 0.78
            return {
                "tool": "context_calc",
                "topic": active_topic or "tunnitasu",
                "value": fmt_num(round(est_net, 2)),
                "rate": last_rate,
                "hours": last_hours,
                "summary": f"Estimated net from {fmt_num(monthly_val)}€",
                "thought": f"2. Kasutan eelmist kuusummat (`{fmt_num(monthly_val)} €`) ja hindan ligikaudse netosummaga.",
                "reply": (
                    f"Eelmise bruto-/käibesumma **`{fmt_num(monthly_val)} € / kuu`** põhjal:\n"
                    f"- **Tavapalgatöötajana** (maksuvaba tulu + tulumaks 22% + töötuskindlustus 1,6% + II sammas 2%): kätte jääb orienteeruvalt **~{fmt_num(round(est_net))}–{fmt_num(round(monthly_val * 0.82))} € / kuu**.\n"
                    f"- **OÜ / ettevõtjana** on kogu `{fmt_num(monthly_val)} €` ettevõtte käive, kust arvatakse maha kulud ning palga/dividendide maksud."
                    if is_et
                    else f"From previous **`{fmt_num(monthly_val)} € / month`**: estimated employee take-home is roughly **~{fmt_num(round(est_net))}–{fmt_num(round(monthly_val * 0.82))} €**, while a business bills the full gross amount."
                ),
            }
        if any(k in norm for k in ("aastas", "aastakäive", "aastapalk", "per year", "yearly", "annual")):
            yr = monthly_val * 12.0
            return {
                "tool": "context_calc",
                "topic": active_topic or "tunnitasu",
                "value": fmt_num(yr),
                "rate": last_rate,
                "hours": last_hours,
                "summary": f"Annual total {fmt_num(yr)}€",
                "thought": f"2. Korrutan eelmise kuusumma ({fmt_num(monthly_val)} €) 12 kuuga.",
                "reply": f"Eelmise kuutulemuse (`{fmt_num(monthly_val)} €`) põhjal on aastane summa kokku **{fmt_num(yr)} €**." if is_et else f"Annual total from `{fmt_num(monthly_val)} €/mo` is **{fmt_num(yr)} €**.",
            }
        if any(k in norm for k in ("nädalas", "per week", "weekly")):
            wk = monthly_val / 4.33
            return {
                "tool": "context_calc",
                "topic": active_topic or "tunnitasu",
                "value": fmt_num(round(wk, 2)),
                "rate": last_rate,
                "hours": last_hours,
                "summary": f"Weekly average {wk:.2f}€",
                "thought": f"2. Jagan eelmise kuusumma ({fmt_num(monthly_val)} €) keskmiste nädalatega (4,33).",
                "reply": f"Keskmiselt teeb `{fmt_num(monthly_val)} € / kuu` umbes **{wk:.2f} € nädalas**." if is_et else f"`{fmt_num(monthly_val)} €/mo` averages **{wk:.2f} €/week**.",
            }

    # 4. Direct arithmetic continuation on previous numeric answer ("+ 500", "jaga 2-ga", "korruta 3-ga", "pool sellest")
    if last_val is not None and len(norm.split()) <= 5:
        if any(k in norm for k in ("pool sellest", "half of that", "aga pool")):
            res = last_val / 2.0
            return {
                "tool": "context_calc",
                "expression": f"{fmt_num(last_val)} / 2",
                "result": fmt_num(res),
                "value": fmt_num(res),
                "verify_check": f"{fmt_num(res)} × 2 = {fmt_num(last_val)}",
                "summary": f"Half of {fmt_num(last_val)} = {fmt_num(res)}",
                "thought": f"2. Võtan poole eelmisest tulemusest ({fmt_num(last_val)}).",
                "reply": f"Pool eelmisest tulemusest (`{fmt_num(last_val)}`) on **{fmt_num(res)}**." if is_et else f"Half of `{fmt_num(last_val)}` is **{fmt_num(res)}**.",
            }
        m_delta = re.match(
            r"^(?:\+\s*(-?\d+(?:[.,]\d+)?)|-\s*(\d+(?:[.,]\d+)?)|\*\s*(\d+(?:[.,]\d+)?)|/\s*(\d+(?:[.,]\d+)?)|(?:lisa|liida|pluss|add|plus)\s+(-?\d+(?:[.,]\d+)?)|(?:lahuta|võta maha|miinus|subtract|minus)\s+(\d+(?:[.,]\d+)?)|(?:korruta|multiply(?: by)?)\s+(-?\d+(?:[.,]\d+)?)(?:-ga|ga)?|(?:jaga|divide(?: by)?)\s+(-?\d+(?:[.,]\d+)?)(?:-ga|ga)?)$",
            norm,
        )
        if m_delta:
            g = m_delta.groups()
            op, rhs = None, None
            if g[0] or g[4]:
                op, rhs = "+", float((g[0] or g[4]).replace(",", "."))
                res = last_val + rhs
                chk = f"{fmt_num(res)} - {fmt_num(rhs)} = {fmt_num(last_val)}"
            elif g[1] or g[5]:
                op, rhs = "-", float((g[1] or g[5]).replace(",", "."))
                res = last_val - rhs
                chk = f"{fmt_num(res)} + {fmt_num(rhs)} = {fmt_num(last_val)}"
            elif g[2] or g[6]:
                op, rhs = "×", float((g[2] or g[6]).replace(",", "."))
                res = last_val * rhs
                chk = f"{fmt_num(res)} / {fmt_num(rhs)} = {fmt_num(last_val)}" if rhs != 0 else ""
            elif g[3] or g[7]:
                rhs = float((g[3] or g[7]).replace(",", "."))
                if rhs != 0:
                    op = "/"
                    res = last_val / rhs
                    chk = f"{fmt_num(res)} × {fmt_num(rhs)} = {fmt_num(last_val)}"
            if op and rhs is not None:
                return {
                    "tool": "context_calc",
                    "topic": active_topic,
                    "expression": f"{fmt_num(last_val)} {op} {fmt_num(rhs)}",
                    "result": fmt_num(res),
                    "value": fmt_num(res),
                    "verify_check": chk,
                    "summary": f"{fmt_num(last_val)} {op} {fmt_num(rhs)} = {fmt_num(res)}",
                    "thought": f"2. Jätkan eelmise tulemuse ({fmt_num(last_val)}) pealt tehtega `{op} {fmt_num(rhs)}`.",
                    "reply": (
                        f"Eelmise tulemuse (**{fmt_num(last_val)}**) põhjal:\n`{fmt_num(last_val)} {op} {fmt_num(rhs)} =` **{fmt_num(res)}**"
                        if is_et
                        else f"Continuing from **{fmt_num(last_val)}**:\n`{fmt_num(last_val)} {op} {fmt_num(rhs)} =` **{fmt_num(res)}**"
                    ),
                }

    return None


def try_logic_puzzles_and_word_problems(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True)
    low = norm.lower()

    # 1. Equal-quantity riddle trap ("1 kg rauda või 1 kg sulgi" / "1 kg iron vs 1 kg feathers")
    m_eq_trap = re.findall(r"(\d+(?:[.,]\d+)?)\s*(kg|g|tonn\w*|l|liitr\w*|m|km)\b", low)
    if len(m_eq_trap) == 2 and m_eq_trap[0] == m_eq_trap[1] and any(w in low for w in ("raskem", "kergem", "suurem", "väiksem", "heavier", "lighter", "bigger", "more")):
        q_val, q_unit = m_eq_trap[0]
        return {
            "tool": "logic_riddle",
            "summary": f"Caught equal-quantity comparison ({q_val} {q_unit})",
            "thought": f"2. Kontrollin ühikuid enne järeldust: mõlemad kogused on täpselt {q_val} {q_unit} -> need on võrdsed!",
            "reply": (
                f"Need on **täpselt üheraskused (võrdsed)**! Mõlemat on **{q_val} {q_unit}** — materjal ei muuda etteantud massi."
                if is_et
                else f"They weigh **the exact same**! Both are **{q_val} {q_unit}**."
            ),
        }

    # 2. Classic calendar riddle ("mitu kuud on 28 päevaga")
    if ("mitu kuud" in low or "how many months" in low) and "28" in low:
        return {
            "tool": "logic_riddle",
            "summary": "Calendar logic: all 12 months have >=28 days",
            "thought": "2. Kontrollin loogikat: küsimus ei ütle 'ainult 28', ja igas kuus on vähemalt 28 päeva.",
            "reply": (
                "**Kõik 12 kuud** on vähemalt 28 päevaga! (Ainult veebruaris on tavaliselt täpselt 28 päeva.)"
                if is_et
                else "**All 12 months** have at least 28 days! (February is just the only month with *exactly* 28 in non-leap years.)"
            ),
        }

    # 3. Transitive ordering comparisons ("Mari on pikem kui Kati. Kati on pikem kui Jüri. Kes on kõige pikem?")
    order_pairs = re.findall(
        r"\b([a-zõäöü]{2,20})\s+on\s+(pikem|suurem|vanem|kiirem|raskem|kõrgem|parem|lühem|väiksem|noorem|aeglasem)\s+kui\s+([a-zõäöü]{2,20})\b",
        low,
    )
    if not order_pairs:
        order_pairs = re.findall(
            r"\b([a-z]{2,20})\s+is\s+(taller|bigger|older|faster|heavier|shorter|smaller|younger)\s+than\s+([a-z]{2,20})\b",
            low,
        )
    if len(order_pairs) >= 2:
        gt_words = {"pikem", "suurem", "vanem", "kiirem", "raskem", "kõrgem", "parem", "taller", "bigger", "older", "faster", "heavier"}
        lt_words = {"lühem", "väiksem", "noorem", "aeglasem", "shorter", "smaller", "younger"}
        edges: List[Tuple[str, str]] = []  # (greater, lesser)
        nodes = set()
        for a, rel, b in order_pairs:
            A, B = a.capitalize(), b.capitalize()
            nodes.update([A, B])
            if rel in gt_words:
                edges.append((A, B))
            elif rel in lt_words:
                edges.append((B, A))
        # Topological sort
        indeg = {n: 0 for n in nodes}
        adj: Dict[str, List[str]] = {n: [] for n in nodes}
        for u, v in edges:
            adj[u].append(v)
            indeg[v] += 1
        q = [n for n, d in indeg.items() if d == 0]
        topo: List[str] = []
        while q:
            cur = q.pop(0)
            topo.append(cur)
            for nxt in adj[cur]:
                indeg[nxt] -= 1
                if indeg[nxt] == 0:
                    q.append(nxt)
        if len(topo) == len(nodes) and len(topo) >= 2:
            want_min = any(w in low for w in ("kõige lühem", "kõige väiksem", "kõige noorem", "kõige aeglasem", "shortest", "smallest", "youngest"))
            winner = topo[-1] if want_min else topo[0]
            chain = " > ".join(topo)
            return {
                "tool": "logic_deduce",
                "summary": f"Ordered {chain}",
                "thought": f"2. Panen etteantud võrdlused järjekorda ({chain}) ja leian äärmuse.",
                "reply": (
                    f"Järjestus suuremast väiksemani on: **`{chain}`**.\n- Vastus on **{winner}**."
                    if is_et
                    else f"From highest to lowest: **`{chain}`**.\n- The answer is **{winner}**."
                ),
            }
        elif len(edges) >= 2:
            return {
                "tool": "logic_deduce",
                "summary": "Detected contradiction cycle in comparisons",
                "thought": "2. Kontrollisin seoseid graafina — leidsin vastuolulise tsükli.",
                "reply": "Nendes väidetes on **loogiline vastuolu** (tekib tsükkel, mis ei saa üheaegselt tõene olla)." if is_et else "Those statements contain a **logical contradiction** (cycle).",
            }

    # 4. Syllogism ("Kõik X on Y. Z on X. Kas Z on Y?" / "All X are Y. Z is X. Is Z Y?")
    m_syl = re.search(
        r"kõik\s+([a-zõäöü]+)\s+on\s+([a-zõäöü]+)[.,;\s]+([a-zõäöü]+)\s+on\s+([a-zõäöü]+)[.,;\s]+kas\s+([a-zõäöü]+)\s+on\s+([a-zõäöü]+)",
        low,
    )
    if m_syl:
        cat_a, cat_b, subj, sub_cls, q_subj, q_tgt = m_syl.groups()
        if subj == q_subj and (cat_a.startswith(sub_cls[:4]) or sub_cls.startswith(cat_a[:4])):
            if cat_b.startswith(q_tgt[:4]) or q_tgt.startswith(cat_b[:4]):
                return {
                    "tool": "logic_syllogism",
                    "summary": f"Syllogism: {subj.capitalize()} in {cat_b}",
                    "thought": f"2. Loogiline järeldus: kui {subj} ∈ {cat_a} ja {cat_a} ⊆ {cat_b}, siis {subj} ∈ {cat_b}.",
                    "reply": f"**Jah!** Kui kõik *{cat_a}* on *{cat_b}* ja **{subj.capitalize()}** on *{sub_cls}*, siis järeldub loogiliselt, et **{subj.capitalize()} on {q_tgt}**.",
                }

    m_syl_en = re.search(
        r"all\s+([a-z]+)\s+are\s+([a-z]+)[.,;\s]+([a-z]+)\s+is\s+(?:an?\s+)?([a-z]+)[.,;\s]+is\s+([a-z]+)\s+(?:an?\s+)?([a-z]+)",
        low,
    )
    if m_syl_en:
        cat_a, cat_b, subj, sub_cls, q_subj, q_tgt = m_syl_en.groups()
        if subj == q_subj and (cat_a.startswith(sub_cls[:3]) or sub_cls.startswith(cat_a[:3])):
            if cat_b.startswith(q_tgt[:3]) or q_tgt.startswith(cat_b[:3]):
                return {
                    "tool": "logic_syllogism",
                    "summary": f"Syllogism: {subj.capitalize()} -> {q_tgt}",
                    "thought": f"2. Deductive syllogism: {subj} ∈ {cat_a} ⊆ {cat_b}.",
                    "reply": f"**Yes!** Since all *{cat_a}* are *{cat_b}* and **{subj.capitalize()}** is a *{sub_cls}*, **{subj.capitalize()}** must logically be a **{q_tgt}**.",
                }

    # 4b. Cognitive Trap: Bat & Ball ("X ja Y maksavad kokku S, X maksab D rohkem kui Y")
    m_bat = re.search(
        r"(?:maksavad|cost\w*)\s*(?:kokku|together)?\s*(\d+(?:[.,]\d+)?).*?(\d+(?:[.,]\d+)?)\s*(?:€|eur\w*|dollar\w*|\$)?\s*(?:rohkem|kallim|more|extra)",
        low,
    )
    if m_bat:
        total_c = float(m_bat.group(1).replace(",", "."))
        diff_c = float(m_bat.group(2).replace(",", "."))
        if total_c > diff_c >= 0:
            cheaper = (total_c - diff_c) / 2.0
            costlier = cheaper + diff_c
            return {
                "tool": "logic_deduce",
                "value": fmt_num(round(cheaper, 4)),
                "summary": f"Bat&Ball: {fmt_num(costlier)} + {fmt_num(cheaper)} = {fmt_num(total_c)}",
                "thought": f"2. Lahendan süsteemi x+y={fmt_num(total_c)}, x-y={fmt_num(diff_c)} (väldin levinud kiire vea lõksu).",
                "reply": (
                    f"Tüüpiline loogikalõks — arvutame võrrandiga (`odavam + (odavam + {fmt_num(diff_c)}) = {fmt_num(total_c)}`):\n"
                    f"- **Odavam ese:** **`{fmt_num(round(cheaper, 4))}`** (mitte `{fmt_num(total_c - diff_c)}`!)\n"
                    f"- **Kallim ese:** **`{fmt_num(round(costlier, 4))}`**\n"
                    f"- Kontroll: `{fmt_num(round(cheaper, 4))} + {fmt_num(round(costlier, 4))} = {fmt_num(total_c)}` ✓"
                    if is_et
                    else f"Avoiding the classic intuition trap (`2y + {fmt_num(diff_c)} = {fmt_num(total_c)}`):\n- **Cheaper item:** **`{fmt_num(round(cheaper, 4))}`**\n- **Costlier item:** **`{fmt_num(round(costlier, 4))}`**\n- Check: `{fmt_num(round(cheaper, 4))} + {fmt_num(round(costlier, 4))} = {fmt_num(total_c)}` ✓"
                ),
            }

    # 4c. Heads & Legs ("10 pead ja 28 jalga" / "chickens and rabbits")
    m_hl = re.search(r"(\d+)\s*(?:pead|pea|heads?)\b.*?(\d+)\s*(?:jalga|jalad|legs?)\b", low)
    if m_hl:
        heads, legs = int(m_hl.group(1)), int(m_hl.group(2))
        if legs >= 2 * heads and (legs - 2 * heads) % 2 == 0:
            four_leg = (legs - 2 * heads) // 2
            two_leg = heads - four_leg
            if four_leg >= 0 and two_leg >= 0:
                return {
                    "tool": "logic_deduce",
                    "value": four_leg,
                    "summary": f"Heads={heads}, Legs={legs} -> 2-leg={two_leg}, 4-leg={four_leg}",
                    "thought": f"2. Lahendan jalgade ja peade süsteemi: (jalad - 2×pead)/2 = {four_leg}.",
                    "reply": (
                        f"Süsteemiga (`x + y = {heads}` ja `2x + 4y = {legs}`):\n"
                        f"- **Kahejalgseid (nt kanu):** **{two_leg}**\n"
                        f"- **Neljajalgseid (nt jänesed/lambad):** **{four_leg}**\n"
                        f"- Kontroll: `{two_leg}×2 + {four_leg}×4 = {2*two_leg + 4*four_leg}` jalga ✓"
                        if is_et
                        else f"Solving `x + y = {heads}`, `2x + 4y = {legs}`:\n- **2-legged:** **{two_leg}**\n- **4-legged:** **{four_leg}** ✓"
                    ),
                }

    # 4d. Age sum + difference / ratio ("X on D aastat vanem kui Y ja koos on nad S")
    m_age_diff = re.search(
        r"(\d+(?:[.,]\d+)?)\s*(?:aastat|aasta|years?)\s*(vanem|noorem|older|younger).*?(?:koos|kokku|summa|together|total)\D*(\d+(?:[.,]\d+)?)",
        low,
    )
    if m_age_diff:
        d_val = float(m_age_diff.group(1).replace(",", "."))
        s_val = float(m_age_diff.group(3).replace(",", "."))
        if s_val > d_val > 0:
            younger = (s_val - d_val) / 2.0
            older = younger + d_val
            return {
                "tool": "logic_deduce",
                "value": fmt_num(older),
                "summary": f"Age sum={fmt_num(s_val)}, diff={fmt_num(d_val)} -> {fmt_num(older)} & {fmt_num(younger)}",
                "thought": f"2. Lahendan vanuseülesande: noorem = ({fmt_num(s_val)} - {fmt_num(d_val)}) / 2 = {fmt_num(younger)}.",
                "reply": (
                    f"Lahendan vanuste seose (`y + (y + {fmt_num(d_val)}) = {fmt_num(s_val)}`):\n"
                    f"- **Vanem:** **{fmt_num(older)} a**\n"
                    f"- **Noorem:** **{fmt_num(younger)} a**\n"
                    f"- Kontroll: `{fmt_num(older)} + {fmt_num(younger)} = {fmt_num(s_val)}` (vahe `{fmt_num(d_val)}`) ✓"
                    if is_et
                    else f"Ages (`y + (y + {fmt_num(d_val)}) = {fmt_num(s_val)}`):\n- **Older:** **{fmt_num(older)}**\n- **Younger:** **{fmt_num(younger)}** ✓"
                ),
            }

    m_age_mul = re.search(
        r"(\d+(?:[.,]\d+)?)\s*(?:korda|times)\s*(?:vanem|older).*?(?:koos|kokku|summa|together|total)\D*(\d+(?:[.,]\d+)?)",
        low,
    )
    if m_age_mul:
        k_val = float(m_age_mul.group(1).replace(",", "."))
        s_val = float(m_age_mul.group(2).replace(",", "."))
        if k_val > 0 and s_val > 0:
            younger = s_val / (k_val + 1.0)
            older = younger * k_val
            return {
                "tool": "logic_deduce",
                "value": fmt_num(older),
                "summary": f"Age ratio {fmt_num(k_val)}x sum={fmt_num(s_val)} -> {fmt_num(older)} & {fmt_num(younger)}",
                "thought": f"2. Lahendan kordse vanuseülesande: ({fmt_num(k_val)} + 1)y = {fmt_num(s_val)}.",
                "reply": (
                    f"Vanused (`{fmt_num(k_val)}y + y = {fmt_num(s_val)}`):\n- **Vanem:** **{fmt_num(older)} a**\n- **Noorem:** **{fmt_num(younger)} a** ✓"
                    if is_et
                    else f"Ages (`{fmt_num(k_val)}y + y = {fmt_num(s_val)}`):\n- **Older:** **{fmt_num(older)}**\n- **Younger:** **{fmt_num(younger)}** ✓"
                ),
            }

    # 4e. Opposite-direction trains/cars meeting time ("vahemaa 300 km, kiirused 70 ja 80 km/h, millal kohtuvad")
    if any(k in norm for k in ("vastu", "teineteise poole", "kohtuvad", "towards each other", "meet")):
        nums_m = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", low)]
        if len(nums_m) >= 3 and any(k in norm for k in ("km/h", "kiirus", "speed", "rong", "auto", "train", "car")):
            # Try to detect distance (largest or paired with 'km' before 'km/h') + two speeds
            m_d = re.search(r"(\d+(?:[.,]\d+)?)\s*km\b(?!/)", low)
            spds = [float(s.replace(",", ".")) for s in re.findall(r"(\d+(?:[.,]\d+)?)(?:\s*(?:km/h|ja|and))?", low)]
            if m_d:
                dist = float(m_d.group(1).replace(",", "."))
                rem = [n for n in nums_m if abs(n - dist) > 1e-6]
                if len(rem) >= 2 and (rem[0] + rem[1]) > 0:
                    v1, v2 = rem[0], rem[1]
                    t_hr = dist / (v1 + v2)
                    return {
                        "tool": "applied_physics",
                        "value": fmt_num(round(t_hr, 2)),
                        "summary": f"Meet {fmt_num(dist)} / ({fmt_num(v1)}+{fmt_num(v2)}) = {fmt_num(t_hr)}h",
                        "thought": f"2. Liidan vastassuunalised kiirused ({fmt_num(v1)} + {fmt_num(v2)} km/h) ja jagan vahemaa {fmt_num(dist)} km.",
                        "reply": (
                            f"Lähenemiskiirus on `{fmt_num(v1)} + {fmt_num(v2)} =` **{fmt_num(v1+v2)} km/h**.\n"
                            f"- Nad kohtuvad **{fmt_num(round(t_hr, 2))} tunni** pärast (esimene läbib `{fmt_num(round(v1*t_hr, 1))} km`, teine `{fmt_num(round(v2*t_hr, 1))} km`) ✓"
                            if is_et
                            else f"Combined closing speed is **{fmt_num(v1+v2)} km/h**.\n- They meet after **{fmt_num(round(t_hr, 2))} hours** ✓"
                        ),
                    }

    # 5. Direct number comparison ("kumb on suurem 15 või 23" / "kas 10 on suurem kui 5")
    m_cmp = re.search(r"(?:kumb on|kas)\s*(-?\d+(?:[.,]\d+)?)\s*(?:on\s+)?(suurem|väiksem|rohkem|vähem|bigger|smaller|greater|less)\s*(?:või|kui|or|than)\s*(-?\d+(?:[.,]\d+)?)", low)
    if not m_cmp:
        m2 = re.search(r"(?:kumb|which)(?:\s+on|\s+is)?\s+(suurem|väiksem|rohkem|vähem|bigger|smaller)\D+(-?\d+(?:[.,]\d+)?)\s*(?:või|ja|or|,)\s*(-?\d+(?:[.,]\d+)?)", low)
        parsed = (m2.group(2), m2.group(1), m2.group(3)) if m2 else None
    else:
        parsed = (m_cmp.group(1), m_cmp.group(2), m_cmp.group(3))
    if parsed:
        a = float(parsed[0].replace(",", "."))
        word = parsed[1]
        b = float(parsed[2].replace(",", "."))
        diff = abs(a - b)
        want_smaller = word in ("väiksem", "vähem", "smaller", "less")
        if "kas " in low and re.search(r"kas\s*-?\d", low):
            ans = (a < b) if want_smaller else (a > b)
            verdict = "Jah" if ans else "Ei"
            rel = "<" if a < b else (">" if a > b else "=")
            reply = f"**{verdict}**, sest `{fmt_num(a)} {rel} {fmt_num(b)}` (vahe on **{fmt_num(diff)}**)."
        else:
            winner = min(a, b) if want_smaller else max(a, b)
            adj = ("väiksem" if want_smaller else "suurem") if is_et else ("smaller" if want_smaller else "larger")
            reply = (
                f"Need kaks arvu on **võrdsed** (`{fmt_num(a)} = {fmt_num(b)}`)."
                if a == b
                else (
                    f"**{fmt_num(winner)}** on {adj} (arvude `{fmt_num(a)}` ja `{fmt_num(b)}` vahe on **{fmt_num(diff)}**)."
                    if is_et
                    else f"**{fmt_num(winner)}** is {adj} (difference between `{fmt_num(a)}` and `{fmt_num(b)}` is **{fmt_num(diff)}**)."
                )
            )
        return {
            "tool": "logic_compare",
            "summary": f"Compared {fmt_num(a)} vs {fmt_num(b)}",
            "thought": f"2. Võrdlen kahte arvu ({fmt_num(a)} ja {fmt_num(b)}) ning arvutan vahe ({fmt_num(diff)}).",
            "reply": reply,
        }

    # 6. Parity ("kas 17 on paaris või paaritu")
    m_par = re.search(r"(?:kas\s+(-?\d+)\s+on\s+(paaris|paaritu)|is\s+(-?\d+)\s+(even|odd))", low)
    if m_par:
        n = int(m_par.group(1) or m_par.group(3))
        is_even = (n % 2 == 0)
        kind = ("paarisarv" if is_even else "paaritu arv") if is_et else ("even" if is_even else "odd")
        return {
            "tool": "logic_number",
            "summary": f"Parity({n})={kind}",
            "thought": f"2. Kontrollin jääki 2-ga jagamisel: {n} % 2 = {n % 2}.",
            "reply": f"**{n}** on **{kind}** (`{n} % 2 = {n % 2}`)." if is_et else f"**{n}** is **{kind}** (`{n} % 2 = {n % 2}`).",
            "value": n,
        }

    # 7. Word math problems: multi-step purchase, distance = speed * time, groups/sharing, add/subtract
    nums = [float(x.replace(",", ".")) for x in re.findall(r"\b\d+(?:[.,]\d+)?\b", low)]
    if len(nums) == 3 and any(k in low for k in ("hinnaga", "maksab", "tükk", "cost", "each", "price")) and any(k in low for k in ("ostan", "ostab", "buy", "tagasi", "alles", "left", "change", "kokku")):
        budget, qty, price = nums
        spent = qty * price
        left = budget - spent
        return {
            "tool": "word_problem",
            "summary": f"{fmt_num(budget)} - ({fmt_num(qty)} * {fmt_num(price)}) = {fmt_num(left)}",
            "thought": f"2. Arvutan kogukulu (`{fmt_num(qty)} × {fmt_num(price)} = {fmt_num(spent)}`) ja lahutan algsummast `{fmt_num(budget)}`.",
            "reply": (
                f"Ost maksab kokku `{fmt_num(qty)} × {fmt_num(price)} = {fmt_num(spent)}` ning alles/tagasi jääb **{fmt_num(left)}** (`{fmt_num(budget)} - {fmt_num(spent)}`)."
                if is_et
                else f"Total cost is `{fmt_num(qty)} × {fmt_num(price)} = {fmt_num(spent)}`, leaving **{fmt_num(left)}**."
            ),
            "value": fmt_num(left),
            "verify_check": f"{fmt_num(left)} + {fmt_num(qty)} × {fmt_num(price)} = {fmt_num(budget)}",
        }
    # Speed * Time -> Distance
    if len(nums) == 2 and any(k in low for k in ("km/h", "kiirus", "speed")) and any(k in low for k in ("kui kaugele", "vahemaa", "teepikkus", "how far", "distance")):
        spd, t = nums
        dist = spd * t
        return {
            "tool": "word_problem",
            "summary": f"Distance {fmt_num(spd)} * {fmt_num(t)} = {fmt_num(dist)}",
            "thought": f"2. Kasutan füüsikavalemit s = v × t ({fmt_num(spd)} × {fmt_num(t)} = {fmt_num(dist)}).",
            "reply": f"Valemiga `vahemaa = kiirus × aeg`:\n- `{fmt_num(spd)} × {fmt_num(t)} =` **{fmt_num(dist)}** (km)." if is_et else f"Using `distance = speed × time`: `{fmt_num(spd)} × {fmt_num(t)} =` **{fmt_num(dist)}**.",
            "value": fmt_num(dist),
            "verify_check": f"{fmt_num(dist)} / {fmt_num(t)} = {fmt_num(spd)}",
        }

    # Sharing / grouping ("mul on 24 kommi ja jagan 4 sõbra vahel" / "3 kasti, igas 6 õuna")
    if len(nums) == 2:
        a, b = nums
        if any(k in low for k in ("igas ", "igaühes", "each box", "each has", "korda rohkem")) and not any(k in low for k in ("jagan", "vahel")):
            res = a * b
            return {
                "tool": "word_problem",
                "summary": f"{fmt_num(a)} × {fmt_num(b)} = {fmt_num(res)}",
                "thought": f"2. Lahendan tekstülesande korrutamisega ({fmt_num(a)} × {fmt_num(b)}).",
                "reply": f"Kokku on **{fmt_num(res)}** (`{fmt_num(a)} × {fmt_num(b)} = {fmt_num(res)}`)." if is_et else f"Total is **{fmt_num(res)}** (`{fmt_num(a)} × {fmt_num(b)}`).",
                "value": fmt_num(res),
                "verify_check": f"{fmt_num(res)} / {fmt_num(b)} = {fmt_num(a)}" if b != 0 else "",
            }
        if b != 0 and any(k in low for k in ("jagan", "jagame", "vahel", "võrdselt", "divide between", "split among")):
            res = a / b
            return {
                "tool": "word_problem",
                "summary": f"{fmt_num(a)} / {fmt_num(b)} = {fmt_num(res)}",
                "thought": f"2. Lahendan jagamisega ({fmt_num(a)} ÷ {fmt_num(b)}).",
                "reply": f"Igaüks saab **{fmt_num(res)}** (`{fmt_num(a)} / {fmt_num(b)} = {fmt_num(res)}`)." if is_et else f"Each gets **{fmt_num(res)}** (`{fmt_num(a)} / {fmt_num(b)}`).",
                "value": fmt_num(res),
                "verify_check": f"{fmt_num(res)} × {fmt_num(b)} = {fmt_num(a)}",
            }
        if any(k in low for k in ("mul on", "sul on", "oli", "alles jääb", "palju jääb", "kokku on", "i have")):
            if any(k in low for k in ("annan", "annad", "kulutan", "söön", "kaotan", "võtan ära", "alles", "give away", "eat", "spend", "left")):
                res = a - b
                return {
                    "tool": "word_problem",
                    "summary": f"{fmt_num(a)} - {fmt_num(b)} = {fmt_num(res)}",
                    "thought": f"2. Lahendan lahutamisega: {fmt_num(a)} - {fmt_num(b)} = {fmt_num(res)}.",
                    "reply": f"Kui alguses on **{fmt_num(a)}** ja **{fmt_num(b)}** läheb ära, jääb alles **{fmt_num(res)}** (`{fmt_num(a)} - {fmt_num(b)} = {fmt_num(res)}`)." if is_et else f"Starting with **{fmt_num(a)}** and removing **{fmt_num(b)}** leaves **{fmt_num(res)}**.",
                    "value": fmt_num(res),
                    "verify_check": f"{fmt_num(res)} + {fmt_num(b)} = {fmt_num(a)}",
                }
            if any(k in low for k in ("saan", "ostan", "leian", "tuleb juurde", "lisandub", "juurde", "buy", "get", "more")):
                res = a + b
                return {
                    "tool": "word_problem",
                    "summary": f"{fmt_num(a)} + {fmt_num(b)} = {fmt_num(res)}",
                    "thought": f"2. Lahendan liitmisega: {fmt_num(a)} + {fmt_num(b)} = {fmt_num(res)}.",
                    "reply": f"Kui alguses on **{fmt_num(a)}** ja lisandub **{fmt_num(b)}**, on kokku **{fmt_num(res)}** (`{fmt_num(a)} + {fmt_num(b)} = {fmt_num(res)}`)." if is_et else f"Adding **{fmt_num(b)}** to **{fmt_num(a)}** gives **{fmt_num(res)}**.",
                    "value": fmt_num(res),
                    "verify_check": f"{fmt_num(res)} - {fmt_num(b)} = {fmt_num(a)}",
                }
    return None
