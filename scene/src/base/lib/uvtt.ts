import { DEFAULT_LAYERS, type MapDoc, type Wall } from '../types';
import { loadImage } from './download';

interface UVTTPoint {
  x: number;
  y: number;
}

export interface UVTTFile {
  format?: number;
  resolution?: {
    map_origin?: UVTTPoint;
    map_size?: UVTTPoint;
    pixels_per_grid?: number;
  };
  line_of_sight?: UVTTPoint[][];
  objects_line_of_sight?: UVTTPoint[][];
  portals?: {
    position?: UVTTPoint;
    bounds?: UVTTPoint[];
    rotation?: number;
    closed?: boolean;
    freestanding?: boolean;
    // Optional extension. Standard UVTT records door state but not window identity.
    battlemap_kind?: 'door' | 'window';
  }[];
  environment?: {
    baked_lighting?: boolean;
    ambient_light?: string;
    lights?: unknown[];
  };
  image?: string;
}

const toGrid = (value: number, pixelsPerGrid: number): number =>
  Math.round((value / pixelsPerGrid) * 1000) / 1000;

function flatten(points: UVTTPoint[], pixelsPerGrid: number): number[] {
  const flat: number[] = [];
  for (const point of points) {
    flat.push(point.x * pixelsPerGrid, point.y * pixelsPerGrid);
  }
  return flat;
}

function wallFromPolyline(
  points: UVTTPoint[],
  pixelsPerGrid: number,
  kind: Wall['kind'] = 'wall',
  closed = true,
): Wall {
  return {
    id: `wall_${Math.random().toString(36).slice(2, 10)}`,
    points: flatten(points, pixelsPerGrid),
    kind,
    closed,
    blocksSight: kind !== 'window' ? closed : false,
    blocksMovement: kind === 'wall' || (kind === 'door' && closed),
    blocksLight: kind !== 'window' ? closed : false,
  };
}

async function backgroundBase64(doc: MapDoc): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(doc.width));
  canvas.height = Math.max(1, Math.round(doc.height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建导出画布');

  context.fillStyle = '#0f172a';
  context.fillRect(0, 0, canvas.width, canvas.height);

  if (doc.background) {
    const image = await loadImage(doc.background);
    context.globalAlpha = doc.backgroundOpacity;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.globalAlpha = 1;
  }

  // Bake visible artwork only. Walls and portals remain UVTT geometry.
  const tiles = doc.tiles.filter(tile => doc.layers[tile.layer].visible);
  const images = new Map<string, HTMLImageElement>();
  const urls = [...new Set(tiles.map(tile => tile.url))];
  await Promise.all(urls.map(async url => images.set(url, await loadImage(url))));
  for (const layer of ['terrain','props'] as const) {
    if (!doc.layers[layer].visible) continue;
    context.globalAlpha = doc.layers[layer].opacity;
    if (layer === 'terrain') {
      for (const room of doc.rooms) {
        context.fillStyle = room.fill;
        context.fillRect(room.x, room.y, room.width, room.height);
        context.strokeStyle = room.stroke;
        context.lineWidth = 2;
        context.strokeRect(room.x, room.y, room.width, room.height);
        if (room.label) {
          context.fillStyle = '#f8fafc';
          context.font = '14px sans-serif';
          context.fillText(room.label, room.x + 8, room.y + 21);
        }
      }
    }
    for (const tile of tiles) {
      if (tile.layer !== layer) continue;
      const image = images.get(tile.url)!;
      const crop = tile.crop;
      context.save();
      context.globalAlpha *= tile.opacity;
      context.translate(tile.x, tile.y);
      context.rotate((tile.rotation ?? 0) * Math.PI / 180);
      context.translate(tile.flipX ? tile.width : 0, tile.flipY ? tile.height : 0);
      context.scale(tile.flipX ? -1 : 1, tile.flipY ? -1 : 1);
      if (crop) context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, tile.width, tile.height);
      else context.drawImage(image, 0, 0, tile.width, tile.height);
      context.restore();
    }
  }

  return canvas.toDataURL('image/png').split(',')[1] ?? '';
}

