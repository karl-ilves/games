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
    "keel", "keelt", "keeles", "keelde", "maailmas", "iga", "igat", "kõiki",
    "räägid", "räägib", "küsi", "küsid", "küsida", "mõtlen", "mõtled", "tööta",
    "mäleta", "mäletad", "käib", "läheb", "soome", "saksa", "prantsuse", "hispaania",
    "vene", "jaapani", "rootsi", "läti", "itaalia", "tõlgi", "olene", "oleneb",
    "sajab", "sadu", "vihm", "vihma", "lumi", "lund", "tuul", "päike", "pilv",
    "koos", "kokku", "rohkem", "vähem", "pead", "jalga", "jalad", "kana", "kanad",
    "jänes", "jänesed", "lammas", "lambad", "rong", "rongid", "auto", "autod",
    "vastu", "teineteise", "kohtuvad", "maksab", "maksavad", "pliiats", "kustukas",
    "aastat", "aastal", "sündinud", "vana", "vanus", "kõrge", "kõrgus", "sügav",
    "suur", "pikk", "lai", "vana", "noor", "tõusis", "langes", "kasvas", "vähenes",
    "suurim", "ühistegur", "vähim", "ühiskordne", "ristkülik", "küljed", "külg",
    "kass", "kassid", "kassist", "koer", "koerad", "nurruvad", "suvi", "suvest",
    "talv", "talvest", "kevad", "sügis", "laul", "jutt", "lugu", "essee", "kava",
    "viktoriin", "pannkook", "pannkooke", "loeb", "fail", "faili", "kaoks",
    "kustuks", "peatuks", "juhtuks", "võtab", "inimestelt", "töö", "tööd",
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
    "nothing", "chilling", "same", "alright", "dunno", "asked",
    "language", "languages", "translate", "every", "world", "typos", "typo",
    "weather", "solve", "equation", "country", "capital", "morning", "evening",
    "hello", "friend", "friends", "feels", "feeling",
    "helsinki", "london", "berlin", "paris", "madrid", "tokyo", "tallinn", "tartu",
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
    "midgai": "midagi",
    "kle": "kuule",
    "plz": "palun",
    "pls": "palun",
    "plun": "palun",
    "paln": "palun",
    "tegelt": "tegelikult",
    "tegelkt": "tegelikult",
    "oke": "okei",
    "okidoki": "okei",
    "tänks": "aitäh",
    "tänud": "aitäh",
    "aitah": "aitäh",
    "aith": "aitäh",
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
    "soomekeel": "soome keel",
    "soomekeeles": "soome keeles",
    "saksakeel": "saksa keel",
    "saksakeeles": "saksa keeles",
    "venekeel": "vene keel",
    "venekeeles": "vene keeles",
    "igatkeelt": "igat keelt",
    "wut": "what",
    "wat": "what",
    "waht": "what",
    "hwat": "what",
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
    "arvta": "arvuta",
    "lahnda": "lahenda",
    "vorand": "võrrand",
    "vorrand": "võrrand",
    "ruutjur": "ruutjuur",
    "rudus": "ruudus",
    "kuubs": "kuubis",
    "kudas": "kuidas",
    "kuidass": "kuidas",
    "milal": "millal",
    "misk": "miks",
    "mikss": "miks",
    "kusimus": "küsimus",
    "kusimusi": "küsimusi",
    "moistatus": "mõistatus",
    "kiruta": "kirjuta",
    "krjuta": "kirjuta",
    "joonisa": "joonista",
    "joonisda": "joonista",
    "jonista": "joonista",
    "genereri": "genereeri",
    "genereeeri": "genereeri",
    "kosmas": "kosmos",
    "kosmasest": "kosmosest",
    "kosmase": "kosmose",
    "luletus": "luuletus",
    "luulets": "luuletus",
    "luuletst": "luuletus",
    "lultus": "luuletus",
    "suvalne": "suvaline",
    "tallinas": "tallinnas",
    "tallin": "tallinn",
    "tallnas": "tallinnas",
    "tartuss": "tartus",
    "kuidasläheb": "kuidas läheb",
    "miskeell": "mis kell",
    "miskell": "mis kell",
    "mison": "mis on",
    "keson": "kes on",
    "kuson": "kus on",
    "kason": "kas on",
    "misilm": "mis ilm",
    "misikka": "mis ikka",
    "räägiveel": "räägi veel",
    "midateeme": "mida teeme",
    "eitea": "ei tea",
    "eiole": "ei ole",
    "tereee": "tere",
    "tre": "tere",
    "jouuu": "jou",
    "tsauki": "tsau",
    "tšau": "tsau",
    "tšauki": "tsau",
    "tsua": "tsau",
    "šau": "tsau",
    "sau": "tsau",
    "nlai": "nali",
    "nsm": "niisama",
    "lhb": "läheb",
    "kds": "kuidas",
    "plj": "palju",
    "mtd": "mõtled",
    "rgi": "räägi",
    "mll": "millal",
    "dvj": "davai",
    "sup": "whats up",
    "idk": "ma ei tea",
    "how are u": "how are you",
    "how r u": "how are you",
    "how r you": "how are you",
    "r u": "are you",
    "thank u": "thank you",
    "thx u": "thank you",
    "weathr": "weather",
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
        "küsimus", "mõistatus", "vastus", "kirjaviga", "kirjavigadest", "vigadest",
        "paranda", "vabandust", "ütle", "täna", "rõõm", "külm", "õun", "jää", "öö",
        "sõna", "sõnad", "töö", "lahenda", "lühidalt", "koosta",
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


