"""
Bilingual (Estonian + English) Natural Language Understanding, Morphology,
Typo Recovery, Conversational Language Continuity & Working Memory Helpers.
Pure Python 3 stdlib — fast on RPi 3B and ready for Pi 5.
"""
import re
from typing import Any, Dict, List, Optional, Set, Tuple

TOKEN_RE = re.compile(r"\d+(?:[.,]\d+)?|[a-zõäöüA-ZÕÄÖÜ0-9_]+|[.,!?;:\n+\-*/=()^%]")

ET_CHARS = set("äöüõšž")

ET_HINTS = {
    "tere", "tsau", "hei", "kuidas", "mis", "kes", "miks", "millal", "kus",
    "kuhu", "kust", "kelle", "kellele", "mille", "mida", "palju", "mitu",
    "pluss", "miinus", "korda", "jagatud", "jagada", "ruudus", "kuubis",
    "ruutjuur", "aitäh", "tänan", "palun", "kas", "saab", "on", "ei", "jah",
    "ja", "või", "kui", "siis", "sest", "aga", "mul", "sul", "teil", "ma",
    "sa", "ta", "me", "te", "nad", "see", "need", "seda", "selle", "minu",
    "sina", "sind", "mind", "sulle", "mulle", "talle", "neile", "teid", "neid",
    "sinu", "teie", "tema", "ole", "olen", "oled", "oleme", "olete", "saa",
    "saan", "saad", "oli", "olid", "töötab", "töötad", "oskad", "räägi",
    "selgita", "seleta", "arvuta", "lahenda", "näita", "ütle", "kirjuta",
    "ehita", "mõtle", "võrdle", "kontrolli", "kumb", "suurem", "väiksem",
    "raskem", "kergem", "vanem", "noorem", "lühem", "pikem", "parem", "halvem",
    "joonista", "genereeri", "loo", "tee", "pilt", "pildi", "pilti", "pilte",
    "suvaline", "graafik", "fraktaal", "kosmos", "kosmosest", "virmalised",
    "eesti", "inglise", "hingavad", "hingab", "inimene", "inimesed", "maailma",
    "eile", "täna", "homme", "kell", "päev", "aasta", "sõnum", "mälu",
    "vestlus", "kindel", "õige", "vale", "oota", "tõesti", "päriselt", "väga",
    "hästi", "halvasti", "õpi", "jäta", "meelde", "nimi", "mäng", "mängud",
    "tark", "targaks", "targemaks", "loll", "lollpea", "tobu", "idioot",
    "vihkan", "otsi", "otsid", "netist", "internet", "internetist", "veeb",
    "ilm", "ilma", "soovita", "palk", "palgad", "keskmine", "tasu", "hind",
    "vahe", "erinevus", "luuletus", "lugu", "idee", "kahendsüsteem", "rooma",
    "jõulud", "jõuludeni", "kuu", "päeva", "mängu", "ikka", "niisama",
    "vaikselt", "normaalselt", "olgu", "davai", "kõik", "midagi", "küsinud",
    "toimub", "teoksil", "plaanis", "suva", "isegi", "aimugi", "tšillin", "tsillin",
    "igav", "selge", "lahe", "äge", "tubli", "okei", "nõus", "mhm", "jep", "noh", "värk",
    "tšau", "tsau", "teeme", "teha", "plaan", "plaani",
    "neti", "netis", "nett", "netti", "interneti", "internetis", "veebis", "veebist",
    "koodi", "koodis", "mängus", "mängust", "arvutis", "sellega", "selles", "sellest",
}

EN_HINTS = {
    "hello", "hi", "hey", "what", "who", "whom", "whose", "which", "how",
    "why", "when", "where", "many", "much", "please", "thank", "thanks",
    "you", "your", "are", "is", "am", "was", "were", "do", "does", "did",
    "have", "has", "had", "hav", "can", "could", "would", "should", "will",
    "tell", "explain", "solve", "calculate", "compute", "compare", "check",
    "square", "cube", "root", "plus", "minus", "times", "divided", "multiplied",
    "humans", "human", "breathe", "breath", "people", "earth", "sun", "moon",
    "water", "sky", "blue", "work", "works", "working", "tokens", "token",
    "memory", "remember", "english", "estonian", "sure", "really", "next",
    "number", "sequence", "code", "python", "write", "make", "build", "create",
    "draw", "generate", "image", "picture", "plot", "graph", "pixel", "robot",
    "game", "games", "bored", "joke", "name", "between", "bigger", "smaller",
}

