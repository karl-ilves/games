# Pending Home-Network Deployment Checklist

Saved on: `2026-12-22` (while outside the home LAN `192.168.1.0/24`).
GitHub commit already pushed: `4572f3a` (`main`).

When connected to the home network again, run these tasks in order:

## 1. Server Connectivity, IPs & Temperature Check (`s.1` & `s.2`)
- Ping and SSH into **`s.1`** (`192.168.1.10`) and **`s.2`** (`192.168.1.9`).
- Verify their current LAN IPs and update `AGENTS.md` if either IP changed.
- Check `playard-thermal-guard.service` on `s.1` (`systemctl is-active playard-thermal-guard.service`) and CPU temperatures on both Pis (e.g. `vcgencmd measure_temp`). Wait to cool down to `<= 60.0°C` if `>= 68.0°C` before heavy work.

## 2. Deploy Playard Web Hub + Legal & Ad-Readiness Files (`dist/`) to `s.2`
- Note: `dist/` was already built cleanly via `npm run build` (`vite build`), or re-run `npm run build` before uploading.
- Upload updated `dist/` contents from latest `main` to **`karl@192.168.1.9:/var/www/prod/dist/`** via `scp` or `tar` over `ssh`:
  - `ads.txt`, `robots.txt`, `sitemap.xml`
  - `privacy.html`, `terms.html`, `about.html`, `contact.html`
  - `index.html`, `assets/`, `games/` (including new `games/911simulator/index.html`)
- Verify live over HTTPS:
  - `https://www.playardgames.com/ads.txt` returns HTTP `200` with `content-type: text/plain` (not HTML SPA fallback).
  - `https://www.playardgames.com/privacy.html`, `/terms.html`, `/about.html`, `/contact.html`, `/robots.txt`, `/sitemap.xml`, and `/games/911simulator/index.html` return HTTP `200`.

## 3. Deploy Playard AI Engine Upgrade (`ai-engine/`) to `s.2`
- Upload the updated `ai-engine/` Python files from commit `4572f3a` to **`karl@192.168.1.9:/opt/playard-ai/`**:
  - New: `gemini_synthesizer.py`
  - Updated: `agent_tools.py`, `creative_and_code.py`, `knowledge_researcher.py`, `language_nlu.py`, `logic_and_memory.py`, `math_solver.py`, `reasoning_engine.py`, `reasoning_synthesizer.py`, `variation_bank.py`, `web_tools.py`
- Restart `playard-ai.service` on `s.2` and verify logs with `journalctl -u playard-ai -n 25`.

## 4. Cleanup After Successful Deploy
- Remove `.agents/PENDING_HOME_DEPLOY.md` and Section 10 from `AGENTS.md`, then commit & push to GitHub.

## 5. Later (When Google AdSense / H5 Games Ads Account Is Ready)
- Replace placeholder in `public/ads.txt` (`# google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`).
- Fill `<meta name="google-adsense-account" content="ca-pub-XXXXXXXXXXXXXXXX">` in `index.html`.
- Run `npm run build`, push to GitHub, and re-upload `dist/` to `karl@192.168.1.9:/var/www/prod/dist/`.