_VALID_SHORT_WORDS = {
    "mis", "kes", "kas", "kus", "siis", "nii", "see", "too", "kui", "aga", "ja", "või",
    "ei", "jah", "oli", "ole", "on", "saab", "teeb", "teen", "teeme", "anna", "mina", "sina",
    "tema", "meie", "teie", "nad", "kaks", "kolm", "neli", "viis", "kuus", "kass", "koer",
    "auto", "maja", "vesi", "tuli", "mets", "meri", "lind", "kala", "roos", "kuu", "päev",
    "aeg", "kool", "töö", "raha", "hind", "nimi", "ilm", "ilma", "kell", "kood", "mäng",
    "tere", "tsau", "hei", "jou", "nalja", "nali", "suur", "väga", "tark", "loll", "tobu",
    "ikka", "neti", "nett", "suva", "olgu", "igav", "lahe", "äge", "vau", "hea", "halb",
    "uus", "vana", "külm", "soe", "öö", "jää", "õun", "rõõm", "sõna", "keel", "üks",
    "kahe", "teha", "veel", "juba", "seal", "siin", "nüüd", "küll", "vist", "äkki", "mhm",
    "jep", "jap", "okei", "dvj", "sau", "tšau", "šau",
    "what", "who", "whom", "how", "why", "when", "from", "with", "this", "that", "have",
    "make", "code", "game", "joke", "poem", "time", "news", "test", "play", "work", "word",
    "good", "cool", "nice", "blue", "dark", "moon", "star", "math", "help", "sure", "find",
    "same", "real", "true", "done", "fast", "best", "name", "year", "life", "love",
    "you", "your", "are", "was", "were", "can", "will", "not", "yes", "the", "and", "for",
    "hey", "bye", "lol",
}

_SHORT_TYPO_TARGETS = (
    "tere", "tsau", "miks", "mis", "kes", "kas", "kus", "kell", "ilm", "kood", "nali",
    "mäng", "tark", "what", "when", "with", "from", "time", "joke", "poem", "code",
    "game", "help", "good", "cool", "nice", "math", "word", "play",
)


def _collapse_all_runs(w: str) -> str:
    return re.sub(r"(.)\1+", r"\1", w)


