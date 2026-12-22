/**
 * Pure Web Audio synthesizer for 911 dispatch radio chirps, ringtones, and feedback chimes.
 * Never auto-plays before explicit user interaction and respects mute state.
 */
export class EmergencyAudio {
    private ctx: AudioContext | null = null;
    private muted = false;

    public isMuted(): boolean {
        return this.muted;
    }

    public setMuted(muted: boolean): void {
        this.muted = muted;
    }

    public toggleMute(): boolean {
        this.muted = !this.muted;
        return this.muted;
    }

    public unlock(): void {
        try {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
                if (AudioCtx) {
                    this.ctx = new AudioCtx();
                }
            }
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
        } catch {
            // Audio unavailable in headless or restricted context.
        }
    }

    private playTone(freq: number, durationSec: number, type: OscillatorType, gainPeak = 0.08, delaySec = 0): void {
        if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
        try {
            const start = this.ctx.currentTime + delaySec;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(start);
            osc.stop(start + durationSec + 0.02);
        } catch {
            // Ignore synthesis timing glitches.
        }
    }

    public playRingtone(): void {
        this.playTone(920, 0.14, 'triangle', 0.06, 0);
        this.playTone(1180, 0.16, 'triangle', 0.06, 0.15);
    }

    public playDispatchConfirm(): void {
        // Motorola-style double radio chirp + quick whoop
        this.playTone(1480, 0.06, 'sine', 0.07, 0);
        this.playTone(1960, 0.08, 'sine', 0.07, 0.08);
    }

    public playResolved(): void {
        this.playTone(523.25, 0.12, 'triangle', 0.07, 0);
        this.playTone(659.25, 0.12, 'triangle', 0.07, 0.1);
        this.playTone(783.99, 0.22, 'triangle', 0.08, 0.2);
    }

    public playAlertFail(): void {
        this.playTone(220, 0.22, 'sawtooth', 0.06, 0);
        this.playTone(165, 0.26, 'sawtooth', 0.05, 0.18);
    }
}
