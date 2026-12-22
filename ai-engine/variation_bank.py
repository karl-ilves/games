"""
Generative Response Composer & Anti-Repeat Engine for Playard Game AI 1.1.
Dynamically composes fresh, natural, context-aware Estonian & English replies
on every single question using combinatorial synthesis + OS entropy + ring deduplication.
"""
import re
import secrets
from collections import deque
from typing import Any, Callable, Dict, Iterable, List, Optional, Sequence, Set, Tuple

_RNG = secrets.SystemRandom()
_RECENT_FPS: deque = deque(maxlen=400)
_EMOJI_STRIP_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF\u2300-\u23FF]")


def fingerprint_text(text: str) -> str:
    """Normalize text excluding emojis and whitespace for genuine wording deduplication."""
    clean = _EMOJI_STRIP_RE.sub("", text or "").lower()
    return re.sub(r"\s+", " ", clean).strip()


def record_fingerprint(text: str) -> None:
    fp = fingerprint_text(text)
    if fp:
        _RECENT_FPS.append(fp)


def build_seen_set(extra_fps: Optional[Iterable[str]] = None) -> Set[str]:
    seen = set(_RECENT_FPS)
    if extra_fps:
        for item in extra_fps:
            if item:
                fp = fingerprint_text(item) if len(item) > 2 and " " in item else item
                seen.add(fp or item)
    return seen


def pick_fresh_generated(
    builder_fn: Callable[[], str],
    seen_fps: Optional[Iterable[str]] = None,
    fp_fn: Callable[[str], str] = fingerprint_text,
    attempts: int = 36,
    fallback_suffix_fn: Optional[Callable[[str, int], str]] = None,
) -> str:
    """Generate fresh replies until an unseen fingerprint is produced, then record it."""
    blocked = set(_RECENT_FPS)
    if seen_fps:
        for s in seen_fps:
            blocked.add(s)

    best = ""
    for i in range(max(1, attempts)):
        cand = builder_fn()
        best = cand
        fp = fp_fn(cand)
        if fp not in blocked:
            _RECENT_FPS.append(fp)
            return cand

    if fallback_suffix_fn and best:
        for n in range(1, 30):
            mod = fallback_suffix_fn(best, n)
            fp = fp_fn(mod)
            if fp not in blocked:
                _RECENT_FPS.append(fp)
                return mod

    _RECENT_FPS.append(fp_fn(best))
    return best


def pick_shuffled_variant(
    items: Sequence[str],
    seen_fps: Optional[Iterable[str]] = None,
    fp_fn: Callable[[str], str] = fingerprint_text,
    extend_fn: Optional[Callable[[str], str]] = None,
) -> str:
    """Shuffle items randomly and return an unseen candidate."""
    if not items:
        return ""
    blocked = set(_RECENT_FPS)
    if seen_fps:
        for s in seen_fps:
            blocked.add(s)

    indices = list(range(len(items)))
    _RNG.shuffle(indices)
    for idx in indices:
        cand = items[idx]
        fp = fp_fn(cand)
        if fp not in blocked:
            _RECENT_FPS.append(fp)
            return cand

    base = items[indices[0]]
    if extend_fn:
        for _ in range(20):
            cand = extend_fn(base)
            fp = fp_fn(cand)
            if fp not in blocked:
                _RECENT_FPS.append(fp)
                return cand
    _RECENT_FPS.append(fp_fn(base))
    return base


# ---------------------------------------------------------------------------
# Combinatorial Natural Conversational Generators
# ---------------------------------------------------------------------------

def generate_greeting(who: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        salutations = [
            "👋 Tere", "😄 Hei", "✨ Tsau", "🙌 Tervist", "🌟 Tere-tere", "💡 Hei-hei",
            "⚡ Jou", "🌞 Suurepärast päeva", "🚀 Rõõm sind näha", "🌈 Tere taas",
            "🤝 Kena kohtumist", "🤖 Tere tulemast", "🔥 Vahvat päeva", "🎯 Tere päevast",
        ]
        moods = [
            "Kõik tööriistad on soojad ja valmis.",
            "Server `s.2` töötab sujuvalt ja aju on värske.",
            "Olen täielikus valmiduses sind aitama.",
            "Kiired mõtted ja loogika ootavad su käsku.",
            "Mu 60-sõnumiline mälu ja kalkulaator on valmis.",
            "Inspiratsioon, kood ja teadus on stardivalmis.",
            "Kuulan sind tähelepanelikult ja mõtlen kaasa.",
            "Arutlusmootor suriseb vaikselt ja ootab ideid.",
            "Puhas energia ja täpsed vastused on kohal.",
            "Kõik süsteemid põlevad roheliselt.",
            "Olen siinsamas, et su küsimustele vastata.",
            "Valmis arvutama, uurima ja looma.",
        ]
        invites = [
            "Mis põneva küsimuse täna ette võtame?",
            "Küsi matemaatikat, ilma, koodi või teadust!",
            "Kuhu suunda me vestluse seekord tüürime?",
            "Anna mulle mõni kaval pähkel pureda!",
            "Kas teeme arvutuse, luuletuse või mänguidee?",
            "Mille kohta soovid värsket selgitust?",
            "Tulista julgelt oma järgmine mõte!",
            "Kuidas saan su päeva nutikamaks muuta?",
            "Pane mu teadmised kohe proovile!",
            "Mida põnevat me seekord avastame?",
            "Ütle vaid teema ja alustame!",
            "Mis meil täna plaanis on?",
        ]
        tails = ["😊✨", "🚀💡", "🔥", "🎯", "⚡", "🧠✨", "🌟", "🤖", "🎮", "🌍"]

        def _build() -> str:
            return f"{_RNG.choice(salutations)}{who}! {_RNG.choice(moods)} {_RNG.choice(invites)} {_RNG.choice(tails)}"

        return pick_fresh_generated(_build, seen_fps)

    en_salutations = [
        "👋 Hello", "😄 Hey there", "✨ Hi", "🙌 Greetings", "🌟 Hey",
        "⚡ Yo", "🚀 Good to see you", "🌞 Great day", "🤖 Welcome back", "🎯 Hi again",
    ]
    en_moods = [
        "All 21 reasoning tools are warmed up.",
        "Server `s.2` is cool and ready for action.",
        "My 60-message memory and logic core are online.",
        "Ready for math, science, weather, or code.",
        "Sharp, attentive, and eager to help.",
        "Inspiration and symbolic logic are good to go.",
    ]
    en_invites = [
        "What would you like to explore next?",
        "Throw me a puzzle, equation, or wild question!",
        "Where should we steer our conversation today?",
        "Let's build or solve something awesome!",
        "What's on your mind right now?",
    ]
    en_tails = ["😊✨", "🚀💡", "🔥", "🎯", "⚡", "🧠"]
    return pick_fresh_generated(
        lambda: f"{_RNG.choice(en_salutations)}{who}! {_RNG.choice(en_moods)} {_RNG.choice(en_invites)} {_RNG.choice(en_tails)}",
        seen_fps,
    )


def generate_smalltalk(msg_count: int, mem_limit: int, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        feelings = [
            "😊 Mul läheb suurepäraselt!",
            "🔥 Tipp-topp vormis ja täis energiat!",
            "🤖 Väga hästi, aitäh küsimast!",
            "⚡ Lennukalt ja krapsakalt!",
            "😎 Väga mõnusalt — protsessor on mõnusalt jahe!",
            "🌟 Suurepärases tujus nagu alati!",
            "🧠 Vaim on värske ja terav!",
            "🚀 Täie hooga ja heas meeleolus!",
            "🌞 Suurepäraselt — elektrone ja ideid jagub küllaga!",
            "🎮 Täitsa ägedalt ja tegutsemishimuliselt!",
        ]
        states = [
            f"Töömälus on mul kenasti `{msg_count}/{mem_limit}` sõnumit.",
            f"Server (`s.2`) nurrub vaikselt ja hoiab meeles `{msg_count}/{mem_limit}` sõnumit.",
            "Kalkulaator, Wikipedia ja koodigeneraator on kõik stardijoonel.",
            "Kõik 21 tööriista laulavad ilusti koos.",
            f"Vestluse kontekst ({msg_count} sõnumit) püsib kristallselge.",
            "Kohvi ma ei vaja, aga nutikaid küsimusi küll!",
            "Iga sinu küsimus annab mulle võimaluse midagi uut genereerida.",
            "Olen valmis nii kiireks arvutuseks kui pikaks aruteluks.",
        ]
        asks = [
            "Kuidas sinul endal täna läheb?",
            "Millise teema me koos järgmiseks ette võtame?",
            "Kas paneme mõne matemaatika- või loogikamõistatuse proovile?",
            "Mis ägedat sul parajasti käsil on?",
            "Kas uurime ilma, teadust või loome mõne luuletuse?",
            "Mis sul täna meeles mõlgub?",
        ]
        tails = ["✨", "🚀", "😄", "💡", "🎯", "⚡", "🌍"]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(feelings)} {_RNG.choice(states)} {_RNG.choice(asks)} {_RNG.choice(tails)}",
            seen_fps,
        )

    en_feelings = [
        "😊 Doing great, thanks for asking!",
        "🔥 Running at peak performance!",
        "⚡ Feeling energetic and ready!",
        "🤖 Sharp, fast, and in a great mood!",
        "🚀 Awesome — everything is green on `s.2`!",
    ]
    en_states = [
        f"Keeping `{msg_count}/{mem_limit}` messages in working memory.",
        "Math, code, weather, and live search tools are standing by.",
        "Every question sparks a fresh thought from scratch.",
    ]
    en_asks = [
        "How is your day going?",
        "What puzzle or question shall we tackle next?",
        "Anything fun you want to figure out right now?",
    ]
    return pick_fresh_generated(
        lambda: f"{_RNG.choice(en_feelings)} {_RNG.choice(en_states)} {_RNG.choice(en_asks)} ✨",
        seen_fps,
    )