SLANG_MAP_ET = {
    "se": "see",
    "ple": "ei ole",
    "pole": "ei ole",
    "mai": "ma ei",
    "ml": "mul",
    "sl": "sul",
    "tl": "teil",
    "mdagi": "midagi",
    "midgi": "midagi",
    "kle": "kuule",
    "plz": "palun",
    "pls": "palun",
    "tegelt": "tegelikult",
    "oke": "okei",
    "okidoki": "okei",
    "tänks": "aitäh",
    "tänud": "aitäh",
    "thx": "thanks",
    "ty": "thanks",
    "prageu": "praegu",
    "praegult": "praegu",
    "kuiplaju": "kui palju",
    "kuipalju": "kui palju",
    "teadmine": "teadmine",
    "eestikeel": "eesti keel",
    "eestikeeles": "eesti keeles",
    "inglisekeel": "inglise keel",
    "inglisekeeles": "inglise keeles",
    "wut": "what",
    "wat": "what",
    "hav": "have",
    "hve": "have",
    "toknes": "tokens",
    "tokns": "tokens",
    "tokent": "tokenit",
    "pythagorus": "pythagoras",
    "pytagoras": "pythagoras",
    "pütagoras": "pythagoras",
    "püthagoras": "pythagoras",
    "hingvad": "hingavad",
    "kalkuleeri": "arvuta",
    "kalguleeri": "arvuta",
    "joonisa": "joonista",
    "joonisda": "joonista",
    "jonista": "joonista",
    "genereri": "genereeri",
    "genereeeri": "genereeri",
    "kosmas": "kosmos",
    "kosmasest": "kosmosest",
    "kosmase": "kosmose",
    "luletus": "luuletus",
    "luuletst": "luuletus",
    "suvalne": "suvaline",
    "tallinas": "tallinnas",
    "tartuss": "tartus",
    "kuidasläheb": "kuidas läheb",
    "miskeell": "mis kell",
    "mikss": "miks",
    "tereee": "tere",
    "jouuu": "jou",
    "tsauki": "tsau",
    "tšau": "tsau",
    "tšauki": "tsau",
    "šau": "tsau",
    "sau": "tsau",
    "nsm": "niisama",
    "dvj": "davai",
    "sup": "whats up",
    "idk": "ma ei tea",
}

CORE_LEXICON = sorted(
    ET_HINTS
    | EN_HINTS
    | {
        "tehisintellekt", "transformer", "server", "temperatuur", "mälu",
        "token", "tokenit", "tokeneid", "sõnavara", "arvutus", "võrrand",
        "kolmnurk", "kaatet", "hüpotenuus", "ring", "raadius", "pindala",
        "ümbermõõt", "protsent", "protsenti", "ruumala", "kiirus", "vahemaa",
        "aeg", "tund", "tundi", "minut", "minutit", "sekund", "sekundit",
        "päev", "päeva", "nädal", "kuu", "aasta", "meeter", "kilomeeter",
        "sentimeeter", "gramm", "kilogramm", "kraad", "algarv", "tegur",
        "jada", "järgmine", "number", "suurim", "väikseim", "kõrgeim",
        "kiireim", "pikim", "kuulsaim", "esimene", "viimane", "planeet",
        "planeedid", "päikesesüsteem", "päike", "maa", "kuu", "taevas",
        "sinine", "vesi", "hapnik", "süsihappegaas", "lämmastik", "vesinik",
        "gravitatsioon", "fotosüntees", "elekter", "arvuti", "programmeerimine",
        "python", "javascript", "typescript", "threejs", "playard", "creator",
        "studio", "metro", "gungame", "floorislava", "parkour", "tycoon",
        "horror", "laava", "münt", "mängija", "avatar", "kood", "näide",
        "lihtsamalt", "lühemalt", "pikemalt", "kokkuvõte", "tõlgi", "tõlge",
        "wikipedia", "teadus", "ajalugu", "matemaatika", "loogika", "füüsika",
        "bioloogia", "keemia", "geograafia", "nali", "nalja", "igav", "soovita",
        "joonista", "joonistada", "genereeri", "genereerida", "pilt", "pildi",
        "pilti", "pilte", "suvaline", "suvalise", "suvalist", "graafik",
        "fraktaal", "mandelbrot", "plasma", "piksel", "logo", "banner",
        "kosmos", "kosmose", "kosmosest", "virmalised", "küberlinn", "maastik",
        "mäed", "meri", "mets", "päikeseloojang", "robot", "kass", "koer",
        "auto", "maja", "rakett", "kroon", "süda", "mõõk", "draakon",
        "luuletus", "luuletuse", "luuletust", "mänguidee",
    }
)

