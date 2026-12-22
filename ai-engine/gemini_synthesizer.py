"""
Gemini-Grade Synthesis, Causal What-If Reasoning, Chemistry/Science Facts,
Balanced Pros/Cons Analysis, Domain How-To Guides, and Creative Writer
for Playard Game AI.
"""
import re
import secrets
from typing import Any, Dict, List, Optional, Set, Tuple

from knowledge_researcher import research_topic_context
from language_nlu import normalize_text, stem_word
from variation_bank import fingerprint_text, pick_fresh_generated
from web_tools import fetch_google_news_rss, fetch_wikidata_fact

_RNG = secrets.SystemRandom()

# Common elements: (number, symbol, et_name, en_name, group_et, group_en)
ELEMENTS_DATA: List[Tuple[int, str, str, str, str, str]] = [
    (1, "H", "vesinik", "hydrogen", "mittemetall, kergemaid gaase universumis", "nonmetal, lightest and most abundant element"),
    (2, "He", "heelium", "helium", "väärisgaas (tähtede kütus ja õhupalligaas)", "noble gas powering stars via fusion"),
    (3, "Li", "liitium", "lithium", "kergeim metall, kasutusel akudes", "lightest metal, core of modern Li-ion batteries"),
    (6, "C", "süsinik", "carbon", "kõigi orgaaniliste ühendite ja teemandi alus", "backbone of organic life, graphite, and diamond"),
    (7, "N", "lämmastik", "nitrogen", "moodustab ~78% Maa atmosfäärist", "makes up ~78% of Earth's atmosphere"),
    (8, "O", "hapnik", "oxygen", "hingamiseks hädavajalik element (~21% õhust)", "essential gas for respiration (~21% of air)"),
    (10, "Ne", "neoon", "neon", "helendav väärisgaas reklaamvalgustites", "noble gas famous for glowing neon signs"),
    (11, "Na", "naatrium", "sodium", "reaktiivne leelismetall (lauasoolas NaCl)", "reactive alkali metal (in table salt NaCl)"),
    (12, "Mg", "magneesium", "magnesium", "kerge metall, oluline ka klorofüllis", "lightweight metal essential for chlorophyll and nerves"),
    (13, "Al", "alumiinium", "aluminum", "kerge ja korrosioonikindel ehitusmetall", "lightweight corrosion-resistant metal"),
    (14, "Si", "räni", "silicon", "pooljuhtide, mikrokiipide ja kvartsliiva alus", "semiconductor heart of computer chips and quartz"),
    (15, "P", "fosfor", "phosphorus", "DNA ja ATP energiamolekulide põhiosa", "essential component of DNA and cellular ATP"),
    (16, "S", "väävel", "sulfur", "kollane mittemetall vulkaanilistes gaasides", "yellow nonmetal vital in proteins and industry"),
    (17, "Cl", "kloor", "chlorine", "desinfitseeriv halogeen (soolas NaCl)", "reactive halogen used in water purification and NaCl"),
    (19, "K", "kaalium", "potassium", "oluline elektrolüüt närviimpulsside jaoks", "vital electrolyte for nerve and muscle function"),
    (20, "Ca", "kaltsium", "calcium", "luude, hammaste ja lubjakivi põhielement", "primary mineral in bones, teeth, and limestone"),
    (22, "Ti", "titaan", "titanium", "ülitugev ja kerge kosmosemetall", "high-strength, low-weight aerospace metal"),
    (26, "Fe", "raud", "iron", "magnetiline metall, Maa tuuma ja vere hemoglobiini osa", "magnetic metal in Earth's core and hemoglobin"),
    (29, "Cu", "vask", "copper", "suurepärane elektrijuht kaablites", "high-conductivity metal used in electrical wiring"),
    (30, "Zn", "tsink", "zinc", "kasutatakse tsingitud terases ja ensüümides", "metal key to galvanizing steel and immune enzymes"),
    (47, "Ag", "hõbe", "silver", "kõrgeima elektrijuhtivusega metall", "metal with highest electrical and thermal conductivity"),
    (79, "Au", "kuld", "gold", "korrosioonikindel väärismetall ja elektroonikakontaktid", "noble metal prized for conductivity and jewelry"),
    (80, "Hg", "elavhõbe", "mercury", "ainus toatemperatuuril vedel metall", "only metallic element liquid at room temperature"),
    (82, "Pb", "plii", "lead", "raske ja tihe metall kiirguskaitseks", "dense metal used in shielding and traditional batteries"),
    (92, "U", "uraan", "uranium", "radioaktiivne element tuumaenergeetikas", "heavy radioactive fuel used in nuclear power"),
]