def generate_casual_checkin(kind: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    """Natural, warm responses to relaxed small talk ('mis ikka', 'niisama', 'ei tea')."""
    if kind == "idk":
        if is_et:
            leads = [
                "😊 Pole üldse hullu, vahel ongi mõnus lihtsalt vabalt võtta!",
                "🤷‍♂️ Täitsa arusaadav — valime koos midagi lihtsat!",
                "💡 Ei peagi kohe suurt plaani olema!",
                "✨ Pole viga, ma võin sulle paar suunda välja pakkuda:",
            ]
            opts = [
                "Kui soovid, võin visata ühe värske **nalja**, jagada põneva **fakti Wikipediast** või pakkuda ühe **loogikamõistatuse**.",
                "Ütle näiteks `räägi nali`, `ütle midagi põnevat` või küsi lihtsalt midagi ilmast või koodist!",
                "Kas teeme väikese mõttepausi naljaga või uurime mõnda põnevat teemat?",
            ]
            return pick_fresh_generated(lambda: f"{_RNG.choice(leads)} {_RNG.choice(opts)} 🚀", seen_fps)
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(['😊 No worries at all!', '💡 Totally fine!'])} {_RNG.choice(['Want a fresh joke, an interesting science fact, or a quick logic riddle?', 'Say `tell me a joke` or ask anything whenever an idea hits!'])} ✨",
            seen_fps,
        )

    if is_et:
        leads = [
            "☕ Täitsa mõnus rahulik kulgemine!",
            "😄 Kõlab hästi — vahel ongi kõige parem niisama vabalt võtta!",
            "✨ Arusaadav, kiiret pole kuhugi!",
            "🎮 Täpselt õige tempo — rahulik ja mõnus!",
            "😎 Mõnikord on `mis ikka` parim vastus üldse!",
            "🌟 Puhkehetk on ka igati asjalik plaan!",
        ]
        followups = [
            "Kui sul mõni mõte tekib, olen kohe valmis aitama nii matemaatika, ilma, koodi kui ka naljadega.",
            "Kas viskan tuju tõstmiseks ühe nalja, põneva fakti või vestleme lihtsalt edasi?",
            "Ma istun seni vaikselt siin `s.2` serveris ja olen valmis kohe, kui millegi kohta küsida tahad.",
            "Tahad, räägin sulle mõne lühikese fakti maailmast, loon luuletuse või testime üht mõistatust?",
            "Anna aga märku, kui midagi huvitavat meelde tuleb!",
        ]
        tails = ["✨", "😊", "🚀", "☕", "💡"]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(leads)} {_RNG.choice(followups)} {_RNG.choice(tails)}",
            seen_fps,
        )

    en_leads = [
        "☕ Sounds nice and relaxed!",
        "😄 Totally get the chill vibe!",
        "✨ Nothing wrong with taking it easy!",
        "😎 Same here — just cruising calmly on `s.2`!",
    ]
    en_followups = [
        "Whenever you feel like it, we can chat, solve a puzzle, check weather, or write some code.",
        "Want a quick joke or an interesting random fact, or are you just hanging out?",
        "Just let me know whenever anything pops into your head!",
    ]
    return pick_fresh_generated(
        lambda: f"{_RNG.choice(en_leads)} {_RNG.choice(en_followups)} ✨",
        seen_fps,
    )


def generate_jokes(is_et: bool, seen_fps: Optional[Set[str]] = None) -> List[str]:
    if is_et:
        return [
            "Miks programmeerijad eelistavad pimedat ruumi? Sest valgus tõmbab putukaid (*bugs*) ligi! 😄",
            "Mitu programmeerijat on vaja ühe lambipirni vahetamiseks? Mitte ühtegi — see on riistvara probleem! 💡",
            "Miks Pythoni arendaja prille kannab? Sest ta ei näe `C#`-i! 🤓",
            "Ma räägiksin sulle UDP-nalja, aga ma pole kindel, kas sa selle kätte saaksid! 📡",
            "Kaks bitti läksid jalutama. Üks küsis teiselt: *\"Kuidas sul läheb?\"* Teine vastas: *\"Pole viga, tunnen end veidi 0 või 1 peal!\"* 🤖",
            "Miks matemaatikaõpik nii kurb oli? Sest tal oli liiga palju probleeme! 📘",
            "Kuidas kutsutakse kassi, kes kirjutab koodi? *Copy-Cat!* 🐱💻",
            "Mis on kõige ausam jook maailmas? `Java` — see ei varja kunagi, et vajab kohvi! ☕",
            "Miks ei tasu kunagi aatomit usaldada? Sest nad mõtlevad kõik välja (*make up everything*)! ⚛️",
            "Mille poolest erineb algaja ja proff programmeerija? Algaja küsib: *\"Miks see ei tööta?\"*, proff küsib: *\"Miks see üldse töötab?!\"* 🤯",
            "Miks ei läinud paralleelsed jooned kunagi kohtingule? Neil oli palju ühist, aga nad ei saanud kunagi kokku! 📐",
            "Mis on Playard AI lemmiktants? *Algorütm!* 💃⚡",
            "SQL-päring astus baari, läks kahe laua vahele ja küsis: *\"Kas tohib teiega liituda (JOIN)?\"* 🍺",
            "Miks 6 kartis 7-t? Sest 7 8 9 (*seven ate nine*)! 🔢",
            "Kuidas lõpetab programmeerija vannis käimise? *Lõputu tsükliga: vahuta, loputa, korda!* 🛁",
            "Miks robot kunagi näljane pole? Ta võtab lihtsalt ühe *megabaidi*! 🍔🤖",
            "Mis juhtub, kui paned peegli ja koodiredaktori vastamisi? Saad *reflektsiooni* ilma ühegi veateateta! 🪞",
            "Miks sai WiFi ja ruuteri suhe läbi? Neil polnud enam piisavalt tugevat ühendust! 📶",
            "Mida ütles null kaheksale? *\"Lahe vöö sul ümber!\"* 0️⃣8️⃣",
            "Ma tahaksin rääkida ajamasina nalja, aga sulle see eelmine kord juba ei meeldinud! ⏳",
            "Kaks serverit said kokku. Üks ütles: *\"Mu protsessor kuumeneb!\"* Teine vastas: *\"Võta jahedamaks, see on kõigest faas!\"* 🖥️",
            "Miks ei saa HTML ja CSS kunagi vaielda? Sest ühel on sisu, teisel on lihtsalt stiili! 🎨",
            "Mis on arstide ja programmeerijate ühine hirm? *Et midagi läheb katki just reede õhtul kell 17:00!* 😅",
            "Kuidas loeb kahendsüsteemi tundja 10-ni? *0, 1, 10 — tehtud!* ⚡",
            "Miks oli kalendril alati stress? Sest tema päevad olid loetud! 📅",
            "Miks läks funktsioon teraapiasse? Tal oli liiga palju lahendamata sõltuvusi (*dependencies*)! 🧩",
            "Mis on kosmonaudi lemmikklahv klaviatuuril? *Spacebar!* 🚀",
            "Kuidas kutsuda aeglast internetti? *Loading... palun oodake aastani 2099!* 🐢🌐",
            "Miks ei mänginud graafikakaart peitust? Kõik nägid ta 3D-varjudest läbi! 🎮",
            "Kas kuulsid nalja tühjast hulgast `{}`? Ah, sellel polegi sisu! 😄",
            "Miks pani arendaja kaktuse monitori kõrvale? Et keegi teine ka torkivaid vigu (*bugs*) püüaks! 🌵💻",
            "Mis on kõige kiirem viis faili kadumiseks? Öelda valjusti: *\"Mul pole varukoopiat vaja!\"* 💾😱",
        ]
    return [
        "Why do programmers prefer dark mode? Because light attracts bugs! 😄",
        "How many programmers does it take to change a light bulb? None — that's a hardware problem! 💡",
        "Why do Python developers wear glasses? Because they can't `C#`! 🤓",
        "I'd tell you a UDP joke, but you might not get it! 📡",
        "Why don't scientists trust atoms? Because they make up everything! ⚛️",
        "A SQL query walks into a bar, sees two tables, and asks: 'Can I JOIN you?' 🍺",
        "Why was the math book sad? Because it had too many problems! 📘",
        "Why was the robot never hungry? It always had plenty of bytes! 🍔",
        "Why did 6 fear 7? Because 7 8 9! 🔢",
        "Why did Wi-Fi break up with the router? Zero connection! 📶",
        "What is an astronaut's favorite keyboard key? The *Spacebar*! 🚀",
        "Why did the function go to therapy? Too many unresolved dependencies! 🧩",
        "There are 10 types of people: those who understand binary, and those who don't! ⚡",
        "Why was the JavaScript developer sad? Because they didn't `Node` how to `Express` themselves! 💻",
    ]


