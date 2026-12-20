/**
 * Official Playard Song player dock & Theater music video controller.
 * Lazily loads both the MP3 audio (preload="none") and the 3D avatar dance stage
 * only after user interaction, and syncs Play/Pause, Theater <dialog>, and reduced motion.
 */
import type { PlayardDanceVideoStage } from './officialSongVideoStage';

const ANTHEM_SECTIONS: Array<{ startSec: number; label: string }> = [
    { startSec: 0, label: 'Intro • Cosmic Rise' },
    { startSec: 15, label: 'Verse • Arcade Groove' },
    { startSec: 30, label: 'Build • Energy Surge' },
    { startSec: 45, label: 'Drop • Crown in the Yard!' },
    { startSec: 75, label: 'Bridge • Starlight Horizon' },
    { startSec: 90, label: 'Finale • Victory Anthem' },
    { startSec: 100, label: 'Outro • Playard Game — Crown in the Yard' },
];

const DEFAULT_SUBTITLE = 'Playard Games • Official Song (1:48)';

function getSectionLabel(sec: number): string {
    let label = ANTHEM_SECTIONS[0].label;
    for (const s of ANTHEM_SECTIONS) {
        if (sec >= s.startSec) label = s.label;
    }
    return label;
}

function formatTime(sec: number): string {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const whole = Math.floor(sec);
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function moveElementCleanly(targetParent: HTMLElement, el: HTMLElement) {
    const moveFn = (targetParent as unknown as { moveBefore?: (node: Node, ref: Node | null) => void }).moveBefore;
    if (typeof moveFn === 'function') {
        try {
            moveFn.call(targetParent, el, null);
            return;
        } catch {
            // Fall back to appendChild if moveBefore is rejected across states
        }
    }
    targetParent.appendChild(el);
}

export function setupOfficialSongPlayer(): void {
    const toggleBtn = document.getElementById('btn-official-song') as HTMLButtonElement | null;
    const toggleLabel = document.getElementById('btn-official-song-label');
    const dock = document.getElementById('official-song-dock') as HTMLElement | null;
    const closeBtn = document.getElementById('btn-close-song-dock') as HTMLButtonElement | null;
    const audio = document.getElementById('playard-official-audio') as HTMLAudioElement | null;
    const sectionEl = document.getElementById('official-song-section');

    const dockStageSlot = document.getElementById('official-song-dock-stage-slot');
    const stageEl = document.getElementById('official-song-stage');
    const dockVideoBtn = document.getElementById('btn-toggle-song-video') as HTMLButtonElement | null;
    const expandTheaterBtn = document.getElementById('btn-open-song-theater') as HTMLButtonElement | null;

    const theaterDialog = document.getElementById('official-song-theater') as HTMLDialogElement | null;
    const theaterStageSlot = document.getElementById('official-song-theater-stage-slot');
    const theaterSectionEl = document.getElementById('official-song-theater-section');
    const theaterVideoBtn = document.getElementById('btn-theater-toggle-video') as HTMLButtonElement | null;
    const theaterCloseBtn = document.getElementById('btn-close-song-theater') as HTMLButtonElement | null;
    const theaterAudioBtn = document.getElementById('btn-theater-play-audio') as HTMLButtonElement | null;
    const theaterSeek = document.getElementById('theater-audio-seek') as HTMLInputElement | null;
    const theaterTimeEl = document.getElementById('theater-audio-time');
    const theaterVol = document.getElementById('theater-audio-vol') as HTMLInputElement | null;

    if (!toggleBtn || !dock || !audio) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let isVideoPaused = prefersReducedMotion;
    let videoStage: PlayardDanceVideoStage | null = null;
    let stageLoadingPromise: Promise<PlayardDanceVideoStage | null> | null = null;
    let isSeeking = false;

    const isStageDisplayed = () => !dock.hidden || Boolean(theaterDialog?.open);

    const ensureVideoStage = async (): Promise<PlayardDanceVideoStage | null> => {
        if (!stageEl) return null;
        if (videoStage) return videoStage;
        if (!stageLoadingPromise) {
            stageLoadingPromise = import('./officialSongVideoStage')
                .then(({ PlayardDanceVideoStage: StageClass }) => {
                    videoStage = new StageClass(stageEl, audio, isVideoPaused);
                    videoStage.setVisible(isStageDisplayed() && document.visibilityState !== 'hidden');
                    videoStage.resize();
                    return videoStage;
                })
                .catch((err) => {
                    console.warn('[OfficialSongPlayer] Failed to load 3D video stage:', err);
                    return null;
                });
        }
        return stageLoadingPromise;
    };

    const syncVideoControls = () => {
        const label = isVideoPaused ? 'Play Video' : 'Pause Video';
        if (dockVideoBtn) dockVideoBtn.textContent = label;
        if (theaterVideoBtn) theaterVideoBtn.textContent = label;
        videoStage?.setPaused(isVideoPaused);
    };

    const syncStageVisibility = () => {
        const visible = isStageDisplayed() && document.visibilityState !== 'hidden';
        videoStage?.setVisible(visible);
        if (visible) {
            requestAnimationFrame(() => videoStage?.resize());
        }
    };

    const syncUi = () => {
        const isPlaying = !audio.paused && !audio.ended;
        const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 108;
        const current = audio.currentTime || 0;
        const statusText = isPlaying ? getSectionLabel(current) : DEFAULT_SUBTITLE;

        if (toggleLabel) {
            toggleLabel.textContent = isPlaying ? 'Playing Anthem' : 'Official Song';
        }
        toggleBtn.classList.toggle('is-playing', isPlaying);
        if (sectionEl) sectionEl.textContent = statusText;
        if (theaterSectionEl) theaterSectionEl.textContent = statusText;
        if (theaterAudioBtn) theaterAudioBtn.textContent = isPlaying ? 'Pause' : 'Play';

        if (theaterSeek && !isSeeking) {
            theaterSeek.max = String(duration);
            theaterSeek.value = String(current);
        }
        if (theaterTimeEl) {
            theaterTimeEl.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
        }
    };

    const setDockOpen = (open: boolean) => {
        dock.hidden = !open;
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
            void ensureVideoStage().then(() => syncStageVisibility());
        } else {
            syncStageVisibility();
        }
    };

    const toggleVideoMotion = () => {
        isVideoPaused = !isVideoPaused;
        syncVideoControls();
    };

    const openTheater = async () => {
        if (!theaterDialog || !theaterStageSlot || !stageEl) return;
        await ensureVideoStage();
        moveElementCleanly(theaterStageSlot, stageEl);
        if (!theaterDialog.open) {
            if (typeof theaterDialog.showModal === 'function') {
                theaterDialog.showModal();
            } else {
                theaterDialog.setAttribute('open', '');
            }
        }
        syncUi();
        syncVideoControls();
        syncStageVisibility();
    };

    const returnStageToDock = () => {
        if (dockStageSlot && stageEl && stageEl.parentElement !== dockStageSlot) {
            moveElementCleanly(dockStageSlot, stageEl);
        }
        syncStageVisibility();
        if (!dock.hidden && expandTheaterBtn) {
            expandTheaterBtn.focus();
        }
    };

    toggleBtn.addEventListener('click', () => {
        if (dock.hidden) {
            setDockOpen(true);
            audio.play().catch(() => {});
        } else if (audio.paused) {
            audio.play().catch(() => {});
        } else {
            audio.pause();
        }
        syncUi();
    });

    dockVideoBtn?.addEventListener('click', toggleVideoMotion);
    theaterVideoBtn?.addEventListener('click', toggleVideoMotion);
    expandTheaterBtn?.addEventListener('click', () => {
        void openTheater();
    });

    if (theaterDialog) {
        theaterDialog.addEventListener('close', returnStageToDock);
        theaterDialog.addEventListener('click', (e) => {
            if (e.target === theaterDialog) {
                theaterDialog.close();
            }
        });
    }

    theaterCloseBtn?.addEventListener('click', () => {
        if (theaterDialog?.open) {
            theaterDialog.close();
        } else {
            returnStageToDock();
        }
    });

    theaterAudioBtn?.addEventListener('click', () => {
        if (audio.paused) {
            audio.play().catch(() => {});
        } else {
            audio.pause();
        }
        syncUi();
    });

    if (theaterSeek) {
        theaterSeek.addEventListener('input', () => {
            isSeeking = true;
            audio.currentTime = Number(theaterSeek.value) || 0;
            syncUi();
        });
        theaterSeek.addEventListener('change', () => {
            isSeeking = false;
        });
    }

    if (theaterVol) {
        theaterVol.value = String(audio.volume);
        theaterVol.addEventListener('input', () => {
            audio.volume = Math.max(0, Math.min(1, Number(theaterVol.value)));
        });
        audio.addEventListener('volumechange', () => {
            theaterVol.value = String(audio.volume);
        });
    }

    closeBtn?.addEventListener('click', () => {
        if (theaterDialog?.open) theaterDialog.close();
        audio.pause();
        setDockOpen(false);
        syncUi();
        toggleBtn.focus();
    });

    if (stageEl && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => videoStage?.resize());
        ro.observe(stageEl);
    }
    window.addEventListener('resize', () => videoStage?.resize());
    document.addEventListener('visibilitychange', syncStageVisibility);

    audio.addEventListener('play', syncUi);
    audio.addEventListener('pause', syncUi);
    audio.addEventListener('ended', syncUi);
    audio.addEventListener('loadedmetadata', syncUi);
    audio.addEventListener('timeupdate', syncUi);

    syncVideoControls();
    syncUi();
}
