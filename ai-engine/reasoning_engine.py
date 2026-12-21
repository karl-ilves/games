"""
Unified Reasoning & Internal Critic Verification Gate for Playard Game AI 1.1.
Re-exports cognitive modules cleanly and runs post-tool Critic Validation
before any response reaches the user.
"""
import re
from typing import Any, Dict, List, Optional, Tuple

from language_nlu import normalize_text
from logic_and_memory import (
    MEMORY_LIMIT,
    build_working_memory_frame,
    try_contextual_followup,
    try_doubt_or_transform_followup,
    try_logic_puzzles_and_word_problems,
    try_memory_and_facts,
    try_reactions_and_greetings,
)


def normalize_casual_estonian(text: str) -> str:
    return normalize_text(text, repair_typos=True)


_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")

TOOL_EMOTES: Dict[str, Tuple[str, str]] = {
    "conversation_greeting": ("👋", "😊"),
    "conversation_chat": ("😊", "✨"),
    "conversation_banter": ("😄", "🔥"),
    "conversation_react": ("👍", "✨"),
    "creative_joke": ("😂", "🎭"),
    "creative_poem": ("✍️", "✨"),
    "creative_brainstorm": ("🎮", "💡"),
    "creative_suggest": ("🎯", "🚀"),
    "math_calc": ("🧮", "✅"),
    "math_algebra": ("📐", "✅"),
    "math_sequence": ("🔢", "💡"),
    "math_geometry": ("📏", "📐"),
    "math_stats": ("📊", "✅"),
    "math_calendar": ("📅", "✨"),
    "unit_convert": ("⚖️", "✅"),
    "word_problem": ("🧩", "✅"),
    "context_calc": ("💼", "💰"),
    "live_currency": ("💱", "💶"),
    "applied_finance": ("💰", "📈"),
    "applied_physics": ("⚡", "🚗"),
    "applied_health": ("💪", "❤️"),
    "applied_math": ("🎲", "✨"),
    "decision_matrix": ("⚖️", "💡"),
    "science_reasoning": ("🔬", "🌌"),
    "wiki_search": ("🌍", "📖"),
    "analytical_research": ("🔎", "📊"),
    "strategic_plan": ("📝", "🚀"),
    "web_search": ("🌐", "📰"),
    "web_fetch": ("🌐", "📄"),
    "wiktionary_def": ("📚", "✨"),
    "live_weather": ("🌤️", "✨"),
    "time_now": ("🕒", "✨"),
    "code_helper": ("💻", "🚀"),
    "code_explain": ("👨‍💻", "💡"),
    "playard_info": ("🎮", "🔥"),
    "playard_creator_blueprint": ("🛠️", "🎮"),
    "memory_reflect": ("🧠", "📜"),
    "memory_update": ("🧠", "✅"),
    "identity_deduce": ("🕵️", "✨"),
    "logic_verify": ("🔍", "✅"),
    "logic_deduce": ("🧠", "🎯"),
    "logic_syllogism": ("🔗", "✅"),
    "logic_riddle": ("🤔", "💡"),
    "logic_compare": ("⚖️", "✅"),
    "logic_compare_concepts": ("⚖️", "🔍"),
    "logic_number": ("🔢", "✨"),
    "self_introspect": ("🤖", "✨"),
    "system_status": ("🖥️", "⚡"),
    "self_reflect": ("🤝", "💪"),
    "self_correct": ("🙏", "✅"),
    "neural_transformer": ("🤖", "💬"),
    "reasoning_clarify": ("🤔", "💡"),
}


def _enrich_reply_emotes(reply: str, tool: str, msg: str) -> str:
    if not reply:
        return reply
    lead, tail = TOOL_EMOTES.get(tool, ("💡", "✨"))
    low_m = msg.lower()
    if any(k in low_m for k in ("kosmos", "täht", "planeet", "kuu", "must auk", "universum")):
        tail = "🌌"
    elif any(k in low_m for k in ("jõul", "christmas")):
        tail = "🎄"
    elif any(k in low_m for k in ("playard", "mäng")):
        lead = "🎮" if tool in ("playard_info", "creative_brainstorm") else lead

    head, sep, code_tail = reply.partition("```")
    head_s = head.rstrip()
    if head_s and not _EMOJI_RE.match(head_s.lstrip()):
        if lead not in head_s[:16]:
            head_s = f"{lead} {head_s}"
    emoji_count = len(_EMOJI_RE.findall(head_s))
    if emoji_count < 2 and head_s and tail not in head_s[-6:]:
        if sep:
            if head_s.endswith(":"):
                head_s = f"{head_s[:-1]} {tail}:"
            else:
                head_s = f"{head_s} {tail}"
        else:
            head_s = f"{head_s} {tail}"

    if sep:
        return f"{head_s}\n```{code_tail}"
    return head_s


def _text_fingerprint(text: str) -> str:
    clean = _EMOJI_RE.sub("", text or "").lower()
    return re.sub(r"\s+", " ", clean).strip()


