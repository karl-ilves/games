# Playard Games - Agent Guidelines & Architecture Rules

## 0. Mandatory AGENTS.md Check (1x per Request)
- **Every agent MUST read/check `AGENTS.md` once per user request before solving anything**, so all architecture, server, and deployment rules are always followed.
- **Check `s.1` and `s.2` IPs on each request**: verify/ask `s.1` and `s.2` for their current IPs and update `AGENTS.md` if their IPs have changed.

## 1. Modular Architecture Requirement (Mandatory)
- **No monolithic `main.ts` files**: Keep `main.ts` strictly as a thin bootstrap/orchestrator (< 350 lines).
- **Separation of concerns**:
  - `types.ts`: TypeScript interfaces and types.
  - `catalog.ts`: Static definitions and asset configurations.
  - `state/`: Pure state management (currency, inventory, persistence) isolated from Three.js/DOM for unit testability.
  - `models/`: 3D procedural meshes and builders.
  - `world/`: Environment, scenery, tracks, terrain, and lighting.
  - `systems/`: Physics, camera, AI, input controllers.
  - `ui/`: HUD, modals, popups, shop views.
  - `src/shared/`: Promote cross-game mechanics (avatar, controls, yards, audio).
- Refer to `.agents/skills/modular-game-architecture/SKILL.md` for guidelines and refactoring procedures.

## 2. Testing Policy
- **Ära kunagi mänge testi**: Ära käivita automaatseid teste ega `verify_game.js` skripti, välja arvatud juhul, kui kasutaja seda otseselt ja eraldi palub.

## 3. GitHub Auto-Update Requirement (Git Push)
- After modifying code:
  ```bash
  git add .
  git commit -m "description of changes"
  git push
  ```


## 5. English-Only UI & Content Rule (Mandatory)
- Every game, UI label, button, modal, popup, and message you create or update MUST be written in **English**.

## 6. Logged-In Profile Sync Across All Games (Mandatory)
- Every game MUST read the logged-in user profile from `localStorage.getItem('playard_current_user_profile')` (with fallback to `playard_current_user` / `playard_username`) so that username, avatar, and `role === 'owner'` / `Playard Owner` perks work identically on both PC and mobile.

## 7. Production Server & Playard Cluster (`playardgames.com`)
- **Live Site**: `https://playardgames.com`
- **Production Server**: `karl@192.168.1.9`
- **Web Root**: `/var/www/prod/dist/`
- **Playard Cluster Servers**:
  - **s.1** (Server 1 / Master): `192.168.1.10` (RPi 3B — Nginx, Tunnel, Deploy, Thermal Guard `playard-thermal-guard.service`).
  - **s.2** (Server 2 / Worker Node): `192.168.1.9` (RPi 3B — SSH Mesh, Team Partner).
- **Home Speaker, Radio & Songs Control (`http://192.168.1.10/`)**:
  - Served from `/var/www/html/index.html` on `s.1` (*KÕLARI, RAADIO & LAULUDE JUHTIMINE · Server 1*), open to the home network (`192.168.1.0/24`) for controlling the home speaker, radio, and songs via `/speaker-api`.
- **Downloading YouTube Songs via `s.2` → `s.1`**:
  1. Download & convert to MP3 on `s.2` (`192.168.1.9`) so `s.1` doesn't overheat:
     `yt-dlp -x --audio-format mp3 --audio-quality 0 -o "/tmp/<song_id>.%(ext)s" "<youtube_url>"`
  2. Copy the `.mp3` file from `s.2` to `s.1` (`/var/media/songs/<song_id>.mp3`).
  3. Register the song entry in `/usr/local/bin/speaker_api.py` on `s.1` (`id`, `title`, `artist`, `duration`, `duration_sec`, `badge`, `color`, `file`: `/var/media/songs/<song_id>.mp3`) and restart the speaker API service.
- **Home Tablet & Speaker Control (`http://192.168.1.10/p/`)**:
  - Belongs to Playard: the home tablet Playard control and home speaker control system.
  - **Access Restriction (DO NOT CHANGE)**: Open ONLY to `s.1` and the home tablet. AI **MUST NOT** modify what/who this page is exposed/open to (access rules, IP allowlists, firewall, or exposure settings).
  - **Code/UI Changes Allowed**: AI **MAY** make code/feature modifications inside the `/p/` page itself when requested.
- **Deploy Workflow**:
  1. Run `npm run build` to generate `dist/`.
  2. Commit & push to GitHub (`git add . && git commit -m "..." && git push`).
  3. Upload the updated `dist/` files (HTML + hashed JS assets) to `karl@192.168.1.9:/var/www/prod/dist/` via `scp` or `tar` over `ssh`.

## 8. Emergency Backup Plan (`SOS! SOS! SOS!`)
- If the user writes **`SOS! SOS! SOS!`**, immediately execute this emergency rotation plan:
  1. **Servers (`s.1` `192.168.1.10` and `s.2` `192.168.1.9`)**: Create/configure user `Playardgameteam` and change the server SSH passwords to new strong passwords.
  2. **Playard Owner**: Change the `Playard owner` password in the codebase, run `npm run build`, commit & push, and deploy `dist/` to `192.168.1.9:/var/www/prod/dist/`.

## 9. Playard AI Live Chat Debugging Rule
- Whenever the user writes *"vaata mida ma kirjutasin"*, *"vaata jälle"*, or *"tee korda"* regarding Playard Game AI:
  1. Immediately inspect `/opt/playard-ai/data/memory.json` (and `journalctl -u playard-ai -n 25`) on **`s.2`** (`192.168.1.9`) to see exact live turns.
  2. Identify every misunderstood message, normalization/typo corruption, or wrong tool routing.
  3. Fix the root cause cleanly in `ai-engine/`, test multi-turn conversations locally, redeploy `/opt/playard-ai` to `s.2`, restart `playard-ai.service`, verify live on `s.2`, and push to GitHub.

## 10. Pending Home-Network Deploy Queue (Execute When Back on Home LAN)
- Whenever the user is back on the home network (`s.1` `192.168.1.10` / `s.2` `192.168.1.9` reachable), read and execute `.agents/PENDING_HOME_DEPLOY.md` (deploy `dist/` web + ad-readiness files to `/var/www/prod/dist/`, deploy `ai-engine/` upgrades to `/opt/playard-ai/`, restart `playard-ai.service`, check server temperatures, and remove this section once done).
