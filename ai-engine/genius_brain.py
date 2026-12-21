"""
Applied Intelligence Engine for Playard Game AI 1.1:
- Live Currency Converter (open.er-api.com with 30m cache)
- Real-World Applied Math (VAT/Käibemaks, Discounts, Compound Interest, Fuel/Travel, BMI, Electricity, Combinatorics, Reverse %)
- Decision & Trade-off Advisor ("kas A või B", "kumb on parem A või B")
- Deep Causal Science, Tech & Everyday Troubleshooting Reasoner
"""
import json
import math
import re
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from language_nlu import normalize_text, stem_word
from math_solver import fmt_num
from reasoning_synthesizer import _short_wiki_def

_FX_CACHE: Dict[str, Any] = {"ts": 0.0, "rates": {}}

CURRENCY_ALIASES = {
    "eur": "EUR", "euro": "EUR", "eurot": "EUR", "eurod": "EUR", "eurodes": "EUR", "eurodesse": "EUR", "eurole": "EUR", "€": "EUR",
    "usd": "USD", "dollar": "USD", "dollarit": "USD", "dollarites": "USD", "dollaritesse": "USD", "$": "USD",
    "gbp": "GBP", "nael": "GBP", "naela": "GBP", "naeltes": "GBP", "pound": "GBP", "pounds": "GBP", "£": "GBP",
    "sek": "SEK", "rootsi kroon": "SEK", "nok": "NOK", "norra kroon": "NOK", "dkk": "DKK",
    "jpy": "JPY", "jeen": "JPY", "jeeni": "JPY", "yen": "JPY",
    "chf": "CHF", "frank": "CHF", "franki": "CHF",
    "pln": "PLN", "zlott": "PLN", "zlotti": "PLN",
    "cad": "CAD", "aud": "AUD", "czk": "CZK",
}

