import type { AssetRef, WangTile } from '../types';

export interface AssetTheme {
  id: string;
  name: string;
  tagline: string;
  description: string;
  accent: string;
  background: string | null;
  gridColor: string;
  tileSize: number;
  primaryCategory?: string;
  categoryOrder?: string[];
}

export interface AssetImage {
  id: string;
  name: string;
  category: string;
  group: string;
  theme?: string;
  folder: string;
  url: string;
  width: number;
  height: number;
  layer?: 'terrain' | 'props';
  tags?: string[];
}

export interface AssetTileset {
  id: string;
  name: string;
  category: string;
  group: string;
  theme?: string;
  kind?: 'floor' | 'wall' | null;
  url: string;
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  columns: number;
  rows: number;
  count: number;
  wangTiles: WangTile[];
  edgeOnly: boolean;
  randomVariants?: boolean;
  variantTiles?: number[];
}

export interface AssetMap {
  id: string;
  name: string;
  category: string;
  group: string;
  theme?: string;
  url: string;
  width: number;
  height: number;
}

export interface AssetManifest {
  version: number;
  categories: string[];
  themes: AssetTheme[];
  images: AssetImage[];
  tilesets: AssetTileset[];
  maps: AssetMap[];
}

const MANIFEST_URL = `${import.meta.env.BASE_URL}assets/library/manifest.json`;

let manifestPromise: Promise<AssetManifest> | null = null;

export function loadAssetManifest(): Promise<AssetManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch(MANIFEST_URL).then((response) => {
      if (!response.ok) {
        throw new Error(
          `素材清单加载失败（${response.status}）。请先运行 "bun run assets" 生成 public/assets/library。`,
        );
      }
      return response.json() as Promise<AssetManifest>;
    });
  }
  return manifestPromise;
}

export function imageToAsset(image: AssetImage): AssetRef {
  return {
    kind: 'image',
    id: image.id,
    name: image.name,
    url: image.url,
    width: image.width,
    height: image.height,
    category: image.category,
    group: image.group,
    theme: image.theme,
    layer: image.layer,
    tags: image.tags,
  };
}

export function tileToAsset(
  tileset: AssetTileset,
  col: number,
  row: number,
): AssetRef {
  return {
    kind: 'tile',
    id: `${tileset.id}#${col},${row}`,
    name: `${tileset.name} · ${col + 1},${row + 1}`,
    url: tileset.url,
    width: tileset.tileWidth,
    height: tileset.tileHeight,
    crop: {
      x: col * tileset.tileWidth,
      y: row * tileset.tileHeight,
      width: tileset.tileWidth,
      height: tileset.tileHeight,
    },
    sheetWidth: tileset.width,
    sheetHeight: tileset.height,
    category: tileset.category,
    group: tileset.group,
    theme: tileset.theme,
    tileKind: tileset.kind,
    tilesetId: tileset.id,
    tilesetColumns: tileset.columns,
    wangTiles: tileset.wangTiles,
    edgeOnly: tileset.edgeOnly,
    randomVariants: tileset.randomVariants,
    variantTiles: tileset.variantTiles,
  };
}

export function mapToAsset(map: AssetMap): AssetRef {
  return {
    kind: 'image',
    id: map.id,
    name: map.name,
    url: map.url,
    width: map.width,
    height: map.height,
    category: map.category,
    group: map.group,
    theme: map.theme,
  };
}
