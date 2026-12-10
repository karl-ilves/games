import { TetrominoType } from './types';

export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;

export interface TetrominoDef {
    shape: number[][];
    color: string;
    glow: string;
}

export const TETROMINOES: Record<TetrominoType, TetrominoDef> = {
    I: {
        shape: [
            [0, 0, 0, 0],
            [1, 1, 1, 1],
            [0, 0, 0, 0],
            [0, 0, 0, 0]
        ],
        color: '#00f2fe',
        glow: 'rgba(0, 242, 254, 0.7)'
    },
    O: {
        shape: [
            [1, 1],
            [1, 1]
        ],
        color: '#ffd32a',
        glow: 'rgba(255, 211, 42, 0.7)'
    },
    T: {
        shape: [
            [0, 1, 0],
            [1, 1, 1],
            [0, 0, 0]
        ],
        color: '#c56cf0',
        glow: 'rgba(197, 108, 240, 0.7)'
    },
    S: {
        shape: [
            [0, 1, 1],
            [1, 1, 0],
            [0, 0, 0]
        ],
        color: '#2ed573',
        glow: 'rgba(46, 213, 115, 0.7)'
    },
    Z: {
        shape: [
            [1, 1, 0],
            [0, 1, 1],
            [0, 0, 0]
        ],
        color: '#ff4757',
        glow: 'rgba(255, 71, 87, 0.7)'
    },
    J: {
        shape: [
            [1, 0, 0],
            [1, 1, 1],
            [0, 0, 0]
        ],
        color: '#1e90ff',
        glow: 'rgba(30, 144, 255, 0.7)'
    },
    L: {
        shape: [
            [0, 0, 1],
            [1, 1, 1],
            [0, 0, 0]
        ],
        color: '#ffa502',
        glow: 'rgba(255, 165, 2, 0.7)'
    }
};

export const ALL_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export const LINE_SCORES = [0, 100, 300, 500, 800];

export function getDropIntervalMs(level: number): number {
    return Math.max(90, 800 - (level - 1) * 65);
}