CAUSAL_KNOWLEDGE_CARDS: List[Tuple[Tuple[str, ...], str, str, str]] = [
    (
        ("suvel", "valgem", "talvel", "päevad pikemad", "ööd pikemad", "seasons", "summer longer days"),
        "Aastaajad & päeva pikkus",
        "**Miks on suvel valgem ja päevad pikemad kui talvel?**\n"
        "1. **Maa telje kalle (23,4°):** Maa pöörlemistelg ei ole Päikese orbiidi suhtes risti, vaid kaldu.\n"
        "2. **Suvine pööriaeg:** Suvel on põhjapoolkera (sh Eesti) kaldu Päikese poole, mistõttu püsib Päike kauem horisondist kõrgemal ja päev on pikk (kuni ~18,5 h).\n"
        "3. **Talvine pööriaeg:** Talvel oleme Päikesest eemale kaldunud — Päike tõuseb hilja, käib madalalt ja loojub vara (~6 h valget aega).",
        "**Why are summer days longer and brighter than winter days?**\n"
        "Earth's axis is tilted by **23.4°**. During summer your hemisphere tilts toward the Sun so it arcs higher and stays above the horizon much longer; in winter it tilts away.",
    ),
    (
        ("ram", "rom", "vahe on ram", "mis on ram"),
        "RAM vs ROM",
        "**RAM vs ROM (arvuti mälu võrdlus):**\n"
        "- **RAM (muutmälu):** Ülikiire *ajutine töömälu*, kus jooksevad aktiivsed programmid ja mängud. Arvuti väljalülitamisel tühjeneb.\n"
        "- **ROM / välkmälu (püsimälu):** *Säilitab andmeid ka ilma vooluta* (nt alglaadija BIOS/UEFI, püsivara) — SSD/SD-kaart täidab failide püsiva salvestamise rolli.",
        "**RAM vs ROM:**\n- **RAM** is fast, volatile working memory cleared on power-off.\n- **ROM** is non-volatile persistent memory holding firmware/boot instructions.",
    ),
    (
        ("cpu", "gpu", "protsessor", "videokaart"),
        "CPU vs GPU",
        "**CPU vs GPU võrdlus:**\n"
        "- **CPU (keskprotsessor):** Vähe võimsaid tuumi (`4–16`), mis sobivad järjestikuste, keeruliste loogikaotsuste tegemiseks (OS, brauser, Python).\n"
        "- **GPU (graafikaprotsessor):** Tuhanded väiksemad paralleelsed tuumad, mis arvutavad korraga 3D graafikat (*Three.js* pikslid) ja tehisintellekti maatriksarvutusi.",
        "**CPU vs GPU:**\n- **CPU:** Fewer high-clock cores built for complex sequential logic.\n- **GPU:** Thousands of parallel cores built for 3D rendering and AI matrix math.",
    ),
    (
        ("uni", "und", "unepuudus", "magama", "sleep", "väsinud", "magamine"),
        "Une olulisus",
        "**Miks on uni ajule ja kehale elutähtis?**\n"
        "1. **Mälu kinnistamine:** Une ajal (eriti REM- ja süvaunes) korrastab aju päeval õpitut ning viib olulise info pikaajalisse mällu.\n"
        "2. **Aju \"puhastamine\":** Glümfaatiline süsteem uhub öösel välja päeva jooksul kogunenud ainevahetusjäägid.\n"
        "3. **Taastumine:** Südame-veresoonkond, immuunsüsteem ja hormoonid taastuvad — krooniline unepuudus halvendab reaktsiooniaega ja keskendumist sama palju kui kerge joove.",
        "**Why is sleep essential?**\nDuring deep and REM sleep, the brain consolidates memories, clears metabolic waste via the glymphatic system, and repairs immune and hormonal balance.",
    ),
    (
        ("must auk", "mustad augud", "black hole"),
        "Mustad augud",
        "**Mis on must auk ja kuidas see tekib?**\n"
        "1. **Ülitihe mass:** Kui hiiglaslik täht kütuse ära kulutab, variseb tema tuum enda raskusjõu all kokku pisikeseks, tohutu tihedusega punktiks.\n"
        "2. **Sündmuste horisont:** Selle ümber on piir, kus gravitatsioon on nii tugev, et paokiirus ületab valguse kiiruse (`~300 000 km/s`) — isegi valgus ei pääse välja!\n"
        "3. **Kuidas me neid näeme:** Näeme neid kaudselt ümberkaudse hõõguva gaasiketta ja lähedaste tähtede orbiitide järgi.",
        "**What is a black hole?**\nA region of spacetime formed when a massive star collapses under gravity, creating such extreme curvature that beyond the event horizon even light cannot escape.",
    ),
    (
        ("jää ujub", "ice float", "vesi paisub"),
        "Miks jää ujub vee peal",
        "**Miks jää ujub vee peal?**\n"
        "Vee külmumisel moodustavad `H₂O` molekulid vesiniksidemete tõttu kuusnurkse kristallvõre, kus molekulide vahel on rohkem tühja ruumi kui vedelas vees. Seetõttu on **jää tihedus (`0,917 g/cm³`) väiksem kui veel (`1,00 g/cm³`)**, ja jää tõuseb pinnale (mis kaitseb talvel järvepõhja elustikku!).",
        "**Why does ice float?**\nHydrogen bonds lock water molecules into an open hexagonal crystal lattice upon freezing, making ice (~0.917 g/cm³) less dense than liquid water (1.0 g/cm³).",
    ),
    (
        ("telefon on aeglane", "arvuti on aeglane", "mäng läggib", "fps madal", "slow phone", "lagging"),
        "Seadme kiirendamine",
        "**Praktiline kontrollnimekiri, kui telefon/arvuti on aeglane:**\n"
        "1. **Vaba salvestusruum:** Jäta alati vähemalt `10–15%` kettaruumi vabaks (täis mälu pidurdab vahemälu ja operatsioonisüsteemi).\n"
        "2. **Taustaprotsessid:** Sulge mittevajalikud brauserikaardid ja taustal sünkroniseerivad äpid ning tee kord nädalas taaskäivitus.\n"
        "3. **Energiasääst & jahutus:** Kontrolli, et seade poleks üle kuumenenud (*thermal throttling*) ega akusäästurežiimis.",
        "**How to speed up a sluggish device:** Keep at least 10–15% storage free, close heavy background tabs/apps, reboot occasionally, and check for overheating or power-saver throttling.",
    ),
    (
        ("kuidas töötab internet", "kuidas töötab wifi", "mis on http", "mis on dns", "how does the internet"),
        "Kuidas Internet töötab",
        "**Kuidas veebileht sekundiga sinu ekraanile jõuab:**\n"
        "1. **DNS:** Sinu brauser küsib DNS-serverilt domeeni (`playardgames.com`) taha peidetud IP-aadressi.\n"
        "2. **TCP / TLS:** Seade loob serveriga krüpteeritud HTTPS-ühenduse üle ruuterite ja valguskaablite.\n"
        "3. **HTTP päring:** Server saadab tagasi HTML-, CSS- ja JS-pakid ning brauser joonistab lehe või 3D mängu!",
        "**How the Internet delivers a page:** DNS resolves the domain name to an IP address, TLS establishes an encrypted tunnel over TCP/IP packets, and the server responds to your HTTP request with HTML/JS.",
    ),
    (
        ("õpi targalt", "kuidas kiiresti õppida", "mälu parandada", "study smart", "learn faster"),
        "Teaduslik õppimisstrateegia",
        "**Kõige tõhusamad teaduslikud õppimisvõtted:**\n"
        "1. **Aktiivne meenutamine (*Active Recall*):** Üle lugemise asemel pane konspekt kinni ja proovi materjali peast selgitada.\n"
        "2. **Hajutatud kordamine (*Spaced Repetition*):** Korda 1., 3., 7. ja 21. päeval — see kinnistab info kordades paremini kui öine tuupimine.\n"
        "3. **Feynmani tehnika:** Selgita keerulist teemat nii lihtsasti, et 10-aastane saaks aru — kohe näed, millises lülis on veel lünk!",
        "**Science-backed ways to learn faster:** Use Active Recall (self-testing instead of re-reading), Spaced Repetition across days, and the Feynman Technique (explain simply from memory).",
    ),
    (
        ("oled andmebaas", "static database", "oled chatgpt", "oled gemini", "oled inimene", "oled sa robot"),
        "AI olemus vs andmebaas",
        "**Ei, ma ei ole staatiline andmebaas ega väline ChatGPT!**\n"
        "- Olen **Playard Game AI 1.1**, mis jookseb otse meie enda `s.2` Raspberry Pi serveril.\n"
        "- Kombineerin sümboolse matemaatika- ja rahandusmootori, loogilise järeldamise, 60-sõnumilise töömälu, reaalaja ilma/valuuta/veebiallikad ja iseõppiva Causal Transformeri.",
        "**No — I am not a static database or external API!** I am Playard Game AI 1.1 running locally on server `s.2`, combining symbolic reasoning, 60-message memory, live web/weather/FX research, and a custom Transformer.",
    ),
    (
        ("öö on pime", "dark sky", "olbers"),
        "Miks on öötaevas pime (Olbersi paradoks)",
        "**Miks on öötaevas pime, kuigi universumis on miljardeid tähti?**\n"
        "1. **Universumi vanus (`~13,8 mld aastat`):** Kaugemate tähtede valgus pole lihtsalt jõudnud meieni veel kohale.\n"
        "2. **Universumi paisumine (punanihe):** Kaugete galaktikate valgus venitatakse infrapuna- ja raadiolainepikkusele, mida inimese silm ei näe.\n"
        "3. Seega ööpimedus ise on tõestus, et universumil oli algus ja see paisub!",
        "**Why is the night sky dark (Olbers' paradox)?** Because the universe is finite in age (~13.8B years) so light from distant regions hasn't reached us yet, and cosmic expansion redshifts distant starlight out of the visible spectrum.",
    ),
    (
        ("kõige kiirem", "kõige kiireim", "kiireim asi", "valguse kiirus", "speed of light", "kiiremini kui valgus"),
        "Valguse kiirus & universumi kiiruspiir",
        "**Universumi absoluutne kiiruspiir on valguse kiirus vaakumis (`c`):**\n"
        "- **Täpne kiirus:** **`299 792 458 m/s`** ehk umbes **`300 000 km/s`** (üle **1 miljardi km/h**).\n"
        "- Päikeselt jõuab valgus Maale **8 minuti ja 20 sekundiga**; Kuu pealt vaid **1,28 sekundiga**.",
        "**Cosmic speed limit:** Light in a vacuum travels at exactly **`299,792,458 m/s`** (~300,000 km/s), reaching Earth from the Sun in ~8m 20s.",
    ),
    (
        ("elu mõte", "meaning of life"),
        "Filosoofia & elu mõte",
        "**Mis on elu mõte?**\n"
        "- **Bioloogiliselt:** Kestmine, kohanemine ja järjepidevus.\n"
        "- **Filosoofiliselt:** Elul pole ühte ette trükitud silti — inimene loob selle läbi uudishimu, loomise, suhete ja teistele väärtuse andmise (*ning popkultuuris vastab Douglas Adams muidugi `42`!* 😄).",
        "**What is the meaning of life?** Biologically it is adaptation and continuity; philosophically, we create meaning through curiosity, creation, connection — and pop culture famously answers **`42`**! 😄",
    ),
]

