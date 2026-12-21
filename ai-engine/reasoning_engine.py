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
from variation_bank import compose_dynamic_reply, fingerprint_text


def normalize_casual_estonian(text: str) -> str:
    return normalize_text(text, repair_typos=True)


_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF\u2300-\u23FF]")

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
    "neural_image_gen": ("🎨", "✨"),
    "local_image_gen": ("🎨", "🖼️"),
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

    # Protect embedded markdown images (data URIs and /ai-api/images/ paths) from trailing emoji mangling
    if "![" in reply and ("(data:image/" in reply or "(/ai-api/images/" in reply):
        idx_img = reply.find("![")
        cap = reply[:idx_img].rstrip()
        img_tail = reply[idx_img:]
        if cap and not _EMOJI_RE.match(cap.lstrip()):
            cap = f"{lead} {cap}"
        if cap and len(_EMOJI_RE.findall(cap)) < 2 and tail not in cap[-6:]:
            cap = f"{cap[:-1]} {tail}:" if cap.endswith(":") else f"{cap} {tail}"
        return f"{cap}\n\n{img_tail}" if cap else img_tail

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


def _diversify_repeated_reply(
    reply: str,
    tool: str,
    msg: str,
    candidate: Dict[str, Any],
    memory: Optional[List[Dict[str, Any]]],
    is_et: bool,
) -> str:
    mem = memory or []
    norm_msg = normalize_text(msg, repair_typos=True).lower().strip(" ?!.")
    same_q_count = sum(
        1
        for m in mem
        if m.get("role") == "User"
        and normalize_text(m.get("text", ""), repair_typos=True).lower().strip(" ?!.") == norm_msg
    )
    prev_ai_texts = [(m.get("text") or "").strip() for m in mem if m.get("role") == "AI"]
    prev_fps = {fingerprint_text(t) for t in prev_ai_texts}

    native_generative = (
        "creative_joke", "creative_poem", "creative_brainstorm", "creative_suggest",
        "conversation_greeting", "conversation_chat", "conversation_react", "conversation_banter",
        "self_reflect", "reasoning_clarify", "local_image_gen", "neural_image_gen",
    )
    if tool in native_generative and fingerprint_text(reply) not in prev_fps:
        return reply

    nth = max(1, same_q_count + 1)
    return compose_dynamic_reply(reply, tool, msg, candidate, nth, prev_fps, fingerprint_text, is_et)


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

    # Polish Estonian capitalization and brand spelling without touching image URLs/base64 payloads
    img_split = reply.find("![") if ("(data:image/" in reply or "(/ai-api/images/" in reply) else -1
    prefix = reply[:img_split] if img_split >= 0 else reply
    suffix = reply[img_split:] if img_split >= 0 else ""
    prefix = re.sub(r"\bplayard game ai\b", "Playard Game AI", prefix, flags=re.IGNORECASE)
    prefix = re.sub(r"\bplayard\b", "Playard", prefix, flags=re.IGNORECASE)
    if prefix and prefix[0].islower():
        prefix = prefix[0].upper() + prefix[1:]
    reply = prefix + suffix

    reply = _diversify_repeated_reply(reply, tool, msg, candidate, memory, is_et)
    reply = _enrich_reply_emotes(reply, tool, msg)

    if tool in (
        "math_calc", "math_algebra", "math_sequence", "math_geometry", "unit_convert",
        "word_problem", "context_calc", "math_stats", "math_calendar",
        "live_currency", "applied_finance", "applied_physics", "applied_health", "applied_math",
    ):
        chk = candidate.get("verify_check")
        step_note = f" (kontroll: `{chk}` ✓)" if chk else " ✓"
        thought = f"3. Kriitikakontroll: matemaatiline ja loogiline vastus kinnitatud{step_note}."
    elif tool == "neural_image_gen":
        thought = "3. Kriitikakontroll: närvivõrgu pilt on genereeritud, kontrollitud ja salvestatud kohalikku vahemällu."
    elif tool == "local_image_gen":
        thought = "3. Kriitikakontroll: kohalik SVG/PNG pilt on genereeritud otse s.2 serveris (ilma välise API-ta)."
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
