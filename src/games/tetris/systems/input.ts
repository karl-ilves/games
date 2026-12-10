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

    const bindBtn = (id: string, fn: () => void) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            fn();
        });
    };

    bindBtn('btn-left', actions.onLeft);
    bindBtn('btn-right', actions.onRight);
    bindBtn('btn-down', actions.onDown);
    bindBtn('btn-rotate', actions.onRotate);
    bindBtn('btn-drop', actions.onHardDrop);
    bindBtn('btn-hold', actions.onHold);

    return () => {
        window.removeEventListener('keydown', onKeyDown);
    };
}
