"""
Playard Platform Brain, Dynamic 3D Creator Studio Designer, Code Generator/Explainer
& Structured Planning Assistant for Playard Game AI.
"""
import json
import re
from typing import Any, Dict, List, Optional

from language_nlu import normalize_text
from web_tools import search_stackoverflow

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
    has_playard_kw = any(
        k in norm
        for k in (
            "playard", "creator studio", "last metro", "gun game", "floor is lava",
            "playbux", "crown in the yard", "official song",
            "snake", "tetris", "breakout", "parkour kaart", "obby",
        )
    ) or bool(re.search(r"\byard\b", norm))
    if not has_playard_kw:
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

    if "playbux" in norm or "pbx" in norm or ("yard" in norm and ("valuta" in norm or "currency" in norm)):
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


CODE_TEMPLATES = [
    (
        ("algarv", "prime"),
        "Prime check O(√n)",
        "def is_prime(n: int) -> bool:\n    if n < 2:\n        return False\n    for d in range(2, int(n ** 0.5) + 1):\n        if n % d == 0:\n            return False\n    return True",
        "function isPrime(n) {\n  if (n < 2) return false;\n  for (let i = 2; i * i <= n; i++) {\n    if (n % i === 0) return false;\n  }\n  return true;\n}",
    ),
    (
        ("fibonacci",),
        "Iterative Fibonacci O(n)",
        "def fibonacci(n: int) -> int:\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a",
        "function fibonacci(n) {\n  let a = 0, b = 1;\n  for (let i = 0; i < n; i++) [a, b] = [b, a + b];\n  return a;\n}",
    ),
    (
        ("faktoriaal", "factorial"),
        "Factorial function",
        "def factorial(n: int) -> int:\n    res = 1\n    for i in range(2, n + 1):\n        res *= i\n    return res",
        "function factorial(n) {\n  let res = 1;\n  for (let i = 2; i <= n; i++) res *= i;\n  return res;\n}",
    ),
    (
        ("palindroom", "palindrome", "tagurpidi", "reverse"),
        "Palindrome & reverse string check",
        "def is_palindrome(text: str) -> bool:\n    clean = ''.join(c.lower() for c in text if c.isalnum())\n    return clean == clean[::-1]",
        "function isPalindrome(text) {\n  const clean = text.toLowerCase().replace(/[^a-z0-9õäöü]/g, '');\n  return clean === [...clean].reverse().join('');\n}",
    ),
    (
        ("binaarotsing", "binary search"),
        "Binary Search O(log n)",
        "def binary_search(arr: list[int], target: int) -> int:\n    lo, hi = 0, len(arr) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if arr[mid] == target:\n            return mid\n        lo, hi = (mid + 1, hi) if arr[mid] < target else (lo, mid - 1)\n    return -1",
        "function binarySearch(arr, target) {\n  let lo = 0, hi = arr.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) lo = mid + 1; else hi = mid - 1;\n  }\n  return -1;\n}",
    ),
    (
        ("sorteeri", "quicksort", "bubble sort", "sort list", "sort array"),
        "Quicksort / Clean sort",
        "def quicksort(arr: list[int]) -> list[int]:\n    if len(arr) <= 1:\n        return arr\n    pivot = arr[len(arr) // 2]\n    return quicksort([x for x in arr if x < pivot]) + [x for x in arr if x == pivot] + quicksort([x for x in arr if x > pivot])",
        "function sortNumbers(arr) {\n  return arr.toSorted((a, b) => a - b);\n}",
    ),
    (
        ("süt", "gcd", "ühisosa"),
        "Euclidean GCD",
        "def gcd(a: int, b: int) -> int:\n    while b:\n        a, b = b, a % b\n    return abs(a)",
        "function gcd(a, b) {\n  while (b !== 0) [a, b] = [b, a % b];\n  return Math.abs(a);\n}",
    ),
    (
        ("fizzbuzz",),
        "Classic FizzBuzz",
        "for i in range(1, 31):\n    print(('Fizz' * (i % 3 == 0) + 'Buzz' * (i % 5 == 0)) or i)",
        "for (let i = 1; i <= 30; i++) {\n  console.log((i % 3 === 0 ? 'Fizz' : '') + (i % 5 === 0 ? 'Buzz' : '') || i);\n}",
    ),
    (
        ("parool", "password"),
        "Secure random password generator",
        "import secrets, string\nchars = string.ascii_letters + string.digits + '!@#$%'\npw = ''.join(secrets.choice(chars) for _ in range(14))\nprint(pw)",
        "const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';\nconst bytes = crypto.getRandomValues(new Uint32Array(14));\nconst pw = Array.from(bytes, (b) => chars[b % chars.length]).join('');",
    ),
    (
        ("fetch", "api", "json"),
        "Async HTTP JSON request",
        "import json, urllib.request\nwith urllib.request.urlopen('https://api.example.com/data', timeout=5) as r:\n    data = json.loads(r.read().decode())",
        "async function loadData(url) {\n  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  return res.json();\n}",
    ),
    (
        ("three", "kuubik", "cube", "3d"),
        "Three.js 3D animated mesh",
        "const geo = new THREE.BoxGeometry(1, 1, 1);\nconst mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8 });\nconst cube = new THREE.Mesh(geo, mat);\nscene.add(cube);",
        "const geo = new THREE.BoxGeometry(1, 1, 1);\nconst mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8 });\nconst cube = new THREE.Mesh(geo, mat);\nscene.add(cube);",
    ),
    (
        ("html", "nupp", "button", "css"),
        "Accessible HTML button snippet",
        "<button type=\"button\" class=\"play-btn\">Alusta</button>\n<style>.play-btn{padding:10px 18px;border-radius:10px;border:0;background:#38bdf8;color:#0f172a;font-weight:700;cursor:pointer;}</style>",
        "<button type=\"button\" class=\"play-btn\">Alusta</button>\n<style>.play-btn{padding:10px 18px;border-radius:10px;border:0;background:#38bdf8;color:#0f172a;font-weight:700;cursor:pointer;}</style>",
    ),
    (
        ("loop", "tsükkel", "1 kuni 10", "1 to 10"),
        "1..10 loop example",
        "for i in range(1, 11):\n    print(i)",
        "for (let i = 1; i <= 10; i++) {\n  console.log(i);\n}",
    ),
    (
        ("fail", "file", "loe fail", "read file", "kirjuta fail"),
        "Read & write UTF-8 file safely",
        "from pathlib import Path\n\npath = Path('data.txt')\npath.write_text('Tere, Playard!', encoding='utf-8')\ncontent = path.read_text(encoding='utf-8')\nprint(content)",
        "import fs from 'node:fs/promises';\n\nawait fs.writeFile('data.txt', 'Tere, Playard!', 'utf8');\nconst content = await fs.readFile('data.txt', 'utf8');\nconsole.log(content);",
    ),
    (
        ("kalkulaator", "calculator"),
        "Interactive CLI calculator",
        "def calc(a: float, op: str, b: float) -> float:\n    ops = {'+': a + b, '-': a - b, '*': a * b, '/': a / b if b != 0 else float('nan')}\n    return ops[op]\n\nprint(calc(12, '*', 8))",
        "function calc(a, op, b) {\n  if (op === '+') return a + b;\n  if (op === '-') return a - b;\n  if (op === '*') return a * b;\n  if (op === '/') return b !== 0 ? a / b : NaN;\n}",
    ),
    (
        ("arvu arvam", "guessing game", "guess the number", "mängu kood"),
        "Number guessing game",
        "import random\nsecret = random.randint(1, 100)\nwhile (guess := int(input('Arva 1-100: '))) != secret:\n    print('Suurem!' if guess < secret else 'Väiksem!')\nprint('Pihtas!')",
        "const secret = Math.floor(Math.random() * 100) + 1;\nfunction checkGuess(g) {\n  return g === secret ? 'Pihtas!' : (g < secret ? 'Suurem!' : 'Väiksem!');\n}",
    ),
    (
        ("klass", "class", "oop", "objekt"),
        "Clean OOP class with method",
        "class Player:\n    def __init__(self, name: str, score: int = 0):\n        self.name = name\n        self.score = score\n\n    def add_points(self, pts: int) -> None:\n        self.score += pts\n\np = Player('Karl', 100)\np.add_points(50)",
        "class Player {\n  constructor(name, score = 0) {\n    this.name = name;\n    this.score = score;\n  }\n  addPoints(pts) {\n    this.score += pts;\n  }\n}",
    ),
    (
        ("regex", "email", "epost", "e-post"),
        "Regex email pattern extraction",
        "import re\ntext = 'Kontakt: info@playardgames.com ja tugi@example.ee'\nemails = re.findall(r'[\\w.+-]+@[\\w-]+\\.[\\w.-]+', text)\nprint(emails)",
        "const text = 'Kontakt: info@playardgames.com';\nconst emails = text.match(/[\\w.+-]+@[\\w-]+\\.[\\w.-]+/g) || [];\nconsole.log(emails);",
    ),
    (
        ("flex", "keskele", "center", "css"),
        "Modern CSS Flexbox / Grid centering",
        ".center-box {\n  display: grid;\n  place-items: center;\n  min-height: 100dvh;\n  gap: 1rem;\n}",
        ".center-box {\n  display: grid;\n  place-items: center;\n  min-height: 100dvh;\n  gap: 1rem;\n}",
    ),
]


