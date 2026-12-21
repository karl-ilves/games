"""
Deep Cognitive Reasoning, Working Memory & Tool Orchestration Engine for Playard Game AI 1.1.
Executes:
  1. Perception & Language Continuity + Typo Repair
  2. 15-Message Working Memory Reconstruction (Facts, Topics, Math State, Actions)
  3. Multi-Expert Solvers (Symbolic Math/Algebra/Sequences, Logic/Riddles, Self-Introspection,
     Playard 3D Studio, Coding, Live Wikipedia Reading Comprehension)
  4. 2-Layer Causal Transformer Synthesis + Internal Critic Verification + Online Learning.
"""
import datetime
import re
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from creative_and_code import try_coding_and_planning, try_playard_assistant
from knowledge_researcher import (
    try_live_research_qa,
    try_self_and_system_introspection,
    try_time_tool,
    try_web_and_weather_tools,
)
from language_nlu import detect_language, normalize_text, stem_word
from math_solver import try_solve_math
from reasoning_engine import (
    MEMORY_LIMIT,
    build_working_memory_frame,
    critic_verify_reply,
    try_contextual_followup,
    try_doubt_or_transform_followup,
    try_logic_puzzles_and_word_problems,
    try_memory_and_facts,
    try_reactions_and_greetings,
)
from reasoning_synthesizer import (
    try_compare_concepts,
    try_creative_writer,
    try_practical_or_economic_synthesis,
    try_topic_followup,
)
from transformer_engine import PlayardTransformer


def _extract_action_record(cand: Dict[str, Any]) -> Dict[str, Any]:
    act: Dict[str, Any] = {
        "tool": cand.get("tool", "reasoning"),
        "summary": cand.get("summary", ""),
    }
    for key in ("value", "expression", "result", "op_template", "verify_check", "title", "topic", "rate", "hours", "unit"):
        if key in cand and cand[key] is not None:
            act[key] = cand[key]
    return act


def _build_neural_context(msg: str, memory: List[Dict[str, Any]]) -> str:
    parts: List[str] = []
    for turn in memory[-4:]:
        r = "user" if turn.get("role") == "User" else "ai"
        t = (turn.get("text") or "").replace("\n", " ").strip()
        if len(t) <= 120:
            parts.append(f"{r} : {t} \n")
    parts.append(f"user : {msg} \n ai :")
    return " ".join(parts)