def fuzzy_repair_word(word: str) -> str:
    w = word.lower()
    if len(w) <= 2 or not w.isalpha():
        return w
    if w in SLANG_MAP_ET:
        return SLANG_MAP_ET[w]
    if w in ET_HINTS or w in EN_HINTS or w in CORE_LEXICON or w in _VALID_SHORT_WORDS:
        return w

    # Short words (3-4 chars): fix omitted täpitähed + clear single-edit intent typos ONLY when not already a valid word
    if len(w) <= 4:
        w_fold = fold_estonian(w)
        if w_fold != w:
            return w
        for cand in CORE_LEXICON:
            if len(cand) == 4 and any(ch in cand for ch in ET_CHARS) and fold_estonian(cand) == w:
                return cand
        collapsed_short = _collapse_all_runs(w)
        if collapsed_short in SLANG_MAP_ET:
            return SLANG_MAP_ET[collapsed_short]
        if collapsed_short in _VALID_SHORT_WORDS and len(collapsed_short) >= 3:
            return collapsed_short
        for tgt in _SHORT_TYPO_TARGETS:
            if abs(len(w) - len(tgt)) <= 1 and edit_distance_bounded(w, tgt, max_d=1) == 1:
                if sorted(w) == sorted(tgt) or (len(tgt) == 4 and w[0] == tgt[0]):
                    return tgt
        return w

    if stem_word(w) in CORE_LEXICON:
        return w

    # Collapse exaggerated repeated letters (e.g. "tereeee", "tallliinn", "luuuuuleeetus")
    collapsed = re.sub(r"(.)\1{2,}", r"\1\1", w)
    if collapsed != w:
        if collapsed in SLANG_MAP_ET:
            return SLANG_MAP_ET[collapsed]
        if collapsed in CORE_LEXICON:
            return collapsed
    collapsed1 = _collapse_all_runs(w)
    if collapsed1 != w:
        if collapsed1 in SLANG_MAP_ET:
            return SLANG_MAP_ET[collapsed1]
        if collapsed1 in CORE_LEXICON:
            return collapsed1
        c1_fold = fold_estonian(collapsed1)
        for cand in CORE_LEXICON:
            if _collapse_all_runs(cand) == collapsed1 or _collapse_all_runs(fold_estonian(cand)) == c1_fold:
                return cand

    max_d = 1 if len(w) <= 7 else 2
    best = w
    best_d = max_d + 1
    w_fold = fold_estonian(w)
    for cand in CORE_LEXICON:
        if abs(len(cand) - len(w)) > max_d:
            continue
        if abs(len(cand) - len(w)) >= 2 and fold_estonian(cand) != w_fold:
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
        df = edit_distance_bounded(w_fold, fold_estonian(cand), max_d=max_d)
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


WORLD_LANG_NAMES: Dict[str, str] = {
    "eesti": "et", "estonian": "et",
    "inglise": "en", "english": "en",
    "soome": "fi", "finnish": "fi", "suomi": "fi", "suomea": "fi", "suomeksi": "fi",
    "saksa": "de", "german": "de", "deutsch": "de",
    "prantsuse": "fr", "french": "fr", "français": "fr", "francais": "fr",
    "hispaania": "es", "spanish": "es", "español": "es", "espanol": "es",
    "itaalia": "it", "italian": "it", "italiano": "it",
    "portugali": "pt", "portuguese": "pt", "português": "pt",
    "rootsi": "sv", "swedish": "sv", "svenska": "sv",
    "norra": "no", "norwegian": "no", "norsk": "no",
    "taani": "da", "danish": "da", "dansk": "da",
    "hollandi": "nl", "dutch": "nl", "nederlands": "nl",
    "poola": "pl", "polish": "pl", "polski": "pl",
    "tšehhi": "cs", "czech": "cs",
    "slovaki": "sk", "slovak": "sk",
    "ungari": "hu", "hungarian": "hu",
    "rumeenia": "ro", "romanian": "ro",
    "türgi": "tr", "turkish": "tr",
    "vene": "ru", "russian": "ru",
    "ukraina": "uk", "ukrainian": "uk",
    "läti": "lv", "latvian": "lv",
    "leedu": "lt", "lithuanian": "lt",
    "jaapani": "ja", "japanese": "ja",
    "hiina": "zh-CN", "chinese": "zh-CN",
    "korea": "ko", "korean": "ko",
    "araabia": "ar", "arabic": "ar",
    "kreeka": "el", "greek": "el",
    "heebrea": "he", "hebrew": "he",
    "tai": "th", "thai": "th",
    "vietnami": "vi", "vietnamese": "vi",
    "indoneesia": "id", "indonesian": "id",
    "hindi": "hi",
    "ladina": "la", "latin": "la",
    "bulgaaria": "bg", "bulgarian": "bg",
    "horvaatia": "hr", "croatian": "hr",
    "serbia": "sr", "serbian": "sr",
    "sloveenia": "sl", "slovenian": "sl",
    "islandi": "is", "icelandic": "is",
    "katalaani": "ca", "catalan": "ca",
    "suahiili": "sw", "swahili": "sw",
}

