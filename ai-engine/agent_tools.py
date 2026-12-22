"""
Deep Cognitive Reasoning, Working Memory & Tool Orchestration Engine for Playard Game AI 1.1.
Executes:
  1. Perception & Language Continuity + Typo Repair
  2. 60-Message Working Memory Reconstruction (Facts, Topics, Math State, Actions)
  3. Multi-Clause Decomposer + Multi-Expert Solvers (Applied Science/Finance/FX,
     Symbolic Math/Algebra/Sequences, Logic/Decisions, Live Research, Code Brain)
  4. 2-Layer Causal Transformer Synthesis + Internal Critic Verification + Online Learning.
"""
import datetime
import re
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from creative_and_code import try_coding_and_planning, try_playard_assistant
from gemini_synthesizer import try_gemini_deep_synthesis, try_open_question_fallback
from genius_brain import try_genius_brain
from knowledge_researcher import (
    try_live_research_qa,
    try_self_and_system_introspection,
    try_time_tool,
    try_web_and_weather_tools,
)
from language_nlu import WORLD_LANG_LABELS_ET, detect_language, normalize_text, stem_word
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
from variation_bank import fingerprint_text, generate_clarify_reply
from web_tools import detect_world_language_remote, translate_preserving_markdown, translate_text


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


def _run_single_expert(
    clause: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    transformer: PlayardTransformer,
    is_et: bool,
    allow_greet_strip: bool = True,
) -> Optional[Dict[str, Any]]:
    stages = [
        lambda: try_memory_and_facts(clause, memory, frame, transformer, is_et),
        lambda: try_reactions_and_greetings(clause, frame, is_et),
        lambda: try_doubt_or_transform_followup(clause, memory, frame, transformer, is_et),
        lambda: try_contextual_followup(clause, memory, frame, is_et),
        lambda: try_topic_followup(clause, memory, frame, is_et),
        lambda: try_genius_brain(clause, frame, is_et),
        lambda: try_time_tool(clause, is_et),
        lambda: try_solve_math(clause, memory, is_et),
        lambda: try_logic_puzzles_and_word_problems(clause, is_et),
        lambda: try_self_and_system_introspection(clause, transformer, len(memory), is_et),
        lambda: try_web_and_weather_tools(clause, frame, is_et),
        lambda: try_compare_concepts(clause, is_et),
        lambda: try_creative_writer(clause, is_et, memory=memory),
        lambda: try_playard_assistant(clause, is_et),
        lambda: try_coding_and_planning(clause, is_et),
        lambda: try_gemini_deep_synthesis(clause, memory, frame, is_et),
        lambda: try_practical_or_economic_synthesis(clause, is_et),
        lambda: try_live_research_qa(clause, frame, is_et),
    ]
    for stage_fn in stages:
        res = stage_fn()
        if res:
            return res

    # If user combined a greeting + request without punctuation separation ("tšau mida teeme", "tere mis ilm on")
    if allow_greet_strip:
        m_greet = re.match(
            r"^(tere(?:\s+hommikust|\s+päevast|\s+õhtust)?|t[sš]au(?:ki)?|[sš]au|hei+|tervist|jou+|hi|hello|hey)\b[.,!?\s]+(.+)$",
            clause.strip(),
            re.IGNORECASE,
        )
        if m_greet:
            greet_raw = m_greet.group(1).strip()
            rest = m_greet.group(2).strip()
            if len(rest) >= 2 and rest.lower().strip(" ?!.") not in ("seal", "taas", "ka", "palun", "ai", "playard", "there", "again", "everyone"):
                sub = _run_single_expert(rest, memory, frame, transformer, is_et, allow_greet_strip=False)
                if sub:
                    g_lbl = greet_raw[:1].upper() + greet_raw[1:].lower()
                    if sub.get("tool") not in ("conversation_greeting", "conversation_banter"):
                        sub = dict(sub)
                        sub["reply"] = f"👋 {g_lbl}! {sub['reply']}"
                    return sub
    return None


