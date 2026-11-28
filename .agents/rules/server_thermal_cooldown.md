# Server 1 Automaatne Kuumuse Valvur (Thermal Guard Bot) Reegel

Server 1 (192.168.1.10) peal töötab 24/7 taustarobot `playard-thermal-guard.service` (`/usr/local/bin/playard_thermal_guard.py`), mis jälgib iga sekund riistvara temperatuuri.

### Range temperatuurikontrolli reegel:
1. **Peatumise lävi (>= 60.0°C):**
   - Kui CPU soojus jõuab **60.0°C või üle selle**, **VIIVITAMATULT JÄÄB SEISMA!**
   - Kõik koormavad protsessid (`ffmpeg`, `yt-dlp`, konverteerimised jne) külmutatakse pausile (`SIGSTOP`).
2. **Jahtumise ootamine (kuni jõuab <= 58.0°C):**
   - Bot hoiab protsesse pausil ja kontrollib pidevalt jahtumist, **KUNI SOOJUS JÕUAB 58.0 KRAADINI VÕI ALLA SELLE**.
3. **Jätkamine:**
   - Alles siis, kui temperatuur on jahtunud 58.0°C-ni, lubab bot tööl edasi minna (`SIGCONT`).
