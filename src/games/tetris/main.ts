import { friendService } from '../../shared/friends/friendService';
import { BOARD_COLS, BOARD_ROWS, getDropIntervalMs } from './catalog';
friendService.autoTrackCurrentGame();
import {
    createInitialState,
    hardDrop,
    holdCurrentPiece,
    lockPieceAndClearLines,
    movePiece,
    rotatePiece,
    spawnNextPiece
} from './state/tetrisState';
import { bindTetrisInput } from './systems/input';
import { tetrisSound } from './systems/sound';
import { TetrisState } from './types';
import { renderBoard, renderMiniPiece } from './ui/renderer';

const CELL_SIZE = 28;

const boardCanvas = document.getElementById('tetris-board') as HTMLCanvasElement;
const boardCtx = boardCanvas.getContext('2d')!;
boardCanvas.width = BOARD_COLS * CELL_SIZE;
boardCanvas.height = BOARD_ROWS * CELL_SIZE;

const holdCanvas = document.getElementById('hold-canvas') as HTMLCanvasElement;
const nextCanvas1 = document.getElementById('next-canvas-1') as HTMLCanvasElement;
const nextCanvas2 = document.getElementById('next-canvas-2') as HTMLCanvasElement;

const scoreEl = document.getElementById('hud-score')!;
const highEl = document.getElementById('hud-high')!;
const linesEl = document.getElementById('hud-lines')!;
const levelEl = document.getElementById('hud-level')!;

const overlayEl = document.getElementById('game-overlay')!;
const overlayTitleEl = document.getElementById('overlay-title')!;
const overlaySubEl = document.getElementById('overlay-sub')!;
const startBtn = document.getElementById('btn-start')!;
const muteBtn = document.getElementById('btn-mute')!;
const pauseBtn = document.getElementById('btn-pause')!;

let state: TetrisState = createInitialState();
let lastTime = 0;
let dropAcc = 0;

function updateHUD(): void {
    scoreEl.textContent = String(state.score);
    highEl.textContent = String(state.highScore);
    linesEl.textContent = String(state.lines);
    levelEl.textContent = String(state.level);
    renderMiniPiece(holdCanvas, state.hold);
    renderMiniPiece(nextCanvas1, state.nextQueue[0] || null);
    renderMiniPiece(nextCanvas2, state.nextQueue[1] || null);
}

function showOverlay(title: string, sub: string, btnText: string): void {
    overlayTitleEl.textContent = title;
    overlaySubEl.textContent = sub;
    startBtn.textContent = btnText;
    overlayEl.style.display = 'flex';
}

function hideOverlay(): void {
    overlayEl.style.display = 'none';
}

function startNewGame(): void {
    state = createInitialState();
    state.status = 'playing';
    spawnNextPiece(state);
    dropAcc = 0;
    hideOverlay();
    updateHUD();
}

function togglePause(): void {
    if (state.status === 'playing') {
        state.status = 'paused';
        showOverlay('PAUSED', 'Game is paused', 'RESUME');
    } else if (state.status === 'paused') {
        state.status = 'playing';
        hideOverlay();
    }
}

function handleLineFeedback(cleared: number): void {
    if (cleared > 0) tetrisSound.playClear(cleared);
    if (state.status === 'gameover') {
        tetrisSound.playGameOver();
        showOverlay('GAME OVER', `Score: ${state.score} | High Score: ${state.highScore}`, 'PLAY AGAIN');
    }
    updateHUD();
}

startBtn.addEventListener('click', () => {
    if (state.status === 'paused') {
        togglePause();
    } else {
        startNewGame();
    }
});

pauseBtn.addEventListener('click', togglePause);

muteBtn.addEventListener('click', () => {
    tetrisSound.muted = !tetrisSound.muted;
    muteBtn.textContent = tetrisSound.muted ? '🔇' : '🔊';
});

bindTetrisInput({
    onLeft: () => {
        if (movePiece(state, -1, 0)) tetrisSound.playMove();
    },
    onRight: () => {
        if (movePiece(state, 1, 0)) tetrisSound.playMove();
    },
    onDown: () => {
        if (movePiece(state, 0, 1)) {
            state.score += 1;
            dropAcc = 0;
            updateHUD();
        } else if (state.status === 'playing') {
            const cleared = lockPieceAndClearLines(state);
            tetrisSound.playDrop();
            handleLineFeedback(cleared);
        }
    },
    onRotate: () => {
        if (rotatePiece(state)) tetrisSound.playRotate();
    },
    onHardDrop: () => {
        if (state.status !== 'playing') return;
        const cleared = hardDrop(state);
        tetrisSound.playDrop();
        dropAcc = 0;
        handleLineFeedback(cleared);
    },
    onHold: () => {
        if (holdCurrentPiece(state)) {
            tetrisSound.playRotate();
            updateHUD();
        }
    },
    onPause: togglePause,
    onRestart: startNewGame
});

function loop(time: number): void {
    const dt = time - lastTime;
    lastTime = time;

    if (state.status === 'playing') {
        dropAcc += dt;
        const interval = getDropIntervalMs(state.level);
        if (dropAcc >= interval) {
            dropAcc = 0;
            if (!movePiece(state, 0, 1)) {
                const cleared = lockPieceAndClearLines(state);
                handleLineFeedback(cleared);
            }
        }
    }

    renderBoard(boardCtx, state, CELL_SIZE);
    requestAnimationFrame(loop);
}

updateHUD();
showOverlay('TETRIS', 'Classic neon Tetris on Playard', 'START GAME');
requestAnimationFrame((t) => {
    lastTime = t;
    requestAnimationFrame(loop);
});