ET_SUFFIXES = (
    "mine", "mata", "maks", "tega", "dest", "test", "tele", "dele",
    "sse", "st", "lt", "le", "ga", "ni", "na", "ta", "te", "de",
    "id", "ud", "nud", "tud", "vad", "sin", "sid", "sime", "site",
    "ks", "lt", "s", "l", "t", "d", "b",
)

EN_SUFFIXES = ("ingly", "edly", "ation", "ment", "ness", "ing", "ied", "ies", "es", "ed", "ly", "er", "s")


def tokenize(text: str) -> List[str]:
    if not text:
        return []
    return TOKEN_RE.findall(text.lower())


def fold_estonian(word: str) -> str:
    return (
        word.replace("ä", "a")
        .replace("ö", "o")
        .replace("ü", "u")
        .replace("õ", "o")
        .replace("š", "s")
        .replace("ž", "z")
    )


def edit_distance_bounded(a: str, b: str, max_d: int = 2) -> int:
    if a == b:
        return 0
    la, lb = len(a), len(b)
    if abs(la - lb) > max_d:
        return max_d + 1
    prev = list(range(lb + 1))
    for i, ca in enumerate(a, 1):
        curr = [i] + [max_d + 1] * lb
        row_min = curr[0]
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            v = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
            curr[j] = v
            if v < row_min:
                row_min = v
        # Simple adjacent transposition allowance
        if i > 1:
            for j in range(2, lb + 1):
                if a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                    curr[j] = min(curr[j], prev_prev[j - 2] + 1) if "prev_prev" in locals() else curr[j]
        if row_min > max_d:
            return max_d + 1
        prev_prev = prev
        prev = curr
    return prev[lb]


def stem_word(word: str) -> str:
    w = word.lower().strip()
    if len(w) <= 3 or w.isdigit():
        return w
    if w in ET_HINTS or w in EN_HINTS:
        return w
    # Try English suffixes if no Estonian letters
    if not any(c in w for c in ET_CHARS):
        for suf in EN_SUFFIXES:
            if w.endswith(suf) and len(w) - len(suf) >= 3:
                base = w[: -len(suf)]
                if suf == "ies":
                    return base + "y"
                return base
    # Estonian suffix stripping
    for suf in ET_SUFFIXES:
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            stem = w[: -len(suf)]
            # Simple weak/strong consonant harmony fixes ("ruudus" -> "ruut", "koodi" -> "kood")
            if stem.endswith("du"):
                return stem[:-2] + "t"
            if stem.endswith("d") and len(stem) >= 4 and stem[-2] in "aeiouõäöü":
                return stem
            return stem
    # Strip trailing vowel on longer oblique forms like "mängu" -> "mäng", "linna" -> "linn"
    if len(w) >= 5 and w[-1] in "aeiouõäöü" and w[-2] not in "aeiouõäöü":
        cand = w[:-1]
        if len(cand) >= 4 and cand[-1] == cand[-2]:
            cand = cand[:-1]
        return cand
    return w


