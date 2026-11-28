# Server 1 Automaatne Kuumuse Valvur (Thermal Guard Bot) Reegel

Server 1 (192.168.1.10) peal töötab nüüd ööpäevaringne taustateenus `playard-thermal-guard.service` (`/usr/local/bin/playard_thermal_guard.py`), mis jälgib iga sekund riistvara temperatuuri.

### Valvuri ja jahtumise reegel:
1. **Kriitiline lävi:** Kui Server 1 CPU temperatuur jõuab **68°C või kõrgemale** (`>= 68.0°C`):
2. **Viivitamatu reageerimine:**
   - Bot aktiveerib **VIIVITAMATULT 20 SEKUNDILISE MAHA JAHTUMISE**.
   - Koormavad protsessid (`ffmpeg`, `yt-dlp`, konverteerimised jne) külmutatakse viivitamatult pausile (`SIGSTOP`).
3. **Maha jahtumine (20 sek):**
   - Server saab 20 sekundit koormuseta jahtuda.
4. **Taastamine:**
   - Pärast 20 sekundit kontrollitakse temperatuuri ja protsessid jätkavad tööd (`SIGCONT`).

### Teenuse kontroll Server 1-s:
```bash
systemctl status playard-thermal-guard.service
journalctl -u playard-thermal-guard.service -f
```