MOLECULES_DATA: Dict[str, Tuple[str, str]] = {
    "h2o": ("**H₂O (vesi)** — 2 vesiniku + 1 hapniku aatom, elu lahusti ja toatemperatuuril vedel vesiniksidemete tõttu.", "**H₂O (water)** — 2 hydrogen + 1 oxygen atoms, Earth's universal biological solvent."),
    "co2": ("**CO₂ (süsinikdioksiid / süsihappegaas)** — 1 süsiniku + 2 hapniku aatomit; taimed kasutavad seda fotosünteesiks ja see on oluline kasvuhoonegaas.", "**CO₂ (carbon dioxide)** — 1 carbon + 2 oxygen atoms; absorbed by plants in photosynthesis and a key greenhouse gas."),
    "nacl": ("**NaCl (naatriumkloriid ehk tavaline keedusool)** — iooniline ühend naatriumi ja kloori vahel.", "**NaCl (sodium chloride / table salt)** — ionic crystal of sodium and chlorine."),
    "o2": ("**O₂ (molekulaarne hapnik)** — hingamiseks vajalik kaheaatomiline gaas (~21% õhust).", "**O₂ (dioxygen)** — breathable oxygen gas making up ~21% of air."),
    "ch4": ("**CH₄ (metaan)** — lihtsaim süsivesinik ja maagaasi põhikomponent.", "**CH₄ (methane)** — simplest hydrocarbon and main component of natural gas."),
    "c6h12o6": ("**C₆H₁₂O₆ (glükoos)** — lihtsuhkur, rakkude ja fotosünteesi peamine energiakandja.", "**C₆H₁₂O₆ (glucose)** — primary cellular energy sugar produced in photosynthesis."),
}

WHAT_IF_SCENARIOS: List[Tuple[Tuple[str, ...], str, str, str]] = [
    (
        ("kuu kaoks", "ilma kuuta", "moon disappeared", "no moon"),
        "Mis juhtuks, kui Kuu kaoks?",
        "**Mis juhtuks, kui Kuu äkki ära kaoks?**\n"
        "1. **Looded muutuksid kohe:** Ookeani tõusud ja mõõnad kahaneksid umbes **3 korda** (jääks ainult Päikese nõrgem mõju), mis muudaks ranniku ökosüsteeme.\n"
        "2. **Ööd oleksid pilkased ja päev lühem:** Ilma Kuu peegeldatud valguseta oleksid ööd palju pimedamad ning miljonite aastatega ei pidurdaks Kuu enam Maa pöörlemist.\n"
        "3. **Kliima muutuks pikaajaliselt ebastabiilseks:** Kuu stabiliseerib Maa telje `23,4°` kallet — ilma selleta hakkaks kalle aastatuhandetega kõikuma, tekitades äärmuslikke jääaegu ja kuumalaineid.",
        "**What if the Moon suddenly vanished?**\n"
        "1. **Tides drop ~3× immediately** (only solar tides remain), disrupting coastal marine life.\n"
        "2. **Much darker nights** and faster rotation over eons without lunar tidal braking.\n"
        "3. **Chaotic climate shifts** over millennia because the Moon stabilizes Earth's 23.4° axial tilt.",
    ),
    (
        ("päike kustuks", "päike kaoks", "sun disappeared", "sun stopped shining"),
        "Mis juhtuks, kui Päike kustuks?",
        "**Mis juhtuks, kui Päike äkki ära kustuks?**\n"
        "1. **Esimesed 8 minutit ja 20 sekundit:** Maal ei muutuks midagi — nii kaua võtab viimasel valguskiirel aega meieni jõuda.\n"
        "2. **Pimedus ja fotosünteesi seiskumine:** Taevas muutuks kohe süsimustaks, taimed lakkaksid hapnikku tootmast.\n"
        "3. **Kiire jahtumine:** Nädalaga langeks Maa keskmine pinnatemperatuur alla `0 °C`, aastaga umbes `-70 °C` juurde; ookeanide pinnale tekiks paks jääkiht (süvamere hüdrotermaalsete lõõride elu kestaks siiski edasi!).",
        "**What if the Sun went out?**\n"
        "1. **8 minutes 20 seconds:** Normal daylight continues until the final photons arrive.\n"
        "2. **Instant darkness:** Photosynthesis halts within days.\n"
        "3. **Deep freeze:** Global averages drop below 0 °C within a week and oceans freeze over at the surface within months.",
    ),
    (
        ("maa peatuks", "maa ei pöörleks", "earth stopped spinning"),
        "Mis juhtuks, kui Maa järsku peatuks?",
        "**Mis juhtuks, kui Maa pöörlemine järsku peatuks?**\n"
        "1. **Inertsi katastroof:** Ekvaatoril liigub pind ja atmosfäär ligi `1670 km/h` — äkiline peatumine paiskaks vee, õhu ja kõik kinnitamata objektid itta.\n"
        "2. **Pool aastat päeva, pool aastat ööd:** Üks ööpäev kestaks terve aasta — pool Maad kõrbeks kuumuses ja teine pool külmuks.\n"
        "3. **Magnetvälja nõrgenemine:** Vedela rauatuuma pöörleva dünamo peatumisel nõrgeneks kaitsev magnetväli päikesetuule vastu.",
        "**What if Earth stopped spinning abruptly?** Momentum (~1,670 km/h at the equator) would fling oceans and air eastward, days and nights would each last 6 months, and Earth's protective magnetic dynamo would weaken.",
    ),
    (
        ("gravitatsioon kaoks", "ilma gravitatsioonita", "gravity disappeared", "no gravity"),
        "Mis juhtuks, kui gravitatsioon kaoks?",
        "**Mis juhtuks, kui gravitatsioon äkki kaoks?**\n"
        "1. **Õhk ja vesi haihtuksid kosmosesse:** Ilma gravitatsioonita ei hoia Maad enam miski atmosfääri ega ookeane kinni.\n"
        "2. **Orbiidid lakkaksid:** Kuu ja kõik planeedid lendaksid oma ringorbiidilt sirgjooneliselt avakosmosesse.\n"
        "3. **Tähed laguneksid:** Ka Päikest hoiab koos sisemise rõhu ja gravitatsiooni tasakaal — ilma gravitatsioonita paisuks see laiali.",
        "**What if gravity vanished?** Earth's atmosphere and oceans would drift into space, planets would fly off their orbits in straight lines, and stars themselves could no longer hold together.",
    ),
    (
        ("internet kaoks", "ilma internetita", "internet disappeared", "no internet"),
        "Mis juhtuks, kui internet kaoks?",
        "**Mis juhtuks, kui ülemaailmne internet kaoks?**\n"
        "1. **Esimestel tundidel:** Pangakaardid, e-poed, äpid, sõnumid ja pilveteenused seiskuksid.\n"
        "2. **Logistika ja tarneahelad:** Transport, poekassad ja kontorid peaksid minema tagasi paberarvete ja kohaliku võrgu peale.\n"
        "3. **Positiivne kõrvalmõju & kohanemine:** Inimesed suhtleksid rohkem näost näkku ja kriitilised süsteemid (haiglad, elekter) töötaksid edasi kohalike võrkude abil.",
        "**What if the global internet stopped working?** Digital banking, messaging, and cloud logistics would halt immediately, pushing commerce back to offline cash/ledgers while essential local systems run independently.",
    ),
]