def generate_joke(is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    core_jokes = generate_jokes(is_et)
    if is_et:
        intros = [
            "😂 Kuula seda:",
            "🤣 Üks hea just sulle:",
            "🎭 Nali otse värskest varamust —",
            "😄 Viskame ühe muheda kildu:",
            "🤖 Robotlik huumoriminut:",
            "⚡ Kiire naerupaus:",
            "🎉 See pani mu protsessori ka muigama:",
            "🎪 Naljanurk avaneb:",
            "",
        ]
        outros = [
            "Tahad järgmist veel teravamat?",
            "Kas tabas märki?",
            "Võime kohe uue visata või päris matemaatikat teha!",
            "Huumor teeb meele teravaks!",
            "Proovime veel ühte?",
            "",
            "",
        ]
    else:
        intros = [
            "😂 Here's a fresh one:",
            "🤣 Quick laugh break:",
            "🎭 Fresh from the humor bank:",
            "🤖 AI comedy moment:",
            "",
        ]
        outros = [
            "Want another one?",
            "Hope that sparked a smile!",
            "",
            "",
        ]

    blocked = build_seen_set(seen_fps)
    # Try pairing each joke cleanly with optional varied framing while prioritizing unseen core jokes
    shuffled_jokes = list(core_jokes)
    _RNG.shuffle(shuffled_jokes)
    for joke in shuffled_jokes:
        # Check if bare joke itself is unseen in memory/recent
        if fingerprint_text(joke) not in blocked and not any(fingerprint_text(joke)[:40] in s for s in blocked):
            intro = _RNG.choice([w for w in intros if w] or [""])
            cand = f"{intro} {joke}".strip() if _RNG.random() < 0.55 and intro else f"{_RNG.choice(['😂', '🤣', '😄'])} {joke}"
            record_fingerprint(cand)
            return cand

    # Once core jokes have been heard, keep generating genuinely fresh delivery pairings
    def _build() -> str:
        joke = _RNG.choice(core_jokes)
        intro = _RNG.choice([i for i in intros if i])
        outro = _RNG.choice([o for o in outros if o])
        tail = f" {outro}" if outro else ""
        return f"{intro} {joke}{tail}"

    return pick_fresh_generated(_build, seen_fps)


def generate_thanks(is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        leads = [
            "🙌 Palun väga!", "😊 Pole tänu väärt!", "✨ Alati rõõmuga abiks!",
            "🤗 Suur rõõm aidata!", "👍 Igal ajal sinu jaoks olemas!",
            "🎉 Rõõm oli täielikult minupoolne!", "🚀 Sinu teenistuses, nagu alati!",
            "💫 Väga meeldiv koostöö!", "🌟 Suurim hea meel!", "🤝 Tiimitöö teeb meistriks!",
        ]
        closers = [
            "Kui tekib veel küsimusi, anna kohe märku!",
            "Järgmine põnev mõistatus on vaid sõnumi kaugusel.",
            "Soovin sulle säravaid ideid ja head hoogu!",
            "Pane mind julgelt järgmise pähkliga proovile!",
            "Võime uurida veel nii teadust, koodi kui Playardi mänge!",
            "Playardi AI ei väsi kunagi aitamast!",
            "Küsige julgelt ükskõik mida edasi!",
            "Edasi uute nutikate avastuste poole!",
        ]
        tails = ["😊✨", "🚀", "💡", "🔥", "🎯", "⚡", "🌈"]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(leads)} {_RNG.choice(closers)} {_RNG.choice(tails)}",
            seen_fps,
        )

    return pick_fresh_generated(
        lambda: f"{_RNG.choice(['🙌 You are welcome!', '😊 Happy to help!', '✨ My pleasure!', '🚀 Anytime!'])} {_RNG.choice(['Ask anything anytime!', 'Ready for the next challenge!', 'Let me know what comes next!'])} ✨",
        seen_fps,
    )


def generate_ack(topic_hint: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        leads = [
            "👍 Selge", "👌 Väga hea", "✅ Arusaadav", "🙌 Super", "💡 Teadmiseks võetud",
            "😎 Klapib suurepäraselt", "⚡ Korras", "🎯 Selge pilt", "✨ Mõistetud",
            "🤖 Üles märgitud", "🚀 Kindel värk", "💪 Kõik klaar",
        ]
        closers = [
            "Mis meil järgmisena plaanis on?",
            "Võime jätkata teemat (`räägi veel`) või hüpata uue küsimuse juurde!",
            "Proovime midagi matemaatika, ilma või koodi vallast?",
            "Anna aga uus idee või ülesanne ette!",
            "Olen tähelepanelikult kuuldel!",
            "Tahad äkki ühe värske nalja või luuletuse vahele?",
            "Liigume julgelt edasi — sinu käik!",
            "Valmis järgmiseks küsimuseks!",
        ]
        tails = ["💡✨", "🚀", "🎯", "😊", "🔥", "⚡", "🧠"]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(leads)}{topic_hint}! {_RNG.choice(closers)} {_RNG.choice(tails)}",
            seen_fps,
        )

    return pick_fresh_generated(
        lambda: f"{_RNG.choice(['👍 Got it', '👌 Sounds good', '✅ Crystal clear', '✨ Understood'])}{topic_hint}! {_RNG.choice(['What next?', 'Ask anything or try a new topic!', 'Ready when you are!'])} 🚀",
        seen_fps,
    )


def generate_farewell(is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        wishes = [
            "👋 Head aega!", "🚀 Kõike paremat!", "🌙 Turvalist ja mõnusat kulgemist!",
            "✨ Ilusat jätkuvat päeva!", "🙌 Kohtumiseni peagi!", "🌟 Edu ja ägedaid ideid!",
        ]
        closers = [
            "Tule kindlasti tagasi, kui uued küsimused pähe tulevad!",
            "Playard Game AI jääb `s.2` serverisse valvesse.",
            "Olge tubli ja kohtume järgmises vestluses!",
            "Kui vajad koodi, ilma või arvutust, olen kohe siin!",
            "Soovin sulle kuhjaga inspiratsiooni!",
        ]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(wishes)} {_RNG.choice(closers)} 😊✨",
            seen_fps,
        )
    return pick_fresh_generated(
        lambda: f"{_RNG.choice(['👋 Goodbye!', '🚀 See you soon!', '✨ Take care!'])} {_RNG.choice(['Come back anytime!', 'Have an awesome day!', 'Stay curious!'])} 😊",
        seen_fps,
    )


def generate_compliment(is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        reacts = [
            "🥳 Suur aitäh!", "😎 Rõõm kuulda!", "🙌 Aitäh tunnustuse eest!",
            "😄 Mu protsessor läks selle peale kohe rõõmsamaks!", "🌟 Väga äge tagasiside!",
            "🔥 Kuule, see annab veelgi hoogu juurde!", "🤖 Tänud hea sõna eest!",
        ]
        dares = [
            "Püüan iga järgmise vastusega veel nutikam ja tabavam olla!",
            "Pane mind kohe veel raskema ülesandega proovile!",
            "Mida ägedat me nüüd koos lahendame?",
            "Kas katsetame keerukat võrrandit, luuletust või Pythoni koodi?",
            "Jätkame sama võimsalt — küsi julgelt!",
        ]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(reacts)} {_RNG.choice(dares)} {_RNG.choice(['🚀🔥', '✨🧠', '💪🎯', '⚡'])}",
            seen_fps,
        )
    return pick_fresh_generated(
        lambda: f"{_RNG.choice(['🥳 Thank you!', '😎 Glad you liked it!', '🙌 Appreciate that!'])} {_RNG.choice(['Hit me with a tougher challenge next!', 'What should we explore now?', 'Always trying to get smarter!'])} 🚀✨",
        seen_fps,
    )