DECISION_PAIRS: List[Tuple[Tuple[str, str], str, str]] = [
    (
        ("python", "javascript"),
        "Python vs JavaScript",
        "**Kumb valida: Python või JavaScript?**\n"
        "- **Vali Python, kui** huvitud tehisintellektist, andmeanalüüsist, automatiseerimisest, serveritest või soovid kõige puhtamat algajasõbralikku süntaksit.\n"
        "- **Vali JavaScript / TypeScript, kui** tahad ehitada veebilehti, interaktiivseid mänge (*Three.js* / brauserimängud nagu Playardis!) või mobiili-/veebirakendusi.\n"
        "- **Kokkuvõte:** Algajale loogika mõistmiseks on **Python** kiireim start; visuaalsete veebimängude jaoks võidab **JavaScript/TypeScript**!",
    ),
    (
        ("sülearvuti", "lauaarvuti"),
        "Sülearvuti vs Lauaarvuti",
        "**Kumb on parem: sülearvuti või lauaarvuti?**\n"
        "- **Sülearvuti plussid:** Kaasaskantavus (kool, reis, diivan), sisseehitatud aku voolukatkestuse vastu, väike energiakulu.\n"
        "- **Lauaarvuti plussid:** Sama raha eest tunduvalt võimsam jahutus ja graafikakaart (FPS mängudes!), lihtne aastate pärast osi uuendada, parem ergonoomika suure monitoriga.\n"
        "- **Soovitus:** Kui liigud palju ringi, võta **sülearvuti**; kui mängid/modelleerid enamasti ühe laua taga, saad **lauaarvutiga** ~30–50% rohkem jõudlust euro kohta.",
    ),
    (
        ("tallinn", "tartu"),
        "Tallinn vs Tartu",
        "**Elamine Tallinnas vs Tartus:**\n"
        "- **Tallinn:** Rohkem IT- ja rahvusvahelisi töökohti, suurem palgatase, lennu-/laevaühendus, rohkem sündmusi — aga kallim kinnisvara ja rohkem liiklust.\n"
        "- **Tartu:** Kompaktne (kõik käe-jala juures), rahulikum rütm, tugev ülikooli- ja teadusõhkkond, soodsam elamine.\n"
        "- **Soovitus:** Karjääri/suurlinna tempo jaoks **Tallinn**, õpingute ja rahuliku kvaliteetaja jaoks **Tartu**.",
    ),
]