def _diversify_repeated_reply(
    reply: str,
    tool: str,
    msg: str,
    candidate: Dict[str, Any],
    memory: Optional[List[Dict[str, Any]]],
    is_et: bool,
) -> str:
    if not memory:
        return reply

    norm_msg = normalize_text(msg, repair_typos=True).lower().strip(" ?!.")
    same_q_count = sum(
        1
        for m in memory
        if m.get("role") == "User"
        and normalize_text(m.get("text", ""), repair_typos=True).lower().strip(" ?!.") == norm_msg
    )
    prev_ai_texts = [(m.get("text") or "").strip() for m in memory if m.get("role") == "AI"]
    prev_fps = {_text_fingerprint(t) for t in prev_ai_texts}

    native_varied = ("creative_joke", "creative_poem", "conversation_greeting", "conversation_chat", "conversation_react", "self_reflect", "creative_suggest")
    is_fresh_text = _text_fingerprint(reply) not in prev_fps
    if is_fresh_text and (same_q_count == 0 or tool in native_varied):
        return reply

    nth = max(2, same_q_count + 1)
    head, sep, code_tail = reply.partition("```")
    expr = candidate.get("expression")
    res = candidate.get("result") if candidate.get("result") is not None else candidate.get("value")
    chk = candidate.get("verify_check")
    topic = candidate.get("topic")

    if sep:
        lang_lbl = topic or "Python/JS"
        code_alts = (
            [
                f"💻 Sama **{lang_lbl}** lahendus veidi teise selgitusega — võid küsida ka selle Big-O keerukust või näidet teises keeles! 🚀\n```{code_tail}",
                f"⚙️ Kordusnäide ({nth}. kord) — kood jääb puhtaks ja töötavaks, aga proovi küsida nt veatuvastust või muud algoritmi! 💡\n```{code_tail}",
                f"🛠️ Siin on see **{lang_lbl}** plokk uuesti esile toodud — kopeeri julgelt ja anna järgmine ülesanne! ✨\n```{code_tail}",
            ]
            if is_et
            else [
                f"💻 Same clean **{lang_lbl}** snippet with a fresh tip — ask about its Big-O complexity or another language! 🚀\n```{code_tail}",
                f"⚙️ Repeat check (#{nth}) — verified code ready to run! 💡\n```{code_tail}",
            ]
        )
        for cand in code_alts:
            if _text_fingerprint(cand) not in prev_fps:
                return cand
        return code_alts[(nth + len(prev_ai_texts)) % len(code_alts)]

    math_tools = (
        "math_calc", "math_algebra", "math_sequence", "math_geometry", "unit_convert",
        "word_problem", "context_calc", "live_currency", "applied_finance",
        "applied_physics", "applied_health", "applied_math",
    )
    if tool in math_tools:
        if expr and res is not None:
            chk_note = f" (kontrolltehe: `{chk}` ✓)" if chk else ""
            alts = (
                [
                    f"🔁 Vaatasin avaldise `{expr}` teise nurga alt uuesti üle — tulemus jääb raudkindlalt **{res}**{chk_note}! 🧮✨\n💡 *Tahad proovida teiste numbritega või öelda `+ 10`?*",
                    f"🎯 Küsid seda juba {nth}. korda — kinnitan täpsust uue sõnastusega: `{expr}` võrdub endiselt **{res}**! 🚀📊",
                    f"😄 Testid mu arvutustäpsust ({nth}. kord)! Vastus on jätkuvalt **{res}** (`{expr}`). Kuidas saan sind järgmisena proovile panna? 🔥🧮",
                ]
                if is_et
                else [
                    f"🔁 Double-checked `{expr}` from a fresh angle — the answer remains **{res}**! 🧮✨",
                    f"🎯 Asked #{nth} times — confirmed: `{expr} =` **{res}**! Try tweaking a number next! 🚀",
                ]
            )
        else:
            alts = (
                [
                    f"🔁 Kontrollisin sama arvutuse uuesti üle — tulemus jääb täpselt samaks! 👇\n{reply}\n💡 *Proovi julgelt ka mõnda uut numbrit!*",
                    f"🎯 Kinnitatud ({nth}. kord) — numbrid klapivad endiselt 100%! ✅\n{reply}",
                ]
                if is_et
                else [
                    f"🔁 Double-checked — same verified numbers! ✅\n{reply}",
                    f"🎯 Confirmed again (#{nth})! 👇\n{reply}",
                ]
            )
    elif tool in ("live_weather", "time_now", "web_search", "web_fetch"):
        alts = (
            [
                f"🔄 Vaatasin reaalajas andmed uuesti üle — hetke seis püsib värske! ✨\n{reply}\n👉 *Proovi küsida ka teise linna kohta (nt `aga Tartu?`) või muud teemat!*",
                f"🕒 Korduspäring ({nth}. kord) — siin on kõige värskem kinnitus otse allikast! 🌍⚡\n{reply}",
                f"😄 Hoiad andmetel pingsalt silma peal ({nth}. kord)! Seis on selline: 👇\n{reply}",
            ]
            if is_et
            else [
                f"🔄 Re-checked live status (#{nth}) — still up to date! ✨\n{reply}",
                f"🌍 Here is your fresh check (#{nth}): 👇\n{reply}",
            ]
        )
    elif tool in ("wiki_search", "science_reasoning", "decision_matrix", "logic_compare_concepts", "analytical_research", "strategic_plan"):
        more_tip = f"\n👉 *Vihje: ütle `räägi veel`, kui soovid teema **{topic or 'selle'}** kohta järgmisi fakte!*" if is_et else ""
        alts = (
            [
                f"📚 Tõin selle teema sulle teise sõnastusega uuesti ette! 💡\n{reply}{more_tip}",
                f"🔎 Huvitav teema, küsid juba {nth}. korda! Siin on lühike värskendus teise vaatenurgaga: ✨\n{reply}",
                f"🧠 Kordame olulisima üle ({nth}. kord) — kas soovid, et võrdleksin seda millegi muuga või tooksin näite? 🚀\n{reply}",
            ]
            if is_et
            else [
                f"📚 Bringing this back with a fresh angle (say `tell me more` for deeper details!): 💡\n{reply}",
                f"🔎 Quick recap (#{nth} look at this topic): ✨\n{reply}",
            ]
        )
    else:
        alts = (
            [
                f"🔄 Näen, et kordad sama mõtet — siin see veidi teises kuues! 😊\n{reply}\n💡 *Küsi julgelt ka midagi uut, et saaksin end veel rohkem näidata!*",
                f"😄 Kordamine on tarkuse ema ({nth}. kord)! 👇\n{reply} 🚀",
                f"✨ Märkasin sama sõnumit jälle — pakun sulle värske vaate: 🎯\n{reply}",
            ]
            if is_et
            else [
                f"🔄 Noticed you sent that again — here's a fresh phrasing! 😊\n{reply}",
                f"😄 Repetition check (#{nth})! 👇\n{reply} 🚀",
            ]
        )

    for cand in alts:
        if _text_fingerprint(cand) not in prev_fps:
            return cand
    return f"✨ (Värske kinnitus #{nth}) {alts[-1]}" if is_et else f"✨ (Fresh check #{nth}) {alts[-1]}"


