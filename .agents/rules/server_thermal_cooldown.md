# Server 1 Automaatne Kuumuse Valvur (Thermal Guard Bot) Reegel

### Reegel (Rangelt kohustuslik):
1. **ESIMESENA KONTROLLI / KÄIVITA BOT:**
   Enne kui alustad Server 1 (192.168.1.10) peal mis tahes allalaadimist või koormavat tööd, veendu alati esimesena, et bot töötab:
   ```bash
   systemctl is-active playard-thermal-guard.service
   ```
2. **KRIITILINE LÄVI 68°C (VIIVITAMATU LÕPETAMINE & JAHTUMINE KUNI 60°C):**
   - Kui bot tuvastab temperatuuri **>= 68.0°C**:
   - **VIIVITAMATULT TULEB LÕPETADA KÕIK JA LASTA JAHTUDA!**
   - Kõik koormavad protsessid (`ffmpeg`, `yt-dlp`, konverteerimised, buildid) külmutatakse/peatatakse koheselt (`SIGSTOP` või `killall -9`).
   - Süsteem **OOTAB JAHTUMIST NII KAUA, KUNI SOOJUS JÕUAB 60 KRAADINI** (`<= 60.0°C`).
   - **ALLES SIIS, KUI JÕUAB 60 KRAADINI, JÄTKAD TÖÖD!**

### Valvuri failid Server 1-s:
- Daemon skript: `/usr/local/bin/playard_thermal_guard.py`
- Teenus: `playard-thermal-guard.service`