WORLD_LANG_LABELS_ET: Dict[str, str] = {
    "et": "eesti", "en": "inglise", "fi": "soome", "de": "saksa", "fr": "prantsuse",
    "es": "hispaania", "it": "itaalia", "pt": "portugali", "sv": "rootsi", "no": "norra",
    "da": "taani", "nl": "hollandi", "pl": "poola", "cs": "tšehhi", "sk": "slovaki",
    "hu": "ungari", "ro": "rumeenia", "tr": "türgi", "ru": "vene", "uk": "ukraina",
    "lv": "läti", "lt": "leedu", "ja": "jaapani", "zh-CN": "hiina", "ko": "korea",
    "ar": "araabia", "el": "kreeka", "he": "heebrea", "th": "tai", "vi": "vietnami",
    "id": "indoneesia", "hi": "hindi", "la": "ladina", "bg": "bulgaaria", "hr": "horvaatia",
    "sr": "serbia", "sl": "sloveenia", "is": "islandi", "ca": "katalaani", "sw": "suahiili",
}

_FOREIGN_HINTS: Dict[str, Tuple[Tuple[str, ...], str]] = {
    "fi": (("mitä", "mikä", "paljonko", "kuinka", "kiitos", "huomenta", "terve", "moi", "heippa", "missä", "milloin", "kuka", "olet", "suomi", "suomea", "hyvää", "hyvin", "minä", "sinä", "haluan", "osaa", "ymmärtää", "kyllä", "miten", "tänään", "huomenna", "kuuluu", "sää", "helsingissä"), ""),
    "de": (("hallo", "guten", "wie", "geht", "gehts", "ich", "bist", "sind", "nicht", "warum", "wann", "welches", "welche", "deutsch", "danke", "bitte", "über", "können", "weiß", "morgen", "wetter", "erzähl", "witz", "rechnen", "wurzel", "heiße", "heisse"), "ß"),
    "fr": (("bonjour", "salut", "merci", "comment", "pourquoi", "quand", "quel", "quelle", "suis", "avec", "dans", "français", "francais", "cest", "quest", "demain", "temps", "raconte", "blague", "combien", "pouvez", "allez", "vous", "parlez"), ""),
    "es": (("hola", "gracias", "buenos", "buenas", "cómo", "estás", "qué", "quién", "cuándo", "cuánto", "dónde", "español", "espanol", "tiempo", "clima", "cuéntame", "chiste", "puedes", "tengo", "quiero", "hacer", "hablas"), "¿¡ñ"),
    "it": (("ciao", "buongiorno", "grazie", "prego", "perché", "quando", "quanto", "dove", "italiano", "racconta", "barzelletta", "puoi", "sono", "stai", "cosa", "come"), ""),
    "pt": (("olá", "obrigado", "obrigada", "você", "voce", "tudo", "bem", "bom", "por", "quando", "quanto", "onde", "português", "piada", "vocês"), "ãç"),
    "sv": (("hej", "hallå", "tack", "hur", "vad", "vem", "varför", "när", "mycket", "väder", "svenska", "berätta", "skämt", "jag", "heter"), "å"),
    "da": (("hej", "tak", "hvordan", "hvad", "hvem", "hvorfor", "hvornår", "hvor", "vejr", "dansk", "fortæl"), "æøå"),
    "no": (("hei", "takk", "hvordan", "hva", "hvem", "hvorfor", "når", "hvor", "vær", "norsk", "fortell"), "æøå"),
    "nl": (("hallo", "bedankt", "dank", "hoe", "wat", "waarom", "wanneer", "waar", "hoeveel", "weer", "nederlands", "vertel", "grap", "goed", "ben"), ""),
    "pl": (("cześć", "czesc", "dzień", "dobry", "dziękuję", "dziekuje", "dlaczego", "kiedy", "gdzie", "ile", "pogoda", "polski", "żart", "opowiedz", "jestem", "jaka", "jest"), "łąęśźżćń"),
    "cs": (("ahoj", "dobrý", "děkuji", "dekuji", "jak", "proč", "kdy", "kde", "kolik", "počasí", "česky", "vtip", "co", "jsi"), "řěůč"),
    "hu": (("szia", "köszönöm", "hogy", "miért", "mikor", "hol", "mennyi", "időjárás", "magyar", "vicc", "vagy"), "őű"),
    "ro": (("salut", "bună", "mulțumesc", "multumesc", "cum", "ce", "de", "când", "unde", "cât", "vremea", "română", "glumă"), "ăășțâî"),
    "tr": (("merhaba", "selam", "teşekkür", "tesekkur", "nasıl", "nasil", "nedir", "neden", "nerede", "hava", "türkçe", "fıkra", "anlat", "kaç", "günaydın"), "ğşı"),
    "lv": (("sveiki", "sveiks", "labdien", "paldies", "cik", "kad", "kur", "kāpēc", "laiks", "latviešu", "joks", "pastāsti", "esmu"), "āēīūķļņģ"),
    "lt": (("labas", "ačiū", "aciu", "kaip", "kiek", "kada", "kur", "kodėl", "oras", "lietuvių", "pokštas", "papasakok"), "ėįų"),
    "id": (("halo", "selamat", "terima", "kasih", "apa", "siapa", "mengapa", "kapan", "berapa", "cuaca", "ceritakan", "lelucon"), ""),
    "vi": (("xin", "chào", "cảm", "bạn", "tại", "bao", "nhiêu", "thời", "tiết", "tiếng"), ""),
    "sw": (("habari", "jambo", "asante", "nini", "nani", "kwa", "lini", "wapi", "ngapi", "hali", "hewa"), ""),
    "is": (("hvað", "klukkan", "halló", "góðan", "daginn", "takk", "íslenska", "veður"), "ðþ"),
}