def _try_compound_clauses(
    msg: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    transformer: PlayardTransformer,
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    low = msg.lower().strip()
    # Never break single cohesive comparisons, logic chains, debates, or word problems
    cohesive_guards = (
        "mis vahe on", "erinevus", "võrdle", "compare", "kumb on", "kas valida",
        "mul on", "ostan", "jagan", "kõik ", "pikem kui", "suurem kui", "vanem kui",
        "rohkem kui", "maksavad kokku", "koos on", "pead", "jalga", "kiirustega",
        "allahindlus", "intress", "pindala", "ümbermõõt", "kolmnurk", "ristkülik",
        "keskmine", "statistika", "plussid", "miinused", "pros and cons",
        "mis juhtuks", "what if", "suurim ühistegur", "vähim ühiskordne", "```",
    )
    if any(g in low for g in cohesive_guards):
        return None
    if low.count("=") >= 2:
        return None
    if "\n" in msg and any(tok in msg for tok in ("def ", "function ", "class ", "for ", "while ", "if ", "return ", "print(", "console.log", "const ", "let ")):
        return None
    # Strip trailing conversational banter like "tere. lollpea" stays single
    if "lollpea" in low or "tobu" in low or "idioot" in low:
        return None

    raw_parts: List[str] = []
    if re.search(r"[;?\n]", msg) or re.search(r"(?<=[a-zõäöüA-ZÕÄÖÜ!?])\.\s+\S+|!\s+[a-zõäöüA-ZÕÄÖÜ]{3,}", msg):
        raw_parts = [p.strip() for p in re.split(r"(?<=[a-zõäöüA-ZÕÄÖÜ!?])\.\s+|(?<=[!?])\s+|[;\n]+", msg) if len(p.strip()) >= 3]
    else:
        raw_parts = [msg.strip()]

    # Expand ' ja ' / ' and ' within parts when right side looks like a distinct question or calculation
    parts: List[str] = []
    q_markers = ("mis", "kes", "palju", "kui", "mitu", "millal", "miks", "kuidas", "lahenda", "kirjuta", "arvuta", "otsi", "what", "who", "how", "solve", "write")
    for p in raw_parts:
        m_ja = re.split(r"\s+(?:ja|ning|and)\s+", p, maxsplit=1, flags=re.IGNORECASE)
        if len(m_ja) == 2 and len(m_ja[0].strip()) >= 5 and len(m_ja[1].strip()) >= 5 and (any(m in m_ja[1].lower() for m in q_markers) or re.search(r"\d", m_ja[1])):
            parts.extend([m_ja[0].strip(), m_ja[1].strip()])
        else:
            parts.append(p)
        if len(parts) >= 3:
            break
    parts = parts[:3]

    if len(parts) < 2:
        return None

    results: List[Dict[str, Any]] = []
    for p in parts:
        res = _run_single_expert(p, memory, frame, transformer, is_et)
        if not res or res.get("tool") == "reasoning_clarify":
            return None
        results.append(res)

    if len(results) == 2 and results[0].get("tool") == "conversation_greeting":
        g_word = parts[0].strip(" .!?")
        g_clean = g_word[:1].upper() + g_word[1:].lower()
        combined_reply = f"👋 {g_clean}! {results[1]['reply']}"
        main_res = results[1]
    else:
        combined_reply = "\n\n".join(f"**{idx + 1})** {r['reply']}" for idx, r in enumerate(results))
        main_res = results[-1] if results[0].get("tool") == "conversation_greeting" else results[0]

    return {
        "tool": main_res.get("tool", "compound_reasoning"),
        "topic": results[-1].get("topic") or main_res.get("topic"),
        "title": results[-1].get("title") or main_res.get("title"),
        "value": results[-1].get("value") if results[-1].get("value") is not None else main_res.get("value"),
        "result": results[-1].get("result") if results[-1].get("result") is not None else main_res.get("result"),
        "rate": results[-1].get("rate") or main_res.get("rate"),
        "hours": results[-1].get("hours") or main_res.get("hours"),
        "summary": "Compound (" + " + ".join(r.get("tool", "") for r in results) + ")",
        "thought": f"2. Jaotasin liitküsimuse {len(results)} iseseisvaks osaks (`{'` + `'.join(p[:22] for p in parts)}`) ja lahendasin kõik järgemööda.",
        "reply": combined_reply,
    }


def run_gemini_cycle(
    prompt_text: str,
    memory: List[Dict[str, Any]],
    transformer: PlayardTransformer,
) -> Tuple[str, str, List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Execute full cognitive pipeline and return (reply, thought_text, actions, updated_memory)."""
    msg = prompt_text.strip()
    lang = detect_language(msg, memory)
    if lang == "unknown":
        det = detect_world_language_remote(msg)
        if det:
            lang = det
        else:
            lang = next(
                (t.get("meta", {}).get("lang") for t in reversed(memory[-4:]) if t.get("meta", {}).get("lang") not in (None, "unknown")),
                "et",
            )

    is_et = (lang == "et")
    is_foreign = lang not in ("et", "en")
    lang_lbl = WORLD_LANG_LABELS_ET.get(lang, lang)
    frame = build_working_memory_frame(memory)

    # Pure bare imperative switch to any world language ("räägi soome keeles", "speak spanish")
    if is_foreign and re.match(
        r"^(?:räägi|vasta|kirjuta|speak|answer|reply\s+in|write\s+in|in|auf|en|parle|puhu)\s+[a-zõäöüšžñçáéíóú -]{3,24}$",
        msg.lower().strip(" ?!."),
    ):
        ack_en = "Sure! From now on I will understand and reply in your language. What would you like to talk about or ask?"
        ack_tr, _ = translate_text(ack_en, "en", lang)
        now_iso = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).strftime("%H:%M:%S")
        thoughts_sw = [
            f"1. Tuvastasin keelelülituse: `{lang_lbl}` (`{lang}`).",
            f"2. Kinnitan keelevahetuse keeles `{lang}`.",
            "3. Kriitikakontroll: keel ja viisakusregister kinnitatud.",
            f"4. Uuendan {MEMORY_LIMIT}-sõnumilist töömälu ja tegevusjälge.",
        ]
        acts_sw = [{"tool": "language_nlu", "summary": f"Switched conversation language to {lang}"}]
        updated_sw = (list(memory) + [
            {"role": "User", "text": msg, "ts": now_iso, "meta": {"lang": lang}},
            {"role": "AI", "text": ack_tr, "thought": "\n".join(thoughts_sw), "actions": acts_sw, "ts": now_iso, "meta": {"lang": lang, "topic": frame.get("active_topic")}},
        ])[-MEMORY_LIMIT:]
        return ack_tr, "\n".join(thoughts_sw), acts_sw, updated_sw

    if is_foreign:
        work_msg, _ = translate_text(msg, lang, "en")
        work_msg = work_msg or msg
        work_mem = [
            dict(m, text=(m.get("meta") or {}).get("en_text") or m.get("text"))
            for m in memory
        ]
        work_frame = build_working_memory_frame(work_mem)
        work_is_et = False
        norm = normalize_text(work_msg, repair_typos=False)
        thoughts: List[str] = [
            f"1. Tajun sisendit (keel: {lang_lbl} [`{lang}`], tõlgitud töökeelde `en`: `{work_msg[:55]}`)"
            + (f" ning laadin mälust ({len(memory)}/{MEMORY_LIMIT}, aktiivne teema: `{work_frame['active_topic']}`)." if work_frame.get("active_topic") else f" ning kontrollin mälu ({len(memory)}/{MEMORY_LIMIT}).")
        ]
    else:
        work_msg = msg
        work_mem = memory
        work_frame = frame
        work_is_et = is_et
        norm = normalize_text(msg, repair_typos=True)
        thoughts = [
            f"1. Tajun sisendit (keel: {'eesti' if is_et else 'inglise'}, normitud: `{norm[:60]}`)"
            + (f" ning laadin {MEMORY_LIMIT}-sõnumilisest mälust ({len(memory)}/{MEMORY_LIMIT}, aktiivne teema: `{frame['active_topic']}`)." if frame.get("active_topic") else f" ning kontrollin mälu ({len(memory)}/{MEMORY_LIMIT}).")
        ]

    actions: List[Dict[str, Any]] = []
    chosen: Optional[Dict[str, Any]] = _try_compound_clauses(work_msg, work_mem, work_frame, transformer, work_is_et)
    allow_online_learn = False

    if not chosen:
        chosen = _run_single_expert(work_msg, work_mem, work_frame, transformer, work_is_et)

    # Final Neural + Semantic Synthesis stage
    if not chosen:
        known_ratio = transformer.known_token_ratio(norm)
        standalone_prompt = f"user : {norm} \n ai :"
        ctx_prompt = _build_neural_context(norm, work_mem)
        r1, c1 = transformer.generate_with_confidence(standalone_prompt, max_tokens=28, temperature=0.35, top_k=3)
        if work_mem:
            r2, c2 = transformer.generate_with_confidence(ctx_prompt, max_tokens=28, temperature=0.35, top_k=3)
            neural_reply, avg_conf = (r2, c2) if (c2 > c1 + 0.05 and len(r2) >= 8) else (r1, c1)
        else:
            neural_reply, avg_conf = r1, c1
        real_words = [w for w in re.findall(r"[a-zõäöü]+", neural_reply.lower()) if len(w) >= 2]
        has_stray_char = bool(re.search(r"(?:^|\s)[a-zõäöü][,.:;!?]?(?=\s|$)", neural_reply.lower()))
        neural_lang_ok = (detect_language(neural_reply) == ("et" if work_is_et else "en")) if len(real_words) >= 3 else False

        if neural_lang_ok and not has_stray_char and known_ratio >= 0.72 and avg_conf >= 0.72 and len(neural_reply) >= 12:
            neural_reply = re.sub(r"([.!?]\s+)([a-zõäöü])", lambda m: m.group(1) + m.group(2).upper(), neural_reply)
            chosen = {
                "tool": "neural_transformer",
                "summary": f"{getattr(transformer, 'n_layers', 2)}L-Transformer (conf={int(avg_conf * 100)}%, vocab_match={int(known_ratio * 100)}%)",
                "thought": f"2. Käivitan {getattr(transformer, 'n_layers', 2)}-kihilise Causal Transformeri (tuntud tüvesid {int(known_ratio * 100)}%, kindlus {int(avg_conf * 100)}%).",
                "reply": neural_reply,
            }
            allow_online_learn = not is_foreign
        else:
            open_res = try_open_question_fallback(work_msg, work_mem, work_frame, work_is_et)
            if open_res:
                chosen = open_res
            else:
                topic_words = [
                    w for w in re.findall(r"[a-zõäöü0-9-]+", norm)
                    if len(w) >= 3 and w not in ("mis", "kes", "miks", "kuidas", "kas", "palun", "what", "why", "how", "the", "are", "you")
                ]
                topic_label = ", ".join(topic_words[:3]) if topic_words else work_msg[:40]
                seen_fps = {fingerprint_text(m.get("text") or "") for m in work_mem if m.get("role") == "AI"}
                reply = generate_clarify_reply(work_msg, topic_label, work_is_et, seen_fps)
                chosen = {
                    "tool": "reasoning_clarify",
                    "topic": topic_label,
                    "summary": f"Focused clarification on '{topic_label[:28]}'",
                    "thought": f"2. Analüüsin võtmesõnu (`{topic_label}`; mudeli kindlus {int(avg_conf * 100)}%) ja genereerin suunava vastuse.",
                    "reply": reply,
                }

    if chosen.get("thought"):
        thoughts.append(chosen["thought"])

    reply, critic_thought = critic_verify_reply(work_msg, chosen, work_is_et, memory=work_mem)
    en_reply_for_mem = reply
    if is_foreign:
        reply_tr, did_tr_out = translate_preserving_markdown(reply, "en", lang)
        if did_tr_out and reply_tr:
            reply = reply_tr
            critic_thought = f"3. Kriitikakontroll: loogika ja vorming kontrollitud ning vastus tõlgitud keelde `{lang}`."

    thoughts.append(critic_thought)
    thoughts.append(f"4. Uuendan {MEMORY_LIMIT}-sõnumilist töömälu ja tegevusjälge.")
    actions.append(_extract_action_record(chosen))

    # Gentle verified online learning for clean everyday conversational turns (et/en)
    if not is_foreign and allow_online_learn and len(msg) <= 120 and len(reply) <= 140 and "*" not in reply and "```" not in reply:
        transformer.train_on_text(f"user : {norm} \n ai : {reply} \n", epochs=1, max_steps=14, lr_scale=0.14)

    now_iso = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).strftime("%H:%M:%S")
    user_meta: Dict[str, Any] = {"lang": lang}
    ai_meta: Dict[str, Any] = {
        "lang": lang,
        "topic": chosen.get("topic") or work_frame.get("active_topic"),
    }
    if is_foreign:
        user_meta["en_text"] = work_msg
        ai_meta["en_text"] = en_reply_for_mem

    updated = list(memory)
    updated.append({
        "role": "User",
        "text": msg,
        "ts": now_iso,
        "meta": user_meta,
    })
    updated.append({
        "role": "AI",
        "text": reply,
        "thought": "\n".join(thoughts),
        "actions": actions,
        "ts": now_iso,
        "meta": ai_meta,
    })
    updated = updated[-MEMORY_LIMIT:]
    return reply, "\n".join(thoughts), actions, updated
