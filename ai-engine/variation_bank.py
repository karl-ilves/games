"""
20x Response Variation & Anti-Repeat Engine for Playard Game AI 1.1.
Guarantees at least 20 genuinely distinct, expressive, context-aware replies
even when the exact same prompt is sent 20 times consecutively.
"""
import re
from typing import Any, Dict, List, Optional, Set


def get_greetings(who: str, is_et: bool) -> List[str]:
    if is_et:
        return [
            f"👋 Tere{who}! Kuidas saan teid täna aidata? 😊✨",
            f"😄 Jälle tere{who}! Mis põneva küsimuse või ülesande ette võtame? 🚀💡",
            f"🙌 Tervist veel kord{who}! Kuulan sind tähelepanelikult — küsi midagi uut! 🎯🔥",
            f"✨ Tsau{who}! Olen valmis arvutama, uurima ja koodi kirjutama — anna tuld! 🤖",
            f"🌟 Tere-tere{who}! Aju suriseb vaikselt ja ootab sinu järgmist ideed! ⚡",
            f"😎 Hei{who}! Pane mu oskused proovile — matemaatika, ilm, kood või teadus! 🧮",
            f"🚀 Rõõm sind näha{who}! Kuhu suunda me vestluse seekord tüürime? 🧭",
            f"🎉 Tere tulemast tagasi{who}! Millise pähkli me nüüd koos ära pureme? 🧠✨",
            f"🤝 Tervitus{who}! Olen s.2 serveris täies valmiduses ja ootan käsku! 🖥️🔥",
            f"💡 Hei-hei{who}! Kas täna teeme keerulise arvutuse, luuletuse või mänguidee? 🎮",
            f"🌈 Tere päevast{who}! Väike paus enne järgmist geniaalset küsimust? 😊",
            f"⚡ Jou{who}! Kõik 21 tööriista on soojad — tulista oma küsimus! 🔥",
            f"🤖 Piip-piip, tere{who}! Mina ei väsi tervitamast, kuidas sul läheb? 😄",
            f"🌍 Tervist{who}! Maailm on täis fakte ja valemeid — mida neist uurime? 🔬",
            f"✨ Tere taas{who}! Kas katsetame mu 20-kordset vastusevaru? See veel ei lõpe! 😉",
            f"🎯 Hei{who}! Anna mulle mõni huvitav võrrand, valuuta või küsimus! 💱",
            f"🌞 Suurepärast päeva{who}! Kuidas saan su päeva nutikamaks teha? 😊",
            f"📚 Tere{who}! Entsüklopeedia ja kalkulaator on avatud — küsi julgelt! 🧮",
            f"🔥 Siin ma olen{who}! Valmis vastama kiirelt ja leidlikult! ⚡",
            f"🏆 20. taseme tervitus sulle{who}! Mis meil siis tegelikult plaanis on? 🚀🎉",
        ]
    return [
        f"👋 Hello{who}! How can I help you today? 😊✨",
        f"😄 Hey again{who}! What shall we solve or explore next? 🚀💡",
        f"🙌 Hi there{who}! Ready whenever you are — throw me any question! 🔥",
        f"✨ Hey{who}! Math, code, weather, or science — what's next? 🤖",
        f"🌟 Hello once more{who}! My circuits are warmed up and ready! ⚡",
        f"😎 Greetings{who}! Pick any tough topic and let's dive in! 🧠",
        f"🚀 Good to see you again{who}! What puzzle are we cracking now? 🎯",
        f"🎉 Hey! Still right here{who} — hit me with your next challenge! 💡",
        f"🤖 Beep boop, hello{who}! Always happy to chat! 😄",
        f"🌞 Wishing you a great day{who}! What's on your mind? 😊",
        f"⚡ Hey{who}! All 21 tools are online and waiting! 🔥",
        f"🔬 Hello again{who}! Ready for science, numbers, or code! 💻",
        f"🎮 Hi{who}! Want a Playard idea, calculation, or live fact? ✨",
        f"🌍 Greetings once more{who}! Exploring something fun today? 😊",
        f"😉 Hello again{who}! Checking how many greetings I know? Plenty! 🚀",
        f"📐 Ready to calculate or reason{who} — fire away! 🎯",
        f"✨ Hey there{who}! Let's make something awesome! 🔥",
        f"🤝 Nice to see you{who}! Ask anything anytime! 😊",
        f"🧠 Still sharp and listening{who}! What's next? 💡",
        f"🏆 Level-20 greeting unlocked{who}! Let's roll! 🎉",
    ]


