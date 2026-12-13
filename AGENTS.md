# Playard Games - Agent Guidelines & Architecture Rules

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

## 4. Owner Project Verification Requirement (Mandatory)
- Always check the Owner Panel projects before starting any implementation:
  - If a project is open (`isOpen === true`), upload / attach the work under that active project.
  - If no project is open, ask the user:
    "Mida ma teen?
    1. Lae kohe ülesse
    2. Stop
    3. Vaata uuesti ja jätka"

## 5. English-Only UI & Content Rule (Mandatory)
- Every game, UI label, button, modal, popup, and message you create or update MUST be written in **English**.

## 6. Logged-In Profile Sync Across All Games (Mandatory)
- Every game MUST read the logged-in user profile from `localStorage.getItem('playard_current_user_profile')` (with fallback to `playard_current_user` / `playard_username`) so that username, avatar, and `role === 'owner'` / `Playard Owner` perks work identically on both PC and mobile.

## 7. Production Server & Deployment (`playardgames.com`)
- **Live Site**: `https://playardgames.com`
- **Production Server**: `karl@192.168.1.9`
- **Web Root**: `/var/www/prod/dist/`
- **Deploy Workflow**:
  1. Run `npm run build` to generate `dist/`.
  2. Commit & push to GitHub (`git add . && git commit -m "..." && git push`).
  3. Upload the updated `dist/` files (HTML + hashed JS assets) to `karl@192.168.1.9:/var/www/prod/dist/` via `scp` or `tar` over `ssh`.
- **Note**: `http://192.168.1.10/p/` is a separate local speaker/control page outside this repository.