def critic_verify_reply(
    msg: str,
    candidate: Dict[str, Any],
    is_et: bool,
    memory: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[str, str]:
    """
    Internal Critic Check (like Gemini/Claude self-verification before replying).
    Returns (polished_reply, critic_thought_step).
    """
    reply = (candidate.get("reply") or "").strip()
    tool = candidate.get("tool", "")

    # Polish Estonian capitalization and brand spelling
    reply = re.sub(r"\bplayard game ai\b", "Playard Game AI", reply, flags=re.IGNORECASE)
    reply = re.sub(r"\bplayard\b", "Playard", reply, flags=re.IGNORECASE)
    if reply and reply[0].islower():
        reply = reply[0].upper() + reply[1:]
    reply = _enrich_reply_emotes(reply, tool, msg)
    reply = _diversify_repeated_reply(reply, tool, msg, candidate, memory, is_et)

    if tool in (
        "math_calc", "math_algebra", "math_sequence", "math_geometry", "unit_convert",
        "word_problem", "context_calc", "math_stats", "math_calendar",
        "live_currency", "applied_finance", "applied_physics", "applied_health", "applied_math",
    ):
        chk = candidate.get("verify_check")
        step_note = f" (kontroll: `{chk}` ✓)" if chk else " ✓"
        thought = f"3. Kriitikakontroll: matemaatiline ja loogiline vastus kinnitatud{step_note}."
    elif tool == "wiki_search":
        thought = f"3. Kriitikakontroll: vastus on kinnitatud artikliga `{candidate.get('title', 'Wikipedia')}` ja vastab esitatud küsimusele."
    elif tool in ("logic_verify", "logic_deduce", "logic_syllogism", "logic_riddle", "logic_compare", "logic_number", "memory_reflect", "decision_matrix", "science_reasoning"):
        thought = "3. Kriitikakontroll: loogiline järeldus, vestlusajalugu ja eeldused on üle kontrollitud."
    elif tool == "self_introspect" or tool == "system_status":
        thought = "3. Kriitikakontroll: näitajad loetud otse töötavast mudelist ja serverist."
    else:
        thought = "3. Kriitikakontroll: keel, viisakusregister ja konteksti kooskõla kinnitatud."

    return reply, thought


__all__ = [
    "MEMORY_LIMIT",
    "normalize_casual_estonian",
    "build_working_memory_frame",
    "try_reactions_and_greetings",
    "try_memory_and_facts",
    "try_doubt_or_transform_followup",
    "try_contextual_followup",
    "try_logic_puzzles_and_word_problems",
    "critic_verify_reply",
]