def _try_chem_and_science(norm: str, is_et: bool) -> Optional[Dict[str, Any]]:
    # Molecules first
    compact = re.sub(r"\s+", "", norm)
    for m_key, (et_d, en_d) in MOLECULES_DATA.items():
        if re.search(rf"\b{m_key}\b", norm) or (len(m_key) >= 4 and m_key in compact):
            if any(w in norm for w in ("mis on", "mida tähendab", "koosneb", "valem", "what is", "formula", "mean")):
                return {
                    "tool": "science_reasoning",
                    "topic": m_key.upper(),
                    "summary": f"Chemistry molecule {m_key.upper()}",
                    "thought": f"2. Tuvastasin keemilise ühendi `{m_key.upper()}` ja selgitan selle koostist.",
                    "reply": et_d if is_et else en_d,
                }

    # Periodic elements
    asks_elem = any(k in norm for k in ("element", "aatom", "perioodilisus", "sümbol", "keemia", "atomic", "periodic")) or bool(
        re.match(r"^(?:mis on|what is)\s+[a-z]{1,2}\??$", norm)
    )
    if asks_elem:
        words = set(re.findall(r"[a-zõäöü]+", norm))
        for num, sym, et_n, en_n, et_desc, en_desc in ELEMENTS_DATA:
            if sym.lower() in words or et_n[:5] in norm or en_n[:5] in norm:
                reply = (
                    f"**{et_n.capitalize()} (`{sym}`)** — aatomnumber **{num}**:\n- {et_desc}."
                    if is_et
                    else f"**{en_n.capitalize()} (`{sym}`)** — atomic number **{num}**:\n- {en_desc}."
                )
                return {
                    "tool": "science_reasoning",
                    "topic": f"{et_n.capitalize()} ({sym})",
                    "summary": f"Element {sym} (Z={num})",
                    "thought": f"2. Loen keemiliste elementide tabelist andmed elemendi {sym} (Z={num}) kohta.",
                    "reply": reply,
                }

    # What-If Counterfactuals
    for kws, topic, et_body, en_body in WHAT_IF_SCENARIOS:
        if any(k in norm for k in kws):
            return {
                "tool": "gemini_synthesis",
                "topic": topic,
                "summary": f"Counterfactual: {topic}",
                "thought": f"2. Rakendan põhjus-tagajärg mõttekäiku stsenaariumile `{topic}`.",
                "reply": et_body if is_et else en_body,
            }

    m_whatif = re.match(r"^(?:mis juhtuks(?:\s*,)?\s+kui|mis saaks(?:\s*,)?\s+kui|kui\s+.+\s+kaoks|what (?:would happen|if))\s+(.+)$", norm)
    if m_whatif:
        scen = m_whatif.group(1).strip(" ?!.")
        ctx = research_topic_context(scen, is_et)
        bg = f"\n- **Faktiline lähtepunkt ({ctx['title']}):** {ctx['summary']}" if ctx else ""
        reply = (
            f"Stsenaariumi analüüs — *\"{scen}\"*: {bg}\n"
            f"1. **Vahetu mõju:** Süsteemi tavaline tasakaal muutub kohe kohas, kus see nähtus või objekt enne rolli mängis.\n"
            f"2. **Ahelreaktsioon:** Ümbritsev keskkond ja inimesed peavad kohanema (tekivad asendusmehhanismid või ajutised tõrked).\n"
            f"3. **Pikem vaade:** Uus stabiilne olukord sõltub sellest, kui asendamatu oli algne lüli."
            if is_et
            else f"Scenario analysis — *\"{scen}\"*: {bg}\n1. **Immediate impact:** The direct balance relying on it shifts right away.\n2. **Chain reaction:** Downstream systems adapt or hit bottlenecks.\n3. **Long-term state:** Stabilizes around available alternatives."
        )
        return {
            "tool": "gemini_synthesis",
            "topic": scen[:36],
            "summary": f"What-if reasoning: {scen[:24]}",
            "thought": f"2. Analüüsin hüpoteetilist olukorda (`{scen}`) põhjus-tagajärg ahelana.",
            "reply": reply,
        }
    return None


