import type { GridConfig, Wall } from '../types';

const SQRT3 = Math.sqrt(3);

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const snap = (value: number, offset: number, size: number): number =>
  Math.round((value - offset) / size) * size + offset;

export interface CellInfo {
  /** top-left of the cell in document pixels */
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  /** square: column/row; hex: axial q/r */
  col: number;
  row: number;
}

export interface HexCoord {
  q: number;
  r: number;
}

const positiveModulo = (value: number, divisor: number): number =>
  ((value % divisor) + divisor) % divisor;

/** Square grid: nearest grid intersection. Hex grid: center of the nearest hex. */
export function snapPoint(x: number, y: number, grid: GridConfig): { x: number; y: number } {
  if (grid.type === 'hex') {
    const hex = pixelToHex(x, y, grid);
    const center = hexToPixel(hex.q, hex.r, grid);
    return { x: center.x, y: center.y };
  }
  return {
    x: snap(x, grid.offsetX, grid.size),
    y: snap(y, grid.offsetY, grid.size),
  };
}

export function hexCellSize(grid: GridConfig): { width: number; height: number } {
  return grid.hexOrientation === 'flat'
    ? { width: 2 * grid.size, height: SQRT3 * grid.size }
    : { width: SQRT3 * grid.size, height: 2 * grid.size };
}

export function hexToPixel(q: number, r: number, grid: GridConfig): { x: number; y: number } {
  if (grid.hexOrientation === 'flat') {
    return {
      x: grid.offsetX + grid.size * 1.5 * q,
      y: grid.offsetY + grid.size * SQRT3 * (r + q / 2),
    };
  }
  return {
    x: grid.offsetX + grid.size * SQRT3 * (q + r / 2),
    y: grid.offsetY + grid.size * 1.5 * r,
  };
}

function hexRound(q: number, r: number): HexCoord {
  let x = q;
  let z = r;
  let y = -x - z;

  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);

  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);

  if (dx > dy && dx > dz) {
    rx = -ry - rz;
  } else if (dy > dz) {
    ry = -rx - rz;
  } else {
    rz = -rx - ry;
  }

  return { q: rx === 0 ? 0 : rx, r: rz === 0 ? 0 : rz };
}

export function pixelToHex(x: number, y: number, grid: GridConfig): HexCoord {
  const px = (x - grid.offsetX) / grid.size;
  const py = (y - grid.offsetY) / grid.size;

  if (grid.hexOrientation === 'flat') {
    return hexRound((2 / 3) * px, (-1 / 3) * px + (SQRT3 / 3) * py);
  }
  return hexRound((SQRT3 / 3) * px - (1 / 3) * py, (2 / 3) * py);
}

export function hexCorners(
  cx: number,
  cy: number,
  grid: GridConfig,
): { x: number; y: number }[] {
  const startAngle = grid.hexOrientation === 'flat' ? 0 : Math.PI / 6;
  const corners: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = startAngle + (Math.PI / 3) * i;
    corners.push({
      x: cx + grid.size * Math.cos(angle),
      y: cy + grid.size * Math.sin(angle),
    });
  }
  return corners;
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Returns the cell under a point, including its top-left and center. */
export function cellAt(x: number, y: number, grid: GridConfig): CellInfo {
  if (grid.type === 'hex') {
    const hex = pixelToHex(x, y, grid);
    const center = hexToPixel(hex.q, hex.r, grid);
    const size = hexCellSize(grid);
    return {
      x: center.x - size.width / 2,
      y: center.y - size.height / 2,
      width: size.width,
      height: size.height,
      centerX: center.x,
      centerY: center.y,
      col: hex.q,
      row: hex.r,
    };
  }

  const col = Math.floor((x - grid.offsetX) / grid.size);
  const row = Math.floor((y - grid.offsetY) / grid.size);
  return {
    x: grid.offsetX + col * grid.size,
    y: grid.offsetY + row * grid.size,
    width: grid.size,
    height: grid.size,
    centerX: grid.offsetX + (col + 0.5) * grid.size,
    centerY: grid.offsetY + (row + 0.5) * grid.size,
    col,
    row,
  };
}