def _analyze_user_code_snippet(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    """Inspect user-pasted code using AST / bracket balance / complexity heuristics."""
    import ast

    raw = msg.strip()
    looks_like_code = (
        "```" in raw
        or ("\n" in raw and any(tok in raw for tok in ("def ", "function ", "for ", "while ", "if ", "const ", "let ", "class ", "print(", "console.log")))
        or bool(re.search(r"\b(?:def\s+\w+\(|function\s+\w+\(|for\s+\w+\s+in\s+|while\s+.+:)", raw))
    )
    if not looks_like_code:
        return None

    code_m = re.search(r"```(?:\w+)?\n([\s\S]+?)```", raw)
    code_body = code_m.group(1) if code_m else raw
    if not code_m:
        # Strip leading conversational request line if single prose opener + code
        lines = raw.splitlines()
        if len(lines) >= 2 and not any(k in lines[0] for k in ("def ", "function ", "for ", "while ", "if ", "class ", "=", "{", "(")):
            code_body = "\n".join(lines[1:])

    findings: List[str] = []
    # 1. Bracket balance check
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack: List[str] = []
    in_str = None
    for ch in code_body:
        if ch in ('"', "'"):
            in_str = None if in_str == ch else (ch if in_str is None else in_str)
            continue
        if in_str:
            continue
        if ch in pairs:
            stack.append(pairs[ch])
        elif ch in (")", "]", "}"):
            if not stack or stack[-1] != ch:
                findings.append(
                    f"Sulgude tasakaalu viga: ootamatu `{ch}`."
                    if is_et
                    else f"Bracket mismatch: unexpected `{ch}`."
                )
                break
            stack.pop()
    if stack:
        findings.append(
            f"Sulgemata sulud: puudu on `{'`, `'.join(stack)}`."
            if is_et
            else f"Unclosed delimiter(s): missing `{'`, `'.join(stack)}`."
        )

    # 2. Try Python AST parse when Python-ish
    is_py = any(k in code_body for k in ("def ", "elif ", "import ", "print(", "range(", ":")) and "function " not in code_body and "const " not in code_body
    if is_py:
        try:
            ast.parse(code_body)
        except SyntaxError as exc:
            findings.append(
                f"Pythoni süntaksiviga real **{exc.lineno or 1}**: `{exc.msg}`"
                + (" (kontrolli koolonit `:` või taanet!)." if is_et else " (check missing `:` or indentation!).")
            )

    # 3. Common semantic pitfalls
    if re.search(r"\bif\s+[^=\n]*[^=!<>]=[^=]", code_body):
        findings.append(
            "`if`-tingimuses kasutati omistust `=` võrdluse `==` asemel!"
            if is_et
            else "Used assignment `=` instead of comparison `==` inside `if`!"
        )
    if re.search(r"^\s*while\s+True\b", code_body, re.MULTILINE) and "break" not in code_body and "return" not in code_body:
        findings.append(
            "`while True` tsüklil puudub `break`/`return` — tekib lõputu tsükkel."
            if is_et
            else "`while True` loop has no `break`/`return` exit condition."
        )
    loop_count = len(re.findall(r"\b(?:for|while)\b", code_body))
    complexity = "O(n²)" if loop_count >= 2 else ("O(n)" if loop_count == 1 else "O(1)")

    if findings:
        bullets = "\n".join(f"- ⚠️ {f}" for f in findings)
        reply = (
            f"**Koodianalüüs & veadiagnoos** *(hinnanguline keerukus `{complexity}`)*:\n{bullets}"
            if is_et
            else f"**Code Diagnosis** *(estimated complexity `{complexity}`)*:\n{bullets}"
        )
    else:
        reply = (
            f"**Koodi ülevaatus:** Süntaks ja sulud on korras! Hinnanguline ajaline keerukus tsüklite põhjal on **`{complexity}`**. Kui soovid, võin aidata seda ka lühemaks või kiiremaks optimeerida."
            if is_et
            else f"**Code Review:** Syntax and delimiters look clean! Estimated loop complexity is **`{complexity}`**. Let me know if you want help optimizing it further!"
        )
    return {
        "tool": "code_explain",
        "topic": "Code Review",
        "summary": f"Analyzed code ({complexity}, {len(findings)} issues)",
        "thought": f"2. Käivitasin koodijupi staatilise AST- ja loogikaanalüüsi ({len(findings)} leidu, {complexity}).",
        "reply": reply,
    }


def _diagnose_error_or_bigo(norm: str, is_et: bool) -> Optional[Dict[str, Any]]:
    if any(k in norm for k in ("big o", "big-o", "ajaline keerukus", "o(n)", "o(log n)", "keerukus")):
        reply = (
            "**Algoritmi ajaline keerukus (Big-O spikker):**\n"
            "- **`O(1)`** — Kohene (nt listi indeksi lugemine `arr[0]` või dict lookup).\n"
            "- **`O(log n)`** — Väga kiire, poolitab otsingu igal sammul (*binaarotsing*).\n"
            "- **`O(n)`** — Lineaarne, käib läbi iga elemendi ühe korra (*lihtne tsükkel*).\n"
            "- **`O(n log n)`** — Optimaalne üldine sorteerimine (*Timsort / Quicksort*).\n"
            "- **`O(n²)`** — Kaks pesastatud tsüklit (*aeglane suurtel andmetel*)."
            if is_et
            else "**Big-O Cheat Sheet:** `O(1)` constant < `O(log n)` binary search < `O(n)` single loop < `O(n log n)` optimal sort < `O(n²)` nested loops."
        )
        return {"tool": "code_explain", "topic": "Big-O", "summary": "Explained Big-O notation", "thought": "2. Selgitan algoritmide ajalise keerukuse klasse.", "reply": reply}

    err_guides = {
        "syntaxerror": "Süntaksiviga: puudub koolon `:`, sulg `)`/`}`, jutumärk või taane on paigast ära.",
        "typeerror": "Tüübiviga: proovitakse liita/kasutada sobimatuid tüüpe (nt number + tekst või kutsutakse välja väärtust, mis pole funktsioon).",
        "indexerror": "Indeksiviga: proovitakse lugeda listist positsiooni, mida seal pole (nt 3-elemendilisest listist indeksit `[3]`).",
        "keyerror": "Võtmeviga: otsitakse sõnastikust (`dict`) võtit, mida seal ei eksisteeri (kasuta `.get('key')`!).",
        "referenceerror": "Viiteviga (JS): kasutatakse muutujat enne selle deklareerimist (`let`/`const`) või nimi on valesti kirjutatud.",
        "nonetype": "`NoneType` viga: funktsioon tagastas `None` (tühi väärtus), aga kood eeldas objekti/listi/numbrit.",
    }
    for key, desc in err_guides.items():
        if key in norm:
            return {
                "tool": "code_explain",
                "topic": key,
                "summary": f"Explained {key}",
                "thought": f"2. Diagnoosin programmeerimisvea `{key}` ja annan parandusvihje.",
                "reply": f"**Vea `{key}` põhjus ja lahendus:**\n- {desc}" if is_et else f"**`{key}` cause:** check null/type/bounds matching this error class.",
            }
    return None


def try_coding_and_planning(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    snippet_diag = _analyze_user_code_snippet(msg, is_et)
    if snippet_diag:
        return snippet_diag

    norm = normalize_text(msg, repair_typos=True).lower()
    if re.match(r"^(?:kuidas õppida|kuidas alustada|how to learn)\b", norm) and "kood" not in norm and "näide" not in norm:
        return None

    diag = _diagnose_error_or_bigo(norm, is_et)
    if diag:
        return diag

    wants_code = any(k in norm for k in ("kood", "funktsioon", "skript", "python", "javascript", "typescript", "html", "css", "sql", "three.js", "threejs", "loop", "for tsükkel", "function", "code", "snippet", "algorithm", "algoritm", "binaarotsing", "binary search", "sorteeri", "quicksort", "palindroom", "palindrome", "fizzbuzz", "faktoriaal", "factorial", "parool", "stopper", "klass", "regex", "flexbox"))
    if not wants_code:
        return None

    is_js = any(k in norm for k in ("javascript", "js", "typescript", "three", "html"))
    lang_tag = "css" if ("css" in norm or "flex" in norm) else ("html" if "html" in norm else ("javascript" if is_js else "python"))

    if "python" in norm and not is_js and ("mis on" in norm or "what is" in norm or "explain" in norm or "seleta" in norm) and not any(k in norm for k in ("kood", "näide", "funktsioon", "tee", "kirjuta", "write", "make")):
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

    code, summary_note = None, ""
    for kws, note, py_snip, js_snip in CODE_TEMPLATES:
        if any(k in norm for k in kws):
            if "three" in kws or "html" in kws:
                lang_tag = "html" if "html" in kws else "javascript"
            elif "flex" in kws:
                lang_tag = "css"
            code = js_snip if (is_js or lang_tag == "css") else py_snip
            summary_note = note
            break

    if not code and ("sql" in norm):
        lang_tag = "sql"
        summary_note = "SQL aggregation query"
        code = "SELECT user_id, COUNT(*) AS games_played, AVG(score) AS avg_score\nFROM matches\nGROUP BY user_id\nORDER BY avg_score DESC\nLIMIT 10;"

    if not code:
        so_hits = search_stackoverflow(msg)
        if so_hits:
            bullets = "\n".join(f"- [{h['title']}]({h['link']}) *(tags: `{h['tags']}`, score {h['score']})*" for h in so_hits)
            return {
                "tool": "code_explain",
                "topic": f"{lang_tag} Q&A",
                "summary": f"StackOverflow solutions ({len(so_hits)})",
                "thought": f"2. Otsisin täpse programmeerimisvastuse StackExchange'ist teemal `{msg[:40]}`.",
                "reply": (
                    f"Selle **{lang_tag.capitalize()}** teema kohta leidsin kõrgelt hinnatud lahendused StackOverflow'st:\n{bullets}"
                    if is_et
                    else f"Top **StackOverflow** references for this question:\n{bullets}"
                ),
            }
        code = (
            "function solve(items) {\n  return items.reduce((a, b) => a + b, 0);\n}\nconsole.log(solve([2, 4, 6]));"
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
