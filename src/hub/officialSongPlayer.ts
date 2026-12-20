/**
 * Official Playard Song player dock for the Hub navbar.
 * Defers audio download via preload="none" until user interaction.
 */

const ANTHEM_SECTIONS: Array<{ startSec: number; label: string }> = [
    { startSec: 0, label: 'Intro • Cosmic Rise' },
    { startSec: 15, label: 'Verse • Arcade Groove' },
    { startSec: 30, label: 'Build • Three, Two, One...' },
    { startSec: 45, label: 'Drop • Playard Level Up!' },
    { startSec: 75, label: 'Bridge • Starlight Horizon' },
    { startSec: 90, label: 'Finale • Victory Anthem' },
];

function getSectionLabel(sec: number): string {
    let label = ANTHEM_SECTIONS[0].label;
    for (const s of ANTHEM_SECTIONS) {
        if (sec >= s.startSec) label = s.label;
    }
    return label;
}

export function setupOfficialSongPlayer(): void {
    const toggleBtn = document.getElementById('btn-official-song') as HTMLButtonElement | null;
    const toggleLabel = document.getElementById('btn-official-song-label');
    const dock = document.getElementById('official-song-dock') as HTMLElement | null;
    const closeBtn = document.getElementById('btn-close-song-dock') as HTMLButtonElement | null;
    const audio = document.getElementById('playard-official-audio') as HTMLAudioElement | null;
    const sectionEl = document.getElementById('official-song-section');

    if (!toggleBtn || !dock || !audio) return;

    const setDockOpen = (open: boolean) => {
        dock.hidden = !open;
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    const syncUi = () => {
        const isPlaying = !audio.paused && !audio.ended;
        if (toggleLabel) {
            toggleLabel.textContent = isPlaying ? 'Playing Anthem' : 'Official Song';
        }
        toggleBtn.classList.toggle('is-playing', isPlaying);
        if (sectionEl) {
            sectionEl.textContent = isPlaying
                ? getSectionLabel(audio.currentTime || 0)
                : 'Playard Games • Official Anthem (1:48)';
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

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            audio.pause();
            setDockOpen(false);
            syncUi();
            toggleBtn.focus();
        });
    }

    audio.addEventListener('play', syncUi);
    audio.addEventListener('pause', syncUi);
    audio.addEventListener('ended', syncUi);
    audio.addEventListener('timeupdate', () => {
        if (!audio.paused && sectionEl) {
            sectionEl.textContent = getSectionLabel(audio.currentTime || 0);
        }
    });
}
