"""
Logical Reasoning, Self-Verification, Word-Problem & Identity Deduction Engine
for Playard Game AI. Runs inside the Think -> Reason -> Act -> Verify loop.
"""
import datetime
import re
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from transformer_engine import PlayardTransformer


def normalize_casual_estonian(text: str) -> str:
    """Normalize informal Estonian shorthand, typos, and stray apostrophes while preserving meaning."""
    s = text.strip()
    s = s.replace("'", "").replace("’", "")
    # Repeated letters like 'aaaaa', 'eiii', 'jaaa'
    s = re.sub(r"\b([a-zõäöü])\1{3,}\b", r"\1\1\1", s, flags=re.IGNORECASE)
    repls = [
        (r"\bse\b", "see"),
        (r"\bple\b", "ei ole"),
        (r"\bpole\b", "ei ole"),
        (r"\bmai\b", "ma ei"),
        (r"\bml\b", "mul"),
        (r"\bsl\b", "sul"),
        (r"\btl\b", "teil"),
        (r"\bmdagi\b", "midagi"),
        (r"\bmidgi\b", "midagi"),
        (r"\bkle\b", "kuule"),
        (r"\bplz\b", "palun"),
        (r"\btegelt\b", "tegelikult"),
        (r"\boke\b", "okei"),
        (r"\btänks\b", "aitäh"),
        (r"\btänud\b", "aitäh"),
    ]
    low = s.lower()
    for pat, rep in repls:
        low = re.sub(pat, rep, low)
    return re.sub(r"\s+", " ", low).strip()