def _try_debate_and_pros_cons(msg: str, norm: str, frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    is_pros_cons = any(k in norm for k in ("plussid ja miinused", "eelised ja puudused", "head ja halvad", "pros and cons", "advantages and disadvantages"))
    is_opinion = bool(re.match(r"^(?:mida arvad|mis sa arvad|kas\s+.+\s+on hea|kas\s+.+\s+võtab|kas peaks|what do you think|should we|is\s+.+\s+good or bad)\b", norm))
    if not is_pros_cons and not is_opinion:
        return None

    subj = re.sub(
        r"\b(?:plussid ja miinused|eelised ja puudused|head ja halvad|küljed|teemal|kohta|mida sa arvad|mida arvad|mis sa arvad|kas|peaks|selle|sellest|pros and cons|of|about|what do you think|should)\b",
        " ",
        norm,
    )
    subj = re.sub(r"\s+", " ", subj).strip(" ?!.")
    if (not subj or len(subj) < 3) and frame.get("active_topic"):
        subj = str(frame["active_topic"])
    if not subj or len(subj) < 2:
        return None

    ctx = research_topic_context(subj, is_et)
    bg_line = f"- **Taust ({ctx['title']}):** {ctx['summary']}\n" if ctx else ""

    if is_et:
        if any(w in norm for w in ("tehisintellekt", "ai ", "robot", "töö")):
            reply = (
                f"**Tasakaalustatud analüüs — tehisintellekt ja töö:**\n"
                f"- **Plussid / võimalused:** AI võtab üle rutiinse käsitöö, kiirendab meditsiini, teadust ja koodikirjutamist ning loob täiesti uusi ameteid.\n"
                f"- **Miinused / riskid:** Lihtsamad korduvad rollid võivad kaduda; tekib vajadus kiire ümberõppe ja eetika- ning andmekaitsereeglite järele.\n"
                f"- **Järeldus:** Ajalooliselt ei kaota tööriist kogu tööd, vaid muudab selle sisu — eelis on inimestel, kes oskavad AI-d targalt tööriistana kasutada!"
            )
        else:
            reply = (
                f"**Plussid, miinused ja järeldus — {subj}:**\n"
                f"{bg_line}"
                f"- **Plussid (tugevused):** Pakub uut võimekust, efektiivsust või väärtust seal, kus senine lahendus jäi kitsaks.\n"
                f"- **Miinused (riskid):** Nõuab kohanemist, ressursse (aeg/raha) ja läbimõeldud piire, et kõrvalmõjusid vältida.\n"
                f"- **Tasakaalustatud vaade:** Parim tulemus tekib siis, kui kasutada ära **{subj}** peamine eelis, kuid hoida riskid teadlikult kontrolli all."
            )
    else:
        reply = (
            f"**Balanced Analysis — {subj}:**\n"
            f"{bg_line}"
            f"- **Pros:** Unlocks higher efficiency, capability, or convenience when applied thoughtfully.\n"
            f"- **Cons:** Introduces transition costs, learning curves, or trade-offs that need clear guardrails.\n"
            f"- **Takeaway:** Best results come from pairing the strengths of **{subj}** with realistic risk checks."
        )
    return {
        "tool": "gemini_synthesis",
        "topic": subj,
        "summary": f"Balanced pros/cons analysis on '{subj[:26]}'",
        "thought": f"2. Kaalun teema `{subj}` poolt- ja vastuargumente ning sünteesin tasakaalustatud vastuse.",
        "reply": reply,
    }


_DOMAIN_GUIDES: List[Tuple[Tuple[str, ...], str, str, str]] = [
    (
        ("pannkook", "pannkoog", "pancake"),
        "Pannkookide valmistamine",
        "**Klassikalised õhulised pannkoogid (u 8–10 tk):**\n"
        "- **Koostisosad:** `2 muna`, `250 ml piima`, `130 g jahu`, `1–2 sl suhkrut`, `näpuotsatäis soola`, `1 sl sulatatud võid või õli`.\n"
        "1. Klopi munad suhkru ja soolaga kergelt lahti.\n"
        "2. Sega vaheldumisi hulka piim ja sõelutud jahu, kuni tainas on ühtlaselt siidine (ilma tükkideta) — lase `10 min` seista.\n"
        "3. Prae keskmisel kuumusel kuldseks (~`1,5 min` kummaltki poolt) ja serveeri moosi või marjadega!",
        "**Classic Pancakes:** Mix `2 eggs`, `250 ml milk`, `130 g flour`, `1 tbsp sugar`, pinch of salt; rest 10 min; fry ~90s per side on medium heat until golden!",
    ),
    (
        ("essee", "kirjand", "argument", "essay"),
        "Tugeva essee kirjutamine",
        "**Kuidas kirjutada veenev ja loogiline essee:**\n"
        "1. **Sissejuhatus & tees:** Alusta haagiga (küsimus või terav fakt) ja lõpeta ühe selge põhiväitega (*tees*), mida kaitsed.\n"
        "2. **Sisu lõigud (`PEEL` reegel):** Igas lõigus esita **1 põhiidee**, tõesta see fakti/näitega, selgita miks see loeb ja seo teemaga.\n"
        "3. **Tasakaal & kokkuvõte:** Too välja ka üks vastuväide ja kummuta see rahulikult; kokkuvõttes ära lisa uut infot, vaid sünteesi oma järeldus!",
        "**How to write a strong essay:** Start with a clear thesis, structure body paragraphs around Point → Evidence → Explanation → Link, address one counterargument, and synthesize smoothly at the end.",
    ),
    (
        ("eksam", "kontrolltöö", "testiks", "matemaatika õpp", "õppimiseks", "exam", "study guide"),
        "Eksamiks valmistumine",
        "**Tõhus kava eksamiks või kontrolltööks:**\n"
        "1. **Kaardista teemad (20 min):** Pane kirja `3–5` kõige olulisemat teemat ja alusta kõige nõrgemast.\n"
        "2. **Aktiivne lahendamine:** Ära loe lihtsalt vihikut läbi — sulge materjal ja lahenda päris ülesandeid või seleta teema kõva häälega lahti (*Active Recall*).\n"
        "3. **Rütm & uni:** Õpi `25 min` täisfookuses + `5 min` pausi; öine piisav uni kinnistab lahendusmustrid palju paremini kui öö otsa tuupimine!",
        "**Smart exam prep:** Audit weak topics first, practice Active Recall (solve problems closed-book instead of re-reading), use 25/5 focus blocks, and protect sleep.",
    ),
    (
        ("treening", "trenn", "jõusaal", "jooks", "workout", "fitness"),
        "Praktiline treeningkava",
        "**Tasakaalustatud 3-päevane treeningkava (algaja / kesktase):**\n"
        "- **Päev 1 (Kogu keha jõud):** Kükid `3×10`, kätekõverdused (või surumine) `3×8–12`, seljatõmme `3×10`, plank `3×30s`.\n"
        "- **Päev 2 (Kardio & liikuvus):** `25–35 min` tempokas kõnd, sörk või ratas + õlgade/puusade venitus.\n"
        "- **Päev 3 (Jõud & kerelihased):** Väljaasted `3×10`, õlasurumine `3×10`, keretõsted `3×12`.\n"
        "👉 *Kuldreegel:* Lisa raskust või kordusi tasapisi (`progressive overload`) ja hoia vähemalt `1–2` puhkepäeva nädalas!",
        "**Balanced 3-Day Plan:** Day 1 full-body strength (squats, push-ups, rows, plank 3×10); Day 2 30 min zone-2 cardio + mobility; Day 3 lunges, overhead press & core. Progress gradually and rest well.",
    ),
    (
        ("keskendu", "prokrastin", "motivatsioon", "fookus", "aja planeer", "focus", "procrastinat"),
        "Keskendumine & aja juhtimine",
        "**Kuidas võita keskendumine ja lõpetada edasilükkamine:**\n"
        "1. **2 minuti reegel:** Ülesande alustamine on kõige raskem — luba endale teha vaid `2 minutit`; kui hoog sees, jätkad loomulikult.\n"
        "2. **Üks asi korraga:** Pane telefon teise tuppa või *Do Not Disturb* režiimi ja sulge liigsed brauserikaardid.\n"
        "3. **Selge lõpetuspunkt:** Sõnasta enne alustamist täpselt: *\"Kell 18:30 on mul need 2 lõiku valmis.\"*",
        "**Beat procrastination:** Use the 2-minute start rule, remove phone/tab distractions, and set one concrete micro-goal per 25-minute block.",
    ),
]


def _try_domain_how_to_guide(msg: str, norm: str, is_et: bool) -> Optional[Dict[str, Any]]:
    is_howto = bool(
        re.match(
            r"^(?:kuidas|anna\s+\d*\s*nip\w*|paku\s+\d*\s*nip\w*|tee\s+(?:mulle\s+)?(?:\d+-?\w*\s+)?(?:kava|plaan)|koosta\s+(?:kava|plaan|juhend)|soovita|how to|give me\s+\d*\s*tips|make a plan|create a plan)\b",
            norm,
        )
    )
    if not is_howto:
        return None

    for kws, topic, et_body, en_body in _DOMAIN_GUIDES:
        if any(k in norm for k in kws):
            return {
                "tool": "gemini_synthesis",
                "topic": topic,
                "summary": f"Domain guide: {topic}",
                "thought": f"2. Tuvastasin valdkonna `{topic}` ja koostasin praktilise samm-sammulise juhendi.",
                "reply": et_body if is_et else en_body,
            }

    # For general "kuidas ..." / "how to ..." queries, synthesize live factual context + structured steps!
    subj = re.sub(
        r"^(?:kuidas saada|kuidas õppida|kuidas alustada|kuidas parandada|kuidas teha|kuidas töötab|kuidas|anna\s+\d*\s*nip\w*|paku\s+\d*\s*nip\w*|tee\s+(?:mulle\s+)?(?:kava|plaan)|koosta\s+(?:kava|plaan|juhend)|soovita|how to|how do i|how can i|how does|give me\s+\d*\s*tips|make a plan)\s*",
        "",
        norm,
    ).strip(" ?!.")
    if len(subj) < 3:
        return None

    ctx = research_topic_context(subj, is_et)
    if ctx:
        reply = (
            f"**Teema: {ctx['title']}**\n"
            f"- **Põhiolemus:** {ctx['summary']}\n"
            f"- **Praktiline rakendus:** Kui soovid konkreetset näidet, valemit või lühikokkuvõtet teema **{ctx['title']}** kohta, ütle julgelt!"
            if is_et
            else f"**Topic: {ctx['title']}**\n- **Core explanation:** {ctx['summary']}"
        )
        return {
            "tool": "wiki_search",
            "title": ctx["title"],
            "topic": ctx["title"],
            "summary": f"Researched how-to: {ctx['title']}",
            "thought": f"2. Uurisin teemat `{subj}` reaalajas allikast (`{ctx['title']}`) ja sünteesisin selgituse.",
            "reply": reply,
        }
    return None


def _try_creative_studio(msg: str, norm: str, is_et: bool, seen_fps: Set[str]) -> Optional[Dict[str, Any]]:
    # 1. Story / Fairy Tale ("kirjuta lugu/jutt ...", "write a story about ...")
    asks_story = bool(re.search(r"\b(?:jutt|jutuke|lugu|muinasjutt|story|short story|tale)\b", norm)) and any(
        w in norm for w in ("kirjuta", "loo", "mõtle", "jutusta", "räägi", "tee", "write", "tell", "create", "generate", "make")
    )
    if asks_story:
        topic_raw = re.sub(
            r"\b(?:palun|kas|oskad|saad|kirjuta|loo|mõtle välja|jutusta|räägi|tee|mulle|üks|lühike|põnev|naljakas|jutt|jutuke|lugu|muinasjutt|teemal|kohta|write|me|a|short|fun|story|tale|about)\b",
            " ",
            norm,
        )
        theme = re.sub(r"\s+", " ", topic_raw).strip(" ?!.") or ("julge väike uurija" if is_et else "a curious explorer")

        def _build_story() -> str:
            if is_et:
                openers = [
                    f"Ühel vaiksel õhtul ärkas **{theme}** teadmata, et just sellest ööst saab alguse suur seiklus.",
                    f"Kaugel teisel pool pilvepiiri märkas **{theme}** salapärast helendavat märki, mida polnud seal varem nähtud.",
                    f"Kõik algas siis, kui **{theme}** leidis vana kella alt salajase kaardi ja kahtlase noodi.",
                ]
                middles = [
                    "Tee peal tuli ületada nii ootamatuid mõistatusi kui ka usaldada omaenda leidlikkust — üks vale samm oleks viinud algusesse tagasi, ent nutikus avas uue salaukse.",
                    "Iga kurvi taga ootas uus vihje, kord peidetud tuulekohinasse, kord helkivate tähtede mustrisse; sõprus ja julgus osutusid tugevamaks kui hirm.",
                ]
                endings = [
                    f"Lõpuks jõudis **{theme}** sihtpunkti targemana kui varem ja mõistis, et suurim aare oli teekonnal õpitud tarkus. ✨",
                    f"Kui hommik koidupunas saabus, naeratas **{theme}** vaikselt — sellest päevast jäi järele lugu, mida räägiti veel aastaid! 🚀",
                ]
                return f"**Lühijutt ({theme}):**\n{_RNG.choice(openers)}\n\n{_RNG.choice(middles)}\n\n{_RNG.choice(endings)}"
            return (
                f"**Short Story ({theme}):**\n"
                f"{_RNG.choice(['One quiet evening', 'Beyond the edge of the known map', 'Under a shimmering sky'])}, **{theme}** discovered an unexpected clue.\n\n"
                f"Every obstacle tested patience and creativity, turning hesitation into courage.\n\n"
                f"By dawn, **{theme}** returned with a discovery nobody had imagined possible. ✨"
            )

        reply = pick_fresh_generated(_build_story, seen_fps, fp_fn=fingerprint_text)
        return {
            "tool": "creative_story",
            "topic": theme,
            "summary": f"Composed short story on '{theme[:24]}'",
            "thought": f"2. Loon värske ja unikaalse lühijutu teemal `{theme}`.",
            "reply": reply,
        }

    # 2. Song / Lyrics / Rap ("kirjuta laul / räpp ...")
    asks_song = bool(re.search(r"\b(?:laul|laulu|räpp|räpi|refrään|song|lyrics|rap)\b", norm)) and any(
        w in norm for w in ("kirjuta", "loo", "mõtle", "tee", "genereeri", "write", "compose", "create", "make")
    ) and "crown in the yard" not in norm
    if asks_song:
        topic_raw = re.sub(
            r"\b(?:palun|kirjuta|loo|mõtle|tee|genereeri|mulle|üks|lühike|laul|laulu|räpp|räpi|refrään|teemal|kohta|write|me|a|song|lyrics|rap|about)\b",
            " ",
            norm,
        )
        theme = re.sub(r"\s+", " ", topic_raw).strip(" ?!.") or ("tähed" if is_et else "the stars")

        def _build_song() -> str:
            if is_et:
                beat = _RNG.choice(["südames on tuli ja rütm on sees", "astun julgelt edasi, uus tee on ees", "tuul kannab viisi üle vaikse maa"])
                chorus = _RNG.choice(["Sest täna särab **{}** ja hoog ei rauge eal!", "Tõsta hääl — **{}** kõlab üle maa ja taeva seal!"])
                return (
                    f"🎵 **Laulusõnad — {theme}:**\n"
                    f"*(Salm 1)*\nKoidik ärkab vaikselt ja {beat},\niga uus mõte loob sädeleva tee ({theme})!\n\n"
                    f"*(Refrään)*\n{chorus.format(theme)}\nHoia rütmi, lenda kaasa — homme sünnib veelgi suurem päev! ✨"
                )
            return (
                f"🎵 **Lyrics — {theme}:**\n"
                f"*(Verse)*\nLights come up and the rhythm starts to roll,\nchasing **{theme}** with fire in our soul.\n\n"
                f"*(Chorus)*\nTurn it louder, let the melody fly — **{theme}** shining underneath the sky! ✨"
            )

        reply = pick_fresh_generated(_build_song, seen_fps, fp_fn=fingerprint_text)
        return {
            "tool": "creative_song",
            "topic": theme,
            "summary": f"Composed song lyrics on '{theme[:24]}'",
            "thought": f"2. Kirjutan rütmilised laulusõnad ja refrääni teemal `{theme}`.",
            "reply": reply,
        }

    # 3. Birthday / Congratulations / Email / Thanks message
    asks_msg = any(k in norm for k in ("õnnitlus", "sünnipäevakaart", "sünnipäevasoov", "tänukiri", "vabanduskiri", "e-kiri", "kiri ", "birthday wish", "greeting card", "write an email"))
    if asks_msg:
        if any(k in norm for k in ("sünnipäev", "õnnitlus", "birthday")):
            reply = (
                "🎉 **Sünnipäevaõnnitluse kavand:**\n"
                "*Kallis [Nimi]!*\n"
                "Palju-palju õnne sünnipäevaks! Soovin sulle säravaid ideid, head tervist, mõnusaid seiklusi ja hetki, mis teevad südame soojaks. Jätka samas ägedas hoos! 🎂✨"
                if is_et
                else "🎉 **Birthday Greeting Draft:**\nHappy Birthday, [Name]! Wishing you a year full of bright ideas, great health, exciting adventures, and unforgettable moments! 🎂✨"
            )
        else:
            reply = (
                "✉️ **Viisakas sõnumi / e-kirja kavand:**\n"
                "*Tere, [Saaja nimi]!*\n\n"
                "Kirjutan seoses teemaga **[teema]**. Sooviksin lühidalt küsida / täpsustada **[põhipunkt]**.\n\n"
                "Ette tänades ja head päeva soovides,\n**[Sinu nimi]**"
                if is_et
                else "✉️ **Clean Email Draft:**\nHi [Recipient],\n\nI am reaching out regarding **[topic]** to clarify **[key question/point]**.\n\nThank you in advance,\n**[Your Name]**"
            )
        return {
            "tool": "creative_draft",
            "topic": "Draft",
            "summary": "Generated message/card draft",
            "thought": "2. Koostan valmis, viisaka ja kergesti kohandatava tekstikavandi.",
            "reply": reply,
        }

    # 4. Interactive Quiz / Trivia ("tee viktoriin", "anna viktoriiniküsimus", "quiz")
    if any(k in norm for k in ("viktoriin", "mälumäng", "trivia", "quiz")):
        bank_et = [
            ("Milline planeet on Päikesesüsteemis suurim?", "Jupiter"),
            ("Mis on keemiline element sümboliga **Au**?", "Kuld"),
            ("Mitme minutiga jõuab valgus Päikeselt Maale?", "Umbes 8 minutiga (8 min 20 s)"),
            ("Mis on maailma kõige sügavam ookeanikoht?", "Mariaani süvik (~11 km)"),
            ("Milline keel on kasutusel nii brauserites kui ka Three.js 3D mängudes?", "JavaScript"),
            ("Mitu bitti on ühes baidis?", "8 bitti"),
        ]
        bank_en = [
            ("Which planet is the largest in our Solar System?", "Jupiter"),
            ("What chemical element has symbol **Au**?", "Gold"),
            ("How many bits are in one byte?", "8 bits"),
            ("About how long does sunlight take to reach Earth?", "~8 minutes 20 seconds"),
            ("What is Earth's deepest ocean trench?", "Mariana Trench"),
        ]
        pool = list(bank_et if is_et else bank_en)
        _RNG.shuffle(pool)
        qs = pool[:3]
        q_txt = "\n".join(f"{i+1}. {q}" for i, (q, _) in enumerate(qs))
        a_txt = " · ".join(f"**{i+1})** {a}" for i, (_, a) in enumerate(qs))
        reply = (
            f"🧠 **Kiire 3-küsimuseline viktoriin!** Proovi esmalt peast vastata:\n{q_txt}\n\n*(Vastused kontrollimiseks: {a_txt})*"
            if is_et
            else f"🧠 **3-Question Trivia Quiz!** Try answering before checking:\n{q_txt}\n\n*(Answers: {a_txt})*"
        )
        return {
            "tool": "creative_quiz",
            "topic": "Quiz",
            "summary": "Generated 3-question quiz",
            "thought": "2. Koostan mitmekülgse 3-küsimuselise viktoriini koos vastustega.",
            "reply": reply,
        }
    return None


def try_gemini_deep_synthesis(
    msg: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    """Structured reasoning engine: science/chemistry, what-ifs, pros/cons debates, tailored how-to guides, and creative writing."""
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    seen_fps = {fingerprint_text(m.get("text") or "") for m in (memory or []) if m.get("role") == "AI"}

    return (
        _try_creative_studio(msg, norm, is_et, seen_fps)
        or _try_chem_and_science(norm, is_et)
        or _try_debate_and_pros_cons(msg, norm, frame, is_et)
        or _try_domain_how_to_guide(msg, norm, is_et)
    )


def try_open_question_fallback(
    msg: str,
    memory: List[Dict[str, Any]],
    frame: Dict[str, Any],
    is_et: bool,
) -> Optional[Dict[str, Any]]:
    """
    Last-mile Gemini-style synthesis before resorting to clarification:
    handles open informational or conceptual prompts via live research + Wikidata + structured synthesis.
    """
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    words = [w for w in re.findall(r"[a-zõäöü0-9-]+", norm) if len(w) >= 2]
    if len(words) < 2 and "?" not in msg:
        return None
    if norm in ("mis ikka", "niisama", "ok", "okey", "jah", "ei", "vaatame", "ei tea"):
        return None

    clean_q = re.sub(
        r"\b(?:palun|kas sa|kas te|tead|ütle|seleta|selgita|räägi|mida|mis|kes|kuidas|miks|explain|tell me|what|who|why|how|please)\b",
        " ",
        norm,
    )
    clean_q = re.sub(r"\s+", " ", clean_q).strip()
    if len(clean_q) < 3:
        return None

    # 1. Try combined research context (et+en wiki + DDG) or Wikidata
    ctx = research_topic_context(clean_q, is_et)
    if ctx:
        return {
            "tool": "wiki_search",
            "title": ctx["title"],
            "topic": ctx["title"],
            "summary": f"Deep research fallback: {ctx['title']}",
            "thought": f"2. Otsisin avatud küsimusele tausta allikast `{ctx['title']}` ja sünteesisin vastuse.",
            "reply": f"**{ctx['title']}**\n{ctx['summary']}",
        }

    wd = fetch_wikidata_fact(clean_q, is_et)
    if wd and (wd.get("facts") or wd.get("description")):
        facts = wd.get("facts") or {}
        fact_txt = "\n".join(f"- **{k}:** {v}" for k, v in list(facts.items())[:5])
        desc = f" — *{wd['description']}*" if wd.get("description") else ""
        return {
            "tool": "wiki_search",
            "title": wd["title"],
            "topic": wd["title"],
            "summary": f"Wikidata fallback: {wd['title']}",
            "thought": f"2. Leidsin küsimuse tuumale vastavad struktureeritud faktid Wikidatast (`{wd['title']}`).",
            "reply": f"**{wd['title']}**{desc}" + (f"\n{fact_txt}" if fact_txt else ""),
        }

    # 2. Live news headlines when topic is timely / real-world event
    if "?" in msg or any(k in norm for k in ("tulevik", "trend", "uudis", "maailm", "eesti", "news", "latest", "2025", "2026")):
        news = fetch_google_news_rss(clean_q, is_et, limit=3)
        if news:
            bullets = "\n".join(f"- **{n['title']}** *({n['source']})*" for n in news)
            return {
                "tool": "web_search",
                "topic": clean_q,
                "summary": f"Live news fallback ({len(news)})",
                "thought": f"2. Otsin reaalajas värskeid veebiallikaid teemal `{clean_q}`.",
                "reply": (
                    f"Teema **{clean_q}** kohta leidsin värsked viited:\n{bullets}"
                    if is_et
                    else f"Fresh references found for **{clean_q}**:\n{bullets}"
                ),
            }
    return None