def _get_fx_rates(base: str = "EUR") -> Optional[Dict[str, float]]:
    now = time.time()
    cached = _FX_CACHE.get("rates", {})
    if cached and _FX_CACHE.get("base") == base and (now - _FX_CACHE.get("ts", 0.0) < 1800):
        return cached
    try:
        url = f"https://open.er-api.com/v6/latest/{urllib.parse.quote(base)}"
        req = urllib.request.Request(url, headers={"User-Agent": "PlayardGameAI/1.1 (https://playardgames.com)"})
        data = json.loads(urllib.request.urlopen(req, timeout=3.0).read().decode("utf-8"))
        if data.get("result") == "success" and isinstance(data.get("rates"), dict):
            _FX_CACHE["ts"] = now
            _FX_CACHE["base"] = base
            _FX_CACHE["rates"] = data["rates"]
            return data["rates"]
    except Exception:
        pass
    return cached or None


def _parse_currency_code(tok: str) -> Optional[str]:
    t = tok.lower().strip(" ?!.,-:")
    if t in CURRENCY_ALIASES:
        return CURRENCY_ALIASES[t]
    for k, code in CURRENCY_ALIASES.items():
        if len(k) >= 4 and t.startswith(k):
            return code
    return None


def _try_live_currency(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    raw = re.sub(r"(\d)\s*([$€£])", r"\1 \2", msg)
    raw = re.sub(r"([$€£])\s*(\d)", r"\2 \1", raw)
    low = raw.lower()

    m = re.search(
        r"(\d+(?:[.,]\d+)?)\s*(eur\w*|euro\w*|usd|dollar\w*|gbp|nael\w*|pound\w*|sek|nok|dkk|jpy|jeen\w*|yen|chf|frank\w*|pln|zlott\w*|cad|aud|czk|€|\$|£)\s+(?:in|to|as|on|mitu\s+on)?\s*(eur\w*|euro\w*|usd|dollar\w*|gbp|nael\w*|pound\w*|sek|nok|dkk|jpy|jeen\w*|yen|chf|frank\w*|pln|zlott\w*|cad|aud|czk|€|\$|£)\b",
        low,
    )
    if not m:
        return None
    amount = float(m.group(1).replace(",", "."))
    src = _parse_currency_code(m.group(2))
    tgt = _parse_currency_code(m.group(3))
    if not src or not tgt or src == tgt:
        return None

    rates = _get_fx_rates("EUR")
    if not rates or src not in rates or tgt not in rates:
        return None
    # Convert src -> EUR -> tgt
    eur_amt = amount / float(rates[src])
    out = eur_amt * float(rates[tgt])
    unit_rate = float(rates[tgt]) / float(rates[src])
    a_d, out_d = fmt_num(amount), f"{out:,.2f}".replace(",", " ") if out >= 100 else fmt_num(round(out, 4))
    return {
        "tool": "live_currency",
        "topic": f"{src}->{tgt}",
        "value": fmt_num(round(out, 2)),
        "expression": f"{a_d} {src} * {unit_rate:.4f}",
        "result": fmt_num(round(out, 2)),
        "verify_check": f"1 {src} = {unit_rate:.4f} {tgt}",
        "summary": f"{a_d} {src} = {out_d} {tgt}",
        "thought": f"2. Pärin reaalaja valuutakursid (EUR baaskurss: 1 {src} = {unit_rate:.4f} {tgt}) ja teisendan {a_d} {src} -> {tgt}.",
        "reply": (
            f"Reaalaja vahetuskursi järgi on **{a_d} {src}** täna umbes **{out_d} {tgt}** (`1 {src} ≈ {unit_rate:.4f} {tgt}`).\n"
            f"- *Allikas: avalik FX-kurss (open.er-api.com)*"
            if is_et
            else f"At live exchange rates, **{a_d} {src}** ≈ **{out_d} {tgt}** (`1 {src} = {unit_rate:.4f} {tgt}`)."
        ),
    }


def _try_applied_math(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    low = norm.lower().replace("€", " eur")

    # 1. Compound Interest ("1000 eurot 5% intressiga 10 aastat", "liitintress 5000 7% 15 aastat")
    if any(k in low for k in ("liitintress", "intress", "compound interest", "invest")) and "%" in low:
        m_ci = re.search(r"(\d+(?:[.,]\d+)?).*?(\d+(?:[.,]\d+)?)\s*%.*?(\d+(?:[.,]\d+)?)\s*(?:aast|year|kuud|month)", low)
        if m_ci:
            p = float(m_ci.group(1).replace(",", "."))
            r_pct = float(m_ci.group(2).replace(",", "."))
            t = float(m_ci.group(3).replace(",", "."))
            total = p * ((1.0 + r_pct / 100.0) ** t)
            gain = total - p
            return {
                "tool": "applied_finance",
                "value": fmt_num(round(total, 2)),
                "expression": f"{fmt_num(p)} * (1 + {fmt_num(r_pct)}/100)^{fmt_num(t)}",
                "result": fmt_num(round(total, 2)),
                "verify_check": f"kasum = {fmt_num(round(total, 2))} - {fmt_num(p)} = {fmt_num(round(gain, 2))}",
                "summary": f"Compound interest {fmt_num(p)} @ {fmt_num(r_pct)}% × {fmt_num(t)} = {total:.2f}",
                "thought": f"2. Rakendan liitintressi valemit A = P × (1 + r)^n ({fmt_num(p)} × 1,{fmt_num(r_pct)}^{fmt_num(t)}).",
                "reply": (
                    f"Liitintressi arvutus (`{fmt_num(p)}` algsumma, **{fmt_num(r_pct)}%** perioodis, **{fmt_num(t)}** perioodi):\n"
                    f"- **Lõppsumma:** **{total:.2f}**\n"
                    f"- **Puhas tootlus/intress:** **+{gain:.2f}** (`+{gain / p * 100:.1f}%` võrreldes algkapitaliga!)"
                    if is_et
                    else f"Compound interest (`{fmt_num(p)}` @ **{fmt_num(r_pct)}%** for **{fmt_num(t)}** periods):\n- **Final value:** **{total:.2f}**\n- **Total gain:** **+{gain:.2f}**"
                ),
            }

    # 2. VAT / Käibemaks ("käibemaks 100 eurost", "100 eurot + käibemaks", "122 eurost käibemaks välja")
    if re.search(r"\bkäibemaks\w*|\bkm-ga\b|\bvat\b|\bkm\s*\d+%", low):
        nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", low)]
        if nums:
            vat_rate = 22.0
            base = nums[0]
            for n in nums:
                if n in (20.0, 22.0, 24.0, 9.0, 13.0) and len(nums) >= 2:
                    vat_rate = n
                    base = next(x for x in nums if x != n) if any(x != n for x in nums) else nums[0]
                    break
            extract_mode = any(k in low for k in ("ilma käibemaksuta", "käibemaksust", "sisaldab", "välja", "seest", "netohind", "remove vat", "from gross"))
            if extract_mode:
                net = base / (1.0 + vat_rate / 100.0)
                tax = base - net
                return {
                    "tool": "applied_finance",
                    "value": fmt_num(round(net, 2)),
                    "result": fmt_num(round(net, 2)),
                    "expression": f"{fmt_num(base)} / {1 + vat_rate/100:.2f}",
                    "verify_check": f"{net:.2f} + {tax:.2f} = {fmt_num(base)}",
                    "summary": f"Net {net:.2f} + VAT({fmt_num(vat_rate)}%) {tax:.2f} = {fmt_num(base)}",
                    "thought": f"2. Eraldan {fmt_num(vat_rate)}% käibemaksu brutosummast {fmt_num(base)}.",
                    "reply": (
                        f"Kui brutohind on **{fmt_num(base)} €** (KM **{fmt_num(vat_rate)}%**):\n"
                        f"- **Hind ilma käibemaksuta (neto):** **{net:.2f} €**\n"
                        f"- **Käibemaks:** **{tax:.2f} €**"
                        if is_et
                        else f"From gross **{fmt_num(base)} €** ({fmt_num(vat_rate)}% VAT):\n- **Net:** **{net:.2f} €**\n- **VAT:** **{tax:.2f} €**"
                    ),
                }
            tax = base * (vat_rate / 100.0)
            gross = base + tax
            return {
                "tool": "applied_finance",
                "value": fmt_num(round(gross, 2)),
                "result": fmt_num(round(gross, 2)),
                "expression": f"{fmt_num(base)} * {1 + vat_rate/100:.2f}",
                "verify_check": f"{gross:.2f} / {1 + vat_rate/100:.2f} = {fmt_num(base)}",
                "summary": f"{fmt_num(base)} + {fmt_num(vat_rate)}% VAT = {gross:.2f}",
                "thought": f"2. Arvutan {fmt_num(vat_rate)}% käibemaksu netosummale {fmt_num(base)}.",
                "reply": (
                    f"Netohinnale **{fmt_num(base)} €** (KM **{fmt_num(vat_rate)}%**):\n"
                    f"- **Käibemaks:** **+{tax:.2f} €**\n"
                    f"- **Lõpphind käibemaksuga:** **{gross:.2f} €** *(märkus: Eestis rakendub alates 07.2025 ka 24% — sellega oleks {base * 1.24:.2f} €)*"
                    if is_et
                    else f"Net **{fmt_num(base)} €** + {fmt_num(vat_rate)}% VAT = **{gross:.2f} €** (tax: {tax:.2f} €)."
                ),
            }

    # 3. Discount / Allahindlus ("80 eurot 25% allahindlus", "maksab 120 ja on 25% odavam")
    if any(k in low for k in ("allahindlus", "soodustus", "odavam", "alla hinnatud", "discount", "off")):
        m_d1 = re.search(r"(\d+(?:[.,]\d+)?).*?(\d+(?:[.,]\d+)?)\s*%", low)
        m_d2 = re.search(r"(\d+(?:[.,]\d+)?)\s*%.*?(\d+(?:[.,]\d+)?)", low)
        if m_d1:
            orig, pct = float(m_d1.group(1).replace(",", ".")), float(m_d1.group(2).replace(",", "."))
        elif m_d2:
            pct, orig = float(m_d2.group(1).replace(",", ".")), float(m_d2.group(2).replace(",", "."))
        else:
            orig = pct = 0.0
        if orig > 0 and 0 < pct <= 100:
                saved = orig * (pct / 100.0)
                final = orig - saved
                return {
                    "tool": "applied_finance",
                    "value": fmt_num(round(final, 2)),
                    "result": fmt_num(round(final, 2)),
                    "expression": f"{fmt_num(orig)} * (1 - {fmt_num(pct)}/100)",
                    "verify_check": f"{final:.2f} + {saved:.2f} = {fmt_num(orig)}",
                    "summary": f"{fmt_num(orig)} - {fmt_num(pct)}% = {final:.2f}",
                    "thought": f"2. Arvutan {fmt_num(pct)}% allahindluse hinnalt {fmt_num(orig)}.",
                    "reply": f"**{fmt_num(pct)}%** soodustusega alghinnalt **{fmt_num(orig)}** maksab toode **{final:.2f}** (sääst **{saved:.2f}**)!" if is_et else f"**{fmt_num(pct)}% off** `{fmt_num(orig)}` is **{final:.2f}** (saved **{saved:.2f}**).",
                }

    # 4. Travel Time ("kaua sõidab 240 km kiirusega 80 km/h?") & Fuel Cost ("350 km 6.5 l/100km")
    if any(k in low for k in ("kaua sõidab", "kui kaua kestab", "sõiduaeg", "how long to drive", "travel time")):
        m_spd = re.search(r"(\d+(?:[.,]\d+)?)\s*km\b.*?(\d+(?:[.,]\d+)?)\s*km/h", low) or re.search(r"(\d+(?:[.,]\d+)?)\s*km/h.*?(\d+(?:[.,]\d+)?)\s*km\b", low)
        if m_spd:
            a, b = float(m_spd.group(1).replace(",", ".")), float(m_spd.group(2).replace(",", "."))
            dist, spd = (a, b) if "km/h" not in low[:m_spd.start(2)] else (b, a)
            if spd > 0:
                hrs = dist / spd
                h_int = int(hrs)
                mins = round((hrs - h_int) * 60)
                if mins == 60:
                    h_int += 1
                    mins = 0
                return {
                    "tool": "applied_physics",
                    "value": fmt_num(round(hrs, 2)),
                    "result": fmt_num(round(hrs, 2)),
                    "expression": f"{fmt_num(dist)} / {fmt_num(spd)}",
                    "verify_check": f"{hrs:.2f} × {fmt_num(spd)} = {fmt_num(dist)}",
                    "summary": f"Travel {fmt_num(dist)}km @ {fmt_num(spd)}km/h = {h_int}h {mins}m",
                    "thought": f"2. Kasutan liikumisvalemit t = s / v ({fmt_num(dist)} / {fmt_num(spd)} = {hrs:.2f} h).",
                    "reply": f"**{fmt_num(dist)} km** läbimiseks kiirusel **{fmt_num(spd)} km/h** kulub **{h_int} tundi ja {mins} minutit** (`{hrs:.2f} h`)." if is_et else f"Traveling **{fmt_num(dist)} km** at **{fmt_num(spd)} km/h** takes **{h_int}h {mins}m**.",
                }

    if any(k in low for k in ("kütus", "kütusekulu", "liitrit sajale", "l/100", "fuel")):
        nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", low)]
        cleaned_nums = [n for n in nums if n != 100.0]
        if len(cleaned_nums) >= 2:
            # smaller number <= 30 is likely l/100km, larger is km
            cons = min(cleaned_nums[:2])
            dist = max(cleaned_nums[:2])
            liters = (dist / 100.0) * cons
            est_cost = liters * 1.68
            return {
                "tool": "applied_physics",
                "value": fmt_num(round(liters, 2)),
                "summary": f"Fuel: {liters:.1f} L (~{est_cost:.1f} EUR)",
                "thought": f"2. Arvutan kütusekulu: ({fmt_num(dist)} / 100) × {fmt_num(cons)} = {liters:.2f} L.",
                "reply": f"**{fmt_num(dist)} km** läbimisel kulub keskmise kütusekuluga `{fmt_num(cons)} l/100km` kokku **{liters:.2f} liitrit** kütust (orienteeruvalt `~{est_cost:.2f} €` hinna 1,68 €/l juures)." if is_et else f"Fuel needed for **{fmt_num(dist)} km** at `{fmt_num(cons)} L/100km`: **{liters:.2f} L**.",
            }

    # 5. BMI / Kehamassiindeks ("KMI 180 cm 75 kg", "kehamassiindeks 1.78 m 72 kg")
    if any(k in low for k in ("kmi", "kehamassiindeks", "bmi")):
        m_cm = re.search(r"(\d+(?:[.,]\d+)?)\s*(cm|m)\b", low)
        m_kg = re.search(r"(\d+(?:[.,]\d+)?)\s*kg\b", low)
        if m_cm and m_kg:
            h_raw = float(m_cm.group(1).replace(",", "."))
            h_m = h_raw / 100.0 if m_cm.group(2) == "cm" or h_raw > 3 else h_raw
            kg = float(m_kg.group(1).replace(",", "."))
            if h_m > 0:
                bmi = kg / (h_m * h_m)
                cat = "alakaal" if bmi < 18.5 else ("normaalkaal" if bmi < 25 else ("ülekaal" if bmi < 30 else "rasvumine"))
                return {
                    "tool": "applied_health",
                    "value": fmt_num(round(bmi, 1)),
                    "expression": f"{fmt_num(kg)} / ({h_m:.2f}^2)",
                    "result": fmt_num(round(bmi, 1)),
                    "verify_check": f"{bmi:.1f} × {h_m*h_m:.2f} = {fmt_num(kg)}",
                    "summary": f"BMI = {bmi:.1f} ({cat})",
                    "thought": f"2. Arvutan KMI valemiga kaal / pikkus² ({fmt_num(kg)} / {h_m:.2f}² = {bmi:.1f}).",
                    "reply": f"**Kehamassiindeks (KMI):** **{bmi:.1f}** — see jääb kategooriasse **{cat}** (`normvahemik on 18,5–24,9`)." if is_et else f"**BMI:** **{bmi:.1f}**",
                }

    # 6. Electricity consumption ("2000 W 5 tundi", "1.5 kW 8 tundi 15 senti")
    if any(k in low for k in ("kwh", "vatt", "elekter", "elektrikulu")) or (re.search(r"\d+(?:[.,]\d+)?\s*(kw|w)\b", low) and any(t in low for t in ("tund", "h", "hour"))):
        m_p = re.search(r"(\d+(?:[.,]\d+)?)\s*(kw|w)\b", low)
        m_t = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:h|tund|tundi|hour)", low)
        if m_p and m_t:
            pw = float(m_p.group(1).replace(",", "."))
            kw = pw if m_p.group(2) == "kw" else pw / 1000.0
            hrs = float(m_t.group(1).replace(",", "."))
            kwh = kw * hrs
            return {
                "tool": "applied_physics",
                "value": fmt_num(round(kwh, 3)),
                "summary": f"{fmt_num(kwh)} kWh",
                "thought": f"2. Teisendan võimsuse kilovattidesse ({kw} kW) × {hrs} h = {kwh} kWh.",
                "reply": f"Seade võimsusega **{fmt_num(kw)} kW** tarbib **{fmt_num(hrs)} tunniga** täpselt **{fmt_num(round(kwh, 3))} kWh** elektrienergiat (hinna `0,15 €/kWh` juures `~{kwh * 0.15:.2f} €`)." if is_et else f"Energy used: **{fmt_num(round(kwh, 3))} kWh**.",
            }

    # 7. Combinatorics / PIN codes / Dice / Coin probability
    m_pin = re.search(r"(\d+)\s*-?\s*(?:kohalise\w*|digit)\s*(?:pin|kood|parool)", low)
    if m_pin and any(k in low for k in ("mitu", "kombinatsiooni", "võimalust", "how many")):
        d = int(m_pin.group(1))
        if 1 <= d <= 12:
            combos = 10 ** d
            return {
                "tool": "applied_math",
                "value": str(combos),
                "summary": f"{d}-digit PIN combinations = {combos}",
                "thought": f"2. Igas kohas on 10 numbrit (0–9), seega on kokku 10^{d} = {combos} võimalikku koodi.",
                "reply": f"**{d}-kohalisel PIN-koodil** (numbrid `0–9`) on kokku **`10^{d} =` {combos:,}** võimalikku kombinatsiooni!".replace(",", " ") if is_et else f"A **{d}-digit PIN** has **{combos:,}** possible combinations (`10^{d}`).",
            }

    if any(k in low for k in ("täring", "dice")) and any(k in low for k in ("tõenäosus", "võimalus", "probability", "chance")):
        m_roll = re.search(r"(\d+)\s*(?:korda|times)", low)
        k_cnt = int(m_roll.group(1)) if m_roll else 1
        k_cnt = max(1, min(k_cnt, 10))
        prob = (1.0 / 6.0) ** k_cnt
        return {
            "tool": "applied_math",
            "value": f"{prob*100:.4g}%",
            "summary": f"Dice (1/6)^{k_cnt} = {prob*100:.3f}%",
            "thought": f"2. Iga ausa 6-tahulise täringu viske tõenäosus on 1/6; {k_cnt} korda järjest on (1/6)^{k_cnt}.",
            "reply": f"Ausa täringuga ühe kindla silmade arvu viskamise tõenäosus **{k_cnt} korda järjest** on `(1/6)^{k_cnt} =` **`1 / {6**k_cnt}`** ehk umbes **{prob * 100:.2f}%**." if is_et else f"Rolling a specific number {k_cnt} time(s) in a row has probability `1/{6**k_cnt}` (**{prob * 100:.2f}%**).",
        }

    # 8. Reverse Percentage ("millest 20% on 50?")
    m_rev_pct = re.search(r"(?:millest|mis arvust|of what number)\s+(\d+(?:[.,]\d+)?)\s*%\s+(?:on|is)\s+(\d+(?:[.,]\d+)?)", low)
    if m_rev_pct:
        pct = float(m_rev_pct.group(1).replace(",", "."))
        part = float(m_rev_pct.group(2).replace(",", "."))
        if pct > 0:
            whole = part / (pct / 100.0)
            return {
                "tool": "applied_math",
                "value": fmt_num(whole),
                "result": fmt_num(whole),
                "expression": f"{fmt_num(part)} / ({fmt_num(pct)} / 100)",
                "verify_check": f"{fmt_num(whole)} × {fmt_num(pct)}% = {fmt_num(part)}",
                "summary": f"{fmt_num(pct)}% of {fmt_num(whole)} = {fmt_num(part)}",
                "thought": f"2. Arvutan pöördprotsendiga terviku: {fmt_num(part)} / ({fmt_num(pct)} / 100) = {fmt_num(whole)}.",
                "reply": f"Arvust **{fmt_num(whole)}** on `{fmt_num(pct)}%` täpselt **{fmt_num(part)}** (`{fmt_num(part)} ÷ {pct/100:g} = {fmt_num(whole)}`)." if is_et else f"**{fmt_num(part)}** is `{fmt_num(pct)}%` of **{fmt_num(whole)}**.",
            }

    return None


def _try_decision_advisor(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).strip(" ?!.")
    low = norm.lower()
    m = re.search(r"(?:kumb on parem|kumb valida|kas valida|kas õppida|kas osta|kas elada|should i choose|which is better)\s+(.+?)\s+(?:või|or|vs)\s+(.+)$", low)
    if not m:
        return None
    opt_a = m.group(1).strip(" \"'")
    opt_b = m.group(2).strip(" \"'")
    sa, sb = stem_word(opt_a.split()[-1]), stem_word(opt_b.split()[-1])

    for (ka, kb), title, body in DECISION_PAIRS:
        if (ka in opt_a or ka in sa) and (kb in opt_b or kb in sb) or ((ka in opt_b or ka in sb) and (kb in opt_a or kb in sa)):
            return {
                "tool": "decision_matrix",
                "topic": title,
                "summary": f"Decision analysis: {title}",
                "thought": f"2. Võrdlen kahe valiku ({title}) eeliseid, kompromisse ja kasutusjuhte.",
                "reply": body,
            }

    da = _short_wiki_def(opt_a, is_et, skip_bio=True)
    db = _short_wiki_def(opt_b, is_et, skip_bio=True)
    if da or db:
        sa_txt = re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ])", da["summary"])[0] if da else "puudub lühikirjeldus"
        sb_txt = re.split(r"(?<=[.!?])\s+(?=[A-ZÕÄÖÜ])", db["summary"])[0] if db else "puudub lühikirjeldus"
        la = da["title"] if da else opt_a.capitalize()
        lb = db["title"] if db else opt_b.capitalize()
        reply = (
            f"Valikuanalüüs — **{la}** vs **{lb}**:\n"
            f"- **{la}:** {sa_txt}\n"
            f"- **{lb}:** {sb_txt}\n"
            f"- **Kuidas otsustada:** Vali **{la}**, kui hindad selle põhitugevust esimesena; vali **{lb}**, kui sinu igapäevane eesmärk sobib paremini teisega. Ütle, mis on sulle tähtsam (hind, kiirus, kvaliteet), ja aitan lõpliku otsuse teha!"
            if is_et
            else f"Trade-off analysis — **{la}** vs **{lb}**:\n- **{la}:** {sa_txt}\n- **{lb}:** {sb_txt}"
        )
        return {
            "tool": "decision_matrix",
            "topic": f"{la} vs {lb}",
            "summary": f"Compared choices {la} vs {lb}",
            "thought": f"2. Koostan valikumaatriksi mõistete `{la}` ja `{lb}` vahel.",
            "reply": reply,
        }
    return None