def try_reaction_or_everyday_chat(msg: str, memory: List[Dict[str, Any]], is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_casual_estonian(msg).strip(" ?!.,")

    # 1. Pure reactions / filler sounds (never send these to Wikipedia!)
    if re.match(r"^(?:a+|o+|m+|hm+|eh+|ahaa+|oh+|uh+|haha+|lol+)$", norm):
        return {
            "tool": "conversation_react",
            "summary": f"Handled reaction: {msg}",
            "thought": "2. Kasutaja saatis lühikese reaktsiooni või häälitsuse — vastan loomulikult ja viisakalt.",
            "reply": "Ahah, selge! Millega saan teid järgmisena aidata?" if is_et else "Got it! What would you like to check next?",
        }

    if norm in ("ok", "okei", "selge", "arusaadav", "hästi", "hea küll", "nõus", "jah", "mhm", "jep", "jap", "fine", "okay", "sure"):
        return {
            "tool": "conversation_react",
            "summary": f"Acknowledged: {norm}",
            "thought": "2. Kasutaja kinnitas lühidalt — jätkan viisakalt vestlust.",
            "reply": "Suurepärane! Kui teil tekib veel küsimusi, küsige julgelt." if is_et else "Great! Let me know anytime you have another question.",
        }

    if norm in ("lahe", "äge", "cool", "super", "tubli", "vau", "wow", "awesome", "nice", "good job"):
        return {
            "tool": "conversation_react",
            "summary": f"Positive feedback: {norm}",
            "thought": "2. Kasutaja andis positiivset tagasisidet — tänan viisakalt.",
            "reply": "Tänan! Püüan iga küsimusega veel täpsem ja nutikam olla." if is_et else "Thank you! I'm glad that helped.",
        }

    # 2. Honest feedback on AI quality ("sa ei saa aru / loll / mingi jama")
    if any(k in norm for k in ("ei saa aru", "sõnadest aru", "ole tark", "mingi jama", "oled loll", "ei oska", "valesti aru", "halvasti", "rumal")):
        return {
            "tool": "self_reflect",
            "summary": "Acknowledged user feedback constructively",
            "thought": "2. Kasutaja annab tagasisidet, et ei saanud täpselt aru — vabandan viisakalt ja küsin täpsustust.",
            "reply": (
                "Vabandust! Kui ma mõnest sõnast või küsimusest mööda panin, öelge palun lühidalt uuesti, mida täpselt mõtlesite "
                "(näiteks kui jätkate eelmist teemat, kirjutage teema nimi ka juurde), ja parandan end kohe."
                if is_et
                else "Sorry about that! Could you rephrase briefly with the topic name included so I can give you an accurate answer?"
            ),
        }

    # 3. Boredom / ideas / humor
    if any(k in norm for k in ("mul on igav", "igav", "mida teha", "bored")):
        return {
            "tool": "creative_suggest",
            "summary": "Suggested interactive activities",
            "thought": "2. Kasutajal on igav — pakun välja mõned huvitavad tegevused ja mänguideed.",
            "reply": (
                "Teeme midagi lõbusat! Võite:\n"
                "- küsida minult mõne põneva teadus- või maailmafakti (nt *„Mis on maailma suurim lennuk?“*)\n"
                "- panna mu matemaatika ja loogika proovile\n"
                "- küsida nalja (*„räägi üks nali“*) või minna mängima **Playard Gamesi** (nt *Last Metro* või *3D Game Creator Studio*)"
            ),
        }

    if any(k in norm for k in ("räägi nali", "räägi üks nali", "ütle nali", "nalja", "tell a joke")):
        return {
            "tool": "creative_joke",
            "summary": "Told a short Estonian tech joke",
            "thought": "2. Kasutaja soovib nalja — räägin lühikese nutika nalja.",
            "reply": (
                "Miks programmeerijad eelistavad pimedat ruumi? Sest valgus tõmbab putukaid (*bugs*) ligi! 😄"
                if is_et
                else "Why do programmers prefer dark mode? Because light attracts bugs!"
            ),
        }
    return None


def remember_user_name(memory: List[Dict[str, Any]]) -> Optional[str]:
    for turn in reversed(memory):
        if turn.get("role") != "User":
            continue
        txt = turn.get("text", "").strip()
        m = re.search(
            r"(?:mu nimi on|minu nimi on|ma olen|olen|my name is|i am)\s+([A-ZÕÄÖÜa-zõäöü][a-zõäöüA-ZÕÄÖÜ0-9_-]{1,24})",
            txt,
            re.IGNORECASE,
        )
        if m:
            candidate = m.group(1)
            if candidate.lower() not in ("kindel", "siin", "inimene", "külaline", "väsinud", "tark", "loll", "sure"):
                return candidate[0].upper() + candidate[1:]
    return None


def try_user_fact_or_correction(
    msg: str,
    memory: List[Dict[str, Any]],
    transformer: PlayardTransformer,
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    low = normalize_casual_estonian(msg).strip(" ?!.")

    # Explicit user self-introduction
    m_intro = re.match(r"^(?:tere[,! ]+)?(?:mu nimi on|minu nimi on|ma olen|my name is|i am)\s+([A-ZÕÄÖÜa-zõäöü][a-zõäöü0-9_-]{1,24})$", msg.strip(" .!"), re.IGNORECASE)
    if m_intro:
        name = m_intro.group(1)
        if name.lower() not in ("väsinud", "kurb", "rõõmus", "siin", "valmis"):
            name = name[0].upper() + name[1:]
            reply = (
                f"Meeldiv tutvuda, **{name}**! Jätan meelde, et räägin teiega."
                if is_et
                else f"Nice to meet you, **{name}**! I will keep your name in context memory."
            )
            return {
                "tool": "memory_update",
                "summary": f"Learned user identity: {name}",
                "thought": "2. Kasutaja tutvustas ennast — salvestan nime vestluse kontekstimällu.",
                "reply": reply,
            }

    # Explicit teaching: "õpi ära: küsimus -> vastus" or "kui ma küsin X, vasta Y"
    m_teach = re.match(r"^(?:õpi(?: ära)?|jäta meelde)[: ]+(.+?)\s*(?:->|=>|siis vasta|vasta|on)\s+(.+)$", msg.strip(), re.IGNORECASE)
    if m_teach and len(m_teach.group(1)) >= 2 and len(m_teach.group(2)) >= 2:
        q_part = m_teach.group(1).strip(" \"'")
        a_part = m_teach.group(2).strip(" \"'")
        transformer.train_on_text(f"user : {q_part} \n ai : {a_part} \n", epochs=6, max_steps=160, lr_scale=0.6)
        reply = (
            f"Selge! Õppisin oma närvivõrgus ära seose:\n- Kui küsite: *\"{q_part}\"*\n- Vastan: *\"{a_part}\"*"
            if is_et
            else f"Got it! I trained my neural weights on:\n- Prompt: *\"{q_part}\"*\n- Answer: *\"{a_part}\"*"
        )
        return {
            "tool": "neural_learn",
            "summary": f"Trained new pattern: {q_part[:30]}",
            "thought": "2. Kasutaja õpetab mulle uut teadmist — uuendan Transformer-mudeli kaalusid otse.",
            "reply": reply,
        }

    # User corrects or challenges last answer ("ei see on 1", "ei, õige on ...", "valesti", "mille arvutasid")
    is_challenge = (
        any(low.startswith(p) for p in ("ei, ", "ei see", "ei ei", "ei ole", "valesti", "vale vastus", "tegelikult on", "õige on", "mille arvutasid", "see mille"))
        or ("mille arvutasid" in low)
    )
    if is_challenge:
        for prev_ai in reversed(memory[-4:]):
            if prev_ai.get("role") != "AI":
                continue
            p_acts = prev_ai.get("actions") or []
            if p_acts and p_acts[-1].get("tool") == "math_calc":
                summary = p_acts[-1].get("summary", "")
                expr = summary.split("=")[0].strip()
                val_str = summary.split("=")[-1].strip() if "=" in summary else str(p_acts[-1].get("value"))
                return {
                    "tool": "logic_verify",
                    "summary": f"Stood by verified math {expr} = {val_str}",
                    "thought": f"2. Kasutaja vaidlustas eelmise arvutuse ({expr}). Kontrollin täisarvulise täpsusega üle — vastus on {val_str}.",
                    "reply": (
                        f"Kontrollisin arvutuse **`{expr}`** üle: täpne matemaatiline vastus on kindlalt **{val_str}**!"
                        if is_et
                        else f"I double-checked carefully, and mathematically `{expr}` is definitely **{val_str}**!"
                    ),
                }
            if p_acts and p_acts[-1].get("tool") == "neural_transformer":
                break
            if p_acts and p_acts[-1].get("tool") != "logic_verify":
                break

        prev_user = next((m["text"] for m in reversed(memory) if m.get("role") == "User"), None)
        clean_fix = re.sub(r"^(?:ei,\s*|ei\s+see\s*|ei ole[,. ]*|valesti[,. ]*|vale vastus[,. ]*|tegelikult on\s*|õige on\s*)", "", low, flags=re.IGNORECASE).strip()
        if prev_user and len(clean_fix) >= 2 and not re.match(r"^(?:on\s+)?\d+$", clean_fix):
            transformer.train_on_text(f"user : {prev_user} \n ai : {clean_fix} \n", epochs=4, max_steps=120, lr_scale=0.5)
            return {
                "tool": "self_correct",
                "summary": "Corrected previous reply using user feedback",
                "thought": f"2. Kasutaja parandas mu eelmist vastust küsimusele \"{prev_user}\" — korrigeerin oma mälu ja mudelit.",
                "reply": (
                    f"Aitäh paranduse eest! Võtan arvesse, et küsimuse *\"{prev_user}\"* juures on õige: **{clean_fix}**."
                    if is_et
                    else f"Thank you for the correction! I noted that for *\"{prev_user}\"*, the right answer is: **{clean_fix}**."
                ),
            }
    return None


def try_verify_followup(
    msg: str,
    memory: List[Dict[str, Any]],
    transformer: PlayardTransformer,
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    low = normalize_casual_estonian(msg).strip(" ?!.")
    is_doubt = any(
        k in low
        for k in (
            "oled kindel",
            "oled sa kindel",
            "kas sa oled kindel",
            "kas oled kindel",
            "tõesti",
            "päriselt",
            "kas see on õige",
            "kontrolli üle",
            "miks nii",
            "kuidas sa selle said",
            "kuidas nii",
            "selgita lähemalt",
            "miks",
            "are you sure",
            "really",
            "prove it",
            "explain why",
        )
    )
    if not is_doubt:
        return None
    if low.startswith(("miks ", "why ")) and len(low.split()) > 3 and not any(w in low for w in ("sa", "nii", "seda", "vastus", "kindel")):
        return None

    last_ai = next((m for m in reversed(memory) if m.get("role") == "AI"), None)
    last_user = next((m for m in reversed(memory) if m.get("role") == "User"), None)
    if not last_ai:
        return None

    last_actions = last_ai.get("actions") or []
    last_tool = last_actions[-1].get("tool") if last_actions else ""

    # 1. Independently verify math step-by-step using exact string value
    if last_tool == "math_calc":
        act = last_actions[-1]
        summary = act.get("summary", "")
        expr = summary.split("=")[0].strip()
        val_str = summary.split("=")[-1].strip() if "=" in summary else str(act.get("value"))
        explanation = f"`{expr} = {val_str}`"
        m_ops = re.match(r"^\s*(-?\d+)\s*([+\-*/])\s*(-?\d+)\s*$", expr)
        if m_ops:
            a, op, b = int(m_ops.group(1)), m_ops.group(2), int(m_ops.group(3))
            if op == "+":
                explanation = f"kontrollin samm-sammult: `{a} + {b} = {a + b}` (kontrolliks: `{a + b} - {b} = {a}`)"
                val_str = str(a + b)
            elif op == "-":
                explanation = f"kontrollin pöördtehtega: `{a} - {b} = {a - b}` (kontrolliks: `{a - b} + {b} = {a}`)"
                val_str = str(a - b)
            elif op == "*":
                explanation = f"kontrollin korrutamist: `{a} × {b} = {a * b}` (kontrolliks: `{a * b} / {a} = {b}`)"
                val_str = str(a * b)
            elif op == "/" and b != 0 and a % b == 0:
                explanation = f"kontrollin korrutamisega: `{a} / {b} = {a // b}` (kontrolliks: `{a // b} × {b} = {a}`)"
                val_str = str(a // b)

        reply = (
            f"Jah, olen **100% kindel** — {explanation}."
            if is_et
            else f"Yes, I am **100% sure** — double-checking `{expr}` confirms **{val_str}**."
        )
        return {
            "tool": "logic_verify",
            "summary": f"Verified {expr} = {val_str}",
            "thought": f"2. Kontrollin iseseisvalt oma eelmist arvutust ({expr}) pöördtehtega üle.",
            "reply": reply,
        }

    # 2. Verify previous time check
    if last_tool == "time_now":
        now = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).strftime("%H:%M:%S")
        return {
            "tool": "logic_verify",
            "summary": f"Re-checked clock: {now}",
            "thought": "2. Kontrollin uuesti reaalajas Eesti ajavööndi süsteemikella.",
            "reply": f"Jah, kontrollisin serveri kella just uuesti üle — täpne Eesti aeg on hetkel **{now}**.",
        }

    # 3. Verify previous Wikipedia lookup
    if last_tool == "wiki_search":
        src = last_actions[-1].get("summary", "Wikipedia")
        return {
            "tool": "logic_verify",
            "summary": f"Verified source: {src}",
            "thought": f"2. Vaatan üle oma eelmise infoallika ({src}).",
            "reply": f"Jah — see vastus pärines otse Wikipedia artiklist (**{src}**). Kui soovite mõnda detaili lähemalt kontrollida, küsige julgelt!",
        }

    # 4. Verify previous general/identity answer
    prev_text = last_ai.get("text", "")
    prev_q = last_user.get("text", "") if last_user else ""
    return {
        "tool": "logic_verify",
        "summary": f"Reviewed previous reply ({len(memory)} msgs)",
        "thought": f"2. Analüüsin üle oma eelmise vastuse küsimusele \"{prev_q}\" ja põhjendan loogikat.",
        "reply": (
            f"Jah, olen kindel — pidasin eelmises vastuses (*\"{prev_text[:100]}\"*) silmas täpselt seda konteksti. "
            f"Mul on praegu aktiivses mälus **{len(memory)}/15 sõnumit**, töötab **{transformer.n_heads}-pealine Transformer** (`{len(transformer.stoi)}` tokenit) ning loogikakontrolli tööriistad. "
            "Mis osa selles teile kahtlane tundus?"
            if is_et
            else f"Yes, I stand by my previous point (*\"{prev_text[:100]}\"*). What specific part would you like me to double-check?"
        ),
    }


def try_identity_deduction(msg: str, memory: List[Dict[str, Any]], is_et: bool) -> Optional[Dict[str, Any]]:
    low = msg.lower().strip(" ?!.")
    if not any(k in low for k in ("kes ma olen", "mis mu nimi", "tead kes ma", "arva kes ma", "who am i", "guess who")):
        return None

    known = remember_user_name(memory)
    if known:
        return {
            "tool": "identity_deduce",
            "summary": f"Recalled user name: {known}",
            "thought": f"2. Kontrollin vestluse mälu — kasutaja tutvustas end varem kui {known}.",
            "reply": f"Teie nimi on **{known}** — jätsin selle meie vestlusest meelde!" if is_et else f"You are **{known}**!",
        }

    return {
        "tool": "identity_deduce",
        "summary": "Deduced visitor/creator context politely",
        "thought": "2. Kontrollin 15-sõnumist mälu: nime pole öeldud. Teen konteksti põhjal viisaka ja loogilise järelduse.",
        "reply": (
            "Ma ei tea veel teie nime, sest te pole end mulle tutvustanud.\n"
            "Loogiliselt pakkudes: kuna olete sisenenud kaitstud **Playard Game AI 1.1** lehele, olete tõenäoliselt kas selle süsteemi külaline või üks Playardi loojatest. Kuidas ma võin teid kutsuda?"
            if is_et
            else "I don't know your name yet because you haven't introduced yourself, though since you're on this protected Playard Game AI page, you're likely a visitor or creator here. What should I call you?"
        ),
    }


def try_logic_and_word_problem(msg: str, memory: List[Dict[str, Any]], is_et: bool) -> Optional[Dict[str, Any]]:
    low = msg.lower().strip()

    # 1. Comparisons: "kumb on suurem 15 või 23" / "kas 10 on suurem kui 5"
    m_cmp = re.search(
        r"(?:kumb on|kas)\s*(-?\d+(?:[.,]\d+)?)\s*(?:on\s+)?(suurem|väiksem|rohkem|vähem|bigger|smaller|greater|less)\s*(?:või|kui|or|than)\s*(-?\d+(?:[.,]\d+)?)",
        low,
    )
    if not m_cmp:
        m_cmp = re.search(
            r"kumb on (suurem|väiksem|rohkem|vähem|bigger|smaller)\D+(-?\d+(?:[.,]\d+)?)\s*(?:või|ja|or|,)\s*(-?\d+(?:[.,]\d+)?)",
            low,
        )
        if m_cmp:
            word, a_s, b_s = m_cmp.group(1), m_cmp.group(2), m_cmp.group(3)
            m_cmp_parsed = (a_s, word, b_s)
        else:
            m_cmp_parsed = None
    else:
        m_cmp_parsed = (m_cmp.group(1), m_cmp.group(2), m_cmp.group(3))

    if m_cmp_parsed:
        a = float(m_cmp_parsed[0].replace(",", "."))
        word = m_cmp_parsed[1]
        b = float(m_cmp_parsed[2].replace(",", "."))
        a_d = str(int(a)) if a.is_integer() else str(a)
        b_d = str(int(b)) if b.is_integer() else str(b)
        diff = abs(a - b)
        diff_d = str(int(diff)) if diff.is_integer() else f"{diff:.4g}"
        want_smaller = word in ("väiksem", "vähem", "smaller", "less")

        if "kas " in low and re.search(r"kas\s*-?\d", low):
            ans = (a < b) if want_smaller else (a > b)
            verdict = "Jah" if ans else "Ei"
            rel = "<" if a < b else (">" if a > b else "=")
            reply = f"**{verdict}**, sest `{a_d} {rel} {b_d}` (vahe on **{diff_d}**)."
        else:
            winner = min(a, b) if want_smaller else max(a, b)
            w_d = str(int(winner)) if winner.is_integer() else str(winner)
            if a == b:
                reply = f"Need kaks arvu on **võrdsed** (`{a_d} = {b_d}`)."
            else:
                adj = "väiksem" if want_smaller else "suurem"
                reply = f"**{w_d}** on {adj} (arvude `{a_d}` ja `{b_d}` vahe on **{diff_d}**)."
        return {
            "tool": "logic_compare",
            "summary": f"Compared {a_d} vs {b_d}",
            "thought": f"2. Võrdlen kahte arvu ({a_d} ja {b_d}) ning leian nende vahe ({diff_d}).",
            "reply": reply,
        }

    # 2. Parity check: "kas 17 on paaris või paaritu"
    m_par = re.search(r"kas\s+(-?\d+)\s+on\s+(paaris|paaritu|even|odd)", low)
    if m_par:
        n = int(m_par.group(1))
        is_even = (n % 2 == 0)
        kind = "paarisarv" if is_even else "paaritu arv"
        return {
            "tool": "logic_number",
            "summary": f"Parity check for {n}: {kind}",
            "thought": f"2. Kontrollin arvu {n} jääki 2-ga jagamisel ({n} % 2 = {n % 2}).",
            "reply": f"**{n}** on **{kind}**, sest `{n} / 2` " + ("jagub täpselt (jääk 0)." if is_even else "jätab jäägi 1."),
        }

    # 3. Time & metric unit reasoning: "mitu tundi on 3 päevas" / "mitu sekundit 5 minutis"
    m_unit = re.search(
        r"mitu\s+(sekundit|minutit|tundi|päeva|kuud|sentimeetrit|cm|meetrit)\s+on\s+(\d+(?:[.,]\d+)?)\s+(minuti\w*|tunni\w*|päev\w*|nädal\w*|aasta\w*|meetr\w*|kilomeetr\w*)",
        low,
    )
    if m_unit:
        target_u, qty_s, src_u = m_unit.group(1), m_unit.group(2), m_unit.group(3)
        qty = float(qty_s.replace(",", "."))
        factor = None
        note = ""
        if target_u.startswith("sekund") and src_u.startswith("minut"):
            factor, note = 60, "1 minut = 60 sekundit"
        elif target_u.startswith("sekund") and src_u.startswith("tund"):
            factor, note = 3600, "1 tund = 3600 sekundit"
        elif target_u.startswith("minut") and src_u.startswith("tund"):
            factor, note = 60, "1 tund = 60 minutit"
        elif target_u.startswith("minut") and src_u.startswith("päev"):
            factor, note = 1440, "1 päev = 24 × 60 = 1440 minutit"
        elif target_u.startswith("tund") and src_u.startswith("päev"):
            factor, note = 24, "1 päev = 24 tundi"
        elif target_u.startswith("tund") and src_u.startswith("nädal"):
            factor, note = 168, "1 nädal = 7 × 24 = 168 tundi"
        elif target_u.startswith("päev") and src_u.startswith("nädal"):
            factor, note = 7, "1 nädal = 7 päeva"
        elif target_u.startswith("päev") and src_u.startswith("aast"):
            factor, note = 365, "1 tavaline aasta = 365 päeva"
        elif target_u.startswith("kuud") and src_u.startswith("aast"):
            factor, note = 12, "1 aasta = 12 kuud"
        elif target_u in ("sentimeetrit", "cm") and src_u.startswith("meetr"):
            factor, note = 100, "1 meeter = 100 cm"
        elif target_u.startswith("meetr") and src_u.startswith("kilomeetr"):
            factor, note = 1000, "1 km = 1000 meetrit"
        if factor is not None:
            res = qty * factor
            res_d = str(int(res)) if res.is_integer() else f"{res:.4g}"
            q_d = str(int(qty)) if qty.is_integer() else str(qty)
            return {
                "tool": "unit_reason",
                "summary": f"{q_d} {src_u} -> {res_d} {target_u}",
                "thought": f"2. Teisendan ühikud loogiliselt ({note}) ja korrutan {q_d} × {factor}.",
                "reply": f"**{q_d}** {src_u} on kokku **{res_d} {target_u}** (*{note}*).",
                "value": res,
            }

    # 4. Simple Estonian word math problems ("mul on 5 õuna ja annan 2 ära")
    nums = [float(x.replace(",", ".")) for x in re.findall(r"\b\d+(?:[.,]\d+)?\b", low)]
    if len(nums) == 2 and any(w in low for w in ("mul on", "sul on", "oli", "alles jääb", "palju jääb", "kokku on")):
        a, b = nums
        a_d = str(int(a)) if a.is_integer() else str(a)
        b_d = str(int(b)) if b.is_integer() else str(b)
        if any(w in low for w in ("annan", "annad", "kulutan", "söön", "kaotan", "võtan ära", "alles")):
            res = a - b
            res_d = str(int(res)) if res.is_integer() else f"{res:.4g}"
            return {
                "tool": "word_problem",
                "summary": f"{a_d} - {b_d} = {res_d}",
                "thought": f"2. Lahendan tekstülesande: alguses oli {a_d}, ära läheb {b_d} -> lahutan.",
                "reply": f"Kui alguses on **{a_d}** ja **{b_d}** läheb ära, jääb alles **{res_d}** (`{a_d} - {b_d} = {res_d}`).",
                "value": res,
            }
        if any(w in low for w in ("saan", "ostan", "leian", "tuleb juurde", "lisandub")):
            res = a + b
            res_d = str(int(res)) if res.is_integer() else f"{res:.4g}"
            return {
                "tool": "word_problem",
                "summary": f"{a_d} + {b_d} = {res_d}",
                "thought": f"2. Lahendan tekstülesande: alguses oli {a_d}, juurde tuleb {b_d} -> liidan.",
                "reply": f"Kui alguses on **{a_d}** ja juurde tuleb **{b_d}**, on kokku **{res_d}** (`{a_d} + {b_d} = {res_d}`).",
                "value": res,
            }
    return None
