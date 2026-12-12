import { GameStats } from '../types';

export class SnakeHud {
    private scoreEl: HTMLElement | null;
    private score2El: HTMLElement | null;
    private highScoreEl: HTMLElement | null;
    private lengthEl: HTMLElement | null;
    private levelEl: HTMLElement | null;
    private serverInfoEl: HTMLElement | null;
    private powerUpEl: HTMLElement | null;
    private soundBtn: HTMLButtonElement | null;
    private pauseBtn: HTMLButtonElement | null;

    private gameOverModal: HTMLElement | null;
    private pauseModal: HTMLElement | null;
    private finalScoreEl: HTMLElement | null;
    private finalLengthEl: HTMLElement | null;
    private finalApplesEl: HTMLElement | null;
    private newHighScoreBadge: HTMLElement | null;

    private onRestart: () => void;
    private onTogglePause: () => void;
    private onToggleSound: () => void;

    constructor(
        onRestart: () => void,
        onTogglePause: () => void,
        onToggleSound: () => void
    ) {
        this.onRestart = onRestart;
        this.onTogglePause = onTogglePause;
        this.onToggleSound = onToggleSound;

        this.scoreEl = document.getElementById('hud-score');
        this.score2El = document.getElementById('hud-p2-score');
        this.highScoreEl = document.getElementById('hud-highscore');
        this.lengthEl = document.getElementById('hud-length');
        this.levelEl = document.getElementById('hud-level');
        this.serverInfoEl = document.getElementById('hud-server-info');
        this.powerUpEl = document.getElementById('hud-powerup');
        this.soundBtn = document.getElementById('btn-toggle-sound') as HTMLButtonElement;
        this.pauseBtn = document.getElementById('btn-pause') as HTMLButtonElement;

        this.gameOverModal = document.getElementById('game-over-modal');
        this.pauseModal = document.getElementById('pause-modal');
        this.finalScoreEl = document.getElementById('final-score-val');
        this.finalLengthEl = document.getElementById('final-length-val');
        this.finalApplesEl = document.getElementById('final-apples-val');
        this.newHighScoreBadge = document.getElementById('new-highscore-badge');

        this.bindEvents();
    }

    private bindEvents() {
        const restartBtn = document.getElementById('btn-restart-game');
        if (restartBtn) {
            restartBtn.addEventListener('click', () => this.onRestart());
        }

        const resumeBtn = document.getElementById('btn-pause-resume');
        if (resumeBtn) {
            resumeBtn.addEventListener('click', () => this.onTogglePause());
        }

        if (this.pauseBtn) {
            this.pauseBtn.addEventListener('click', () => this.onTogglePause());
        }

        if (this.soundBtn) {
            this.soundBtn.addEventListener('click', () => {
                this.onToggleSound();
            });
        }
    }

    public updateStats(stats: GameStats) {
        if (this.scoreEl) {
            if (stats.mode === 'multiplayer') {
                this.scoreEl.innerText = `🟢 P1: ${stats.score}`;
                this.scoreEl.style.color = '#2ed573';
            } else {
                this.scoreEl.innerText = `SCORE: ${stats.score}`;
                this.scoreEl.style.color = '#ffd700';
            }
        }
        if (this.score2El) {
            if (stats.mode === 'multiplayer') {
                this.score2El.style.display = 'inline-block';
                this.score2El.innerText = `🔴 P2: ${stats.score2}`;
                this.score2El.style.borderColor = '#ff4757';
                this.score2El.style.color = '#ff4757';
                this.score2El.style.background = 'rgba(255, 71, 87, 0.15)';
            } else {
                this.score2El.style.display = 'none';
            }
        }
        if (this.highScoreEl) this.highScoreEl.innerText = `HIGH SCORE: ${stats.highScore}`;
        if (this.lengthEl) this.lengthEl.innerText = `LENGTH: ${stats.length}`;
        if (this.levelEl) this.levelEl.innerText = `LEVEL ${stats.level}`;

        if (this.serverInfoEl) {
            if (stats.mode !== 'demo' && stats.serverNumber !== undefined) {
                this.serverInfoEl.style.display = 'inline-block';
                this.serverInfoEl.innerText = `🌐 Server ${stats.serverNumber} (${stats.serverPlayerCount || 1}/3)`;
            } else {
                this.serverInfoEl.style.display = 'none';
            }
        }

        if (this.powerUpEl) {
            if (stats.activePowerUp) {
                this.powerUpEl.style.display = 'inline-flex';
                if (stats.activePowerUp === 'freeze') {
                    this.powerUpEl.innerText = `🫐 SLOW-MO: ${stats.powerUpTimeRemaining}s`;
                    this.powerUpEl.style.borderColor = '#00d2d3';
                    this.powerUpEl.style.color = '#00d2d3';
                } else if (stats.activePowerUp === 'magnet') {
                    this.powerUpEl.innerText = `🧲 MAGNET: ${stats.powerUpTimeRemaining}s`;
                    this.powerUpEl.style.borderColor = '#a55eea';
                    this.powerUpEl.style.color = '#a55eea';
                }
            } else {
                this.powerUpEl.style.display = 'none';
            }
        }
    }

    public updateSoundButton(enabled: boolean) {
        if (this.soundBtn) {
            this.soundBtn.innerText = enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
            this.soundBtn.style.color = enabled ? '#2ed573' : '#a4b0be';
        }
    }

    public showGameOver(stats: GameStats) {
        if (this.finalScoreEl) this.finalScoreEl.innerText = String(stats.score);
        if (this.finalLengthEl) this.finalLengthEl.innerText = String(stats.length);
        if (this.finalApplesEl) this.finalApplesEl.innerText = String(stats.applesEaten);

        if (this.newHighScoreBadge) {
            const isRecord = stats.score > 0 && stats.score >= stats.highScore;
            this.newHighScoreBadge.style.display = isRecord ? 'inline-block' : 'none';
        }

        if (this.gameOverModal) {
            this.gameOverModal.style.display = 'flex';
        }
    }

    public isGameOverVisible(): boolean {
        return this.gameOverModal !== null && this.gameOverModal.style.display === 'flex';
    }

    public hideGameOver() {
        if (this.gameOverModal) {
            this.gameOverModal.style.display = 'none';
        }
    }

    public setPauseVisible(visible: boolean) {
        if (this.pauseModal) {
            this.pauseModal.style.display = visible ? 'flex' : 'none';
        }
        if (this.pauseBtn) {
            this.pauseBtn.innerText = visible ? '▶️ Resume' : '⏸️ Pause';
        }
    }

    public hideModals() {
        this.hideGameOver();
        this.setPauseVisible(false);
    }
}
