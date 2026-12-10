import { ALL_TYPES, BOARD_COLS, BOARD_ROWS, LINE_SCORES, TETROMINOES } from '../catalog';
import { Piece, TetrisState, TetrominoType } from '../types';

const HIGH_SCORE_KEY = 'playard_tetris_highscore';

export function loadHighScore(): number {
    try {
        const val = localStorage.getItem(HIGH_SCORE_KEY);
        return val ? Math.max(0, parseInt(val, 10) || 0) : 0;
    } catch {
        return 0;
    }
}

export function saveHighScore(score: number): void {
    try {
        localStorage.setItem(HIGH_SCORE_KEY, String(score));
    } catch {
        // Ignore storage errors
    }
}

export function createEmptyBoard(): (string | null)[][] {
    return Array.from({ length: BOARD_ROWS }, () => Array<string | null>(BOARD_COLS).fill(null));
}

function shuffleBag(): TetrominoType[] {
    const bag = [...ALL_TYPES];
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
}

function drawFromBag(state: TetrisState): TetrominoType {
    if (state.bag.length === 0) {
        state.bag = shuffleBag();
    }
    return state.bag.pop()!;
}

export function createPiece(type: TetrominoType): Piece {
    const def = TETROMINOES[type];
    const shape = def.shape.map(row => [...row]);
    const x = Math.floor((BOARD_COLS - shape[0].length) / 2);
    const y = type === 'I' ? -1 : 0;
    return { type, shape, x, y, color: def.color, glow: def.glow };
}

export function createInitialState(): TetrisState {
    const state: TetrisState = {
        board: createEmptyBoard(),
        current: null,
        nextQueue: [],
        bag: shuffleBag(),
        hold: null,
        canHold: true,
        score: 0,
        highScore: loadHighScore(),
        lines: 0,
        level: 1,
        status: 'idle',
        lastClearCount: 0
    };
    for (let i = 0; i < 3; i++) {
        state.nextQueue.push(drawFromBag(state));
    }
    return state;
}

export function isValidPosition(
    board: (string | null)[][],
    shape: number[][],
    offsetX: number,
    offsetY: number
): boolean {
    for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
            if (!shape[r][c]) continue;
            const nx = offsetX + c;
            const ny = offsetY + r;
            if (nx < 0 || nx >= BOARD_COLS || ny >= BOARD_ROWS) return false;
            if (ny >= 0 && board[ny][nx] !== null) return false;
        }
    }
    return true;
}

export function spawnNextPiece(state: TetrisState): boolean {
    const nextType = state.nextQueue.shift() || drawFromBag(state);
    state.nextQueue.push(drawFromBag(state));
    const piece = createPiece(nextType);
    if (!isValidPosition(state.board, piece.shape, piece.x, piece.y)) {
        state.current = null;
        state.status = 'gameover';
        return false;
    }
    state.current = piece;
    state.canHold = true;
    return true;
}

export function movePiece(state: TetrisState, dx: number, dy: number): boolean {
    if (!state.current || state.status !== 'playing') return false;
    const { shape, x, y } = state.current;
    if (isValidPosition(state.board, shape, x + dx, y + dy)) {
        state.current.x += dx;
        state.current.y += dy;
        return true;
    }
    return false;
}

export function rotateMatrixCW(matrix: number[][]): number[][] {
    const n = matrix.length;
    const res = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            res[c][n - 1 - r] = matrix[r][c];
        }
    }
    return res;
}

export function rotatePiece(state: TetrisState): boolean {
    if (!state.current || state.status !== 'playing') return false;
    if (state.current.type === 'O') return true;
    const rotated = rotateMatrixCW(state.current.shape);
    const kicks = [0, -1, 1, -2, 2];
    for (const kick of kicks) {
        if (isValidPosition(state.board, rotated, state.current.x + kick, state.current.y)) {
            state.current.shape = rotated;
            state.current.x += kick;
            return true;
        }
    }
    return false;
}

export function getGhostY(state: TetrisState): number {
    if (!state.current) return 0;
    let gy = state.current.y;
    while (isValidPosition(state.board, state.current.shape, state.current.x, gy + 1)) {
        gy++;
    }
    return gy;
}

export function holdCurrentPiece(state: TetrisState): boolean {
    if (!state.current || !state.canHold || state.status !== 'playing') return false;
    const currentType = state.current.type;
    if (state.hold === null) {
        state.hold = currentType;
        spawnNextPiece(state);
    } else {
        const swapType = state.hold;
        state.hold = currentType;
        state.current = createPiece(swapType);
    }
    state.canHold = false;
    return true;
}

export function lockPieceAndClearLines(state: TetrisState): number {
    if (!state.current) return 0;
    const { shape, x, y, color } = state.current;
    for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
            if (!shape[r][c]) continue;
            const by = y + r;
            const bx = x + c;
            if (by >= 0 && by < BOARD_ROWS && bx >= 0 && bx < BOARD_COLS) {
                state.board[by][bx] = color;
            }
        }
    }

    let cleared = 0;
    for (let r = BOARD_ROWS - 1; r >= 0; r--) {
        if (state.board[r].every(cell => cell !== null)) {
            state.board.splice(r, 1);
            state.board.unshift(Array<string | null>(BOARD_COLS).fill(null));
            cleared++;
            r++;
        }
    }

    state.lastClearCount = cleared;
    if (cleared > 0) {
        state.lines += cleared;
        state.score += (LINE_SCORES[cleared] || 800) * state.level;
        state.level = Math.floor(state.lines / 10) + 1;
        if (state.score > state.highScore) {
            state.highScore = state.score;
            saveHighScore(state.highScore);
        }
    }

    spawnNextPiece(state);
    return cleared;
}

export function hardDrop(state: TetrisState): number {
    if (!state.current || state.status !== 'playing') return 0;
    const gy = getGhostY(state);
    const dist = Math.max(0, gy - state.current.y);
    state.current.y = gy;
    state.score += dist * 2;
    if (state.score > state.highScore) {
        state.highScore = state.score;
        saveHighScore(state.highScore);
    }
    return lockPieceAndClearLines(state);
}
