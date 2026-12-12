import { WORLD_BOUNDS, isWalkable, type WorldBounds } from './worldLayout';

export interface PathPoint {
  x: number;
  z: number;
}

export interface FindPathOptions {
  cellSize?: number;
  bounds?: WorldBounds;
  isWalkable?: (x: number, z: number) => boolean;
}

const DEFAULT_CELL_SIZE = 0.5;

const DIRS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

class MinHeap {
  private indices: number[] = [];
  private scores: number[] = [];

  get size(): number {
    return this.indices.length;
  }

  push(index: number, score: number): void {
    this.indices.push(index);
    this.scores.push(score);
    this.bubbleUp(this.indices.length - 1);
  }

  pop(): number {
    const top = this.indices[0]!;
    const lastIdx = this.indices.pop()!;
    const lastScore = this.scores.pop()!;
    if (this.indices.length > 0) {
      this.indices[0] = lastIdx;
      this.scores[0] = lastScore;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    const idx = this.indices[i]!;
    const score = this.scores[i]!;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.scores[parent]! <= score) break;
      this.indices[i] = this.indices[parent]!;
      this.scores[i] = this.scores[parent]!;
      i = parent;
    }
    this.indices[i] = idx;
    this.scores[i] = score;
  }

  private sinkDown(i: number): void {
    const len = this.indices.length;
    const idx = this.indices[i]!;
    const score = this.scores[i]!;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;
      let smallestScore = score;

      if (left < len && this.scores[left]! < smallestScore) {
        smallest = left;
        smallestScore = this.scores[left]!;
      }
      if (right < len && this.scores[right]! < smallestScore) {
        smallest = right;
      }
      if (smallest === i) break;

      this.indices[i] = this.indices[smallest]!;
      this.scores[i] = this.scores[smallest]!;
      i = smallest;
    }
    this.indices[i] = idx;
    this.scores[i] = score;
  }
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  walkableFn: (x: number, z: number) => boolean,
  stepSize = 0.08,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist <= stepSize) {
    return walkableFn(bx, bz);
  }
  const steps = Math.ceil(dist / stepSize);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!walkableFn(ax + dx * t, az + dz * t)) {
      return false;
    }
  }
  return true;
}

function findNearestWalkableCell(
  startCol: number,
  startRow: number,
  cols: number,
  rows: number,
  grid: Uint8Array,
  maxRadius = 16,
): { col: number; row: number } | null {
  if (grid[startRow * cols + startCol] === 1) {
    return { col: startCol, row: startRow };
  }
  for (let r = 1; r <= maxRadius; r++) {
    let bestCol = -1;
    let bestRow = -1;
    let bestDistSq = Infinity;
    for (let dr = -r; dr <= r; dr++) {
      for (let dc = -r; dc <= r; dc++) {
        if (Math.abs(dc) !== r && Math.abs(dr) !== r) continue;
        const c = startCol + dc;
        const row = startRow + dr;
        if (c < 0 || c >= cols || row < 0 || row >= rows) continue;
        if (grid[row * cols + c] === 1) {
          const dSq = dc * dc + dr * dr;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestCol = c;
            bestRow = row;
          }
        }
      }
    }
    if (bestCol !== -1) {
      return { col: bestCol, row: bestRow };
    }
  }
  return null;
}

/**
 * Computes a walkable 2D path from (startX, startZ) to (goalX, goalZ)
 * using 8-directional A* with corner-cutting prevention and line-of-sight smoothing.
 */