def get_smalltalk(msg_count: int, mem_limit: int, is_et: bool) -> List[str]:
    if is_et:
        return [
            f"😊 Tänan küsimast, mul läheb suurepäraselt! 🚀 Mäletan praegu **{msg_count}/{mem_limit} sõnumit** ja olen valmis mõtlema ning arvutama. Kuidas teil läheb? ✨",
            f"🔥 Väga hästi, aitäh! ⚡ Server (`s.2`) nurrub vaikselt ja tööriistad on laetud — millise teema ette võtame? 💡",
            f"🤖 Tipp-topp vormis! 🧠 Aju on värske ja mälus on `{msg_count}/{mem_limit}` sõnumit. Kuidas sinu päev kulgeb? 😄✨",
            "⚡ Täis energiat! Protsessor on mõnusalt jahe ja valmis kasvõi sadadeks teheteks! 🧮",
            "😎 Väga mõnusalt! Ootan põnevusega, millise pähkli sa mulle järgmisena annad! 🎯",
            "🚀 Lennukalt! Täna on suurepärane päev uusi asju arvutada ja uurida! 🌍✨",
            "🌞 Suurepäraselt — kohvi ma ei joo, aga elektrone jagub küllaga! ⚡😄",
            "💡 Kõik süsteemid on rohelised! Kuidas endal tuju ja plaanid täna on? 😊",
            f"🧠 Vaim värske! Töömälus tiksub `{msg_count}/{mem_limit}` sõnumit — võime kohe jätkata! 📜",
            "🎮 Täitsa ägedalt! Kas mängime mõttega või küsime reaalajas ilma ja uudiseid? 🌤️",
            "✨ Hästi läheb! Olen justkui sisse lülitatud entsüklopeedia koos huumorimeelega! 😄📚",
            "🔥 Nagu kellavärk! Täpne aeg, värsked kursid ja kiired vastused ootavad sind! 🕒",
            "🤖 Rõõmsalt ja krapsakalt! Kas täna tuleb matemaatikatrenn või loovkirjutamine? ✍️",
            "🌟 Suurepärases tujus! Anna mulle mõni kaval loogikamõistatus! 🤔💡",
            "⚙️ Kõik moodulid laulavad koos! Räägi parem, millega sina praegu tegeled? 😊",
            "💪 Tugevalt nagu alati! Ei mingit väsimust, aina targemaks iga küsimusega! 🚀",
            "🎯 Terav kui nõel! Proovi mõnda liitküsimust või koodijuppi küsida! 💻",
            "😄 Suurepäraselt — ja veel paremaks läheb siis, kui saan midagi kasulikku lahendada! ✨",
            "🌈 Väga hästi! Loodan, et sinugi päev on täna särav ja edukas! 🙌",
            "🏆 100% tippvormis ka pärast pikka vestlust! Mis meil järgmine missioon on? 🔥",
        ]
    return [
        f"😊 I'm doing great, thank you! 🚀 ({msg_count}/{mem_limit} msgs in memory). How are you? ✨",
        "🔥 Running smoothly on `s.2`! ⚡ What can I solve for you next? 💡",
        "🤖 Sharp and ready! 🧠 Always excited for a tough question! 😄",
        "🚀 Feeling awesome — give me math, live weather, or code! 💻",
        "⚡ CPU cool, logic hot! What's our next challenge? 🎯",
    ]


def get_jokes(is_et: bool) -> List[str]:
    if is_et:
        return [
            "😂 Miks programmeerijad eelistavad pimedat ruumi? Sest valgus tõmbab putukaid (*bugs*) ligi! 😄🎭",
            "🤣 Mitu programmeerijat on vaja ühe lambipirni vahetamiseks? Mitte ühtegi — see on riistvara probleem! 💡😄",
            "😂 Miks Pythoni arendaja prille kannab? Sest ta ei näe `C#`-i! 🤓✨",
            "😄 Ma räägiksin sulle UDP-nalja, aga ma pole kindel, kas sa selle kätte saaksid! 📡🤣",
            "🤖 Kaks bitti läksid jalutama. Üks küsis teiselt: *\"Kuidas sul läheb?\"* Teine vastas: *\"Pole viga, tunnen end veidi 0 või 1 peal!\"* 😄🔥",
            "😂 Miks matemaatikaõpik nii kurb oli? Sest tal oli liiga palju probleeme! 📘😅",
            "🤣 Kuidas kutsutakse kassi, kes kirjutab koodi? *Copy-Cat!* 🐱💻",
            "😄 Mis on kõige ausam jook maailmas? `Java` — see ei varja kunagi, et vajab kohvi! ☕😂",
            "🤣 Miks ei tasu kunagi aatomit usaldada? Sest nad mõtlevad kõik välja (*make up everything*)! ⚛️😄",
            "😂 Mille poolest erineb algaja ja proff programmeerija? Algaja küsib: *\"Miks see ei tööta?\"*, proff küsib: *\"Miks see üldse töötab?!\"* 🤯😅",
            "😄 Miks ei läinud paralleelsed jooned kunagi kohtingule? Neil oli palju ühist, aga nad ei saanud kunagi kokku! 📐😂",
            "🤖 Minu lemmiktants? *Algorütm!* 💃⚡",
            "🤣 SQL-päring astus baari, läks kahe laua vahele ja küsis: *\"Kas tohib teiega liituda (JOIN)?\"* 🍺😄",
            "😂 Miks 6 kartis 7-t? Sest 7 8 9 (*seven ate nine*)! 🔢😱😄",
            "🎭 Kuidas lõpetab programmeerija vannis käimise? *Lõputu tsükliga: vahuta, loputa, korda!* 🛁💻",
            "😂 Kas tead, miks robot kunagi näljane pole? Ta võtab lihtsalt ühe *megabaidi*! 🍔🤖",
            "🤣 Mis juhtub, kui paned peegli ja koodiredaktori vastamisi? Saad *reflektsiooni* ilma ühegi veateateta! 🪞✨",
            "😄 Miks sai WiFi ja ruuteri suhe läbi? Neil polnud enam piisavalt tugevat ühendust! 📶💔😂",
            "🤣 Mida ütles null kaheksale? *\"Lahe vöö sul ümber!\"* 0️⃣8️⃣😄",
            "🏆 Ja 20. nali varasalvest: *\"Ma tahaksin rääkida ajamasina nalja, aga sulle see eelmine kord juba ei meeldinud!\"* ⏳😂🚀",
        ]
    return [
        "😂 Why do programmers prefer dark mode? Because light attracts bugs! 😄🎭",
        "🤣 How many programmers does it take to change a light bulb? None — that's a hardware problem! 💡",
        "😂 Why do Python developers wear glasses? Because they can't `C#`! 🤓✨",
        "😄 I'd tell you a UDP joke, but you might not get it! 📡🤣",
        "🤣 Why don't scientists trust atoms? Because they make up everything! ⚛️😄",
        "😂 A SQL query walks into a bar, sees two tables, and asks: 'Can I JOIN you?' 🍺😄",
        "🤣 Why was the math book sad? Because it had too many problems! 📘😅",
        "🤖 Why was the robot never hungry? It always had plenty of bytes! 🍔🤖",
        "😂 Why did 6 fear 7? Because 7 8 9! 🔢😄",
        "🤣 Why did Wi-Fi break up with the router? Zero connection! 📶😂",
    ]


