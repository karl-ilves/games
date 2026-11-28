# Server 1 Jahutus- ja Temperatuuri Reegel (Thermal Cooldown Requirement)

Kui Server 1 (192.168.1.10) CPU temperatuur jõuab **65°C või kõrgemale** (`>= 65°C`), peab tegevused kohe peatama, ootama **20 sekundit**, kontrollima uuesti temperatuuri ning jätkama tegevusi alles siis, kui temperatuur on jahtunud alla 65°C.

### Kontrolli käsk Server 1-s:
```bash
cat /sys/class/thermal/thermal_zone0/temp
```
*(Tulemus jagada 1000-ga, nt 65000 = 65.0°C)*

### Reegel:
1. Enne ja pärast ressursimahukaid tegevusi (nt allalaadimine, heli konverteerimine `ffmpeg` / `yt-dlp` abil):
2. Kui temperatuur >= 65000:
   - Peata koormus / tee paus.
   - Oota 20 sekundit: `sleep 20`.
   - Kontrolli temperatuuri uuesti ja jätka alles jahtunult.
