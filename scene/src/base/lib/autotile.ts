import type { TileCrop, WangTile } from '../types';

/** Tiled wangid order: N, NE, E, SE, S, SW, W, NW. */
export const WANG_DIRECTIONS = [
  { dCol: 0, dRow: -1, bit: 1 << 0, name: 'N' },
  { dCol: 1, dRow: -1, bit: 1 << 1, name: 'NE' },
  { dCol: 1, dRow: 0, bit: 1 << 2, name: 'E' },
  { dCol: 1, dRow: 1, bit: 1 << 3, name: 'SE' },
  { dCol: 0, dRow: 1, bit: 1 << 4, name: 'S' },
  { dCol: -1, dRow: 1, bit: 1 << 5, name: 'SW' },
  { dCol: -1, dRow: 0, bit: 1 << 6, name: 'W' },
  { dCol: -1, dRow: -1, bit: 1 << 7, name: 'NW' },
] as const;

/** Four orthogonal directions, used for flood fill. */
export const ORTHOGONAL_DIRECTIONS = [
  { dCol: 0, dRow: -1 },
  { dCol: 1, dRow: 0 },
  { dCol: 0, dRow: 1 },
  { dCol: -1, dRow: 0 },
] as const;

/** Six axial directions for hex flood fill. */
export const HEX_DIRECTIONS = [
  { dQ: 1, dR: 0 },
  { dQ: 1, dR: -1 },
  { dQ: 0, dR: -1 },
  { dQ: -1, dR: 0 },
  { dQ: -1, dR: 1 },
  { dQ: 0, dR: 1 },
] as const;

const EDGE_BITS = 0b0101_0101;

const popcount = (value: number): number => {
  let count = 0;
  let current = value;
  while (current) {
    current &= current - 1;
    count += 1;
  }
  return count;
};

export function wangMask(tile: WangTile): number {
  let mask = 0;
  for (let index = 0; index < 8; index += 1) {
    if ((tile.wangid[index] ?? 0) > 0) mask |= 1 << index;
  }
  return mask;
}

export interface WangMap {
  /** target connectivity mask -> tileId */
  byMask: Map<number, number>;
  edgeOnly: boolean;
}

const cache = new Map<string, WangMap>();

/**
 * Precompute the best tile for all 256 connectivity masks.
 * Exact matches win; otherwise the closest wangid wins.
 */
export function buildWangMap(
  cacheKey: string,
  wangTiles: WangTile[],
  edgeOnly: boolean,
): WangMap {
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const candidates = wangTiles.map((tile) => ({
    tileId: tile.tileId,
    mask: wangMask(tile),
  }));
  const relevantBits = edgeOnly ? EDGE_BITS : 0xff;
  const byMask = new Map<number, number>();

  if (candidates.length > 0) {
    for (let target = 0; target < 256; target += 1) {
      let best = candidates[0];
      let bestDistance = 9;
      let bestPopulation = -1;

      for (const candidate of candidates) {
        const distance = popcount((candidate.mask ^ target) & relevantBits);
        const population = popcount(candidate.mask);
        if (
          distance < bestDistance ||
          (distance === bestDistance && population > bestPopulation)
        ) {
          best = candidate;
          bestDistance = distance;
          bestPopulation = population;
        }
      }

      byMask.set(target, best.tileId);
    }
  }

  const map: WangMap = { byMask, edgeOnly };
  cache.set(cacheKey, map);
  return map;
}

export function cropForTile(
  tileId: number,
  columns: number,
  tileWidth: number,
  tileHeight: number,
): TileCrop {
  return {
    x: (tileId % columns) * tileWidth,
    y: Math.floor(tileId / columns) * tileHeight,
    width: tileWidth,
    height: tileHeight,
  };
}

export function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

export { popcount };