def fuzzy_repair_word(word: str) -> str:
    w = word.lower()
    if len(w) <= 2 or not w.isalpha():
        return w
    if w in SLANG_MAP_ET:
        return SLANG_MAP_ET[w]
    if w in ET_HINTS or w in EN_HINTS or w in CORE_LEXICON:
        return w
    # Never corrupt short words (<=4 chars) or valid inflected Estonian/English words
    if len(w) <= 4:
        # Still fix exact täpitäht omissions of >=4 char words (e.g. "mäng" vs "mang" handled safely only when exact folded match)
        w_fold = fold_estonian(w)
        if w_fold != w:
            return w
        for cand in CORE_LEXICON:
            if len(cand) == 4 and any(ch in cand for ch in ET_CHARS) and fold_estonian(cand) == w:
                return cand
        return w
    if stem_word(w) in CORE_LEXICON:
        return w
    # Collapse 3+ repeated chars like "tereeee", "miksss"
    collapsed = re.sub(r"(.)\1{2,}", r"\1\1", w)
    if collapsed != w and collapsed in SLANG_MAP_ET:
        return SLANG_MAP_ET[collapsed]
    collapsed1 = re.sub(r"(.)\1+", r"\1", w)
    if collapsed1 in ("tere", "tsau", "hei", "miks", "kuidas", "palun", "aitah", "what", "why", "how", "yes", "no"):
        return collapsed1 if collapsed1 != "aitah" else "aitäh"

    max_d = 1 if len(w) <= 6 else 2
    best = w
    best_d = max_d + 1
    w_fold = fold_estonian(w)
    for cand in CORE_LEXICON:
        if abs(len(cand) - len(w)) > max_d:
            continue
        if len(w) == len(cand) + 1 and w.startswith(cand) and w[-1] in "dbslt":
            continue
        if len(cand) == len(w) + 1 and cand.startswith(w) and cand[-1] in "dbsltnk":
            continue
        if cand[0] != w[0] and fold_estonian(cand[0]) != w_fold[0] and len(w) <= 5:
            continue
        d = edit_distance_bounded(w, cand, max_d=max_d)
        if d < best_d:
            best_d = d
            best = cand
            if d == 1 and len(w) <= 5:
                break
        df = edit_distance_bounded(w_fold, fold_estonian(cand), max_d=1 if len(w) <= 6 else 2)
        if df == 0 and any(ch in cand for ch in ET_CHARS):
            return cand
    return best if best_d <= max_d else w


def normalize_text(text: str, repair_typos: bool = True) -> str:
    """Normalize shorthand, apostrophes, and optionally fix obvious typos while preserving numbers/operators."""
    s = text.strip().replace("’", "'").replace("`", "'")
    s = re.sub(r"([a-zõäöüA-ZÕÄÖÜ])'([sdlt])\b", r"\1\2", s)
    s = s.replace("'", "")
    # Repeated letters 3+ inside words -> 2
    s = re.sub(r"\b([a-zõäöü])\1{3,}\b", r"\1\1", s, flags=re.IGNORECASE)
    low = s.lower()

    # Exact whole-word slang replacement first
    for k, rep in SLANG_MAP_ET.items():
        if k in low:
            low = re.sub(rf"\b{re.escape(k)}\b", rep, low)

    # Colloquial imperative "te" -> "tee" before request objects/adjectives (not "te olete")
    low = re.sub(
        r"\bte\b(?=\s+(?:mulle|meile|sulle|see|ta|üks|ühe|suvalin\w*|ilus\w*|lahe\w*|värsk\w*|uus|uue|pilt\w*|joonis\w*|luuletu\w*|nal\w+|kood\w*|graafik\w*|logo\w*|banner\w*|mäng\w*|veel|nii|parem\w*|targem\w*))",
        "tee",
        low,
    )

    if repair_typos:
        parts = re.findall(r"\d+(?:[.,]\d+)?|[a-zõäöüšžA-ZÕÄÖÜŠŽ]+|[^\w\s]+|\s+", low)
        out_parts = []
        for p in parts:
            if p.isalpha() and len(p) >= 3:
                out_parts.append(fuzzy_repair_word(p))
            else:
                out_parts.append(p)
        low = "".join(out_parts)

    return re.sub(r"\s+", " ", low).strip()


