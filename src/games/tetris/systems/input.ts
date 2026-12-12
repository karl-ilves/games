export interface InputActions {
    onLeft: () => void;
    onRight: () => void;
    onDown: () => void;
    onRotate: () => void;
    onHardDrop: () => void;
    onHold: () => void;
    onPause: () => void;
    onRestart: () => void;
}

export function bindTetrisInput(actions: InputActions): () => void {
    const onKeyDown = (e: KeyboardEvent) => {
        switch (e.code) {
            case 'ArrowLeft':
            case 'KeyA':
                e.preventDefault();
                actions.onLeft();
                break;
            case 'ArrowRight':
            case 'KeyD':
                e.preventDefault();
                actions.onRight();
                break;
            case 'ArrowDown':
            case 'KeyS':
                e.preventDefault();
                actions.onDown();
                break;
            case 'ArrowUp':
            case 'KeyW':
            case 'KeyX':
                e.preventDefault();
                actions.onRotate();
                break;
            case 'Space':
                e.preventDefault();
                actions.onHardDrop();
                break;
            case 'KeyC':
            case 'ShiftLeft':
            case 'ShiftRight':
                e.preventDefault();
                actions.onHold();
                break;
            case 'KeyP':
            case 'Escape':
                e.preventDefault();
                actions.onPause();
                break;
            case 'KeyR':
                e.preventDefault();
                actions.onRestart();
                break;
        }
    };

    window.addEventListener('keydown', onKeyDown);

    let touchStartX = 0;
    let touchStartY = 0;
    let lastStepX = 0;
    let lastStepY = 0;
    let moved = false;

    const boardEl = document.getElementById('tetris-board') || document.body;
    boardEl.addEventListener('touchstart', (e: Event) => {
        const te = e as TouchEvent;
        if (te.touches.length === 0) return;
        const t = te.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        lastStepX = t.clientX;
        lastStepY = t.clientY;
        moved = false;
    }, { passive: true });

    boardEl.addEventListener('touchmove', (e: Event) => {
        const te = e as TouchEvent;
        if (te.touches.length === 0) return;
        te.preventDefault();
        const t = te.touches[0];
        const dx = t.clientX - lastStepX;
        const dy = t.clientY - lastStepY;

        if (Math.abs(dx) >= 26) {
            if (dx > 0) actions.onRight();
            else actions.onLeft();
            lastStepX = t.clientX;
            moved = true;
        }
        if (dy >= 24) {
            actions.onDown();
            lastStepY = t.clientY;
            moved = true;
        }
    }, { passive: false });

    boardEl.addEventListener('touchend', (e: Event) => {
        const te = e as TouchEvent;
        if (!moved && te.changedTouches.length > 0) {
            const t = te.changedTouches[0];
            if (Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) < 12) {
                actions.onRotate();
            }
        }
    }, { passive: true });

    return () => {
        window.removeEventListener('keydown', onKeyDown);
    };
}