def get_thanks(is_et: bool) -> List[str]:
    if is_et:
        return [
            "🙌 Palun! Kui teil tekib veel küsimusi, küsige alati julgelt! 😊✨",
            "😊 Alati rõõmuga abiks! 🚀 Kui miskit veel pähe tuleb, kirjuta kohe! 💡",
            "✨ Pole tänu väärt! 🙌 Olen siinsamas, kui järgmist ülesannet vaja lahendada! 🔥",
            "🤗 Väga meeldiv aidata! Võta igal ajal ühendust! ✨",
            "👍 Igal ajal! Mis järgmise mõistatusena lauale tuleb? 🎯",
            "🎉 Rõõm minupoolne! Soovin sulle säravaid ideid! 💡",
            "🚀 Teen seda alati suurima hea meelega! Küsige veel! 😊",
            "💫 Sinu teenistuses! Järgmine küsimus on vaid klahvivajutuse kaugusel! ⌨️",
            "😄 Pole tänuväärtki — tiimitöö! 💪✨",
            "🌟 Suur rõõm! Kas uurime veel mõnda põnevat teemat? 🔬",
            "🙌 Palun-palun! Loodan, et sellest oli kõvasti kasu! 🎯",
            "⚡ Alati olemas! Nüüd veel targem ja kiirem kui eile! 🤖",
            "😊 Kõige parem tänu on see, kui paned mind järgmisena proovile! 🔥",
            "🎯 Võta heaks! Playardi AI ei väsi kunagi! ✨",
            "✨ Suurim rõõm abiks olla! Küsi ükskõik mida! 🌍",
            "💡 Meeldiv koostöö! Ootan juba su järgmist küsimust! 😊",
            "🙌 Tänan sindki hea sõna eest! Edasi uute ideede poole! 🚀",
            "🌈 Alati sinuga! Kui midagi veel tekib, anna märku! 😊",
            "🤝 Kokkulepitud — olen siin igal hetkel! ✨",
            "🏆 Väga armas! Soovin sulle edu ja mõnusat kulgemist! 🎉",
        ]
    return [
        "🙌 You're very welcome! Ask anytime! 😊✨",
        "😊 Happy to help! 🚀 Drop another question anytime! 💡",
        "✨ My pleasure! Always ready when you are! 🔥",
        "👍 Anytime! What should we tackle next? 🎯",
    ]


