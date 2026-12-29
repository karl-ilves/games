import { BLOCK_DEFS, HOTBAR_SLOTS } from '../catalog';
import { TreehouseState } from '../state/treehouseState';
import { PlayerController } from '../systems/playerController';
import { PlayerProfile } from '../types';

export interface HudCallbacks {
  onSelectSlot: (idx: number) => void;
  onSave: () => void;
  onReset: () => void;
  onToggleCam: () => void;
}

export class TreehouseHud {
  private readonly coinsEl = document.getElementById('hud-coins')!;
  private readonly zoneEl = document.getElementById('hud-zone')!;
  private readonly countsEl = document.getElementById('hud-counts')!;
  private readonly targetEl = document.getElementById('hud-target')!;
  private readonly profileEl = document.getElementById('hud-profile')!;
  private readonly camBtn = document.getElementById('btn-cam')!;
  private readonly hotbarEl = document.getElementById('hotbar')!;
  private readonly toastEl = document.getElementById('hud-toast')!;
  private toastTimer = 0;

  constructor(
    private readonly profile: PlayerProfile,
    private readonly state: TreehouseState,
    private readonly player: PlayerController,
    private readonly callbacks: HudCallbacks
  ) {
    this.renderProfile();
    this.renderHotbar();
    this.bindButtons();
    this.bindMobileControls();
    this.updateStats();
  }

  private renderProfile(): void {
    this.profileEl.textContent = this.profile.isOwner
      ? `👑 ${this.profile.username} (Owner)`
      : `👤 ${this.profile.username}`;
  }

  private renderHotbar(): void {
    this.hotbarEl.innerHTML = HOTBAR_SLOTS.map((slot, i) => `
      <button type="button" class="slot-btn ${i === this.state.selectedSlot ? 'active' : ''}" data-slot="${i}">
        <span class="slot-key">${i === 9 ? 0 : i + 1}</span>
        <span class="slot-icon">${slot.icon}</span>
        <span class="slot-label">${slot.label}</span>
      </button>
    `).join('');

    this.hotbarEl.querySelectorAll<HTMLButtonElement>('.slot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.slot);
        this.callbacks.onSelectSlot(idx);
      });
    });
  }

  public setSelectedSlot(idx: number): void {
    this.state.selectedSlot = Math.max(0, Math.min(HOTBAR_SLOTS.length - 1, idx));
    this.hotbarEl.querySelectorAll<HTMLButtonElement>('.slot-btn').forEach((btn, i) => {
      btn.classList.toggle('active', i === this.state.selectedSlot);
    });
  }

  private bindButtons(): void {
    document.getElementById('btn-save')?.addEventListener('click', () => {
      this.callbacks.onSave();
      this.showToast('World saved!');
    });
    document.getElementById('btn-reset')?.addEventListener('click', () => {
      if (confirm('Reset your treehouse and underground mine back to starter world?')) {
        this.callbacks.onReset();
        this.showToast('Starter world restored!');
      }
    });
    this.camBtn.addEventListener('click', () => {
      this.callbacks.onToggleCam();
      this.camBtn.textContent = this.player.thirdPerson ? '📷 3rd Person' : '📷 1st Person';
    });
  }

  private bindMobileControls(): void {
    const joyBase = document.getElementById('mobile-joy');
    const joyKnob = document.getElementById('mobile-joy-knob');
    if (joyBase && joyKnob) {
      let activeId: number | null = null;
      const updateJoy = (clientX: number, clientY: number) => {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.36;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.player.joyX = dx / maxR;
        this.player.joyY = dy / maxR;
      };
      joyBase.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0];
        if (!t) return;
        activeId = t.identifier;
        updateJoy(t.clientX, t.clientY);
      }, { passive: true });
      joyBase.addEventListener('touchmove', (e) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === activeId) updateJoy(t.clientX, t.clientY);
        }
      }, { passive: true });
      const resetJoy = () => {
        activeId = null;
        joyKnob.style.transform = 'translate(0px, 0px)';
        this.player.joyX = 0;
        this.player.joyY = 0;
      };
      joyBase.addEventListener('touchend', resetJoy, { passive: true });
      joyBase.addEventListener('touchcancel', resetJoy, { passive: true });
    }

    document.getElementById('btn-m-dig')?.addEventListener('click', () => this.player.performDig());
    document.getElementById('btn-m-place')?.addEventListener('click', () => this.player.performPlace());

    const jumpBtn = document.getElementById('btn-m-jump');
    if (jumpBtn) {
      jumpBtn.addEventListener('touchstart', () => { this.player.mobileJump = true; }, { passive: true });
      jumpBtn.addEventListener('touchend', () => { this.player.mobileJump = false; }, { passive: true });
      jumpBtn.addEventListener('mousedown', () => { this.player.mobileJump = true; });
      jumpBtn.addEventListener('mouseup', () => { this.player.mobileJump = false; });
    }
    const downBtn = document.getElementById('btn-m-down');
    if (downBtn) {
      downBtn.addEventListener('touchstart', () => { this.player.mobileDown = true; }, { passive: true });
      downBtn.addEventListener('touchend', () => { this.player.mobileDown = false; }, { passive: true });
    }
  }

  public showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.style.opacity = '1';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.opacity = '0';
    }, 2200);
  }

  public updateStats(): void {
    this.coinsEl.textContent = `🪙 ${this.state.stats.coins}`;
    this.countsEl.textContent = `⛏️ ${this.state.stats.blocksDug} · 🧱 ${this.state.stats.blocksPlaced}`;
  }

  public updateFrame(): void {
    const y = Math.round(this.player.pos.y);
    if (y >= 5) {
      this.zoneEl.textContent = `🌳 Treehouse (+${y}m)`;
    } else if (y >= 0) {
      this.zoneEl.textContent = `🌿 Surface (${y}m)`;
    } else {
      this.zoneEl.textContent = `⛏️ Underground (${y}m)`;
    }

    const tgt = this.player.currentTarget;
    if (tgt) {
      const def = BLOCK_DEFS[tgt.type];
      const lockHint = !('ontouchstart' in window) && !document.pointerLockElement ? ' · Click screen to look' : '';
      this.targetEl.textContent = `${def.name} (${tgt.block[1]}m)${this.player.onLadder ? ' · 🪜 On Ladder' : ''}${lockHint}`;
    } else {
      this.targetEl.textContent = !('ontouchstart' in window) && !document.pointerLockElement
        ? 'Click 3D view to look around · WASD Move · E Place · F Dig'
        : this.player.onLadder ? '🪜 On Ladder (Space = Up, Shift = Down)' : 'Aim at a block to dig or build';
    }
  }
}