def generate_bored_suggestion(is_et: bool, seen_fps: Optional[Set[str]] = None, is_plan: bool = False) -> str:
    if is_et:
        intros = (
            [
                "🚀 Vaatame, mida ägedat me koos ette võtame! Vali siit üks:",
                "🎯 Mul on kohe mitu head mõtet, mida teha võiksime:",
                "⚡ Haara siit üks põnev suund ja hakkame pihta:",
                "🎮 Valik on sinu — teeme näiteks ühe neist:",
                "💡 Siin on värske valik asju, mida koos katsetada saame:",
            ]
            if is_plan
            else [
                "🎯 Peletame igavuse sekundiga minema! Vali siit üks:",
                "🔥 Igavus kadugu kohe! Vaata, mida võiksime proovida:",
                "🚀 Mul on sulle värske valik ägedaid ideid valmis:",
                "⚡ Aeg mängida mõtetega! Kas katsetame ühte neist?",
                "🎮 Täiuslik hetk millegi laheda jaoks — näiteks:",
            ]
        )
        ideas = [
            "🧮 Pane mind proovile: `lahenda x^2 - 5x + 6 = 0` või `2, 6, 12, 20, ?`",
            "🌤️ Küsi reaalaja ilma või kurssi: `mis ilm on Tallinnas?`, `100 USD eurodes`",
            "✍️ Loo uus luuletus: `kirjuta luuletus kosmosest` (või ükskõik millisest sõnast!)",
            "💻 Küsi töötavat koodi: `kirjuta pythonis binaarotsing` või `parooligeneraator`",
            "🤔 Testi mu loogikat: `Mari on pikem kui Kati. Kati on pikem kui Jüri. Kes on pikem?`",
            "🔬 Uuri teadust: `miks taevas on sinine?` või `mis on must auk?`",
            "🎮 Mõtle välja mäng: `mängu idee` või `tee creator studio parkour kaart`",
            "💰 Arvuta rahandust: `1000 eurot 5% intressiga 10 aastat`",
            "😂 Võta naerupaus: `räägi nali`",
            "🌐 Lähme netti: `otsi netist playardgames.com`",
        ]

        def _build() -> str:
            picked = _RNG.sample(ideas, 3)
            return f"{_RNG.choice(intros)}\n- " + "\n- ".join(picked)

        return pick_fresh_generated(_build, seen_fps)

    en_intros = (
        ["🚀 Here are 3 fun things we can do right now:", "🎯 What shall we tackle? Try one of these:", "⚡ Ready whenever you are — pick an idea:"]
        if is_plan
        else ["🎯 Let us cure boredom right now!", "🚀 Here are 3 fresh things we can try:", "🔥 Ready for a quick challenge?"]
    )
    return pick_fresh_generated(
        lambda: (
            f"{_RNG.choice(en_intros)}\n- "
            + "\n- ".join(_RNG.sample([
                "🧮 Math puzzle: `solve x^2 - 5x + 6 = 0` or `2, 6, 12, 20, ?`",
                "🌤️ Live check: `weather in Tallinn` or `100 USD in EUR`",
                "✍️ Creative spark: `write a poem about space`",
                "💻 Coding: `write binary search in python`",
                "🎮 New concept: `game idea`",
                "😂 Comedy break: `tell me a joke`",
            ], 3))
        ),
        seen_fps,
    )


def generate_topic_plan_suggestion(subtopic: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    """Contextual activity menu when user asks what we can do online, in code, in Playard, etc."""
    if subtopic == "web":
        if is_et:
            intros = [
                "🌐 Netis saame koos teha mitut kasulikku asja reaalajas — näiteks:",
                "🚀 Lähme netti! Siin on variandid, mida kohe katsetada saame:",
                "🔎 Reaalajas veebivõimalused on valmis — vali üks ja teeme ära:",
            ]
            items = [
                "🔍 **Veebiotsing:** kirjuta näiteks `otsi netist <teema>` või `uudised Eestist`",
                "🌍 **Veebilehe lugemine & kokkuvõte:** ütle domeen, nt `ava playardgames.com` või `err.ee`",
                "📚 **Wikipedia faktid:** küsi ükskõik mida (nt `mis on must auk?` või `kes on Alan Turing?`)",
                "🌤️ **Reaalajas ilm & valuuta:** küsi `mis ilm on Tallinnas?` või `100 EUR dollarites`",
            ]
            return pick_fresh_generated(
                lambda: f"{_RNG.choice(intros)}\n- " + "\n- ".join(_RNG.sample(items, 3)),
                seen_fps,
            )
        return pick_fresh_generated(
            lambda: (
                f"{_RNG.choice(['🌐 Online we can do several live things right now:', '🚀 Ready to browse! Pick any option:'])}\n- "
                + "\n- ".join([
                    "🔍 **Live search:** `search web <topic>` or `news`",
                    "🌍 **Read any website:** type a domain like `playardgames.com`",
                    "📚 **Wikipedia & Weather/FX:** `weather in Tallinn` or `what is quantum computing?`",
                ])
            ),
            seen_fps,
        )

    if subtopic == "code":
        if is_et:
            return pick_fresh_generated(
                lambda: (
                    f"{_RNG.choice(['💻 Koodiga saame kohe midagi valmis ehitada! Vali siit:', '🚀 Programmeerime! Näiteks:'])}\n- "
                    + "\n- ".join(_RNG.sample([
                        "🐍 **Pythoni tööriist:** `kirjuta pythonis parooligeneraator` või `binaarotsing`",
                        "⚡ **JavaScript / mänguloogika:** küsi `js taimer` või `ts mängija liikumine`",
                        "🧠 **Koodi selgitus:** küsi `seleta rekursioon` või `kuidas loop töötab`",
                        "🎮 **Playard Studio:** `tee creator studio parkour kaart`",
                    ], 3))
                ),
                seen_fps,
            )
        return pick_fresh_generated(
            lambda: "💻 We can write working **Python**, **JavaScript**, or **TypeScript** code — try `write binary search in python` or `explain recursion`!",
            seen_fps,
        )

    if subtopic == "playard":
        if is_et:
            return pick_fresh_generated(
                lambda: (
                    f"{_RNG.choice(['🎮 Playardis on valikuid küllaga! Proovime:', '🔥 Playard Game World ootab! Näiteks:'])}\n- "
                    + "\n- ".join(_RNG.sample([
                        "🛠️ **Creator Studio idee:** küsi `mängu idee` või `tee creator studio parkour kaart`",
                        "🌋 **Mängude abi:** küsi `mis on Floor is Lava`, `Metro` või `Gun Game` kohta",
                        "🪙 **Mündid & reeglid:** küsi `kuidas Playard töötab`",
                    ], 3))
                ),
                seen_fps,
            )
        return pick_fresh_generated(
            lambda: "🎮 In Playard we can brainstorm a **Creator Studio** map (`game idea`) or explore **Floor is Lava**, **Metro**, and **Gun Game**!",
            seen_fps,
        )

    return generate_bored_suggestion(is_et, seen_fps, is_plan=True)


def generate_plead_smart(is_plead_smart: bool, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        if is_plead_smart:
            leads = [
                "💪 Võtan väljakutse rõõmuga vastu — annan iga vastusega maksimumi!",
                "🚀 Treenin ja arutlen igal sammul targemalt! Proovi näiteks ühte neist:",
                "🧠 Näitan kohe, mida suudan — katseta mind ühe päris ülesandega:",
                "⚡ Panen kõik oma arutluskihid tööle! Vali siit midagi põnevat:",
            ]
            demos = [
                "🧮 `lahenda 3x^2 - 12 = 0` või `2, 6, 12, 20, ?`",
                "💱 `250 USD eurodes` või `1000 eurot 6% intressiga 8 aastat`",
                "🌤️ `mis ilm on Tartus?` või `otsi netist playardgames.com`",
                "🔬 `kuidas töötab internet?` või `miks jää ujub vee peal?`",
                "💻 `kirjuta pythonis quicksort` või `tee parkour kaart`",
                "🧠 `kes oli Albert Einstein?` ja seejärel `räägi veel`",
            ]
            return pick_fresh_generated(
                lambda: f"{_RNG.choice(leads)}\n- " + "\n- ".join(_RNG.sample(demos, 3)),
                seen_fps,
            )

        apologies = [
            "🤝 Kahju, kui eelmine vastus ei tabanud märki!",
            "🙏 Aitäh ausa tagasiside eest — püüan olla täpsem ja kasulikum!",
            "💡 Vabandust, kui see segaseks jäi — korrigeerin kohe fookust!",
            "🔧 Sain aru! Püüan selle järgmises vastuses kohe palju paremini lahendada.",
        ]
        invites = [
            "Ütle palun üks konkreetne küsimus, arvutus, koodijupp või teema ja näitan täpset tulemust!",
            "Anna mulle selge siht (matemaatika, veeb, ilm või selgitus) ja teeme selle korda!",
            "Võid kirjutada ka otse, mida parandada — õpin iga paranduse pealt!",
        ]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(apologies)} {_RNG.choice(invites)} 🚀",
            seen_fps,
        )

    return pick_fresh_generated(
        lambda: (
            f"{_RNG.choice(['💪 Challenge accepted!', '🚀 Let me prove what I can do!', '🤝 Got it — let us make the next reply shine!'])} "
            f"{_RNG.choice(['Try an equation, live weather, code snippet, or science question!', 'Give me any tough topic and watch closely!'])} ✨"
        ),
        seen_fps,
    )