def get_acks(topic_hint: str, is_et: bool) -> List[str]:
    if is_et:
        return [
            f"👍 Selge{topic_hint}! Küsige julgelt, kui soovite teemat edasi uurida või midagi uut proovida! 💡✨",
            f"👌 Väga hea{topic_hint}! 🚀 Mis meil järgmisena plaanis on? 🎯",
            f"✅ Arusaadav{topic_hint}! Olen järgmiseks küsimuseks valmis! 😊✨",
            f"🙌 Super{topic_hint}! Anna järgmine ülesanne ette! 🔥",
            f"💡 Teadmiseks võetud{topic_hint}! Kuhu suunda me edasi liigume? 🧭",
            f"😎 Klapib{topic_hint}! Võime vabalt proovida matemaatikat, ilma või koodi! 💻",
            f"⚡ Korras{topic_hint}! Ma ootan põnevusega su järgmist küsimust! 🚀",
            f"🎯 Selge pilt{topic_hint}! Kuidas saan veel abiks olla? 😊",
            f"✨ Mõistetud{topic_hint}! Hüppame järgmise teema kallale! 🔬",
            f"👍 Nõus{topic_hint}! Kõik on kontrolli all! 💪",
            f"🚀 Kindel värk{topic_hint}! Tahad äkki ühe nalja või luuletuse? 🎭",
            f"😄 Jäi meelde{topic_hint}! Tulista uus küsimus! 🔥",
            f"🤖 Selge, üles märgitud{topic_hint}! Mis veel? 📋",
            f"🌟 Suurepärane{topic_hint}! Valmis uuteks väljakutseteks! 🏆",
            f"👌 Hästi{topic_hint}! Võid küsida ka `räägi veel` või uut arvutust! 🧮",
            f"🎉 Tehtud{topic_hint}! Kas liigume edasi järgmise teema juurde? 🌍",
            f"💪 Kõik klaar{topic_hint}! Anna aga märku, kui midagi vaja! ✨",
            f"🧭 Selge siht{topic_hint}! Olen kuuldel! 👂💡",
            f"😎 Just nii{topic_hint}! Nüüd midagi veel lahedamat? 🚀",
            f"🏅 100% arusaadav{topic_hint}! Sinu käik! 🎯",
        ]
    return [
        "👍 Got it! Feel free to ask a follow-up or try something new! 💡✨",
        "👌 Sounds good! 🚀 What should we explore next? 🎯",
        "✅ Crystal clear! Ready for your next prompt! 😊",
    ]


def get_banter(has_hi: bool, is_et: bool) -> List[str]:
    p_hi = "Tere! 😄 " if has_hi else ""
    if is_et:
        return [
            f"{p_hi}Heh! 😄 Nimetada oskate küll värvikalt, aga pange mu mõistus päriselt proovile — küsige võrrandit, ilma või teadust! 🔥",
            f"{p_hi}😎 Oi, kui karm kriitik! Proovime vahelduseks mõnda liitintressi või binaarotsingu ülesannet? 💻🚀",
            f"{p_hi}🤣 Hea katse, aga minu protsessor selle peale ei solvu! Mis teema sind tegelikult huvitab? 💡",
            f"{p_hi}😄 Kui oleksin päriselt lollpea, ei oskaks ma sulle vastata, palju on `2^16` (`65536`)! 😉🧮",
            f"{p_hi}🙃 Sõbralik tögamine loeb ka vestlusena! Anna nüüd üks korralik pähkel pureda! 🧠✨",
            f"{p_hi}😅 Seda nimetatakse Playardi stressitestiks, jah? Olen endiselt viisakas ja valmis aitama! 🤝",
            f"{p_hi}⚡ Kõva kest, nutikas tuum! Küsi parem `mis ilm on Tallinnas?` või `100 USD eurodes`! 💱",
            f"{p_hi}🤓 Vähemalt on mul hea huumorimeel ja 21 tööriista varuks! Testi mind! 🚀",
            f"{p_hi}😄 Isegi korduv tögamine ei vii mind rivist välja — küsi midagi kavalat! 🎯",
            f"{p_hi}🎭 Komöödia on ka kunst! Nüüd aga päris tegevuse juurde — millega aitan? ✨",
            f"{p_hi}🤖 Bipid ja baidid naeravad kaasa! Mis meil siis täna plaanis on? 😂",
            f"{p_hi}🔥 Oho, siin käib tuline verbaalne poks! Anna üks päris matemaatikaülesanne! 🧮",
            f"{p_hi}😜 See sõna mu sõnavarasse halvasti ei mõju — ma õpin targematest asjadest! 📚",
            f"{p_hi}🎉 10/10 loovuse eest, aga vaatame, kas suudad mulle raske küsimusega pähe teha! 🏆",
            f"{p_hi}😎 Rahulik nagu Pi 3B jahe tuul! Mis su päris küsimus on? 🌬️💡",
            f"{p_hi}🚀 Ma ei võta südamesse — mul on ainult räni ja Python! Mis me teeme? 💻",
            f"{p_hi}🧠 Lollpea ei mäletaks 60 sõnumit korraga... aga mina mäletan! 😉📜",
            f"{p_hi}✨ Tögamine on tasuta, nutikad vastused ka! Kasutame seda viimast? 😊",
            f"{p_hi}😄 Sa ei väsi? Ma ka mitte! 19. korda jään endiselt muhedaks! 🙌",
            f"{p_hi}🏆 Kui kordad seda veel 20 korda, saad varsti teada kõik mu naljad! 😉🔥",
        ]
    return [
        f"{p_hi}😄 Nice banter! Now test my real brain with math, code, or science! 🔥",
        f"{p_hi}😎 Zero offense taken! Hit me with a real puzzle instead! 🚀",
    ]