def detect_language(text: str, memory: Optional[List[Dict[str, Any]]] = None) -> str:
    """Return 'et' or 'en', respecting explicit overrides and conversation continuity."""
    low = text.lower().strip()
    if any(p in low for p in ("räägi eesti", "vasta eesti", "eesti keeles palun", "in estonian", "speak estonian")):
        return "et"
    if any(p in low for p in ("speak english", "in english", "answer in english", "inglise keeles palun", "räägi inglise")):
        return "en"

    if any(ch in low for ch in ET_CHARS):
        return "et"

    words = [w for w in re.findall(r"[a-z]+", low)]
    if not words:
        if memory:
            for turn in reversed(memory[-4:]):
                lang = (turn.get("meta") or {}).get("lang")
                if lang in ("et", "en"):
                    return lang
        return "et"

    et_score = sum(2 if w in ET_HINTS else 0 for w in words)
    en_score = sum(2 if w in EN_HINTS else 0 for w in words)
    for w in words:
        sw = stem_word(w)
        if sw != w:
            if sw in ET_HINTS:
                et_score += 1
            elif sw in EN_HINTS:
                en_score += 1

    if en_score > et_score:
        return "en"
    if et_score > en_score:
        return "et"

    if memory:
        for turn in reversed(memory[-6:]):
            lang = (turn.get("meta") or {}).get("lang")
            if lang in ("et", "en"):
                return lang
    return "et"


TECH_ACRONYMS = {"cpu", "ram", "fps", "npc", "api", "url", "ssh", "sql", "css", "html", "png", "jpg", "pdf", "rgb", "www", "http", "https", "pbx", "ai", "tv", "pc", "js", "ts"}


def is_gibberish_or_sound(msg: str) -> Tuple[bool, str]:
    """Detect playful vocalizations ('eoeo', 'aaaa', 'haha'), random mash ('kjhv'), or slip fragments ('2w')."""
    raw = msg.strip().lower()
    if re.match(r"^\d{1,3}[a-zõäöü]$", raw) and raw[-1] not in ("h", "m", "s", "g", "l", "k", "c", "f"):
        return True, "fragment"
    if any(c.isdigit() or c in "+-*/=^%." for c in msg):
        return False, ""
    words = [w for w in re.findall(r"[a-zõäöü]+", raw)]
    s = "".join(words)
    if not s:
        return False, ""
    if re.match(r"^(?:ha|he|hi|ho|hu|eo|oe|oa|ao|ae|ea|aa+|oo+|uu+|ee+|hm+|mh+|ah+|oh+|eh+|uh+|lol+|lmao+)$", s):
        return True, "playful"
    if len(s) >= 4 and len(set(s)) <= 2 and s not in ("tere", "kelle", "selle", "mille", "kuhu", "kaks", "kolm", "neli", "viis", "kuus", "mama", "papa", "nimi"):
        return True, "playful"
    vowels = set("aeiouõäöüy")
    if len(words) == 1 and s not in TECH_ACRONYMS:
        if len(s) >= 4 and sum(1 for c in s if c in vowels) == 0:
            return True, "mash"
        if re.search(r"[bcdfghjklmnpqrstvwxz]{4,}", s) and s not in CORE_LEXICON:
            return True, "mash"
    return False, ""


def words_match_intent(text: str, targets: Tuple[str, ...], max_d: int = 1) -> bool:
    """True when any word in text matches a target keyword exactly, by stem, or within max_d edit distance."""
    words = [w for w in re.findall(r"[a-zõäöüšž]+", text.lower()) if len(w) >= 2]
    folded_targets = [(t, fold_estonian(t)) for t in targets]
    for w in words:
        wf = fold_estonian(w)
        ws = stem_word(w)
        for t, tf in folded_targets:
            if w == t or wf == tf or ws == t or (len(t) >= 4 and (w.startswith(t) or wf.startswith(tf))):
                return True
            if max_d > 0 and len(t) >= 4 and abs(len(wf) - len(tf)) <= max_d:
                if edit_distance_bounded(wf, tf, max_d=max_d) <= max_d:
                    return True
    return False