def run_gemini_cycle(
    prompt_text: str,
    memory: List[Dict[str, Any]],
    transformer: PlayardTransformer,
) -> Tuple[str, str, List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Execute full cognitive pipeline and return (reply, thought_text, actions, updated_memory)."""
    msg = prompt_text.strip()
    lang = detect_language(msg, memory)
    is_et = (lang == "et")
    norm = normalize_text(msg, repair_typos=True)
    frame = build_working_memory_frame(memory)

    thoughts: List[str] = [
        f"1. Tajun sisendit (keel: {'eesti' if is_et else 'inglise'}, normitud: `{norm[:60]}`)"
        + (f" ning laadin {MEMORY_LIMIT}-sõnumilisest mälust ({len(memory)}/{MEMORY_LIMIT}, aktiivne teema: `{frame['active_topic']}`)." if frame.get("active_topic") else f" ning kontrollin mälu ({len(memory)}/{MEMORY_LIMIT}).")
    ]
    actions: List[Dict[str, Any]] = []
    chosen: Optional[Dict[str, Any]] = None
    allow_online_learn = False

    # Run ordered multi-expert cognitive stages
    stages = [
        lambda: try_memory_and_facts(msg, memory, frame, transformer, is_et),
        lambda: try_reactions_and_greetings(msg, frame, is_et),
        lambda: try_doubt_or_transform_followup(msg, memory, frame, transformer, is_et),
        lambda: try_contextual_followup(msg, memory, frame, is_et),
        lambda: try_topic_followup(msg, memory, frame, is_et),
        lambda: try_time_tool(msg, is_et),
        lambda: try_solve_math(msg, memory, is_et),
        lambda: try_logic_puzzles_and_word_problems(msg, is_et),
        lambda: try_self_and_system_introspection(msg, transformer, len(memory), is_et),
        lambda: try_web_and_weather_tools(msg, frame, is_et),
        lambda: try_compare_concepts(msg, is_et),
        lambda: try_creative_writer(msg, is_et),
        lambda: try_playard_assistant(msg, is_et),
        lambda: try_coding_and_planning(msg, is_et),
        lambda: try_practical_or_economic_synthesis(msg, is_et),
        lambda: try_live_research_qa(msg, frame, is_et),
    ]

    for stage_fn in stages:
        chosen = stage_fn()
        if chosen:
            break

    # Final Neural + Semantic Synthesis stage
    if not chosen:
        known_ratio = transformer.known_token_ratio(norm)
        standalone_prompt = f"user : {norm} \n ai :"
        ctx_prompt = _build_neural_context(norm, memory)
        r1, c1 = transformer.generate_with_confidence(standalone_prompt, max_tokens=28, temperature=0.22, top_k=2)
        if memory:
            r2, c2 = transformer.generate_with_confidence(ctx_prompt, max_tokens=28, temperature=0.22, top_k=2)
            neural_reply, avg_conf = (r2, c2) if (c2 > c1 + 0.05 and len(r2) >= 8) else (r1, c1)
        else:
            neural_reply, avg_conf = r1, c1
        real_words = [w for w in re.findall(r"[a-zõäöü]+", neural_reply.lower()) if len(w) >= 2]
        has_stray_char = bool(re.search(r"(?:^|\s)[a-zõäöü][,.:;!?]?(?=\s|$)", neural_reply.lower()))
        neural_lang_ok = (detect_language(neural_reply) == lang) if len(real_words) >= 3 else False

        if neural_lang_ok and not has_stray_char and known_ratio >= 0.72 and avg_conf >= 0.72 and len(neural_reply) >= 12:
            neural_reply = re.sub(r"([.!?]\s+)([a-zõäöü])", lambda m: m.group(1) + m.group(2).upper(), neural_reply)
            chosen = {
                "tool": "neural_transformer",
                "summary": f"{getattr(transformer, 'n_layers', 2)}L-Transformer (conf={int(avg_conf * 100)}%, vocab_match={int(known_ratio * 100)}%)",
                "thought": f"2. Käivitan {getattr(transformer, 'n_layers', 2)}-kihilise Causal Transformeri (tuntud tüvesid {int(known_ratio * 100)}%, kindlus {int(avg_conf * 100)}%).",
                "reply": neural_reply,
            }
            allow_online_learn = True
        else:
            topic_words = [
                w for w in re.findall(r"[a-zõäöü0-9-]+", norm)
                if len(w) >= 3 and w not in ("mis", "kes", "miks", "kuidas", "kas", "palun", "what", "why", "how", "the", "are", "you")
            ]
            topic_label = ", ".join(topic_words[:3]) if topic_words else msg[:40]
            reply = (
                f"Sain sõnumi kätte (*\"{msg}\"*), kuid see jäi veidi lahtiseks. "
                f"Öelge palun ühe lausega, kas soovite selle kohta **veebiotsingut** (`otsi netist ...`), **arvutust**, **ilmaennustust** või **selgitust**?"
                if is_et
                else (
                    f"I read your message (*\"{msg}\"*), though I'm not completely sure what angle you'd like — "
                    f"let me know if you want a **web search** (`search web ...`), **calculation**, **weather**, or a **brief explanation**!"
                )
            )
            chosen = {
                "tool": "reasoning_clarify",
                "topic": topic_label,
                "summary": f"Focused clarification on '{topic_label[:28]}'",
                "thought": f"2. Analüüsin võtmesõnu (`{topic_label}`; mudeli kindlus {int(avg_conf * 100)}%) ja väldin umbes oletamist.",
                "reply": reply,
            }

    if chosen.get("thought"):
        thoughts.append(chosen["thought"])

    reply, critic_thought = critic_verify_reply(msg, chosen, is_et)
    thoughts.append(critic_thought)
    thoughts.append(f"4. Uuendan {MEMORY_LIMIT}-sõnumilist töömälu ja tegevusjälge.")
    actions.append(_extract_action_record(chosen))

    # Gentle verified online learning for clean everyday conversational turns
    if allow_online_learn and len(msg) <= 120 and len(reply) <= 140 and "*" not in reply and "```" not in reply:
        transformer.train_on_text(f"user : {norm} \n ai : {reply} \n", epochs=1, max_steps=14, lr_scale=0.14)

    now_iso = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).strftime("%H:%M:%S")
    updated = list(memory)
    updated.append({
        "role": "User",
        "text": msg,
        "ts": now_iso,
        "meta": {"lang": lang},
    })
    updated.append({
        "role": "AI",
        "text": reply,
        "thought": "\n".join(thoughts),
        "actions": actions,
        "ts": now_iso,
        "meta": {
            "lang": lang,
            "topic": chosen.get("topic") or frame.get("active_topic"),
        },
    })
    updated = updated[-MEMORY_LIMIT:]
    return reply, "\n".join(thoughts), actions, updated
