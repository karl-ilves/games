export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type GameStatus = 'idle' | 'playing' | 'paused' | 'gameover';

export interface Piece {
    type: TetrominoType;
    shape: number[][];
    x: number;
    y: number;
    color: string;
    glow: string;
}

export interface TetrisState {
    board: (string | null)[][];
    current: Piece | null;
    nextQueue: TetrominoType[];
    bag: TetrominoType[];
    hold: TetrominoType | null;
    canHold: boolean;
    score: number;
    highScore: number;
    lines: number;
    level: number;
    status: GameStatus;
    lastClearCount: number;
}
