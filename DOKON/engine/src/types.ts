import { CharSpec } from './character/spec';
import { Beat, Cue } from './character/solve';
import { LocSpec } from './locations/Location';

export type Word = { w: string; s: number; e: number; kw?: boolean };
export type Cam = { x?: number; y?: number; zoom?: number; rot?: number };
export type CamSpec = { move?: string; amount?: number; from?: Cam; to?: Cam; ease?: string; follow?: string; hand?: number; zoom?: number; dof?: number };
export type CastEntry = {
  char: string; x: number; depth?: number; scale?: number; yaw?: number;
  path?: { t: number; x: number; depth?: number; ease?: string }[];
  beats: Beat[];
  chair?: boolean; speaker?: boolean; glow?: boolean;
};
export type PropSpec = { type: string; x: number; y?: number; scale?: number; rot?: number; text?: string; color?: string; layer?: 'mid' | 'front'; at?: number; dur?: number };
export type OverlaySpec = { type: string; at: number; dur: number; [k: string]: any };
export type FxSpec = { type: string; at?: number; dur?: number; [k: string]: any };
export type SceneJSON = {
  id: string; start: number; end: number;
  location: LocSpec;
  camera?: CamSpec;
  cast?: CastEntry[];
  props?: PropSpec[];
  overlays?: OverlaySpec[];
  fx?: FxSpec[];
  transition?: { type: string; frames?: number; dir?: number };
  grade?: { sat?: number; contrast?: number; bright?: number; hue?: number; mono?: boolean };
  note?: string;           // режиссёрская заметка (не рисуется)
};
export type Storyboard = {
  meta: { fps: number; width: number; height: number; seed: number; title?: string; duration: number; accent?: string; subtitleStyle?: any; letterbox?: number; lang?: string };
  cast: Record<string, CharSpec>;
  scenes: SceneJSON[];
  words: Word[];
  cues: Cue[];
};