export function cellCenter(x: number, y: number, grid: GridConfig): { x: number; y: number } {
  const cell = cellAt(x, y, grid);
  return { x: cell.centerX, y: cell.centerY };
}

/**
 * Square: every cell touched by the pixel rectangle.
 * Hex: cells whose centers fall inside the rectangle.
 */
export function cellsInRect(
  a: { x: number; y: number },
  b: { x: number; y: number },
  grid: GridConfig,
): CellInfo[] {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);

  if (grid.type === 'square') {
    const first = cellAt(minX, minY, grid);
    const last = cellAt(maxX, maxY, grid);
    const cells: CellInfo[] = [];
    for (let row = first.row; row <= last.row; row += 1) {
      for (let col = first.col; col <= last.col; col += 1) {
        cells.push(
          cellAt(
            grid.offsetX + (col + 0.5) * grid.size,
            grid.offsetY + (row + 0.5) * grid.size,
            grid,
          ),
        );
      }
    }
    return cells;
  }

  const corners = [
    pixelToHex(minX, minY, grid),
    pixelToHex(maxX, minY, grid),
    pixelToHex(minX, maxY, grid),
    pixelToHex(maxX, maxY, grid),
  ];
  const qMin = Math.min(...corners.map((corner) => corner.q)) - 2;
  const qMax = Math.max(...corners.map((corner) => corner.q)) + 2;
  const rMin = Math.min(...corners.map((corner) => corner.r)) - 2;
  const rMax = Math.max(...corners.map((corner) => corner.r)) + 2;
  const cells: CellInfo[] = [];

  for (let r = rMin; r <= rMax; r += 1) {
    for (let q = qMin; q <= qMax; q += 1) {
      const center = hexToPixel(q, r, grid);
      if (center.x < minX || center.x > maxX || center.y < minY || center.y > maxY) {
        continue;
      }
      cells.push(cellAt(center.x, center.y, grid));
    }
  }
  return cells;
}

/** Square: 5e alternating diagonal rule (5/10/5...). Hex: cube distance. */
export function measureCells(
  a: { x: number; y: number },
  b: { x: number; y: number },
  grid: GridConfig,
): number {
  if (grid.type === 'hex') {
    return hexDistance(pixelToHex(a.x, a.y, grid), pixelToHex(b.x, b.y, grid));
  }

  const ac = cellAt(a.x, a.y, grid);
  const bc = cellAt(b.x, b.y, grid);
  const dx = Math.abs(ac.col - bc.col);
  const dy = Math.abs(ac.row - bc.row);
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
}

export function measureFeet(
  a: { x: number; y: number },
  b: { x: number; y: number },
  grid: GridConfig,
): number {
  return measureCells(a, b, grid) * 5;
}

/** Returns flat line point arrays [x1,y1,x2,y2] for all visible square grid lines. */
export function gridLines(width: number, height: number, grid: GridConfig): number[][] {
  if (grid.type !== 'square' || !grid.visible || grid.size < 4) return [];
  const lines: number[][] = [];
  const startX = positiveModulo(grid.offsetX, grid.size);
  const startY = positiveModulo(grid.offsetY, grid.size);

  for (let x = startX; x <= width; x += grid.size) {
    lines.push([x, 0, x, height]);
  }
  for (let y = startY; y <= height; y += grid.size) {
    lines.push([0, y, width, y]);
  }
  return lines;
}

export function gridCellCount(width: number, height: number, size: number): number {
  return Math.max(1, Math.ceil(width / size)) * Math.max(1, Math.ceil(height / size));
}

export function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lengthSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function findNearestWall(
  walls: Wall[],
  x: number,
  y: number,
  maxDistance = 20,
): Wall | null {
  let best: Wall | null = null;
  let bestDistance = maxDistance;
  for (const wall of walls) {
    for (let i = 0; i + 3 < wall.points.length; i += 2) {
      const distance = distToSegment(
        x,
        y,
        wall.points[i],
        wall.points[i + 1],
        wall.points[i + 2],
        wall.points[i + 3],
      );
      if (distance < bestDistance) {
        best = wall;
        bestDistance = distance;
      }
    }
  }
  return best;
}

export function gridDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
  grid: GridConfig,
): number {
  return Math.hypot(a.x - b.x, a.y - b.y) / grid.size;
}