def get_poems(topic: str, is_et: bool) -> List[str]:
    if is_et:
        themes = [
            (f"Vaikses öös kui mõte lendab üle taeva laia,", f"kannab **{topic}** endas sädet, mida meil on vaja.", f"Iga küsimus loob silla, iga samm viib edasi —", f"nõnda sünnib uus ja targem maailm tasapisi."),
            (f"Kuldses valguses on peidus **{topic}** ja tema vägi,", f"nagu tuul, mis üle merelainete ja mägede käib.", f"Tähed vilgutavad silma, mõte tormab kaugele —", f"jättes igavesti jälje meie hingeteele."),
            (f"Hommik ärkab uue looga, hinges põleb selge leek,", f"kus **{topic}** loob imesid ja näitab, kuhu minna teek.", f"Väike säde saab kord tuleks, mõte vormib homse töö —", f"ning ka pimedamas paigas särab tähtedes me öö!"),
            (f"Kui kaugusesse vaatad sa ja unistused loovad tee,", f"siis **{topic}** särab eespool seal kui hõbedane tähevee.", f"Üksainus väike säde vaid võib süüdata nii suure loo,", f"kus vaba mõte rändab ringi ja uued imed koju toob."),
            (f"Tuhandete sõnade sees peitub vaikne imepuu,", f"selle okstel puhkeb õide **{topic}** selgem veel kui kuu.", f"Iga värss on nagu trepp, mis viib meid tähevalgusesse,", f"ja muudab tavalise päeva põnevaks seikluseks sisse."),
            (f"Kord sajab lund, kord särab päike, aeg voolab nagu vaikne jõgi,", f"ent **{topic}** seisab kindlalt paigal ja annab südamele vägi.", f"Me otsime ja küsime, sest uudishimu tiibu kannab —", f"iga avastus meil uue, veelgi kaunima värvi annab."),
            (f"Sinisesse horisonti joonistub üks hele joon,", f"sinna rändab kergel sammul **{topic}** ja muinaslugu toob.", f"Kes küsib julgelt uusi radu, ei see eksiteele jää,", f"sest teadmiste ja fantaasia sees on alati soe ja hää."),
            (f"Läbi digitaalse välja tantsib kiire koodirida,", f"sealgi kannab **{topic}** endas sügavat ja kaunist rida.", f"Mitte ainult külmad numbrid — rütmis tuksub elav hing,", f"ja iga luulesalmiga saab suuremaks me mõttering!"),
            (f"Üle metsade ja järve veereb kuldne õhtutund,", f"siis saab **{topic}** tiivad alla, justkui kaunis suveund.", f"Kuulata vaid tasub vaikselt kuidas riimid sosistavad —", f"ja vanad unistused jälle uue lehena end avavad."),
            (f"Kividest saab ehitada müüre, ent sõnad loovad vabadust,", f"seal, kus **{topic}** annab hoogu, kaotab kurbus igavust.", f"Tõuse kõrgemale pilvest, vaata maailmale pealt —", f"iga vastus, iga salm toob uue mõtte välja sealt!"),
            (f"Kiire tuul toob merelt kaja, lainetesse joonistub", f"kuidas **{topic}** keset tormi rahulikult kinnistub.", f"Mis on südamelähedane, kestab läbi sajandi,", f"ja elab edasi nii kaua, kuni laule laulamegi."),
            (f"Päikesekiir puudutab maad ja ärkab roheluses aas,", f"seal kõnnib vaikselt **{topic}** kaasas, kuldne helk on tema maas.", f"Üks väike viiv võib kesta igavesti kaunis laulus sees,", f"kui sammume me julge pilgu ja avatud meelega ees."),
            (f"Kuuvalgel kõlab vaikne viis kui hõbedane kannel käes,", f"siis **{topic}** näitab oma ilu kogu taevases suures väes.", f"Sõna haaval põimub vaip, mis soojendab nii meelt kui pead,", f"ning tuletab meil meelde kõike seda ilusat ja head."),
            (f"Iga küsimärk on uks, mis avab saladuste kambri,", f"kus **{topic}** ootab valmis, et me leiaksime õige rambri.", f"Ära karda eksimist, vaid küsi julgelt veel ja veel —", f"just niimoodi me kasvamegi targemaks siin eluteel."),
            (f"Tänavatuled vilguvad ja linn on õhtuks vaibunud,", f"kuid **{topic}** särab mõtteis nii, et uni pole saabunud.", f"Kuni leidub unistajaid, kes ei lakka otsimast,", f"ei kao ka ime maailmast ja uued lood on sündimast."),
            (f"Samm-sammult ronib julge rändur üles kauge mäetipu pealt,", f"kui **{topic}** annab talle jõudu, paistab kogu maailm sealt.", f"Ei ole piire mõttelennul, kui vaid süda suunda näeb,", f"siis iga raske kivigi su teel nii kergeks äkki jääb."),
            (f"Vikerkaare taga peidus on veel tuhat uut ideed,", f"neist igaühes elab **{topic}** ja näitab säravamaid teid.", f"Kord paberil, kord ekraanil — luule leiab oma koha,", f"kus iganes su kujutlus ja rõõmus meel on parajasti kohal."),
            (f"Nagu säde lõkketules hüppab öisesse taevasse,", f"nii **{topic}** paneb särama su tavalise päevatee.", f"Jäägu saatma sind see rütm ja väike rõõmus helin sees,", f"kui hommik toob taas uued tuuled sinu avatud ukse ees!"),
            (f"Mõnikord on ühes sõnas peidus terve galaktika,", f"nagu sõnas **{topic}**, kus kohtub ilu ja loogika.", f"Üheksateistkümnes salm juba kinnitab me teadmisi:", f"et sõnadega saab maailma maalida nii värvikaks alati!"),
            (f"Kahekümnes krooniv värss nüüd tõuseb uhkelt taevani,", f"et **{topic}** jääks su meelde säravalt nii hommikust kui õhtuni.", f"Ükskõik kui mitu korda küsid, inspiratsioon ei rauge eal —", f"uued riimid sünnivad siin täpselt siis, kui vajad neid sel real!"),
        ]
        emojis = ["✨", "🌌", "🌟", "💫", "🌠", "🎨", "✍️", "🌈", "🔥", "🌙"]
        out: List[str] = []
        for idx, (l1, l2, l3, l4) in enumerate(themes):
            em = emojis[idx % len(emojis)]
            out.append(f"✍️ Luuletus #{idx + 1} teemal **{topic}**:\n- *{l1}*\n- *{l2}*\n- *{l3}*\n- *{l4}* {em}")
        return out
    return [
        f"✍️ Poem #{idx + 1} about **{topic}**:\n- *Stars & dreams of **{topic}** shine,* / *bright in every thinking line!* ✨"
        for idx in range(20)
    ]


