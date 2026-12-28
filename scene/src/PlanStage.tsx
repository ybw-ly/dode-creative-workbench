// Derived from Battlemap Studio CanvasStage.tsx
import {DeckFace} from './still/planDeck'
import {isDeck} from './still/deck'
import {cutDoor} from './doors'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import Konva from 'konva';
import {
  Circle,
  Group,
  Image as KonvaImage,
  Label,
  Layer,
  Line,
  Rect,
  Shape,
  Stage,
  Tag,
  Text,
} from 'react-konva';
import {
  buildWangMap,
  cellKey,
  cropForTile,
  HEX_DIRECTIONS,
  ORTHOGONAL_DIRECTIONS,
  WANG_DIRECTIONS,
} from './base/lib/autotile';
import {
  cellAt,
  cellCenter,
  cellsInRect,
  findNearestWall,
  gridLines,
  hexCorners,
  hexToPixel,
  measureCells,
  measureFeet,
  pixelToHex,
  snapPoint,
  type CellInfo,
} from './base/lib/grid';
import { makeId, useEditor } from './base/store';
import type {
  AssetRef,
  GridConfig,
  MapDoc,
  Room,
  TileItem,
  Token,
  Tool,
  Wall,
} from './base/types';

interface CanvasStageProps {
  stageRef: React.RefObject<Konva.Stage | null>;
}

const imageCache = new Map<string, HTMLImageElement>();

