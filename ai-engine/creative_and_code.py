"""
Playard Platform Brain, Dynamic 3D Creator Studio Designer, Code Generator/Explainer
& Structured Planning Assistant for Playard Game AI.
"""
import json
import re
from typing import Any, Dict, List, Optional

from language_nlu import normalize_text

PLAYARD_GAMES = {
    "metro": "🚇 Last Metro (PC): Ellujäämismäng metroorongis — jälgi anomaaliaid, kogu vihjeid ja vali õige haru.",
    "gungame": "🔫 3D Gun Game Arena (PC & Mobile): Kiire 3D tulistamismäng mitme relvatasemega.",
    "floorislava": "🌋 3D The Floor Is Lava: Hüppa platvormidel ja väldi tõusvat laavat.",
    "snake": "🐍 2D Snake (Phone): Klassikaline ussimäng telefonile.",
    "breakout": "🟢 2D Breakout (Phone): Klotside purustamine palliga.",
    "tetris": "🧱 2D Tetris: Klassikaline klotsimäng.",
    "creator": "🛠️ 3D Game Creator Studio: Ehita ise 3D tasemeid (seinad, laava, mündid, NPC-d, skriptid) ja avalda Playardis!",
}


def try_playard_assistant(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).lower()
    if not any(
        k in norm
        for k in (
            "playard", "creator studio", "last metro", "gun game", "floor is lava",
            "playbux", "yard", "crown in the yard", "laul", "official song",
            "snake", "tetris", "breakout", "parkour kaart", "obby",
        )
    ):
        return None

    if "crown in the yard" in norm or "official song" in norm or ("playard" in norm and "laul" in norm):
        return {
            "tool": "playard_info",
            "topic": "Crown in the Yard",
            "summary": "Playard Official Song info",
            "thought": "2. Kasutaja küsib Playardi ametliku laulu kohta.",
            "reply": (
                "**Crown in the Yard** on Playardi ametlik tunnuslaul (*Playard Game Official Song*), millel on 3D tantsulava avatari koosseisu ja *Gun Game* vaheklipiga!"
                if is_et
                else "**Crown in the Yard** is Playard's official anthem (*Playard Game Official Song*), featuring a 3D dancing avatar stage!"
            ),
        }

    if "playbux" in norm or "pbx" in norm or ("yard" in norm and "valuta" in norm or "currency" in norm):
        return {
            "tool": "playard_info",
            "topic": "PlayBux",
            "summary": "Explained PlayBux / Yards economy",
            "thought": "2. Selgitan PlayBux (PBX) virtuaalvaluuta reegleid.",
            "reply": (
                "**PlayBux (PBX)** on Playardi ametlik virtuaalvaluuta (`1 Yard = 1 PlayBux`), mida teenitakse mänge mängides ja võisteldes ning kulutatakse poes ja AI pakettides."
                if is_et
                else "**PlayBux (PBX)** is Playard's official virtual currency (`1 Yard = 1 PlayBux`), earned by playing games and used across the shop and AI tiers."
            ),
        }

    # Dynamic 3D Creator Studio Blueprint tailored to genre
    if any(k in norm for k in ("creator", "ehita", "kaart", "tase", "blueprint", "stseen", "obby", "parkour", "tycoon", "horror", "laava")):
        genre = "parkour"
        sky = "cyber"
        objects: List[Dict[str, Any]] = [
            {"kind": "box", "name": "Start_Platform", "x": 0, "y": 1, "z": 0},
            {"kind": "jumppad", "name": "Boost_Pad", "x": 0, "y": 1.5, "z": -6},
            {"kind": "lava", "name": "Lava_Pit", "x": 0, "y": 0.2, "z": -12},
            {"kind": "coin", "name": "Bonus_Coin", "x": 0, "y": 3.2, "z": -12},
            {"kind": "goal", "name": "Finish_Gate", "x": 0, "y": 2, "z": -20},
        ]
        if "horror" in norm or "hirmus" in norm or "metro" in norm:
            genre, sky = "horror", "night"
            objects = [
                {"kind": "box", "name": "Dark_Corridor_Floor", "x": 0, "y": 0, "z": 0},
                {"kind": "wall", "name": "Shadow_Wall_L", "x": -4, "y": 2.5, "z": -8},
                {"kind": "npc", "name": "Anomaly_Shadow", "x": 0, "y": 1, "z": -14},
                {"kind": "key", "name": "Exit_Keycard", "x": 2, "y": 1.2, "z": -10},
                {"kind": "goal", "name": "Safe_Door", "x": 0, "y": 1, "z": -22},
            ]
        elif "tycoon" in norm or "tehas" in norm:
            genre, sky = "tycoon", "day"
            objects = [
                {"kind": "box", "name": "Factory_Base", "x": 0, "y": 0.5, "z": 0},
                {"kind": "dropper", "name": "PlayBux_Dropper_1", "x": -3, "y": 3, "z": -4},
                {"kind": "conveyor", "name": "Conveyor_Belt", "x": 0, "y": 1, "z": -4},
                {"kind": "collector", "name": "Cash_Vault", "x": 4, "y": 1.2, "z": -4},
                {"kind": "pad", "name": "Upgrade_Pad_2x", "x": -2, "y": 1, "z": -9},
            ]
        bp = json.dumps({"genre": genre, "sky": sky, "objects": objects}, ensure_ascii=False, indent=2)
        reply = (
            f"Koostasin teile **3D Game Creator Studio** `{genre}`-taseme malli:\n```json\n{bp}\n```"
            if is_et
            else f"Here is a custom **3D Game Creator Studio** `{genre}` level blueprint:\n```json\n{bp}\n```"
        )
        return {
            "tool": "playard_creator_blueprint",
            "topic": f"Creator Studio ({genre})",
            "summary": f"Generated 3D {genre} blueprint",
            "thought": f"2. Kavandan kasutaja soovi järgi {genre}-žanri 3D stseeni Creator Studio jaoks.",
            "reply": reply,
        }

    matched = [
        desc
        for k, desc in PLAYARD_GAMES.items()
        if k in norm or (k == "metro" and "metro" in norm) or (k == "floorislava" and "lava" in norm) or (k == "gungame" and "gun" in norm)
    ] or list(PLAYARD_GAMES.values())
    games_txt = "\n".join(f"- {g}" for g in matched)
    return {
        "tool": "playard_info",
        "topic": "Playard Games",
        "summary": f"Matched {len(matched)} Playard items",
        "thought": "2. Koondan asjakohase info Playard Games platvormi kohta.",
        "reply": (
            f"Info **Playard Games** mängude kohta:\n{games_txt}"
            if is_et
            else f"Here are the matching **Playard Games**:\n{games_txt}"
        ),
    }