export async function exportUVTT(doc: MapDoc): Promise<string> {
  const pixelsPerGrid = doc.grid.size;
  if (!Number.isFinite(pixelsPerGrid) || pixelsPerGrid <= 0) throw new Error('格距必须是正数');

  const lineOfSight = doc.walls
    .filter((wall) => wall.kind === 'wall')
    .map((wall) => {
      const points: UVTTPoint[] = [];
      for (let i = 0; i + 1 < wall.points.length; i += 2) {
        points.push({
          x: toGrid(wall.points[i], pixelsPerGrid),
          y: toGrid(wall.points[i + 1], pixelsPerGrid),
        });
      }
      return points;
    })
    .filter((points) => points.length >= 2);

  const portals = doc.walls
    .filter((wall) => wall.kind === 'door' || wall.kind === 'window')
    .map((wall) => {
      const first = {
        x: toGrid(wall.points[0] ?? 0, pixelsPerGrid),
        y: toGrid(wall.points[1] ?? 0, pixelsPerGrid),
      };
      const lastIndex = wall.points.length - 2;
      const last = {
        x: toGrid(wall.points[lastIndex] ?? 0, pixelsPerGrid),
        y: toGrid(wall.points[lastIndex + 1] ?? 0, pixelsPerGrid),
      };
      return {
        position: { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 },
        bounds: [first, last],
        rotation: Math.atan2(last.y - first.y, last.x - first.x),
        closed: wall.closed,
        freestanding: false,
        battlemap_kind: wall.kind === 'window' ? 'window' as const : 'door' as const,
      };
    });

  const payload: UVTTFile = {
    format: 0.3,
    resolution: {
      map_origin: { x: 0, y: 0 },
      map_size: {
        x: doc.width / pixelsPerGrid,
        y: doc.height / pixelsPerGrid,
      },
      pixels_per_grid: pixelsPerGrid,
    },
    line_of_sight: lineOfSight,
    objects_line_of_sight: [],
    portals,
    environment: {
      baked_lighting: false,
      ambient_light: '#ffffff',
      lights: doc.lights,
    },
    image: await backgroundBase64(doc),
  };

  return JSON.stringify(payload, null, 2);
}

function base64ToDataUrl(base64: string): string {
  if (base64.startsWith('data:')) return base64;
  const mime = base64.startsWith('UklGR') ? 'image/webp' : 'image/png';
  return `data:${mime};base64,${base64}`;
}

export async function importUVTT(text: string): Promise<MapDoc> {
  const raw = JSON.parse(text) as UVTTFile;
  const pixelsPerGrid = Math.max(1, Math.round(raw.resolution?.pixels_per_grid ?? 100));
  const image = raw.image ? base64ToDataUrl(raw.image) : null;

  let width = Math.max(1, Math.round((raw.resolution?.map_size?.x ?? 20) * pixelsPerGrid));
  let height = Math.max(1, Math.round((raw.resolution?.map_size?.y ?? 15) * pixelsPerGrid));

  if (image) {
    try {
      const loaded = await loadImage(image);
      if (loaded.width > 0 && loaded.height > 0) {
        // The embedded image is the source of truth when map_size is missing/rounded.
        width = Math.round((raw.resolution?.map_size?.x ?? loaded.width / pixelsPerGrid) * pixelsPerGrid);
        height = Math.round((raw.resolution?.map_size?.y ?? loaded.height / pixelsPerGrid) * pixelsPerGrid);
      }
    } catch {
      // Keep the declared map size if the image cannot be decoded.
    }
  }

  const walls: Wall[] = [];
  for (const polyline of raw.line_of_sight ?? []) {
    if (polyline.length >= 2) walls.push(wallFromPolyline(polyline, pixelsPerGrid, 'wall', true));
  }
  for (const polyline of raw.objects_line_of_sight ?? []) {
    if (polyline.length >= 2) walls.push(wallFromPolyline(polyline, pixelsPerGrid, 'wall', true));
  }
  for (const portal of raw.portals ?? []) {
    if (!portal.bounds || portal.bounds.length < 2) continue;
    const closed = portal.closed !== false;
    walls.push(
      wallFromPolyline(
        [portal.bounds[0], portal.bounds[portal.bounds.length - 1]],
        pixelsPerGrid,
        portal.battlemap_kind === 'window' ? 'window' : 'door',
        closed,
      ),
    );
  }

  return {
    version: 1,
    name: '导入的地图',
    width,
    height,
    background: image,
    backgroundOpacity: 1,
    grid: {
      type: 'square',
      hexOrientation: 'pointy',
      size: pixelsPerGrid,
      offsetX: 0,
      offsetY: 0,
      color: 'rgba(255,255,255,0.28)',
      visible: true,
    },
    rooms: [],
    walls,
    tokens: [],
    tiles: [],
    fog: {
      enabled: false,
      opacity: 0.88,
      revealed: [],
    },
    layers: DEFAULT_LAYERS(),
    lights: Array.isArray(raw.environment?.lights) ? raw.environment.lights : [],
    notes: [],
  };
}
