import { BOARD_COLS, BOARD_ROWS, TETROMINOES } from '../catalog';
import { getGhostY } from '../state/tetrisState';
import { TetrisState, TetrominoType } from '../types';

function drawCell(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string,
    alpha = 1
): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    const pad = 1.5;
    ctx.fillRect(x * size + pad, y * size + pad, size - pad * 2, size - pad * 2);

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x * size + pad, y * size + pad, size - pad * 2, 3);
    ctx.restore();
}

export function renderBoard(ctx: CanvasRenderingContext2D, state: TetrisState, cellSize: number): void {
    const width = BOARD_COLS * cellSize;
    const height = BOARD_ROWS * cellSize;

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let c = 1; c < BOARD_COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(c * cellSize, 0);
        ctx.lineTo(c * cellSize, height);
        ctx.stroke();
    }
    for (let r = 1; r < BOARD_ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * cellSize);
        ctx.lineTo(width, r * cellSize);
        ctx.stroke();
    }

    for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
            const color = state.board[r][c];
            if (color) drawCell(ctx, c, r, cellSize, color, 1);
        }
    }

    if (state.current && state.status === 'playing') {
        const ghostY = getGhostY(state);
        const { shape, x, y, color } = state.current;
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                if (ghostY + r >= 0) {
                    drawCell(ctx, x + c, ghostY + r, cellSize, color, 0.22);
                }
            }
        }
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                if (y + r >= 0) {
                    drawCell(ctx, x + c, y + r, cellSize, color, 1);
                }
            }
        }
    }
}

export function renderMiniPiece(canvas: HTMLCanvasElement | null, type: TetrominoType | null): void {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!type) return;

    const def = TETROMINOES[type];
    const shape = def.shape;
    const rows = shape.length;
    const cols = shape[0].length;
    const cell = Math.floor(Math.min(canvas.width / (cols + 1), canvas.height / (rows + 1)));
    const offsetX = (canvas.width - cols * cell) / 2;
    const offsetY = (canvas.height - rows * cell) / 2;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (!shape[r][c]) continue;
            ctx.fillStyle = def.color;
            ctx.fillRect(offsetX + c * cell + 1, offsetY + r * cell + 1, cell - 2, cell - 2);
        }
    }
}