def _detect_unicode_script(text: str) -> Optional[str]:
    """Instant script detection for Cyrillic, CJK, Kana, Hangul, Arabic, Greek, Hebrew, Devanagari, Thai."""
    cyr = 0
    for ch in text:
        cp = ord(ch)
        if 0x3040 <= cp <= 0x30FF or 0x31F0 <= cp <= 0x31FF:
            return "ja"
        if 0xAC00 <= cp <= 0xD7AF or 0x1100 <= cp <= 0x11FF:
            return "ko"
        if 0x0600 <= cp <= 0x06FF or 0x0750 <= cp <= 0x077F:
            return "ar"
        if 0x0900 <= cp <= 0x097F:
            return "hi"
        if 0x0370 <= cp <= 0x03FF:
            return "el"
        if 0x0590 <= cp <= 0x05FF:
            return "he"
        if 0x0E00 <= cp <= 0x0E7F:
            return "th"
        if 0x10A0 <= cp <= 0x10FF:
            return "ka"
        if 0x0530 <= cp <= 0x058F:
            return "hy"
        if 0x0980 <= cp <= 0x09FF:
            return "bn"
        if 0x0B80 <= cp <= 0x0BFF:
            return "ta"
        if 0x0400 <= cp <= 0x04FF:
            cyr += 1
    if any(0x4E00 <= ord(ch) <= 0x9FFF for ch in text):
        return "zh-CN"
    if cyr >= 2 or cyr > 0 and not re.search(r"[a-zA-Z]{4,}", text):
        low = text.lower()
        if any(ch in low for ch in ("і", "ї", "є", "ґ")):
            return "uk"
        if "ъ" in low and "ы" not in low and "э" not in low:
            return "bg"
        return "ru"
    return None