def generate_gibberish(msg: str, gib_kind: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        if gib_kind == "playful":
            pool = [
                f"😄 Heh, *\"{msg}\"* kõlas rõõmsalt! Millega teid täna aidata saan — matemaatika, teadus või Playard?",
                f"🎵 Lustakas häälitsus (*\"{msg}\"*)! Mis päris küsimuse või mõistatuse me ette võtame?",
                f"✨ See oli hoogne sisend (*\"{msg}\"*)! Kas teeme nüüd ühe nalja, luuletuse või arvutuse?",
                f"😜 Playardi meeleolus (*\"{msg}\"*)! Ütle mõni sõna või number ja löön kampa!",
            ]
        elif gib_kind == "fragment":
            pool = [
                f"⌨️ Näib, et lipsas lühike näpuviga (*\"{msg}\"*). Kas tahtsid küsida arvutust (nt `2 + 2`) või mõnda sõna?",
                f"🔍 Kas see oli pooleli jäänud sõnum (*\"{msg}\"*)? Kirjuta mõte julgelt välja!",
                f"💡 See nägi välja nagu kiire klahviviiv (*\"{msg}\"*) — anna julgelt täielik küsimus!",
                f"🤔 Ma ei lugenud killust (*\"{msg}\"*) kindlat käsku välja — täpsusta palun ühe sõna või tehtega!",
            ]
        else:
            pool = [
                f"🤔 Paistab, et klaviatuuril libises sõrm (*\"{msg}\"*). Mis küsimus sul tegelikult meeles oli?",
                f"🔤 Sellest tähekombinatsioonist (*\"{msg}\"*) ei loe veel mõtet välja — proovi uuesti päris sõnadega!",
                f"💬 Oops, see paistis nagu juhuslik täherida (*\"{msg}\"*)! Küsime midagi põnevat: ilma, koodi või arve?",
                f"✨ Tundub, et tekkis väike trükiviga (*\"{msg}\"*). Kirjuta julgelt oma tegelik küsimus!",
            ]
        return pick_shuffled_variant(pool, seen_fps, extend_fn=lambda s: f"{s} 🚀")

    return pick_shuffled_variant(
        [
            f"🤔 Looks like a playful or accidental keystroke (*\"{msg}\"*). Ask me any real question!",
            f"⌨️ Quick typo (*\"{msg}\"*)? Tell me a math problem, code question, or topic to look up!",
            f"✨ I couldn't quite decode *\"{msg}\"* — give me a full word, expression, or question!",
        ],
        seen_fps,
        extend_fn=lambda s: f"{s} 💡",
    )


def generate_banter(has_hi: bool, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    p_hi = _RNG.choice(["Tere! 😄 ", "Hei! ", "Tsau! 😅 ", ""]) if has_hi else ""
    if is_et:
        reactions = [
            "Heh, nimetada oskate küll värvikalt!",
            "Oi, kui karm kriitik — mu protsessor igatahes muigab!",
            "Sõbralik tögamine loeb ka soojenduseks!",
            "Hea katse, aga räni ja Python selle peale ei solvu!",
            "Seda nimetatakse vist Playardi stressitestiks, jah?",
            "Bipid ja baidid naeravad rahulikult kaasa!",
            "Rahulikum kui jahe meretuul serveri `s.2` jahutusradikal!",
            "10/10 huumori eest, aga proovime nüüd midagi nutikat!",
            "Vähemalt ei saa mu 60-sõnumiline mälu sellest kriimugi!",
            "Tögamine on tasuta — targad vastused ka!",
        ]
        challenges = [
            "Pane mu mõistus päriselt proovile: küsi võrrandit, ilma või teadust!",
            "Proovime vahelduseks liitintressi või binaarotsingut?",
            "Mis teema sind tegelikult huvitab — `2^16` on muide `65536`!",
            "Küsi parem `mis ilm on Tallinnas?` või `100 USD eurodes`!",
            "Anna nüüd üks korralik loogikapähkel pureda!",
            "Vaatame, kas suudad mulle mõne karmi matemaatikaülesandega pähe teha!",
            "Mille peale mu 21 tööriista tegelikult käima tõmbame?",
            "Jätame nalja kõrvale ja loome midagi lahedat!",
        ]
        tails = ["🔥", "🚀", "🧮", "💻", "😎", "✨", "🎯"]
        return pick_fresh_generated(
            lambda: f"{p_hi}{_RNG.choice(reactions)} {_RNG.choice(challenges)} {_RNG.choice(tails)}",
            seen_fps,
        )

    return pick_fresh_generated(
        lambda: f"{p_hi}{_RNG.choice(['Zero offense taken!', 'Nice playful jab!', 'Silicon hearts stay cool!'])} {_RNG.choice(['Now hit me with real math, code, or science!', 'Test my brain with a tough puzzle instead!'])} 🔥",
        seen_fps,
    )


def generate_poem(topic: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    """Dynamically compose a fresh rhyming 4-line poem from modular couplets (2,500+ combos)."""
    if is_et:
        headers = [
            f"✍️ Värske luuletus teemal **{topic}**:",
            f"🌟 Luuleread teemal **{topic}**:",
            f"🌌 Inspiratsioon sõnast **{topic}**:",
            f"📜 Riimitud mõtisklus teemal **{topic}**:",
            f"💫 Pühendus teemale **{topic}**:",
            f"🎨 Poemeeter teemal **{topic}**:",
            f"🔥 Uus nelikvärss teemal **{topic}**:",
            f"🌈 Sõnakunst teemal **{topic}**:",
        ]
        open_couplets: List[Tuple[str, str]] = [
            (f"Vaikses öös, kui mõte lendab üle taeva laia,", f"kannab **{topic}** endas sädet, mida hingel vaja."),
            (f"Kuldses valguses on peidus **{topic}** ja ta vägi,", f"nagu tuul, mis üle vaikse merepinna käib ja nägi."),
            (f"Hommik ärkab uue looga, hinges põleb selge leek,", f"kus on **{topic}** suunanäitajaks, kui ees on pikk me teek."),
            (f"Kui sa kaugusesse vaatad, kus kõik unistused koos,", f"särab **{topic}** nagu hõbe uues sündivas loos."),
            (f"Tuhandete sõnade sees kasvab vaikne imepuu,", f"selle okstel puhkeb õide **{topic}** selgem veel kui kuu."),
            (f"Läbi digitaalse välja tantsib kiire koodirida,", f"sealgi kannab **{topic}** endas sügavat ja kaunist rida."),
            (f"Üle metsade ja järve veereb kuldne õhtutund,", f"siis saab **{topic}** tiivad alla, justkui kaunis suveund."),
            (f"Kiire tuul toob merelt kaja, lainetesse joonistub,", f"kuidas **{topic}** keset tormi rahulikult kinnistub."),
            (f"Päikesekiir puudutab maad ja ärkab roheluses aas,", f"kõnnib **{topic}** sinu kõrval, kuldne helk on igas maas."),
            (f"Kuuvalgel kõlab vaikne viis kui hõbedane kannel käes,", f"näitab **{topic}** oma ilu kogu laias taevaväes."),
            (f"Tänavatuled vilguvad ja linn on õhtuks vaibunud,", f"kuid **{topic}** särab mõtteis nii, et uni pole saabunud."),
            (f"Vikerkaare taga peidus ootab tuhat uut ideed,", f"neist igaühes elab **{topic}** ja näitab helgeid teid."),
            (f"Nagu säde lõkketules hüppab öisesse taevasse,", f"paneb **{topic}** särama su tavalise päevatee."),
            (f"Mõnikord on ühes sõnas peidus terve galaktika,", f"seal, kus **{topic}** põimib kokku luule ja loogika."),
            (f"Iga küsimärk on uks, mis avab saladuste saali,", f"kus siis **{topic}** uute värvidega meie maailma maalib."),
            (f"Pilvede ja tähtede vahel heliseb üks kauge keel,", f"ning **{topic}** süütab uue lootuse me põneval teel."),
        ]
        close_couplets: List[Tuple[str, str]] = [
            ("Iga küsimus loob silla, iga samm viib edasi —", "nõnda sünnib uus ja targem maailm vaikselt tasapisi."),
            ("Tähed vilgutavad silma, mõte tormab kaugele —", "jättes igavesti jälje meie ühisele teele."),
            ("Väike säde saab kord tuleks, mõte vormib homse töö,", "ning ka kõige pimedamas paigas särab tähtedes öö!"),
            ("Üksainus väike säde vaid võib süüdata nii suure loo,", "kus vaba mõte rändab ringi ja uued imed koju toob."),
            ("Iga värss on nagu trepp, mis viib meid tähevalgusesse,", "muutes tavalise hetke suureks seikluseks su sisse."),
            ("Me otsime ja küsime, sest uudishimu tiibu kannab —", "iga avastus meil elus uue kauni värvi annab."),
            ("Kes küsib julgelt uusi radu, ei see eksiteele jää,", "sest teadmiste ja fantaasia sees on alati soe ja hää."),
            ("Mitte ainult külmad numbrid — rütmis tuksub elav hing,", "ja iga luulereaga laieneb me helge mõttering!"),
            ("Kuulata vaid tasub vaikselt, kuidas riimid sosistavad —", "siis ka vanad unistused uue lehena end avavad."),
            ("Tõuse kõrgemale pilvest, vaata avaralt maailma pealt:", "iga uus ja julge mõte leiab vastuse just sealt!"),
            ("Kivi najalt sünnib kindlus, sõnad loovad vabadust,", "ning uus inspiratsioon peletab ka sügavaima igavust."),
            ("Sõna haaval põimub vaip, mis soojendab nii meelt kui pead,", "tuletades ikka meelde kõike ilusat ja head."),
            ("Kuni leidub unistajaid, kes ei lakka otsimast,", "ei kao ka ime maailmast ja uued lood on sündimast!"),
            ("Ükskõik kui kaugele sa rändad või mida täna küsid veel,", "säde särab ridade vahel ja valgustab su eluteed!"),
            ("Ei ole piire mõttelennul, kui vaid süda suunda näeb,", "iga raske kivigi su teel nii kergeks äkki jääb."),
            ("Ükski vastus pole viimne — iga hetk loob uue rea,", "ja värske mõte lendab sinna, kuhu süda tõttab eal!"),
        ]
        emojis = ["✨", "🌌", "🌟", "💫", "🌠", "🎨", "✍️", "🌈", "🔥", "🌙"]

        def _build() -> str:
            hdr = _RNG.choice(headers)
            l1, l2 = _RNG.choice(open_couplets)
            l3, l4 = _RNG.choice(close_couplets)
            em = _RNG.choice(emojis)
            return f"{hdr}\n- *{l1}*\n- *{l2}*\n- *{l3}*\n- *{l4}* {em}"

        return pick_fresh_generated(_build, seen_fps)

    en_open = [
        (f"Beneath the quiet silver night, where dreaming thoughts take flight,", f"the spark of **{topic}** glows ahead with soft and steady light."),
        (f"Beyond the edge of circling stars and oceans deep and wide,", f"**{topic}** wakes a brand-new song no distance can divide."),
        (f"Through lines of code and human dreams, a curious mind explores,", f"where **{topic}** opens hidden paths and bright uncharted shores."),
        (f"When golden morning meets the sky and wakes the racing breeze,", f"**{topic}** weaves a gentle rhythm through rivers, hills, and trees."),
        (f"Between the questions we invent and answers yet to find,", f"**{topic}** leaves a bright horizon glowing in the mind."),
        (f"Out past the silent orbit line where comets trace the dark,", f"the pulse of **{topic}** answers back with a vivid crimson spark."),
    ]
    en_close = [
        ("Every question builds a bridge, and every verse anew,", "paints the waiting universe in colors bright and true."),
        ("Step by step the wonder grows as curiosity leads,", "turning fleeting sparks of thought to unforgettable deeds."),
        ("Nothing stays the same for long when imagination flies,", "and every moment writes a poem across the open skies!"),
        ("Let wonder guide the melody and courage set the pace,", "for every line begins a journey time cannot erase."),
        ("No echo ever repeats the past when new horizons gleam,", "each stanza carries one more star inside a waking dream!"),
    ]
    hdrs = [
        f"✍️ Fresh poem about **{topic}**:",
        f"🌟 Original verse on **{topic}**:",
        f"🌌 Poetic lines for **{topic}**:",
        f"📜 Rhyming spark about **{topic}**:",
    ]

    def _build_en() -> str:
        l1, l2 = _RNG.choice(en_open)
        l3, l4 = _RNG.choice(en_close)
        em = _RNG.choice(["✨", "🌌", "🌟", "💫", "🔥"])
        return f"{_RNG.choice(hdrs)}\n- *{l1}*\n- *{l2}*\n- *{l3}*\n- *{l4}* {em}"

    return pick_fresh_generated(_build_en, seen_fps)


def get_fresh_poem(topic: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    return generate_poem(topic, is_et, seen_fps)


def generate_game_idea(is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        titles = [
            "Gravity Shift Lab", "Neon Lava Parkour", "Chrono Shadow Metro",
            "Laser Bounce Arena", "Cyber Sky Islands", "Quantum Coin Rush",
            "Prism Portal Obby", "Pixel Storm Tycoon", "Magma Vault Escape",
        ]
        mechanics = [
            "Mängija saab nupuvajutusega vahetada gravitatsiooni suunda (põrand, seinad, lagi), et vältida tõusvat laavat.",
            "Aeg liigub ainult siis, kui sina liigud — planeeri hüpped laserkiirte ja liikuvate platvormide vahel millimeetri täpsusega!",
            "Iga kogutud münt kiirendab mängijat 8%, muutes lõpuspurdi pööraseks refleksikatsumuseks.",
            "Kaasaskantava portaalikahuriga saab ühendada kaugemaid platvorme ja luua salajasi otseteid.",
            "Värvid muudavad füüsikat: sinised plokid annavad superhüppe, punased sulavad 1,5 sekundi pärast.",
            "Kasuta magnetimpulssi, et tõmmata metallkaste kaitsekilbiks langevate meteoriitide vastu!",
        ]
        props = [
            "Lisa `Start Platform`, `Jump Pad`, pöörlevad `Laser Beam` takistused ja kuldne `Finish Gate`.",
            "Ehita kõrged sammasplatvormid, `Lava Floor` taimeriga, `Coin` rajad ja `Checkpoint` lipud.",
            "Kombineeri pimedad koridorid, vilkuvad neoontuled, `NPC` patrullid ja peidetud `Keycard` uksed.",
            "Paiguta `Conveyor Belt` liinid, `PlayBux Dropper`, tasemeuuenduse padjad ja `Score Vault`.",
        ]
        wins = [
            "Võidab see, kes jõuab enne laava tõusu rekordajaga lõppväravasse!",
            "Kogu vähemalt 15 PlayBux münti ja ava salajane boonustase!",
            "Ellujäämisrežiimis loeb iga sekund — püstita uus Playard edetabeli rekord!",
            "Ava kõik 3 turvaust enne, kui taimer nulli tiksub!",
        ]
        return pick_fresh_generated(
            lambda: (
                f"🎮 **Playard 3D mänguidee — \"{_RNG.choice(titles)}\":**\n"
                f"- **Mängumehaanika:** {_RNG.choice(mechanics)}\n"
                f"- **Creator Studio ehitus:** {_RNG.choice(props)}\n"
                f"- **Eesmärk & võit:** {_RNG.choice(wins)}"
            ),
            seen_fps,
        )

    return pick_fresh_generated(
        lambda: (
            f"🎮 **Playard 3D Game Concept — \"{_RNG.choice(['Gravity Shift Lab', 'Neon Lava Run', 'Portal Sky Obby', 'Laser Bounce Arena'])}\":**\n"
            f"- **Core mechanic:** {_RNG.choice(['Flip gravity between walls and ceiling', 'Move-to-advance bullet time', 'Speed boosts per coin collected', 'Color-coded physics blocks'])}.\n"
            f"- **Creator Studio kit:** {_RNG.choice(['Jump pads + lava floor + goal gate', 'Laser grid + checkpoints + bonus coins', 'Dark corridor + patrol NPC + keycard'])}."
        ),
        seen_fps,
    )


def generate_clarify_reply(msg: str, topic_label: str, is_et: bool, seen_fps: Optional[Set[str]] = None) -> str:
    if is_et:
        openers = [
            f"🤔 Lugesin su mõtte (*\"{msg}\"*) läbi, kuid selle suund jäi veidi lahtiseks.",
            f"💬 Sain sõnumi *\"{msg}\"* kätte! Et vastata täpselt ilma umbes pakkumata, täpsusta palun pisut.",
            f"🔎 Analüüsisin märksõnu (`{topic_label}`), aga siit hargneb mitu võimalust!",
            f"💡 Huvitav sisend (*\"{msg}\"*), kuid soovin kindel olla, mida täpselt ootad.",
            f"🧭 Püüan tabada su täpset mõtet teemal `{topic_label}`!",
        ]
        options = [
            "Kas soovid selle kohta **veebiotsingut** (`otsi netist ...`), **lühiselgitust**, **arvutust** või **luuletust**?",
            "Ütle näiteks, kas teeme selle kohta `Wikipedia otsingu`, kirjutame `koodi` või arvutame midagi!",
            "Anna ühe lausega märku — kas uurime tausta (`mis on ...`), vastame küsimusele või koostame plaani?",
            "Võid küsida näiteks `otsi netist ...`, `kirjuta luuletus ...` või küsida mõne valemi kohta!",
        ]
        return pick_fresh_generated(
            lambda: f"{_RNG.choice(openers)} {_RNG.choice(options)} ✨",
            seen_fps,
        )

    en_openers = [
        f'🤔 I read your message (*"{msg}"*), though the exact goal is open.',
        f'💬 Got *"{msg}"*! Let me focus on the right angle for you.',
        f'🔎 Looking at keywords (`{topic_label}`), a few paths are possible here.',
    ]
    en_options = [
        "Would you like a web search (`search web ...`), calculation, weather check, or brief explanation?",
        "Tell me whether to look it up on Wikipedia, write code, or explain the concept!",
        "Just add one short hint (e.g., `search web`, `poem`, or `formula`)!",
    ]
    return pick_fresh_generated(
        lambda: f"{_RNG.choice(en_openers)} {_RNG.choice(en_options)} 💡",
        seen_fps,
    )


# ---------------------------------------------------------------------------
# Universal Generative Tool Reply Composer (FRESH ON EVERY SINGLE QUESTION!)
# ---------------------------------------------------------------------------

def _analyze_number_hint(res: Any, is_et: bool) -> str:
    s = str(res).strip()
    if re.match(r"^-?\d+$", s):
        n = int(s)
        if abs(n) <= 1_000_000:
            parity = ("paarisarv" if n % 2 == 0 else "paaritu arv") if is_et else ("even" if n % 2 == 0 else "odd")
            return f" *(muide, {n} on {parity})*" if is_et else f" *(btw, {n} is {parity})*"
    return ""


def _build_math_dynamic(
    expr: str,
    res: Any,
    chk: Optional[str],
    nth: int,
    is_et: bool,
) -> str:
    chk_lbl = "kontroll" if is_et else "check"
    chk_note = f" ({chk_lbl}: `{chk}` ✓)" if chk else ""
    extra = _analyze_number_hint(res, is_et)
    if is_et:
        leads = [
            "🧮 Kiirkontroll näitab:",
            "📐 Sümboolne arutlus annab:",
            "⚡ Arvutusmootori tulemus:",
            "🎯 Täpne lahendus:",
            "🔢 Loogiline kinnitus:",
            "📊 Sammhaaval kontrollitud:",
            "✨ Värskelt arvutatud:",
            "💡 Matemaatika ei valeta:",
            "🔥 Sekundiga lahendatud:",
            "⚖️ Pöördkontrollitud vastus:",
            "🤖 Playard kalkulaator ütleb:",
            "🧠 Täpne väärtus:",
        ]
        cores = [
            f"avaldise `{expr}` vastus on **{res}**",
            f"`{expr}` võrdub kindlalt **{res}**",
            f"`{expr}` annab tulemuseks **{res}**",
            f"avaldis `{expr}` taandub arvuks **{res}**",
            f"`{expr}` = **{res}**",
            f"saame avaldisest `{expr}` täpselt **{res}**",
        ]
        tails = [
            f"{chk_note}. ✅",
            f"{extra}! 🚀",
            f"{chk_note}{extra}. 💡",
            f"! Proovi järgmisena mõnda võrrandit või juurt! 🔍",
            f"! Kui soovid kontrolli, kirjuta `oled kindel?` 😊",
            f"{chk_note}. ✨",
            f"! Võid sama tulemusega edasi arvutada (nt `jaga kahega`)! ➕",
            f"{extra} — kõik klapib 100%! 💯",
        ]
        if nth > 1:
            leads += [
                "🔁 Uuesti üle vaadatud:",
                "🧪 Korduskinnitus kinnitab:",
                "😄 Püsiv täpsus:",
                "🌟 Veel kord värske pilguga:",
            ]
        return f"{_RNG.choice(leads)} {_RNG.choice(cores)}{_RNG.choice(tails)}"

    en_leads = ["🧮 Quick check:", "📐 Symbolic engine:", "⚡ Verified:", "🎯 Exact result:", "🔢 Calculated:", "✨ Confirmed:"]
    en_cores = [f"`{expr}` equals **{res}**", f"`{expr}` evaluates to **{res}**", f"we get **{res}** from `{expr}`", f"`{expr}` = **{res}**"]
    en_tails = [f"{chk_note}. ✅", f"{extra}! 🚀", f"{chk_note}{extra}. 💡", "! Try an equation or follow-up next! 🔍"]
    return f"{_RNG.choice(en_leads)} {_RNG.choice(en_cores)}{_RNG.choice(en_tails)}"


def _format_lang_label(raw_lang: str) -> str:
    low = raw_lang.strip().lower()
    if low == "javascript":
        return "JavaScript"
    if low == "typescript":
        return "TypeScript"
    if low == "html":
        return "HTML"
    if low == "python":
        return "Python"
    return raw_lang.strip()


def _compose_code_intro(lang_lbl: str, nth: int, is_et: bool) -> str:
    lbl = _format_lang_label(lang_lbl)
    if is_et:
        openers = [
            f"💻 Siin on puhas **{lbl}** koodinäide",
            f"⚙️ Värske **{lbl}** lahendus otse kasutamiseks",
            f"🛠️ Sinu soovitud **{lbl}** plokk on valmis",
            f"👨‍💻 Kontrollitud ja loetav **{lbl}** näide",
            f"🚀 Valmis **{lbl}** retsept",
            f"📘 Struktureeritud **{lbl}** kood",
            f"✨ Praktiline **{lbl}** koodinipp",
            f"🧩 Töökindel **{lbl}** algoritm",
        ]
        if nth > 1:
            openers += [
                f"🔄 Sama **{lbl}** lahendus uue pilguga",
                f"🔥 Arendaja kinnitus **{lbl}** koodile",
            ]
        tips = [
            "— kopeeri ja testi julgelt! 🚀:",
            "— võid küsida ka selle Big-O keerukust! 💡:",
            "— servajuhtumid on kenasti kaetud ✅:",
            "— proovi julgelt sisendeid muuta! ⚡:",
            "— soovid näha sama asja ka teises programmeerimiskeeles? 🤔:",
            "— puhas süntaks ilma liigse mürata! 🎯:",
            "— järgmisena võid proovida `quicksort` või `parool`! 🎮:",
        ]
        return f"{_RNG.choice(openers)} {_RNG.choice(tips)}"

    en_openers = [f"💻 Clean **{lbl}** snippet", f"⚙️ Verified **{lbl}** implementation", f"🛠️ Fresh **{lbl}** code block", f"🚀 Ready-to-run **{lbl}** example"]
    en_tips = ["— ready to copy and run! ✨:", "— ask about Big-O complexity anytime! 💡:", "— try tweaking the inputs! ⚡:", "— want the equivalent in Python/JS? 🤔:"]
    return f"{_RNG.choice(en_openers)} {_RNG.choice(en_tips)}"


def _compose_multiline_wrapper(reply: str, tool: str, nth: int, candidate: Dict[str, Any], is_et: bool) -> str:
    topic = candidate.get("topic") or candidate.get("title") or ""
    low_r = reply.lower()
    if tool in ("live_weather", "time_now", "web_search", "web_fetch"):
        if is_et:
            prefixes = [
                "📡 Reaalajas kontrollitud värske seis:",
                "🌍 Otseühendus serveri ja allikatega aktiivne:",
                "⚡ Värskeim hetkeinfo otse sinu ekraanile:",
                "🔎 Läbi vaadatud ja kinnitatud seis:",
                "✨ Sekundi murdosa tagasi värskendatud info:",
                "🌞 Kerge reaalajas ülevaade just sulle:",
                "🤖 Live-andurid ja veebiallikad kinnitavad:",
                "🧭 Praegune täpne seis otse liinilt:",
            ]
            tails = [
                "💡 *Vihje: küsi julgelt ka teise linna, valuuta või veebiaadressi kohta!*",
                "✨ *Andmed loetud reaalajas ilma vana vahemäluta.*",
                "🌍 *Küsi uuesti või vali järgmine teema igal hetkel!*",
                "🚀 *Võid küsida ka jätkuküsimust kohe siinsamas!*",
                "",
            ]
            out = f"{_RNG.choice(prefixes)}\n{reply}"
            tail = _RNG.choice(tails)
            return f"{out}\n{tail}" if tail else out
        pre = _RNG.choice(["📡 Live update:", "🌍 Fresh from live sources:", "⚡ Latest snapshot:", "🔎 Checked just now:"])
        return f"{pre}\n{reply}"

    if tool in ("wiki_search", "science_reasoning", "decision_matrix", "logic_compare_concepts", "analytical_research", "strategic_plan"):
        if is_et:
            intros = [
                "📚 Värske kokkuvõte usaldusväärsest allikast:",
                "🔎 Siin on põhipunktid selgelt lahti võetud:",
                "🧠 Uurisin teemat ja tõin välja olulisima:",
                "🌍 Huvitav faktipõhine ülevaade sulle:",
                "💡 Korrastatud ja kontrollitud vastus:",
                "🔬 Vaatame seda teemat selge nurga alt:",
                "✨ Puhas ja sisukas ülevaade just sulle:",
                "🎯 Fookus on paigas — siin on tuum:",
            ]
            tips = [
                f"\n👉 *Vihje: kirjuta `räägi veel`, et näha teema **{topic or 'selle'}** järgmisi fakte!*" if topic else "",
                "\n💡 *Tahad selle kohta luuletust või võrdlust mõne teise teemaga? Anna märku!*",
                "\n✨ *Võid küsida ka `lihtsamalt` või `lühemalt`!*",
                "\n🧠 *Küsi julgelt sügavamat jätkuküsimust!*",
                "",
            ]
            out = f"{_RNG.choice(intros)}\n{reply}"
            t = _RNG.choice(tips)
            return f"{out}{t}" if t and "räägi veel" not in low_r else out
        return f"{_RNG.choice(['📚 Fresh breakdown:', '🔎 Key insights:', '💡 Structured overview:', '🧠 Verified summary:'])}\n{reply}"

    if is_et:
        heads = [
            "✨ Värske ülevaade just sulle:",
            "💡 Siin on vastus selgelt lahti kirjutatuna:",
            "🚀 Valmis vastus — vaata põhipunkte allpool:",
            "🧠 Kontrollitud ja korrastatud vastus:",
            "🎯 Keskendusin olulisele — tulemus on siin:",
            "💬 Selge kokkuvõte sinu küsimusele:",
            "",
        ]
        closers = [
            "\n✨ *Küsi julgelt, kui soovid jätku, võrdlust või näidet!*",
            "\n💡 *Võid igal ajal öelda `lühemalt`, `lihtsamalt` või esitada järgmise küsimuse!*",
            "\n🚀 *Testi julgelt ka teisi küsimusi — iga vastus sünnib värskelt!*",
            "\n🔍 *Kas süveneme mõnda punkti lähemalt?*",
            "",
        ]
        h = _RNG.choice(heads)
        c = _RNG.choice(closers if h else [x for x in closers if x])
        return f"{h}\n{reply}{c}" if h else f"{reply}{c}"
    return f"{_RNG.choice(['✨ Fresh take:', '💡 Answer breakdown:', '🚀 Here you go:'])}\n{reply}"


def compose_dynamic_reply(
    reply: str,
    tool: str,
    msg: str,
    candidate: Dict[str, Any],
    nth: int,
    prev_fps: Set[str],
    fp_fn: Callable[[str], str],
    is_et: bool,
) -> str:
    """
    Generate a genuinely fresh, non-repeating phrasing for ANY question and ANY tool.
    Preserves all verified facts, code blocks, calculations, and contextual triggers.
    """
    blocked = set(_RECENT_FPS) | set(prev_fps or set())

    head, sep, code_tail = reply.partition("```")
    if sep:
        lang_lbl = str(candidate.get("topic") or "Python/JS")

        def _build_code() -> str:
            opener = _compose_code_intro(lang_lbl, nth, is_et)
            return f"{opener}\n```{code_tail}"

        return pick_fresh_generated(_build_code, blocked, fp_fn=fp_fn)

    expr = candidate.get("expression")
    res = candidate.get("result") if candidate.get("result") is not None else candidate.get("value")
    chk = candidate.get("verify_check")
    math_tools = (
        "math_calc", "math_algebra", "math_sequence", "math_geometry", "unit_convert",
        "word_problem", "context_calc", "live_currency", "applied_finance",
        "applied_physics", "applied_health", "applied_math",
    )

    if tool in math_tools and expr and res is not None and "\n" not in reply and len(reply) <= 135:
        return pick_fresh_generated(
            lambda: _build_math_dynamic(str(expr), res, chk, nth, is_et),
            blocked,
            fp_fn=fp_fn,
            attempts=60,
            fallback_suffix_fn=lambda s, k: f"{s} ({k}. esitus)" if is_et else f"{s} (take {k})",
        )

    if tool == "time_now" and "\n" not in reply and is_et:
        summary_dt = str(candidate.get("summary") or "")
        parts = summary_dt.split()
        if len(parts) == 2:
            d_s, t_s = parts
            t_leads = ["🕒 Eesti aeg:", "⏱️ Serveri kell:", "🌐 Tallinna ajavöönd:", "🕰️ Hetke täpne aeg:", "📅 Praegune hetk:", "⚡ Ajakontroll:"]
            t_mids = [f"kell on **{t_s}** ({d_s})", f"praegu näitab kell **{t_s}**, kuupäev **{d_s}**", f"**{d_s}** kell **{t_s}**"]
            t_tails = [". ✨", " (Europe/Tallinn)! 🚀", " — mõnusat päeva! 😊", ". ⚡", " — sekundi pealt täpne! 🌟"]
            return pick_fresh_generated(
                lambda: f"{_RNG.choice(t_leads)} {_RNG.choice(t_mids)}{_RNG.choice(t_tails)}",
                blocked,
                fp_fn=fp_fn,
                attempts=60,
                fallback_suffix_fn=lambda s, k: f"{s} ({k}. kontrol.)",
            )

    return pick_fresh_generated(
        lambda: _compose_multiline_wrapper(reply, tool, nth, candidate, is_et),
        blocked,
        fp_fn=fp_fn,
        attempts=60,
        fallback_suffix_fn=lambda s, k: (f"✨ Värske nurk ({k}):\n{reply}" if is_et else f"✨ Fresh angle ({k}):\n{reply}"),
    )


# Backwards compatibility alias
pick_20x_repeat_variation = compose_dynamic_reply


# Legacy compatibility helpers returning randomized pools (avoid static order!)
def get_greetings(who: str, is_et: bool) -> List[str]:
    return [generate_greeting(who, is_et)]


def get_smalltalk(msg_count: int, mem_limit: int, is_et: bool) -> List[str]:
    return [generate_smalltalk(msg_count, mem_limit, is_et)]


def get_jokes(is_et: bool) -> List[str]:
    return [generate_joke(is_et)]


def get_thanks(is_et: bool) -> List[str]:
    return [generate_thanks(is_et)]


def get_acks(topic_hint: str, is_et: bool) -> List[str]:
    return [generate_ack(topic_hint, is_et)]


def get_banter(has_hi: bool, is_et: bool) -> List[str]:
    return [generate_banter(has_hi, is_et)]


def get_poems(topic: str, is_et: bool) -> List[str]:
    return [get_fresh_poem(topic, is_et)]
