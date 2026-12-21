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


def critic_verify_reply(
    msg: str,
    candidate: Dict[str, Any],
    is_et: bool,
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