def detect_language(text: str, memory: Optional[List[Dict[str, Any]]] = None) -> str:
    """Detect user's ISO language ('et', 'en', 'fi', 'de', 'ja', etc.) or 'unknown' for remote auto-detect."""
    raw = text.strip()
    low = raw.lower()

    # 1. Explicit imperative switch commands ("räägi soome keeles", "speak german", "in spanish")
    if any(p in low for p in ("räägi eesti", "vasta eesti", "eesti keeles palun", "in estonian", "speak estonian")):
        return "et"
    if any(p in low for p in ("speak english", "in english", "answer in english", "inglise keeles palun", "räägi inglise", "vasta inglise")):
        return "en"
    if not re.match(r"^(?:kas sa|kas te|can you|do you|mis on|kuidas on|tõlgi|translate)\b", low):
        m_sw = re.search(r"\b(?:räägi|vasta|kirjuta|speak|answer|reply\s+in|write\s+in|in|auf|en|parle|puhu)\s+([a-zõäöüšžñçáéíóú]{3,16})(?:\s+keeles|\s+keelde)?\b", low)
        if m_sw:
            code = WORLD_LANG_NAMES.get(m_sw.group(1).strip())
            if code:
                return code

    # 2. Instant Unicode script detection (Cyrillic, Japanese, Korean, Chinese, Arabic, Hindi, etc.)
    script_lang = _detect_unicode_script(raw)
    if script_lang:
        return script_lang

    # 3. Check Latin words (with typo repair on copy for et/en scoring so broken Estonian still scores 'et')
    words_raw = re.findall(r"[a-zõäöüšžñáéíóúàèìòùâêîôûąćęłńśźżřěůőűășițāēīūķļņģæøåç-]+", low)
    if not words_raw:
        if memory:
            for turn in reversed(memory[-4:]):
                lang = (turn.get("meta") or {}).get("lang")
                if lang and lang != "unknown":
                    return lang
        return "et"

    # Score foreign European/global Latin-script candidates first
    best_f_lang = ""
    best_f_score = 0
    for code, (kws, uniq_chars) in _FOREIGN_HINTS.items():
        sc = 0
        if uniq_chars and any(ch in low for ch in uniq_chars):
            sc += 3
        for w in words_raw:
            if w in kws:
                sc += 3 if len(w) >= 4 else 2
        for phrase in kws:
            if " " in phrase and phrase in low:
                sc += 3
        if sc > best_f_score:
            best_f_score = sc
            best_f_lang = code

    # Score Estonian + English using both raw tokens and typo-repaired forms
    repaired_low = normalize_text(raw, repair_typos=True)
    words_rep = re.findall(r"[a-zõäöüšž]+", repaired_low)
    et_score = (3 if "õ" in low else 0) + (2 if any(ch in low for ch in ("š", "ž")) else 0)
    en_score = 0
    for w in set(words_raw + words_rep):
        if w in ET_HINTS or (w in _VALID_SHORT_WORDS and w not in EN_HINTS):
            et_score += 2
        if w in EN_HINTS:
            en_score += 2
        sw = stem_word(w)
        if sw != w:
            if sw in ET_HINTS:
                et_score += 1
            elif sw in EN_HINTS:
                en_score += 1

    if best_f_score >= 2 and best_f_score > et_score and best_f_score > en_score:
        return best_f_lang
    if en_score > et_score:
        return "en"
    if et_score > 0 or any(ch in low for ch in ("õ", "ä", "ö", "ü", "š", "ž")):
        return "et"

    # Ambiguous pure-gibberish / domain / single capitalized entity stays with conversation language
    toks_raw = raw.split()
    is_proper_entity = bool(toks_raw) and all(t[:1].isupper() for t in toks_raw)
    if is_gibberish_or_sound(raw)[0] or re.search(r"https?://|\.[a-z]{2,4}\b", low) or is_proper_entity:
        if memory:
            for turn in reversed(memory[-4:]):
                lang = (turn.get("meta") or {}).get("lang")
                if lang and lang != "unknown":
                    return lang
        return "et"

    # Unknown Latin-script phrase -> signal caller to run universal auto-detection
    if len(words_raw) >= 2 or (len(words_raw) == 1 and len(words_raw[0]) >= 4):
        return "unknown"

    if memory:
        for turn in reversed(memory[-6:]):
            lang = (turn.get("meta") or {}).get("lang")
            if lang and lang != "unknown":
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
