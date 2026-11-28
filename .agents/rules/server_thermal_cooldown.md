# Server 1 Automaatne Kuumuse Valvur (Thermal Guard Bot) Reegel

### Reegel (Rangelt kohustuslik):
1. **ESIMESENA KONTROLLI / KÄIVITA BOT:**
   Enne kui alustad Server 1 (192.168.1.10) peal mis tahes allalaadimist või koormavat tööd, veendu alati, et bot töötab:
   ```bash
   systemctl is-active playard-thermal-guard.service
   ```
2. **KRIITILINE LÄVI 78°C (Hädapeatuse ja jahtumise reegel):**
   - Kui bot tuvastab temperatuuri **>= 78.0°C**:
   - **VIIVITAMATULT JÄÄB SEISMA!**
   - Kõik koormavad protsessid (`ffmpeg`, `yt-dlp`, konverteerimised jne) külmutatakse/peatatakse koheselt (`SIGSTOP` või `kill`).
   - Süsteem **OOTAB NII KAUA, KUNI SOOJUS JÕUAB ALLA 60°C** (`< 60.0°C`).
   - **ALLES SIIS JÄTKATAKSE TÖÖGA!**

### Valvuri kood Server 1-s:
- Asukoht: `/usr/local/bin/playard_thermal_guard.py`
- Teenus: `playard-thermal-guard.service`
- Reegel: `>= 78°C` -> peata kõik ja oota kuni `< 60°C`.
