# Server 1 Automaatne Kuumuse Valvur (Thermal Guard Bot) Reegel

Enne Server 1 (192.168.1.10) peal ÜKSKÕIK MILLISE koormava või allalaadimisega seotud tegevuse alustamist:
1. **ESIMESENA KONTROLLI / KÄIVITA BOT:**
   Veendu alati esimesena, et `playard-thermal-guard.service` on aktiivne ja töötab:
   ```bash
   sudo systemctl is-active playard-thermal-guard.service || sudo systemctl start playard-thermal-guard.service
   ```
2. **Kriitiline lävi (>= 68.0°C):**
   - Bot valvab reaalajas iga sekund riistvara temperatuuri.
   - Niipea kui temperatuur jõuab **68.0°C või üle selle**, **AKTIVEERUB VIIVITAMATULT 20 SEKUNDILINE MAHA JAHTUMINE**.
   - Koormavad protsessid (`ffmpeg`, `yt-dlp`, konverteerimised, buildid) külmutatakse viivitamatult pausile (`SIGSTOP`).
3. **Maha jahtumine (20 sek):**
   - Server saab 20 sekundit koormuseta jahtuda.
4. **Taastamine:**
   - Pärast 20 sekundit kontrollitakse temperatuuri ja protsessid jätkavad tööd (`SIGCONT`).
