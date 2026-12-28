import { create } from 'zustand';
import {
  DEFAULT_DOC,
  normalizeDoc,
  type AssetRef,
  type BrushMode,
  type MapDoc,
  type Tool,
} from './types';

const clone = <T,>(value: T): T => structuredClone(value);

const HISTORY_LIMIT = 50;

interface EditorState {
  doc: MapDoc;
  tool: Tool;
  zoom: number;
  pan: { x: number; y: number };
  selectedId: string | null;
  activeAsset: AssetRef | null;
  activeLayer: 'terrain' | 'props';
  fogBrushSize: number;
  autotileEnabled: boolean;
  brushMode: BrushMode;
  past: MapDoc[];
  future: MapDoc[];
  fitRequest: number;
  setTool: (tool: Tool) => void;
  setActiveAsset: (asset: AssetRef | null) => void;
  setActiveLayer: (layer: 'terrain' | 'props') => void;
  setFogBrushSize: (size: number) => void;
  setAutotileEnabled: (enabled: boolean) => void;
  setBrushMode: (mode: BrushMode) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  setSelected: (id: string | null) => void;
  requestFit: () => void;
  updateDoc: (updater: (doc: MapDoc) => MapDoc, history?: boolean) => void;
  replaceDoc: (doc: MapDoc, history?: boolean) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  newDoc: () => void;
}

export const useEditor = create<EditorState>((set) => ({
  doc: DEFAULT_DOC(),
  tool: 'select',
  zoom: 1,
  pan: { x: 0, y: 0 },
  selectedId: null,
  activeAsset: null,
  activeLayer: 'terrain',
  fogBrushSize: 96,
  autotileEnabled: true,
  brushMode: 'single',
  past: [],
  future: [],
  fitRequest: 0,

  setTool: (tool) => set({ tool, selectedId: null }),
  setActiveAsset: (activeAsset) => set({ activeAsset }),
  setActiveLayer: (activeLayer) => set({ activeLayer }),
  setFogBrushSize: (fogBrushSize) => set({ fogBrushSize }),
  setAutotileEnabled: (autotileEnabled) => set({ autotileEnabled }),
  setBrushMode: (brushMode) => set({ brushMode }),
  setZoom: (zoom) => set({ zoom }),
  setPan: (pan) => set({ pan }),
  setSelected: (selectedId) => set({ selectedId }),

  requestFit: () => set((state) => ({ fitRequest: state.fitRequest + 1 })),

  updateDoc: (updater, history = true) =>
    set((state) => {
      const next = updater(state.doc);
      if (next === state.doc) return state;
      return {
        doc: next,
        past: history
          ? [...state.past.slice(-(HISTORY_LIMIT - 1)), clone(state.doc)]
          : state.past,
        future: history ? [] : state.future,
      };
    }),

  replaceDoc: (doc, history = true) =>
    set((state) => ({
      doc: normalizeDoc(doc),
      past: history
        ? [...state.past.slice(-(HISTORY_LIMIT - 1)), clone(state.doc)]
        : state.past,
      future: history ? [] : state.future,
      selectedId: null,
    })),

  pushHistory: () =>
    set((state) => ({
      past: [...state.past.slice(-(HISTORY_LIMIT - 1)), clone(state.doc)],
      future: [],
    })),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        doc: previous,
        past: state.past.slice(0, -1),
        future: [clone(state.doc), ...state.future].slice(0, HISTORY_LIMIT),
        selectedId: null,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        doc: next,
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), clone(state.doc)],
        future: state.future.slice(1),
        selectedId: null,
      };
    }),

  newDoc: () =>
    set((state) => ({
      doc: DEFAULT_DOC(),
      past: [...state.past.slice(-(HISTORY_LIMIT - 1)), clone(state.doc)],
      future: [],
      selectedId: null,
      activeAsset: null,
      activeLayer: 'terrain',
      autotileEnabled: true,
      brushMode: 'single',
      zoom: 1,
      pan: { x: 0, y: 0 },
    })),
}));

export const makeId = (prefix: string): string => {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
};