function useImageElement(src?: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(() =>
    src ? (imageCache.get(src) ?? null) : null,
  );

  useEffect(() => {
    if (!src) {
      setImage(null);
      return;
    }
    const cached = imageCache.get(src);
    if (cached) {
      setImage(cached);
      return;
    }

    let cancelled = false;
    const element = new Image();
    element.crossOrigin = 'anonymous';
    element.onload = () => {
      imageCache.set(src, element);
      if (!cancelled) setImage(element);
    };
    element.onerror = () => {
      if (!cancelled) setImage(null);
    };
    element.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return image;
}

function HexGrid({
  width,
  height,
  grid,
}: {
  width: number;
  height: number;
  grid: GridConfig;
}) {
  return (
    <Shape
      listening={false}
      stroke={grid.color}
      strokeWidth={1}
      strokeScaleEnabled={false}
      sceneFunc={(context, shape) => {
        const corners = [
          pixelToHex(0, 0, grid),
          pixelToHex(width, 0, grid),
          pixelToHex(0, height, grid),
          pixelToHex(width, height, grid),
        ];
        const qMin = Math.min(...corners.map((corner) => corner.q)) - 4;
        const qMax = Math.max(...corners.map((corner) => corner.q)) + 4;
        const rMin = Math.min(...corners.map((corner) => corner.r)) - 4;
        const rMax = Math.max(...corners.map((corner) => corner.r)) + 4;

        context.beginPath();
        for (let r = rMin; r <= rMax; r += 1) {
          for (let q = qMin; q <= qMax; q += 1) {
            const center = hexToPixel(q, r, grid);
            if (
              center.x < -grid.size ||
              center.x > width + grid.size ||
              center.y < -grid.size ||
              center.y > height + grid.size
            ) {
              continue;
            }
            const points = hexCorners(center.x, center.y, grid);
            context.moveTo(points[0].x, points[0].y);
            for (let index = 1; index < points.length; index += 1) {
              context.lineTo(points[index].x, points[index].y);
            }
            context.closePath();
          }
        }
        context.strokeShape(shape);
      }}
    />
  );
}

function TokenShape({
  token,
  selected,
  draggable,
  onSelect,
  onDragStart,
  onDragEnd,
}: {
  token: Token;
  selected: boolean;
  draggable: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragEnd: (x: number, y: number) => void;
}) {
  const image = useImageElement(token.image);
  const radius = token.radius;

  return (
    <Group
      x={token.x}
      y={token.y}
      draggable={draggable}
      onClick={(event) => {
        event.cancelBubble = true;
        onSelect();
      }}
      onTap={(event) => {
        event.cancelBubble = true;
        onSelect();
      }}
      onDragStart={onDragStart}
      onDragEnd={(event) => onDragEnd(event.target.x(), event.target.y())}
    >
      {image ? (
        <Group
          clipFunc={(context: Konva.Context) => {
            context.beginPath();
            context.arc(0, 0, radius, 0, Math.PI * 2);
            context.closePath();
          }}
        >
          <KonvaImage
            id={token.id}
            image={image}
            x={-radius}
            y={-radius}
            width={radius * 2}
            height={radius * 2}
          />
        </Group>
      ) : (
        <Circle
          id={token.id}
          radius={radius}
          fill={token.color}
          stroke={selected ? '#fbbf24' : '#0f172a'}
          strokeWidth={selected ? 4 : 2}
          strokeScaleEnabled={false}
          shadowColor="#000000"
          shadowBlur={8}
          shadowOpacity={0.35}
        />
      )}
      {image && selected && (
        <Circle
          radius={radius + 2}
          stroke="#fbbf24"
          strokeWidth={3}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      <Text
        text={token.label}
        x={-radius}
        y={-6}
        width={radius * 2}
        align="center"
        fontSize={Math.max(10, radius * 0.42)}
        fontStyle="bold"
        fill="#ffffff"
        listening={false}
        shadowColor="#000000"
        shadowBlur={4}
      />
    </Group>
  );
}

/** Cycle `torch-0..3`, `water-0..3`, `lava-0..3`, `cauldron-0..2`, `fireplace-0..2` frames. */
function animatedSrc(url: string, frame: number): string {
  const match = /^(.*\/(?:torch|water|lava|cauldron|fireplace)-)(\d+)(\.png)$/.exec(url);
  if (!match) return url;
  const count = /\/(?:cauldron|fireplace)-/.test(url) ? 3 : 4;
  return `${match[1]}${frame % count}${match[3]}`;
}

function TileShape({
  tile,
  selected,
  draggable,
  frame,
  onSelect,
  onDragStart,
  onDragEnd,
}: {
  tile: TileItem;
  selected: boolean;
  draggable: boolean;
  frame: number;
  onSelect: () => void;
  onDragStart: () => void;
  onDragEnd: (x: number, y: number) => void;
}) {
  const ext=(tile as any).m3;
  const ox=ext&&!ext.legacy?tile.width/2:0,oy=ext&&!ext.legacy?tile.height/2:0;
  const image = useImageElement(animatedSrc(tile.url, frame));
  if (!image) return null;

  return (
    <>
      <KonvaImage
        id={tile.id}
        image={image}
        x={tile.x+ox}
        y={tile.y+oy}
        offsetX={ox}
        offsetY={oy}
        width={tile.width}
        height={tile.height}
        crop={tile.crop}
        opacity={tile.opacity}
        rotation={tile.rotation ?? 0}
        flipX={tile.flipX ?? false}
        flipY={tile.flipY ?? false}
        draggable={draggable}
        onClick={(event) => {
          event.cancelBubble = true;
          onSelect();
        }}
        onTap={(event) => {
          event.cancelBubble = true;
          onSelect();
        }}
        onDragStart={onDragStart}
        onDragEnd={(event) => onDragEnd(event.target.x()-ox, event.target.y()-oy)}
      />
      {selected && (
        <Rect
          x={tile.x - 2}
          y={tile.y - 2}
          width={tile.width + 4}
          height={tile.height + 4}
          stroke="#fbbf24"
          strokeWidth={2}
          strokeScaleEnabled={false}
          dash={[5, 4]}
          listening={false}
        />
      )}
    </>
  );
}

export default function CanvasStage({ stageRef }: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 900, height: 640 });
  const [animFrame, setAnimFrame] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(
      () => setAnimFrame((value) => (value + 1) % 12),
      220,
    );
    return () => window.clearInterval(timer);
  }, []);

  const doc = useEditor((state) => state.doc);
  const tool = useEditor((state) => state.tool);
  const zoom = useEditor((state) => state.zoom);
  const pan = useEditor((state) => state.pan);
  const selectedId = useEditor((state) => state.selectedId);
  const activeAsset = useEditor((state) => state.activeAsset);
  const activeLayer = useEditor((state) => state.activeLayer);
  const fogBrushSize = useEditor((state) => state.fogBrushSize);
  const autotileEnabled = useEditor((state) => state.autotileEnabled);
  const brushMode = useEditor((state) => state.brushMode);
  const fitRequest = useEditor((state) => state.fitRequest);
  const setZoom = useEditor((state) => state.setZoom);
  const setPan = useEditor((state) => state.setPan);
  const setSelected = useEditor((state) => state.setSelected);
  const setTool = useEditor((state) => state.setTool);
  const setActiveAsset = useEditor((state) => state.setActiveAsset);
  const updateDoc = useEditor((state) => state.updateDoc);
  const pushHistory = useEditor((state) => state.pushHistory);
  const undo = useEditor((state) => state.undo);
  const redo = useEditor((state) => state.redo);

  const [draftRoom, setDraftRoom] = useState<Room | null>(null);
  const [draftWall, setDraftWall] = useState<number[]>([]);
  const draftWallRef = useRef<number[]>([]);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [hoverCell, setHoverCell] = useState<CellInfo | null>(null);
  const [measureStart, setMeasureStart] = useState<{ x: number; y: number } | null>(null);
  const [measureEnd, setMeasureEnd] = useState<{ x: number; y: number } | null>(null);
  const [draftFillRect, setDraftFillRect] = useState<{
    start: { x: number; y: number };
    end: { x: number; y: number };
  } | null>(null);
  const fillStartRef = useRef<{ x: number; y: number } | null>(null);
  const fillEndRef = useRef<{ x: number; y: number } | null>(null);
  const roomStart = useRef<{ x: number; y: number } | null>(null);
  const hasUserAdjusted = useRef(false);
  const lastDocKey = useRef('');
  const isPainting = useRef(false);
  const lastPaintCell = useRef('');
  const isFogging = useRef(false);
  const lastFogPoint = useRef<{ x: number; y: number } | null>(null);
  const isMeasuring = useRef(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () =>
      setSize({
        width: Math.max(200, element.clientWidth),
        height: Math.max(200, element.clientHeight),
      });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fitToScreen = useCallback(() => {
    if (size.width < 100 || size.height < 100) return;
    const padding = 48;
    const nextZoom = Math.max(
      0.05,
      Math.min(
        (size.width - padding) / doc.width,
        (size.height - padding) / doc.height,
        2,
      ),
    );
    setZoom(nextZoom);
    setPan({
      x: (size.width - doc.width * nextZoom) / 2,
      y: (size.height - doc.height * nextZoom) / 2,
    });
  }, [doc.height, doc.width, setPan, setZoom, size.height, size.width]);

  useEffect(() => {
    if (size.width < 100 || size.height < 100) return;
    if (!hasUserAdjusted.current) fitToScreen();
  }, [fitToScreen, size.height, size.width]);

  useEffect(() => {
    if (fitRequest > 0) {
      hasUserAdjusted.current = false;
      fitToScreen();
    }
  }, [fitRequest, fitToScreen]);

  useEffect(() => {
    const key = `${doc.width}x${doc.height}`;
    if (lastDocKey.current && lastDocKey.current !== key) {
      hasUserAdjusted.current = false;
      fitToScreen();
    }
    lastDocKey.current = key;
  }, [doc.height, doc.width, fitToScreen]);

  useEffect(() => {
    if (tool !== 'wall') {
      draftWallRef.current = [];
      setDraftWall([]);
      setHoverPoint(null);
    }
    if (tool !== 'room') {
      roomStart.current = null;
      setDraftRoom(null);
    }
    if (tool !== 'paint') {
      isPainting.current = false;
      lastPaintCell.current = '';
      fillStartRef.current = null;
      fillEndRef.current = null;
      setDraftFillRect(null);
      setHoverCell(null);
    }
    if (tool !== 'fog') {
      isFogging.current = false;
      lastFogPoint.current = null;
      setHoverPoint(null);
    }
    if (tool !== 'measure') {
      isMeasuring.current = false;
      setMeasureStart(null);
      setMeasureEnd(null);
    }
  }, [tool]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__battlemapStage = stageRef.current;
    }
  }, [stageRef]);

  const background = useImageElement(doc.background);
  const gridLineData = useMemo(
    () => gridLines(doc.width, doc.height, doc.grid),
    [doc.width, doc.height, doc.grid],
  );

  const pointer = (): { x: number; y: number } | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    return stage.getRelativePointerPosition();
  };

  const docPointFromClient = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    const element = containerRef.current;
    if (!stage || !element) return null;
    const rect = element.getBoundingClientRect();
    return stage
      .getAbsoluteTransform()
      .copy()
      .invert()
      .point({ x: clientX - rect.left, y: clientY - rect.top });
  };

  const deleteItem = (id: string) => {
    const m=(doc.tiles.find(t=>t.id===id) as any)?.m3;
    if(m || doc.layers.props.locked&&doc.tiles.some(t=>t.id===id&&t.layer==='props'))return;
    updateDoc((current) => ({
      ...current,
      rooms: current.rooms.filter((item) => item.id !== id),
      walls: current.walls.filter((item) => item.id !== id),
      tokens: current.tokens.filter((item) => item.id !== id),
      tiles: current.tiles.filter((item) => item.id !== id),
    }));
    setSelected(null);
  };

  const finishWall = () => {
    const points = draftWallRef.current;
    if (points.length >= 4) {
      const wall: Wall = {
        id: makeId('wall'),
        points: [...points],
        kind: 'wall',
        closed: true,
        blocksSight: true,
        blocksMovement: true,
        blocksLight: true,
      };
      updateDoc((current) => ({ ...current, walls: [...current.walls, wall] }));
    }
    draftWallRef.current = [];
    setDraftWall([]);
    setHoverPoint(null);
  };

  const insideDoc = (cell: CellInfo): boolean =>
    cell.centerX >= 0 &&
    cell.centerX <= doc.width &&
    cell.centerY >= 0 &&
    cell.centerY <= doc.height;

  const isAutotileAsset = (asset: AssetRef): boolean =>
    autotileEnabled &&
    doc.grid.type === 'square' &&
    Boolean(asset.tilesetId) &&
    (asset.wangTiles?.length ?? 0) > 0;

  const buildLayerTileMap = (
    current: MapDoc,
    layer: 'terrain' | 'props',
  ): Map<string, TileItem> => {
    const map = new Map<string, TileItem>();
    for (const tile of current.tiles) {
      if (tile.layer !== layer || tile.m3) continue;
      const cell = cellAt(
        tile.x + tile.width / 2,
        tile.y + tile.height / 2,
        current.grid,
      );
      map.set(cellKey(cell.col, cell.row), tile);
    }
    return map;
  };

  /** Stable per-cell hash so a map keeps its texture variety across reloads. */
  const hashCell = (seed: string, cell: CellInfo): number => {
    let h = 0x9e3779b9;
    for (let index = 0; index < seed.length; index += 1) {
      h = Math.imul(h ^ seed.charCodeAt(index), 0x85ebca6b);
    }
    h = Math.imul(h ^ (cell.col + 4096), 0xc2b2ae35);
    h = Math.imul(h ^ (cell.row + 4096), 0x27d4eb2f);
    h ^= h >>> 15;
    return h >>> 0;
  };

  const cellHash = (asset: AssetRef, cell: CellInfo): number =>
    hashCell(asset.id, cell);

  const makeFixedTile = (
    asset: AssetRef,
    cell: CellInfo,
    layer: 'terrain' | 'props',
    existing?: TileItem,
  ): TileItem => {
    // Terrain and tilesheet crops fill one cell. Multi-cell props (landmarks,
    // walls, fences, trees) keep their native pixel size and snap to the
    // cursor cell instead of being shrunk into a single 64px square.
    const isProp = layer === 'props' && !asset.crop;
    const nativeProp = isProp &&
      (asset.width > cell.width || asset.height > cell.height);
    let width = cell.width;
    let height = cell.height;
    if (isProp) {
      if (nativeProp) {
        width = asset.width;
        height = asset.height;
      } else {
        // Small stamps keep their aspect ratio and fill one cell.
        const scale = Math.min(cell.width / asset.width, cell.height / asset.height);
        width = asset.width * scale;
        height = asset.height * scale;
      }
    }

    const seed = cellHash(asset, cell);
    let crop = asset.crop;
    if (
      asset.randomVariants &&
      (asset.variantTiles?.length ?? 0) > 0 &&
      asset.tilesetColumns
    ) {
      const pool = asset.variantTiles as number[];
      const index = pool[seed % pool.length];
      crop = cropForTile(index, asset.tilesetColumns, asset.width, asset.height);
    }

    // Mirrored floor cells read as different tiles and hide the 64px repeat.
    const mirrorFloor = layer === 'terrain' && asset.tileKind === 'floor';

    return {
      id: existing?.id ?? makeId('tile'),
      assetId: asset.id,
      name: asset.name,
      url: asset.url,
      x: nativeProp ? cell.x : cell.centerX - width / 2,
      y: nativeProp ? cell.y : cell.centerY - height / 2,
      width,
      height,
      crop,
      layer,
      opacity: existing?.opacity ?? 1,
      flipX: mirrorFloor ? Boolean(seed & 1) : false,
      flipY: mirrorFloor ? Boolean(seed & 2) : false,
    };
  };

  const applyTiles = (
    cells: CellInfo[],
    asset: AssetRef,
    layer: 'terrain' | 'props',
    history: boolean,
  ) => {
    if (cells.length === 0 || doc.layers[layer].locked) return;

    updateDoc((current) => {
      const layerTiles = buildLayerTileMap(current, layer);
      const autotile = isAutotileAsset(asset);

      if (autotile) {
        const tilesetId = asset.tilesetId as string;
        const wangMap = buildWangMap(
          tilesetId,
          asset.wangTiles ?? [],
          asset.edgeOnly ?? false,
        );
        const columns = asset.tilesetColumns ?? 8;

        for (const cell of cells) {
          if (!insideDoc(cell)) continue;
          const key = cellKey(cell.col, cell.row);
          const existing = layerTiles.get(key);
          layerTiles.set(key, {
            id: existing?.id ?? makeId('tile'),
            assetId: tilesetId,
            name: asset.name,
            url: asset.url,
            x: cell.x,
            y: cell.y,
            width: cell.width,
            height: cell.height,
            layer,
            opacity: existing?.opacity ?? 1,
            autotileTilesetId: tilesetId,
          });
        }

        for (const [key, tile] of layerTiles) {
          if (tile.autotileTilesetId !== tilesetId) continue;
          const cell = cellAt(
            tile.x + tile.width / 2,
            tile.y + tile.height / 2,
            current.grid,
          );
          let mask = 0;
          for (const direction of WANG_DIRECTIONS) {
            const neighbor = layerTiles.get(
              cellKey(cell.col + direction.dCol, cell.row + direction.dRow),
            );
            if (neighbor?.autotileTilesetId === tilesetId) {
              mask |= direction.bit;
            }
          }
          const tileId = wangMap.byMask.get(mask) ?? 0;
          // Only fully surrounded interior tiles may be mirrored: flipping an
          // edge tile would move its border to the wrong side.
          const interior = mask === 0xff;
          const seed = hashCell(tilesetId, cell);
          layerTiles.set(key, {
            ...tile,
            crop: cropForTile(tileId, columns, asset.width, asset.height),
            flipX: interior ? Boolean(seed & 1) : false,
            flipY: interior ? Boolean(seed & 2) : false,
          });
        }
      } else {
        for (const cell of cells) {
          if (!insideDoc(cell)) continue;
          const key = cellKey(cell.col, cell.row);
          layerTiles.set(
            key,
            makeFixedTile(asset, cell, layer, layerTiles.get(key)),
          );
        }
      }

      return {
        ...current,
        tiles: [
          ...current.tiles.filter((tile) => tile.layer !== layer || tile.m3),
          ...layerTiles.values(),
        ],
      };
    }, history);
  };

  const paintAt = (
    asset: AssetRef,
    position: { x: number; y: number },
    layer: 'terrain' | 'props',
    history: boolean,
  ) => {
    if (doc.layers[layer].locked) return;
    const cell = cellAt(position.x, position.y, doc.grid);
    const key = `${layer}:${cell.col},${cell.row}`;
    if (lastPaintCell.current === key) return;
    lastPaintCell.current = key;
    applyTiles([cell], asset, layer, history);
  };

  const collectFloodCells = (
    start: CellInfo,
    layer: 'terrain' | 'props',
  ): CellInfo[] => {
    if (!insideDoc(start)) return [];
    const layerTiles = buildLayerTileMap(doc, layer);
    const startTile = layerTiles.get(cellKey(start.col, start.row));
    const targetKey = startTile?.autotileTilesetId
      ? `auto:${startTile.autotileTilesetId}`
      : startTile
        ? `fixed:${startTile.assetId}`
        : null;

    const visited = new Set<string>();
    const queue: CellInfo[] = [start];
    const result: CellInfo[] = [];

    while (queue.length > 0 && result.length < 5000) {
      const cell = queue.shift();
      if (!cell) break;
      const key = cellKey(cell.col, cell.row);
      if (visited.has(key)) continue;
      visited.add(key);
      if (!insideDoc(cell)) continue;

      const tile = layerTiles.get(key);
      const tileKey = tile?.autotileTilesetId
        ? `auto:${tile.autotileTilesetId}`
        : tile
          ? `fixed:${tile.assetId}`
          : null;
      if (tileKey !== targetKey) continue;
      result.push(cell);

      if (doc.grid.type === 'hex') {
        for (const direction of HEX_DIRECTIONS) {
          const center = hexToPixel(
            cell.col + direction.dQ,
            cell.row + direction.dR,
            doc.grid,
          );
          queue.push(cellAt(center.x, center.y, doc.grid));
        }
      } else {
        for (const direction of ORTHOGONAL_DIRECTIONS) {
          queue.push(
            cellAt(
              cell.centerX + direction.dCol * doc.grid.size,
              cell.centerY + direction.dRow * doc.grid.size,
              doc.grid,
            ),
          );
        }
      }
    }

    return result;
  };

  const collectRectCells = (
    start: { x: number; y: number },
    end: { x: number; y: number },
  ): CellInfo[] => cellsInRect(start, end, doc.grid).filter(insideDoc);

  const addFog = (position: { x: number; y: number }) => {
    if (doc.layers.fog.locked) return;
    updateDoc(
      (current) => ({
        ...current,
        fog: {
          ...current.fog,
          enabled: true,
          revealed: [
            ...current.fog.revealed,
            { x: position.x, y: position.y, radius: fogBrushSize },
          ],
        },
      }),
      false,
    );
    lastFogPoint.current = position;
  };

  const handleWheel = (event: Konva.KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    hasUserAdjusted.current = true;

    const scaleBy = 1.08;
    const oldScale = zoom;
    const screenPointer = stage.getPointerPosition();
    if (!screenPointer) return;

    const pointTo = {
      x: (screenPointer.x - pan.x) / oldScale,
      y: (screenPointer.y - pan.y) / oldScale,
    };

    const direction = event.evt.deltaY > 0 ? -1 : 1;
    const newScale = Math.min(
      5,
      Math.max(0.1, direction > 0 ? oldScale * scaleBy : oldScale / scaleBy),
    );

    setZoom(newScale);
    setPan({
      x: screenPointer.x - pointTo.x * newScale,
      y: screenPointer.y - pointTo.y * newScale,
    });
  };

  const handleMouseDown = (event: Konva.KonvaEventObject<MouseEvent>) => {
    if (event.evt.button !== 0) return;
    const position = pointer();
    if (!position) return;
    const stage = stageRef.current;
    const clickedEmpty = event.target === stage;

    if (tool === 'select') {
      if (clickedEmpty) setSelected(null);
      return;
    }
    if (tool === 'pan') return;

    if (tool === 'room') {
      if (doc.layers.terrain.locked) return;
      const start = snapPoint(position.x, position.y, doc.grid);
      roomStart.current = start;
      setDraftRoom({
        id: 'draft',
        x: start.x,
        y: start.y,
        width: 0,
        height: 0,
        fill: 'rgba(201,162,39,0.22)',
        stroke: '#c9a227',
      });
      return;
    }

    if (tool === 'wall') {
      if (doc.layers.walls.locked) return;
      const point = snapPoint(position.x, position.y, doc.grid);
      const previous = draftWallRef.current;
      if (previous.length >= 2) {
        const lastX = previous[previous.length - 2];
        const lastY = previous[previous.length - 1];
        if (Math.abs(lastX - point.x) < 0.5 && Math.abs(lastY - point.y) < 0.5) return;
      }
      const next = [...previous, point.x, point.y];
      draftWallRef.current = next;
      setDraftWall(next);
      return;
    }

    if (tool === 'door') {
      if (doc.layers.walls.locked) return;
      const wall = findNearestWall(doc.walls, position.x, position.y, 24);
      if (wall) {
        updateDoc((current) => ({
          ...current,
          walls: current.walls.flatMap((item) => item.id===wall.id?cutDoor(item,position,doc.grid):[item]),
        }));
      }
      return;
    }

    if (tool === 'token') {
      if (doc.layers.tokens.locked) return;
      const cell = cellAt(position.x, position.y, doc.grid);
      const token: Token = {
        id: makeId('token'),
        x: cell.centerX,
        y: cell.centerY,
        radius: Math.max(12, Math.min(cell.width, cell.height) * 0.38),
        color: '#ef4444',
        label: `单位 ${doc.tokens.length + 1}`,
        rotation: 0,
      };
      updateDoc((current) => ({ ...current, tokens: [...current.tokens, token] }));
      setSelected(token.id);
      return;
    }

    if (tool === 'paint') {
      if (!activeAsset) return;

      if (brushMode === 'rect') {
        if (doc.layers[activeLayer].locked) return;
        fillStartRef.current = position;
        fillEndRef.current = position;
        setDraftFillRect({ start: position, end: position });
        return;
      }

      if (brushMode === 'bucket') {
        if (doc.layers[activeLayer].locked) return;
        const cell = cellAt(position.x, position.y, doc.grid);
        if (!insideDoc(cell)) return;
        const cells = collectFloodCells(cell, activeLayer);
        if (cells.length > 0) {
          pushHistory();
          applyTiles(cells, activeAsset, activeLayer, false);
        }
        return;
      }

      lastPaintCell.current = '';
      isPainting.current = true;
      paintAt(activeAsset, position, activeLayer, true);
      return;
    }

    if (tool === 'fog') {
      if (doc.layers.fog.locked) return;
      pushHistory();
      isFogging.current = true;
      lastFogPoint.current = null;
      addFog(position);
      return;
    }

    if (tool === 'measure') {
      const point = cellCenter(position.x, position.y, doc.grid);
      setMeasureStart(point);
      setMeasureEnd(point);
      isMeasuring.current = true;
      return;
    }

    if (tool === 'erase') {
      const screenPointer = stage?.getPointerPosition();
      const shape = stage && screenPointer ? stage.getIntersection(screenPointer) : null;
      const id = shape?.id();
      if (id) deleteItem(id);
    }
  };

  const handleMouseMove = () => {
    const position = pointer();
    if (!position) return;

    if (tool === 'room' && roomStart.current) {
      const point = snapPoint(position.x, position.y, doc.grid);
      const start = roomStart.current;
      setDraftRoom({
        id: 'draft',
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
        width: Math.abs(point.x - start.x),
        height: Math.abs(point.y - start.y),
        fill: 'rgba(201,162,39,0.22)',
        stroke: '#c9a227',
      });
      return;
    }

    if (tool === 'wall' && draftWall.length >= 2) {
      setHoverPoint(snapPoint(position.x, position.y, doc.grid));
      return;
    }

    if (tool === 'paint') {
      const cell = cellAt(position.x, position.y, doc.grid);
      setHoverCell(cell);

      if (brushMode === 'rect' && fillStartRef.current) {
        fillEndRef.current = position;
        setDraftFillRect({ start: fillStartRef.current, end: position });
        return;
      }

      if (brushMode === 'single' && isPainting.current && activeAsset) {
        paintAt(activeAsset, position, activeLayer, false);
      }
      return;
    }

    if (tool === 'fog') {
      setHoverPoint(position);
      if (isFogging.current) {
        const last = lastFogPoint.current;
        if (!last || Math.hypot(position.x - last.x, position.y - last.y) > fogBrushSize / 3) {
          addFog(position);
        }
      }
      return;
    }

    if (tool === 'measure' && isMeasuring.current) {
      setMeasureEnd(cellCenter(position.x, position.y, doc.grid));
    }
  };

  const handleMouseUp = () => {
    if (isPainting.current) {
      isPainting.current = false;
      lastPaintCell.current = '';
    }
    if (isFogging.current) {
      isFogging.current = false;
      lastFogPoint.current = null;
    }
    if (isMeasuring.current) {
      isMeasuring.current = false;
    }

    if (tool === 'paint' && brushMode === 'rect' && fillStartRef.current) {
      const start = fillStartRef.current;
      const end = fillEndRef.current ?? start;
      fillStartRef.current = null;
      fillEndRef.current = null;
      setDraftFillRect(null);

      if (activeAsset && !doc.layers[activeLayer].locked) {
        const cells = collectRectCells(start, end);
        if (cells.length > 0) {
          pushHistory();
          applyTiles(cells, activeAsset, activeLayer, false);
        }
      }
      return;
    }

    if (tool !== 'room' || !roomStart.current) return;
    const position = pointer();
    const start = roomStart.current;
    roomStart.current = null;
    setDraftRoom(null);
    if (!position || doc.layers.terrain.locked) return;

    const point = snapPoint(position.x, position.y, doc.grid);
    const room: Room = {
      id: makeId('room'),
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
      fill: 'rgba(201,162,39,0.22)',
      stroke: '#c9a227',
      label: '',
    };

    if (room.width >= doc.grid.size * 0.4 && room.height >= doc.grid.size * 0.4) {
      updateDoc((current) => ({ ...current, rooms: [...current.rooms, room] }));
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData('application/x-battlemap-asset');
    if (!raw || !(event.dataTransfer.types.includes('application/x-battlemap-asset'))) return;
    if (!useEditor.getState().activeAsset) return;
    try {
      const asset = JSON.parse(raw) as AssetRef;
      const point = docPointFromClient(event.clientX, event.clientY);
      if (!point) return;
      const layer = asset.layer ?? useEditor.getState().activeLayer;
      if (useEditor.getState().doc.layers[layer].locked) return;
      if (useEditor.getState().activeLayer !== layer) {
        useEditor.getState().setActiveLayer(layer);
      }
      lastPaintCell.current = '';
      pushHistory();
      paintAt(asset, point, layer, false);
      setActiveAsset(asset);
      setTool('paint');
    } catch {
      // Ignore malformed drag payloads.
    }
  };

  const handleMouseLeave = () => {
    isPainting.current = false;
    isFogging.current = false;
    isMeasuring.current = false;
    lastPaintCell.current = '';
    lastFogPoint.current = null;
    fillStartRef.current = null;
    fillEndRef.current = null;
    setDraftFillRect(null);
    setHoverCell(null);
    setHoverPoint(null);
  };

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTyping(event.target) || document.querySelector('dialog[open],.shade') || !containerRef.current?.getClientRects().length) return;

      if (event.code === 'Space') {
        setSpaceDown(true);
        event.preventDefault();
      }
      if (event.key === 'Escape') {
        draftWallRef.current = [];
        setDraftWall([]);
        setDraftRoom(null);
        setHoverPoint(null);
        setHoverCell(null);
        fillStartRef.current = null;
        fillEndRef.current = null;
        setDraftFillRect(null);
        setMeasureStart(null);
        setMeasureEnd(null);
        roomStart.current = null;
        isMeasuring.current = false;
        setSelected(null);
      }
      if (event.key === 'Enter' && tool === 'wall') {
        event.preventDefault();
        finishWall();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedId) {
          event.preventDefault();
          deleteItem(selectedId);
        }
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const shortcuts: Record<string, Tool> = {
          v: 'select',
          h: 'pan',
          r: 'room',
          w: 'wall',
          d: 'door',
          t: 'token',
          b: 'paint',
          f: 'fog',
          m: 'measure',
          e: 'erase',
        };
        const nextTool = ['b','f'].includes(event.key.toLowerCase())?undefined:shortcuts[event.key.toLowerCase()];
        if (nextTool) setTool(nextTool);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceDown(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [deleteItem, draftWall, redo, selectedId, setSelected, setTool, tool, undo]);

  const cursor =
    tool === 'pan' ? (spaceDown ? 'grabbing' : 'grab') : tool === 'select' ? 'default' : 'crosshair';

  const measureLabel =
    measureStart && measureEnd
      ? `${measureCells(measureStart, measureEnd, doc.grid)} 格 · ${measureFeet(
          measureStart,
          measureEnd,
          doc.grid,
        )} 尺`
      : '';

  const measureMid =
    measureStart && measureEnd
      ? {
          x: (measureStart.x + measureEnd.x) / 2,
          y: (measureStart.y + measureEnd.y) / 2,
        }
      : null;

  const terrainTiles = doc.tiles.filter((tile) => tile.layer === 'terrain' && !(tile as any).m3?.hidden);
  const propTiles = doc.tiles.filter((tile) => tile.layer === 'props' && !(tile as any).m3?.hidden);

  return (
    <div
      className="canvas-wrap"
      ref={containerRef}
      style={{ cursor }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseLeave={handleMouseLeave}
    >
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        scaleX={zoom}
        scaleY={zoom}
        x={pan.x}
        y={pan.y}
        draggable={tool === 'pan' || spaceDown}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDblClick={() => {
          if (tool === 'wall') finishWall();
        }}
        onDragEnd={(event) => {
          hasUserAdjusted.current = true;
          setPan({ x: event.target.x(), y: event.target.y() });
        }}
        onContextMenu={(event) => event.evt.preventDefault()}
      >
        <Layer><Group listening={false}>
          <Rect x={0} y={0} width={doc.width} height={doc.height} fill="#293440" />
          {background && (
            <KonvaImage
              image={background}
              x={0}
              y={0}
              width={doc.width}
              height={doc.height}
              opacity={doc.backgroundOpacity}
            />
          )}
          <Rect
            x={0}
            y={0}
            width={doc.width}
            height={doc.height}
            stroke="#334155"
            strokeWidth={2}
            strokeScaleEnabled={false}
          />
        </Group>
        <Group
          listening={!doc.layers.terrain.locked}
          imageSmoothingEnabled={!['pixel', 'forge', 'forge32', 'fantasy-town'].includes(doc.theme ?? '')}
        >
          <Group
            visible={doc.layers.terrain.visible}
            opacity={doc.layers.terrain.opacity}
          >
            {doc.rooms.map((room) => (
              <Group key={room.id}>
                <Rect
                  id={room.id}
                  x={room.x}
                  y={room.y}
                  width={room.width}
                  height={room.height}
                  fill={room.fill}
                  stroke={selectedId === room.id ? '#fbbf24' : ['water','meadow','soil','sand','rock'].includes(room.deck?.type)?undefined:room.stroke}
                  strokeWidth={selectedId === room.id ? 4 : 2}
                  strokeScaleEnabled={false}
                  onClick={(event) => {
                    event.cancelBubble = true;
                    setSelected(room.id);
                  }}
                  onTap={(event) => {
                    event.cancelBubble = true;
                    setSelected(room.id);
                  }}
                />
                {isDeck(room)&&<DeckFace room={room} step={doc.grid.size} doc={doc}/>}
                {room.label && (
                  <Text
                    text={room.label}
                    x={room.x + 8}
                    y={room.y + 8}
                    fontSize={14}
                    fill="#f8fafc"
                    listening={false}
                    shadowColor="#000000"
                    shadowBlur={3}
                  />
                )}
              </Group>
            ))}
            {terrainTiles.map((tile) => (
              <TileShape
                key={tile.id}
                tile={tile}
                selected={selectedId === tile.id}
                draggable={tool === 'select' && !doc.layers.terrain.locked}
                frame={animFrame}
                onSelect={() => setSelected(tile.id)}
                onDragStart={pushHistory}
                onDragEnd={(x, y) => {
                  const cell = cellAt(x + tile.width / 2, y + tile.height / 2, doc.grid);
                  updateDoc(
                    (current) => ({
                      ...current,
                      tiles: current.tiles.map((item) =>
                        item.id === tile.id
                          ? {
                              ...item,
                              x: cell.centerX - item.width / 2,
                              y: cell.centerY - item.height / 2,
                            }
                          : item,
                      ),
                    }),
                    false,
                  );
                }}
              />
            ))}
          </Group>
          <Group listening={false}>
          {doc.grid.visible &&
            (doc.grid.type === 'hex' ? (
              <HexGrid width={doc.width} height={doc.height} grid={doc.grid} />
            ) : (
              gridLineData.map((points, index) => (
                <Line
                  key={`grid_${index}`}
                  points={points}
                  stroke={doc.grid.color}
                  strokeWidth={1}
                  strokeScaleEnabled={false}
                />
              ))
            ))}
          </Group>
        </Group></Layer>

        <Layer
          listening={!doc.layers.props.locked}
          imageSmoothingEnabled={!['pixel', 'forge', 'forge32', 'fantasy-town'].includes(doc.theme ?? '')}
        >
          <Group visible={doc.layers.props.visible} opacity={doc.layers.props.opacity}>
            {propTiles.map((tile) => (
              <TileShape
                key={tile.id}
                tile={tile}
                selected={selectedId === tile.id}
                draggable={tool === 'select' && !doc.layers.props.locked && !(tile as any).m3?.lock && !(tile as any).m3?.group}
                frame={animFrame}
                onSelect={() => setSelected(tile.id)}
                onDragStart={pushHistory}
                onDragEnd={(x, y) => {
                  const cell = cellAt(x + tile.width / 2, y + tile.height / 2, doc.grid);
                  updateDoc(
                    (current) => ({
                      ...current,
                      tiles: current.tiles.map((item) =>
                        item.id === tile.id
                          ? {
                              ...item,
                              x: cell.centerX - item.width / 2,
                              y: cell.centerY - item.height / 2,
                            }
                          : item,
                      ),
                    }),
                    false,
                  );
                }}
              />
            ))}
          </Group>
        </Layer>

        <Layer><Group listening={!doc.layers.walls.locked}>
          <Group visible={doc.layers.walls.visible} opacity={doc.layers.walls.opacity}>
            {doc.walls.map((wall) => {
              const selected = selectedId === wall.id;
              const stroke =
                wall.kind === 'door'
                  ? '#38bdf8'
                  : wall.kind === 'window'
                    ? '#a78bfa'
                    : '#ef4444';
              return (
                <Group key={wall.id}>
                  <Line
                    id={wall.id}
                    points={wall.points}
                    stroke={selected ? '#fbbf24' : stroke}
                    strokeWidth={selected ? 6 : 4}
                    strokeScaleEnabled={false}
                    dash={
                      wall.kind === 'door'
                        ? [10, 6]
                        : wall.kind === 'window'
                          ? [3, 7]
                          : undefined
                    }
                    lineCap="round"
                    lineJoin="round"
                    hitStrokeWidth={16}
                    onClick={(event) => {
                      event.cancelBubble = true;
                      setSelected(wall.id);
                    }}
                    onTap={(event) => {
                      event.cancelBubble = true;
                      setSelected(wall.id);
                    }}
                  />
                  {wall.kind !== 'wall' && wall.points.length >= 4 && (
                    <Circle
                      x={wall.points[0]}
                      y={wall.points[1]}
                      radius={4}
                      fill={stroke}
                      listening={false}
                    />
                  )}
                </Group>
              );
            })}
          </Group>
        </Group>
          <Group listening={!doc.layers.tokens.locked}>
          <Group visible={doc.layers.tokens.visible} opacity={doc.layers.tokens.opacity}>
            {doc.tokens.map((token) => (
              <TokenShape
                key={token.id}
                token={token}
                selected={selectedId === token.id}
                draggable={tool === 'select' && !doc.layers.tokens.locked}
                onSelect={() => setSelected(token.id)}
                onDragStart={pushHistory}
                onDragEnd={(x, y) => {
                  const cell = cellAt(x, y, doc.grid);
                  updateDoc(
                    (current) => ({
                      ...current,
                      tokens: current.tokens.map((item) =>
                        item.id === token.id
                          ? { ...item, x: cell.centerX, y: cell.centerY }
                          : item,
                      ),
                    }),
                    false,
                  );
                }}
              />
            ))}
          </Group>
        </Group></Layer>

        {doc.layers.fog.visible && doc.fog.enabled && (
          <Layer listening={false}>
            <Rect
              x={0}
              y={0}
              width={doc.width}
              height={doc.height}
              fill={`rgba(2, 6, 23, ${doc.fog.opacity * doc.layers.fog.opacity})`}
            />
            {doc.fog.revealed.map((circle, index) => (
              <Circle
                key={`fog_${index}`}
                x={circle.x}
                y={circle.y}
                radius={circle.radius}
                fill="#000000"
                globalCompositeOperation="destination-out"
              />
            ))}
          </Layer>
        )}

        <Layer listening={false}>
          {draftRoom && (
            <Rect
              x={draftRoom.x}
              y={draftRoom.y}
              width={draftRoom.width}
              height={draftRoom.height}
              fill={draftRoom.fill}
              stroke={draftRoom.stroke}
              strokeWidth={2}
              strokeScaleEnabled={false}
              dash={[6, 4]}
            />
          )}

          {draftWall.length >= 2 && (
            <>
              <Line
                points={draftWall}
                stroke="#fbbf24"
                strokeWidth={4}
                strokeScaleEnabled={false}
                lineCap="round"
              />
              {hoverPoint && (
                <Line
                  points={[
                    draftWall[draftWall.length - 2],
                    draftWall[draftWall.length - 1],
                    hoverPoint.x,
                    hoverPoint.y,
                  ]}
                  stroke="#fbbf24"
                  strokeWidth={2}
                  strokeScaleEnabled={false}
                  dash={[6, 6]}
                />
              )}
              {Array.from({ length: draftWall.length / 2 }).map((_, index) => (
                <Circle
                  key={`wall_point_${index}`}
                  x={draftWall[index * 2]}
                  y={draftWall[index * 2 + 1]}
                  radius={4}
                  fill="#fbbf24"
                />
              ))}
            </>
          )}

          {draftFillRect && (
            <Rect
              x={Math.min(draftFillRect.start.x, draftFillRect.end.x)}
              y={Math.min(draftFillRect.start.y, draftFillRect.end.y)}
              width={Math.abs(draftFillRect.start.x - draftFillRect.end.x)}
              height={Math.abs(draftFillRect.start.y - draftFillRect.end.y)}
              fill="rgba(56, 189, 248, 0.08)"
              stroke="#38bdf8"
              strokeWidth={2}
              strokeScaleEnabled={false}
              dash={[6, 4]}
            />
          )}

          {tool === 'paint' && hoverCell && (
            doc.grid.type === 'hex' ? (
              <Line
                points={hexCorners(hoverCell.centerX, hoverCell.centerY, doc.grid).flatMap(
                  (point) => [point.x, point.y],
                )}
                closed
                stroke="#38bdf8"
                strokeWidth={2}
                strokeScaleEnabled={false}
                dash={[6, 4]}
              />
            ) : (
              <Rect
                x={hoverCell.x}
                y={hoverCell.y}
                width={hoverCell.width}
                height={hoverCell.height}
                stroke="#38bdf8"
                strokeWidth={2}
                strokeScaleEnabled={false}
                dash={[6, 4]}
              />
            )
          )}

          {tool === 'fog' && hoverPoint && (
            <Circle
              x={hoverPoint.x}
              y={hoverPoint.y}
              radius={fogBrushSize}
              stroke="#38bdf8"
              strokeWidth={2}
              strokeScaleEnabled={false}
              dash={[8, 6]}
            />
          )}

          {measureStart && measureEnd && measureMid && (
            <>
              <Line
                points={[measureStart.x, measureStart.y, measureEnd.x, measureEnd.y]}
                stroke="#fbbf24"
                strokeWidth={2}
                strokeScaleEnabled={false}
                dash={[8, 6]}
              />
              <Circle x={measureStart.x} y={measureStart.y} radius={4} fill="#fbbf24" />
              <Circle x={measureEnd.x} y={measureEnd.y} radius={4} fill="#fbbf24" />
              <Label x={measureMid.x + 10} y={measureMid.y - 34}>
                <Tag fill="#fbbf24" cornerRadius={6} />
                <Text text={measureLabel} fontSize={13} fill="#293440" padding={6} />
              </Label>
            </>
          )}
        </Layer>
      </Stage>
    </div>
  );
}