def _try_causal_science_brain(msg: str, is_et: bool) -> Optional[Dict[str, Any]]:
    norm = normalize_text(msg, repair_typos=True).lower().strip(" ?!.")
    if re.search(r"\b(?:server\w*|s\.2)\b", norm) and re.search(r"\b(?:ram|cpu|temp\w*|mälu|olek)\b", norm):
        return None
    for kws, topic, et_body, en_body in CAUSAL_KNOWLEDGE_CARDS:
        matched = False
        for k in kws:
            if " " not in k and len(k) <= 5:
                if re.search(rf"\b{re.escape(k)}\b", norm):
                    matched = True
                    break
            elif k in norm:
                matched = True
                break
        if matched:
            return {
                "tool": "science_reasoning",
                "topic": topic,
                "summary": f"Causal explanation: {topic}",
                "thought": f"2. Rakendan põhjus-tagajärg teadusloogikat teemal `{topic}`.",
                "reply": et_body if is_et else en_body,
            }
    return None


def try_genius_brain(msg: str, frame: Dict[str, Any], is_et: bool) -> Optional[Dict[str, Any]]:
    """Unified entry point for live FX, applied science/finance math, decisions & causal cards."""
    return (
        _try_live_currency(msg, is_et)
        or _try_applied_math(msg, is_et)
        or _try_decision_advisor(msg, is_et)
        or _try_causal_science_brain(msg, is_et)
    )