export function findPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  options: FindPathOptions = {},
): PathPoint[] {
  const cellSize = options.cellSize ?? DEFAULT_CELL_SIZE;
  const bounds = options.bounds ?? WORLD_BOUNDS;
  const walkableFn = options.isWalkable ?? ((x, z) => isWalkable(x, z));

  // Fast path: direct line of sight when goal is walkable
  if (
    walkableFn(goalX, goalZ) &&
    hasLineOfSight(startX, startZ, goalX, goalZ, walkableFn)
  ) {
    return [{ x: goalX, z: goalZ }];
  }

  const cols = Math.max(1, Math.round((bounds.maxX - bounds.minX) / cellSize));
  const rows = Math.max(1, Math.round((bounds.maxZ - bounds.minZ) / cellSize));
  const total = cols * rows;

  const grid = new Uint8Array(total);
  for (let r = 0; r < rows; r++) {
    const z = bounds.minZ + (r + 0.5) * cellSize;
    for (let c = 0; c < cols; c++) {
      const x = bounds.minX + (c + 0.5) * cellSize;
      grid[r * cols + c] = walkableFn(x, z) ? 1 : 0;
    }
  }

  const toCol = (x: number): number =>
    Math.max(0, Math.min(cols - 1, Math.floor((x - bounds.minX) / cellSize)));
  const toRow = (z: number): number =>
    Math.max(0, Math.min(rows - 1, Math.floor((z - bounds.minZ) / cellSize)));

  const startCell = findNearestWalkableCell(
    toCol(startX),
    toRow(startZ),
    cols,
    rows,
    grid,
  );
  const goalCell = findNearestWalkableCell(
    toCol(goalX),
    toRow(goalZ),
    cols,
    rows,
    grid,
  );

  if (!startCell || !goalCell) {
    return [];
  }

  const startIdx = startCell.row * cols + startCell.col;
  const goalIdx = goalCell.row * cols + goalCell.col;

  if (startIdx === goalIdx) {
    const cx = bounds.minX + (goalCell.col + 0.5) * cellSize;
    const cz = bounds.minZ + (goalCell.row + 0.5) * cellSize;
    if (!walkableFn(goalX, goalZ)) {
      return [{ x: cx, z: cz }];
    }
    if (hasLineOfSight(startX, startZ, goalX, goalZ, walkableFn)) {
      return [{ x: goalX, z: goalZ }];
    }
    return [
      { x: cx, z: cz },
      { x: goalX, z: goalZ },
    ];
  }

  const gScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  gScore[startIdx] = 0;
  const open = new MinHeap();
  open.push(
    startIdx,
    Math.hypot(goalCell.col - startCell.col, goalCell.row - startCell.row),
  );

  let found = false;
  while (open.size > 0) {
    const current = open.pop();
    if (current === goalIdx) {
      found = true;
      break;
    }
    if (closed[current] === 1) continue;
    closed[current] = 1;

    const curRow = Math.floor(current / cols);
    const curCol = current - curRow * cols;
    const curG = gScore[current]!;

    for (const [dc, dr, cost] of DIRS) {
      const nc = curCol + dc;
      const nr = curRow + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;

      const nIdx = nr * cols + nc;
      if (closed[nIdx] === 1 || grid[nIdx] === 0) continue;

      // Prevent diagonal corner cutting
      if (dc !== 0 && dr !== 0) {
        if (grid[curRow * cols + nc] === 0 || grid[nr * cols + curCol] === 0) {
          continue;
        }
      }

      const tentativeG = curG + cost;
      if (tentativeG < gScore[nIdx]!) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        const h = Math.hypot(goalCell.col - nc, goalCell.row - nr);
        open.push(nIdx, tentativeG + h);
      }
    }
  }

  if (!found) {
    return [];
  }

  // Reconstruct raw cell centers
  const raw: PathPoint[] = [];
  let curr = goalIdx;
  while (curr !== -1 && curr !== startIdx) {
    const r = Math.floor(curr / cols);
    const c = curr - r * cols;
    raw.push({
      x: bounds.minX + (c + 0.5) * cellSize,
      z: bounds.minZ + (r + 0.5) * cellSize,
    });
    curr = cameFrom[curr]!;
  }
  raw.reverse();

  // If the exact goal is walkable, append it after the final cell center so
  // smoothing can skip the cell center only when line-of-sight is clear.
  if (raw.length > 0 && walkableFn(goalX, goalZ)) {
    const last = raw[raw.length - 1]!;
    if (Math.hypot(goalX - last.x, goalZ - last.z) > 1e-4) {
      raw.push({ x: goalX, z: goalZ });
    }
  }

  // String-pull smoothing using line-of-sight
  const smoothed: PathPoint[] = [];
  let anchorX = startX;
  let anchorZ = startZ;
  let i = 0;
  while (i < raw.length) {
    let furthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (hasLineOfSight(anchorX, anchorZ, raw[j]!.x, raw[j]!.z, walkableFn)) {
        furthest = j;
        break;
      }
    }
    const nextPt = raw[furthest]!;
    smoothed.push(nextPt);
    anchorX = nextPt.x;
    anchorZ = nextPt.z;
    i = furthest + 1;
  }

  return smoothed;
}
