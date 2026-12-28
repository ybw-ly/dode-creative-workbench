export type Tool =
  | 'select'
  | 'pan'
  | 'room'
  | 'wall'
  | 'door'
  | 'token'
  | 'paint'
  | 'fog'
  | 'measure'
  | 'erase';

export type GridType = 'square' | 'hex';
export type HexOrientation = 'pointy' | 'flat';
export type BrushMode = 'single' | 'rect' | 'bucket';

export interface GridConfig {
  type: GridType;
  hexOrientation: HexOrientation;
  /** pixels per grid cell (square) or hex radius (hex) */
  size: number;
  /** offset of the first grid line/hex origin from the document origin, in pixels */
  offsetX: number;
  offsetY: number;
  color: string;
  visible: boolean;
}

export type LayerId = 'terrain' | 'props' | 'walls' | 'tokens' | 'fog';

export interface LayerConfig {
  visible: boolean;
  locked: boolean;
  opacity: number;
}

export type LayerMap = Record<LayerId, LayerConfig>;

export interface TileCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TileItem {
  id: string;
  assetId: string;
  name: string;
  url: string;
  /** top-left in document pixels */
  x: number;
  y: number;
  width: number;
  height: number;
  crop?: TileCrop;
  layer: 'terrain' | 'props';
  opacity: number;
  rotation?: number;
  /** Mirrors the tile to break up repeated floor textures. */
  flipX?: boolean;
  flipY?: boolean;
  /** When set, this tile participates in autotiling for that tileset. */
  autotileTilesetId?: string;
}

export interface WangTile {
  tileId: number;
  /** Tiled wangid order: N, NE, E, SE, S, SW, W, NW */
  wangid: number[];
}

export interface FogCircle {
  x: number;
  y: number;
  radius: number;
}

export interface FogState {
  enabled: boolean;
  opacity: number;
  revealed: FogCircle[];
}

/** A picked asset from the asset library, ready to be painted or dragged. */
export interface AssetRef {
  kind: 'image' | 'tile';
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  crop?: TileCrop;
  sheetWidth?: number;
  sheetHeight?: number;
  category?: string;
  group?: string;
  /** Preferred editor layer for this asset (terrain fills cells, props keep native size). */
  layer?: 'terrain' | 'props';
  tags?: string[];
  tilesetId?: string;
  tilesetColumns?: number;
  wangTiles?: WangTile[];
  edgeOnly?: boolean;
  theme?: string;
  tileKind?: 'floor' | 'wall' | null;
  /** Paint a random tile from variantTiles per cell instead of the picked crop. */
  randomVariants?: boolean;
  variantTiles?: number[];
}

export interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  label?: string;
}

export type WallKind = 'wall' | 'door' | 'window';

export interface Wall {
  id: string;
  /** flat [x1, y1, x2, y2, ...] in document pixels */
  points: number[];
  kind: WallKind;
  /** for doors/windows: closed blocks sight */
  closed: boolean;
  blocksSight: boolean;
  blocksMovement: boolean;
  blocksLight: boolean;
}

export interface Token {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  label: string;
  image?: string | null;
  rotation?: number;
}

export interface MapDoc {
  version: 1;
  name: string;
  width: number;
  height: number;
  background?: string | null;
  backgroundOpacity: number;
  /** Active art theme; affects asset filtering, grid color and pixel smoothing. */
  theme?: string | null;
  grid: GridConfig;
  rooms: Room[];
  walls: Wall[];
  tokens: Token[];
  tiles: TileItem[];
  fog: FogState;
  layers: LayerMap;
  lights: unknown[];
  notes: unknown[];
}

export const DEFAULT_LAYERS = (): LayerMap => ({
  terrain: { visible: true, locked: false, opacity: 1 },
  props: { visible: true, locked: false, opacity: 1 },
  walls: { visible: true, locked: false, opacity: 1 },
  tokens: { visible: true, locked: false, opacity: 1 },
  fog: { visible: true, locked: false, opacity: 1 },
});

export const DEFAULT_DOC = (): MapDoc => ({
  version: 1,
  name: '未命名地图',
  width: 1600,
  height: 1200,
  background: '/demo/cavern.png',
  backgroundOpacity: 1,
  theme: null,
  grid: {
    type: 'square',
    hexOrientation: 'pointy',
    size: 64,
    offsetX: 0,
    offsetY: 0,
    color: 'rgba(255,255,255,0.28)',
    visible: true,
  },
  rooms: [],
  walls: [],
  tokens: [],
  tiles: [],
  fog: {
    enabled: false,
    opacity: 0.88,
    revealed: [],
  },
  layers: DEFAULT_LAYERS(),
  lights: [],
  notes: [],
});

/** Fill in fields added after the first document format, so old JSON still loads. */
export function normalizeDoc(input: Partial<MapDoc> | null | undefined): MapDoc {
  const base = DEFAULT_DOC();
  const doc = input ?? {};
  return {
    ...base,
    ...doc,
    version: 1,
    grid: { ...base.grid, ...(doc.grid ?? {}) },
    rooms: Array.isArray(doc.rooms) ? doc.rooms : [],
    walls: Array.isArray(doc.walls) ? doc.walls : [],
    tokens: Array.isArray(doc.tokens) ? doc.tokens : [],
    tiles: Array.isArray(doc.tiles) ? doc.tiles : [],
    fog: { ...base.fog, ...(doc.fog ?? {}) },
    layers: { ...DEFAULT_LAYERS(), ...(doc.layers ?? {}) },
    lights: Array.isArray(doc.lights) ? doc.lights : [],
    notes: Array.isArray(doc.notes) ? doc.notes : [],
  };
}