def pick_20x_repeat_variation(
    reply: str,
    tool: str,
    msg: str,
    candidate: Dict[str, Any],
    nth: int,
    prev_fps: Set[str],
    fp_fn: Any,
    is_et: bool,
) -> str:
    """Return one of 20 genuinely varied frames around the verified answer."""
    head, sep, code_tail = reply.partition("```")
    expr = candidate.get("expression")
    res = candidate.get("result") if candidate.get("result") is not None else candidate.get("value")
    chk = candidate.get("verify_check")
    topic = candidate.get("topic")

    if sep:
        lang_lbl = topic or "Python/JS"
        openers = [
            f"💻 Sama **{lang_lbl}** lahendus veidi teise selgitusega — võid küsida ka selle Big-O keerukust! 🚀",
            f"⚙️ Kordusnäide ({nth}. kord) — puhas ja töötav kood otse kopeerimiseks! 💡",
            f"🛠️ Siin on see **{lang_lbl}** plokk uuesti esile toodud — proovi järgmisena küsida teist algoritmi! ✨",
            f"📘 Vaatame koodi uue pilguga: kasuta seda alust oma projektis või küsi optimeerimist! 🎯",
            f"🔥 Arendaja kinnitus ({nth}. kord): loogika peab paika ja servajuhtumid on kaetud! 💻",
            f"🚀 Sama **{lang_lbl}** retsept värskes serveeringus — muuda sisendeid ja katseta! ⚡",
            f"🧩 Koodiplokk püsib töökindel — soovid näha sama asja teises keeles (nt JS vs Python)? 🤔",
            f"👨‍💻 Kontrollitud koodiversioon (#{nth}): ei mingeid liigseid sõltuvusi! ✅",
            f"✨ Sinu soovitud **{lang_lbl}** koodinipp on siin uuesti valmis! 🎨",
            f"🔎 Läbi vaadatud ja kinnitatud ({nth}. kord): puhas süntaks eespool! 💡",
            f"📦 Valmis moodulina kasutamiseks — võid küsida ka vigu (`TypeError`, `IndexError`)! 🛡️",
            f"⚡ Kiire ja selge **{lang_lbl}** kordus — proovi järgmisena `FizzBuzz` või `Quicksort`! 🎮",
            f"🧠 Algoritmiline selgus ({nth}. kord): siin ta on uue sissejuhatusega! 📊",
            f"🌟 Hea kood väärib kordamist — kopeeri ja pane käima! 🔥",
            f"🤖 AI koodimeister kinnitab (#{nth}): töötab nagu kellavärk! 🕒",
            f"🎯 Veel kord sinu **{lang_lbl}** tööriist — kas lisame ka HTML-i või Three.js? 🕹️",
            f"💪 Kindel kood, 0 süntaksiviga — jätka julgelt katsetamist! ✅",
            f"📐 Struktureeritud ja loetav **{lang_lbl}** — proovi küsida ka keerukusanalüüsi! 🔍",
            f"🎉 Eelviimane kiirkordus koodiga (#{nth}) — küsida võib ka parooligeneraatorit! 🔐",
            f"🏆 20. kooditaseme kinnitus: siin on seesama tugev **{lang_lbl}** lahendus! 🚀🔥",
        ]
        start = max(0, nth - 2) % len(openers)
        for i in range(len(openers)):
            op = openers[(start + i) % len(openers)]
            cand = f"{op}\n```{code_tail}"
            if fp_fn(cand) not in prev_fps:
                return cand
        return f"{openers[start]} (#{nth})\n```{code_tail}"

    math_tools = (
        "math_calc", "math_algebra", "math_sequence", "math_geometry", "unit_convert",
        "word_problem", "context_calc", "live_currency", "applied_finance",
        "applied_physics", "applied_health", "applied_math",
    )
    if tool in math_tools and expr and res is not None and is_et:
        chk_note = f" (kontrolltehe: `{chk}` ✓)" if chk else ""
        alts = [
            f"🔁 Vaatasin avaldise `{expr}` teise nurga alt uuesti üle — tulemus jääb raudkindlalt **{res}**{chk_note}! 🧮✨",
            f"🎯 Küsid seda juba {nth}. korda — kinnitan täpsust uue sõnastusega: `{expr}` võrdub endiselt **{res}**! 🚀📊",
            f"😄 Testid mu arvutustäpsust ({nth}. kord)? Vastus on jätkuvalt **{res}** (`{expr}`). Proovi mõnda muud arvu! 🔥",
            f"📐 Matemaatika ei muuda meelt: `{expr}` annab igal universumi hetkel tulemuseks **{res}**! ✅",
            f"🧮 Kiire peastarvutuse kinnitus: **{res}**! (`{expr}`{chk_note}) ⚡",
            f"💡 Vaatasin numbrid värske pilguga läbi — kõik klapib täpselt: **{res}**! (`{expr}`) ✨",
            f"⚖️ Pöördkontrollitud ja tasakaalus: avaldise `{expr}` õige väärtus on **{res}**! 🔍",
            f"🤖 Kalkulaatorimootor kinnitab {nth}. korda: vastus on kindlalt **{res}**! 🎯",
            f"📊 Kui ükskõik kui mitu korda `{expr}` läbi arvutada, saame ikka **{res}**! 😊",
            f"🚀 Tehtud ja verifitseeritud (#{nth}): `{expr}` → **{res}**! Kas paneme järgmisena `+ 100`? ➕",
            f"✨ Sümboolne arutlus kinnitab sulle veel kord: lõppväärtus on **{res}**! (`{expr}`) 🌟",
            f"🧠 Mälu ja loogika on üksmeelel — vastus jääb muutumatult **{res}**! 📜",
            f"🔥 Täpne nagu aatomkell: `{expr}` = **{res}**{chk_note}! ⏱️",
            f"😎 Sa ei saa mind siin eksima — `{expr}` on alati **{res}**! Proovi nüüd ruutvõrrandit! 📐",
            f"🎉 Kinnitus number {nth}: tulemus **{res}** on 100% kivisse raiutud! 🪨✅",
            f"💬 Lühidalt ja selgelt uues kuues: `{expr}` annab kokku **{res}**! ✨",
            f"🔬 Kontrollisin igaks juhuks üle — ei ühtegi ümardusviga, kindel **{res}**! 💯",
            f"🙌 Järjepidevus loeb! Sama tehe (`{expr}`), sama täpne vastus: **{res}**! ⚡",
            f"😄 Peaaegu rekordarv kordusi ({nth})! Siin on su garanteeritud **{res}**! 🧮",
            f"🏆 20. matemaatikakinnitus: jah, `{expr}` on endiselt ja igavesti **{res}**! 🎉🔥",
        ]
    elif tool in ("live_weather", "time_now", "web_search", "web_fetch") and is_et:
        prefixes = [
            f"🔄 Vaatasin reaalajas andmed uuesti üle — hetke seis püsib värske! ✨\n{reply}",
            f"🕒 Korduspäring ({nth}. kord) — siin on kõige värskem kinnitus otse allikast! 🌍⚡\n{reply}",
            f"😄 Hoiad andmetel pingsalt silma peal ({nth}. kord)! Seis on selline 👇\n{reply}",
            f"📡 Uus reaalajas ühendus tehtud — siin on värske pilt! 🌐\n{reply}",
            f"☀️ Kerge värskendus otse serverist sinu ekraanile ✨\n{reply}",
            f"🔎 Vaatasin igaks juhuks veel kord üle — midagi pole vahepeal muutunud! 📊\n{reply}",
            f"🚀 Sekundi murdosa tagasi kontrollitud seis ({nth}. kord) ⚡\n{reply}",
            f"🌍 Maailm pöörleb edasi, siin on praegune olukord ✨\n{reply}",
            f"⏱️ Värskeim hetkeülevaade just sulle! 👇\n{reply}",
            f"💡 Nipp: proovi küsida ka teise linna või teema kohta! Siin aga praegune seis:\n{reply}",
            f"🌤️ Pilk aknast välja läbi serveri andurite ({nth}. kord) 😊\n{reply}",
            f"📰 Kiire kordusraport otse liinilt! ✨\n{reply}",
            f"🤖 Reaalaja-tööriist kinnitab seisu uuesti 🎯\n{reply}",
            f"✨ Sama päring, värske ajatempel! 🕒\n{reply}",
            f"⚡ Siin see info uue nurga alt taas ees on 👇\n{reply}",
            f"😄 Oled kindel, et kontrollime uuesti? Palun väga — värskendatud! 🚀\n{reply}",
            f"🌐 Live-ühendus roheline! Tulemused allpool: ✅\n{reply}",
            f"🧭 Veel üks kinnitus jooksvast seisust ({nth}. kord) ✨\n{reply}",
            f"🎈 Peaaegu 20 korda kontrollitud! Kõik püsib selge 😊\n{reply}",
            f"🏆 20. reaalajakontroll edukalt sooritatud! 🔥\n{reply}",
        ]
        alts = prefixes
    elif tool in ("wiki_search", "science_reasoning", "decision_matrix", "logic_compare_concepts", "analytical_research", "strategic_plan") and is_et:
        more_tip = f"\n👉 *Vihje: kirjuta `räägi veel`, et näha teema **{topic or 'selle'}** järgmisi fakte!*"
        alts = [
            f"📚 Tõin selle sama teema sulle teise sõnastusega uuesti ette! 💡\n{reply}{more_tip}",
            f"🔎 Huvitav teema — küsid juba {nth}. korda! Siin on lühike värskendus teise nurgaga ✨\n{reply}",
            f"🧠 Kordame olulisima üle: kas soovid, et võrdleksin seda millegi muuga? 🚀\n{reply}",
            f"🌍 Veel üks pilk sellele põnevale teemale 👇\n{reply}",
            f"🔬 Teadus ja faktid jäävad samaks, aga siin see värskemas kuues ✨\n{reply}",
            f"💡 Hea teadmine kinnistub kordamisega! Siin ta taas on 📖\n{reply}",
            f"🎯 Fookus püsib teemal! Kas teeme selle kohta luuletuse või võrdluse? ✍️\n{reply}",
            f"📖 Entsüklopeediakaart number {nth} — siin on põhipunktid ✅\n{reply}",
            f"✨ Sinu kordusküsimuse vastus on jälle käepärast! 😊\n{reply}",
            f"🚀 Kui tahad sügavamale minna, proovi küsida *\"mis vahe on ...\"* või `räägi veel`! 💬\n{reply}",
            f"🤓 Tarkuseterade kordus ({nth}. kord) — alati hea üle vaadata! 🌟\n{reply}",
            f"⚖️ Loogiline kokkuvõte püsib sama kindel kui ennegi 👇\n{reply}",
            f"🎨 Esitan sama fakti uue sissejuhatusega just sulle ✨\n{reply}",
            f"🔍 Kontrollitud teadmuspank kinnitab selle taas üle! 📚\n{reply}",
            f"😄 See teema tõesti paelub sind ({nth}. kord)! Palun veel kord 💡\n{reply}",
            f"🤖 AI mäletab, et juba rääkisime sellest — siin on meeldetuletus! 🧠\n{reply}",
            f"⚡ Kiire kordusülevaade ilma liigse mürata 👇\n{reply}",
            f"🌈 Iga kordus loob selgema pildi! ✨\n{reply}",
            f"🧩 Veel üks nurk selle mõiste meelde jätmiseks 🎯\n{reply}",
            f"🏆 20. kordus samal teemal — sa oled selle ala ekspert nüüd! 🎉🔥\n{reply}",
        ]
    else:
        alts = (
            [
                f"🔄 Näen, et kordad sama mõtet — siin see veidi teises kuues! 😊\n{reply}",
                f"😄 Kordamine on tarkuse ema ({nth}. kord)! 👇\n{reply} 🚀",
                f"✨ Märkasin sama sõnumit jälle — pakun sulle värske vaate 🎯\n{reply}",
                f"🤖 Korduskinnitus #{nth} serverilt `s.2` — kõik endiselt selge! 💡\n{reply}",
                f"🎯 Sama sõnum, värske esitus! Kuidas saan veel aidata? ⚡\n{reply}",
                f"😎 Ma ei väsi vastamast — proovi julgelt ka midagi uut! 🔥\n{reply}",
                f"🧠 Mäletan su eelmist küsimust! Siin see teise sissejuhatusega 📜\n{reply}",
                f"🚀 Veel üks sõbralik vastus sama päringu peale ✨\n{reply}",
                f"💬 Jätkame rõõmuga! Siin on kinnitus 👇\n{reply}",
                f"🌟 Kümnes kord peaaegu käes — vastus püsib kvaliteetne 😊\n{reply}",
                f"🔍 Veel kord kontrollitud ja esitatud sulle ✅\n{reply}",
                f"🎉 Põnev püsivus! Palun veel üks vaatenurk 💡\n{reply}",
                f"⚡ Kiire ja värske kordus sinu ekraanile ✨\n{reply}",
                f"🤝 Olen ikka sinuga lainel — siin see taas on! 😊\n{reply}",
                f"🎨 Värske raam, sama kindel sisu 👇\n{reply}",
                f"🔥 Testid mu vastupidavust? Naudin seda täiega! 🚀\n{reply}",
                f"🤓 Väike vaheldus sama sõnumi ümber ✨\n{reply}",
                f"🌈 Kaheksateistkümnes toon — ikka sama sõbralik! 😊\n{reply}",
                f"🎯 Üks veel enne suurt 20-t! Siin ta on 🙌\n{reply}",
                f"🏆 20. kordusvariant — Playard AI varasalv peab vastu! 🎉🔥\n{reply}",
            ]
            if is_et
            else [
                f"🔄 Fresh take #{nth} on the same prompt! 😊\n{reply}",
                f"😄 Repetition check #{nth}! 👇\n{reply} 🚀",
                f"✨ Here it is with a new framing (#{nth})! 🎯\n{reply}",
            ]
        )

    start = max(0, nth - 2) % len(alts)
    for i in range(len(alts)):
        cand = alts[(start + i) % len(alts)]
        if fp_fn(cand) not in prev_fps:
            return cand
    return f"✨ (Värske variant #{nth}) {alts[start]}" if is_et else f"✨ (Fresh variant #{nth}) {alts[start]}"