def try_coding_and_planning(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).lower()
    if re.match(r"^(?:kuidas õppida|kuidas alustada|how to learn)\b", norm) and "kood" not in norm and "näide" not in norm:
        return None
    wants_code = any(k in norm for k in ("kood", "funktsioon", "skript", "python", "javascript", "typescript", "html", "three.js", "threejs", "loop", "for tsükkel", "function", "code snippet", "algorithm"))
    if not wants_code:
        # Also detect comparison queries like "võrdle python ja javascript"
        m_cmp_txt = re.match(r"^(?:võrdle|compare)\s+(.+?)\s+(?:ja|vs|and|with)\s+(.+)$", norm)
        if m_cmp_txt:
            a, b = m_cmp_txt.group(1).strip(), m_cmp_txt.group(2).strip(" ?!.")
            if ("python" in a or "python" in b) and ("javascript" in a or "js" in b or "javascript" in b or "js" in a):
                reply = (
                    "**Python vs JavaScript** võrdlus:\n"
                    "- **Python:** väga loetav süntaks, suurepärane tehisintellekti, andmeteaduse ja taustaserverite (nagu see AI mootor!) jaoks.\n"
                    "- **JavaScript / TypeScript:** töötab otse igas brauseris, hädavajalik veebilehtede, 3D mängude (*Three.js*) ja reaalajas kasutajaliideste ehitamiseks."
                    if is_et
                    else "**Python vs JavaScript**:\n- **Python:** clean syntax, ideal for AI, scripting, and backend logic.\n- **JavaScript/TypeScript:** native browser execution, ideal for UI and Three.js 3D games."
                )
                return {
                    "tool": "reasoning_compare",
                    "topic": f"{a} vs {b}",
                    "summary": "Compared Python vs JavaScript",
                    "thought": "2. Analüüsin ja võrdlen kahe programmeerimiskeele tugevusi ja kasutuskohti.",
                    "reply": reply,
                }
        return None

    is_js = any(k in norm for k in ("javascript", "js", "typescript", "three"))
    lang_tag = "javascript" if is_js else "python"

    if any(k in norm for k in ("algarv", "prime")):
        code = (
            "function isPrime(n) {\n  if (n < 2) return false;\n  for (let i = 2; i * i <= n; i++) {\n    if (n % i === 0) return false;\n  }\n  return true;\n}"
            if is_js
            else "def is_prime(n: int) -> bool:\n    if n < 2:\n        return False\n    for d in range(2, int(n ** 0.5) + 1):\n        if n % d == 0:\n            return False\n    return True"
        )
        summary_note = "Prime check algorithm O(√n)"
    elif "fibonacci" in norm:
        code = (
            "function fibonacci(n) {\n  let a = 0, b = 1;\n  for (let i = 0; i < n; i++) [a, b] = [b, a + b];\n  return a;\n}"
            if is_js
            else "def fibonacci(n: int) -> int:\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a"
        )
        summary_note = "Iterative Fibonacci generator"
    elif "three" in norm or "kuubik" in norm or "cube" in norm or "3d" in norm:
        lang_tag = "javascript"
        code = (
            "const geo = new THREE.BoxGeometry(1, 1, 1);\n"
            "const mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8 });\n"
            "const cube = new THREE.Mesh(geo, mat);\n"
            "scene.add(cube);"
        )
        summary_note = "Three.js 3D cube mesh setup"
    elif any(k in norm for k in ("loop", "tsükkel", "1 kuni 10", "1 to 10")):
        code = (
            "for (let i = 1; i <= 10; i++) {\n  console.log(i);\n}"
            if is_js
            else "for i in range(1, 11):\n    print(i)"
        )
        summary_note = "1..10 loop example"
    elif "python" in norm and not is_js and ("mis on" in norm or "what is" in norm or "explain" in norm or "seleta" in norm):
        return {
            "tool": "code_explain",
            "topic": "Python",
            "summary": "Explained Python language",
            "thought": "2. Selgitan Pythoni olemust ja kasutusvaldkondi.",
            "reply": (
                "**Python** on selge ja loetav programmeerimiskeel, mida kasutatakse laialdaselt tehisintellekti, serverite (nagu **Playard Game AI 1.1** siinsamas `s.2` serveris!), automatiseerimise ja teadusarvutuste loomiseks."
                if is_et
                else "**Python** is a readable, versatile programming language widely used for AI, backend servers (including this Playard AI engine!), and scientific computing."
            ),
        }
    else:
        code = (
            "function greet(name) {\n  return `Tere, ${name}!`;\n}\nconsole.log(greet('Playard'));"
            if is_js
            else "def solve(items: list[int]) -> int:\n    return sum(items)\n\nprint(solve([2, 4, 6]))"
        )
        summary_note = f"Starter {lang_tag} function"

    intro = f"Siin on puhas **{lang_tag.capitalize()}** koodinäide ({summary_note}):" if is_et else f"Here is a clean **{lang_tag.capitalize()}** snippet ({summary_note}):"
    return {
        "tool": "code_helper",
        "topic": lang_tag,
        "summary": summary_note,
        "thought": f"2. Koostan selge ja töötava {lang_tag} koodinäite ({summary_note}).",
        "reply": f"{intro}\n```{lang_tag}\n{code}\n```",
    }
