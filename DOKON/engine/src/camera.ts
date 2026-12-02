import { Cam, CamSpec } from './types';
import { EASE, clamp, lerp } from './util';
import { W, H } from './theme';

const L = (a: number | undefined, b: number | undefined, t: number, d: number) => lerp(a ?? d, b ?? d, t);

export function presetCam(spec: CamSpec): { from: Cam; to: Cam } {
  const a = spec.amount ?? 0.15;
  switch (spec.move) {
    case 'push_in': return { from: { zoom: 1 }, to: { zoom: 1 + a } };
    case 'push_in_fast': return { from: { zoom: 1 }, to: { zoom: 1 + a * 2 } };
    case 'pull_out': return { from: { zoom: 1 + a }, to: { zoom: 1 } };
    case 'pan_r': return { from: { x: -a * 600, zoom: 1.08 }, to: { x: a * 600, zoom: 1.08 } };
    case 'pan_l': return { from: { x: a * 600, zoom: 1.08 }, to: { x: -a * 600, zoom: 1.08 } };
    case 'tilt_up': return { from: { y: a * 400, zoom: 1.08 }, to: { y: -a * 400, zoom: 1.08 } };
    case 'tilt_down': return { from: { y: -a * 400, zoom: 1.08 }, to: { y: a * 400, zoom: 1.08 } };
    case 'orbit': return { from: { rot: -a * 14, zoom: 1.06, x: -60 }, to: { rot: a * 14, zoom: 1.12, x: 60 } };
    case 'whip_r': return { from: { x: -900, zoom: 1 }, to: { x: 0, zoom: 1 } };
    case 'whip_l': return { from: { x: 900, zoom: 1 }, to: { x: 0, zoom: 1 } };
    case 'crane_down': return { from: { y: -300, zoom: 1.0 }, to: { y: 0, zoom: 1.1 } };
    case 'drift': return { from: { x: -a * 120, y: 0, zoom: 1.04 }, to: { x: a * 120, y: -a * 40, zoom: 1.06 } };
    case 'static': return { from: { zoom: 1 }, to: { zoom: 1 } };
    default: return { from: spec.from || { zoom: 1 }, to: spec.to || spec.from || { zoom: 1 } };
  }
}

// плавный детерминированный «ручной» шум (сумма синусов с фиксированными частотами)
export function hand(t: number, k: number, seed: number) {
  const s = seed * 1.7;
  return {
    x: k * (Math.sin(t * 1.3 + s) * 5 + Math.sin(t * 2.9 + s * 2) * 2.4),
    y: k * (Math.sin(t * 1.1 + s * 3) * 4 + Math.sin(t * 3.3 + s) * 1.8),
    r: k * (Math.sin(t * 0.9 + s) * 0.22 + Math.sin(t * 2.1) * 0.08),
  };
}

export function camAt(spec: CamSpec | undefined, t: number, dur: number, seed: number): { x: number; y: number; zoom: number; rot: number } {
  const s = spec || { move: 'drift' };
  const { from, to } = presetCam(s.move || s.from ? s : { ...s, move: 'drift' });
  const e = (EASE[s.ease || 'inout'] || EASE.inout)(clamp(t / Math.max(0.1, dur), 0, 1));
  const h = hand(t, s.hand ?? 0.35, seed);
  const z0 = s.zoom ?? 1;
  return {
    x: L(from.x, to.x, e, 0) + h.x,
    y: L(from.y, to.y, e, 0) + h.y,
    zoom: L(from.zoom, to.zoom, e, 1) * z0,
    rot: L(from.rot, to.rot, e, 0) + h.r,
  };
}
export const CENTER = { x: W / 2, y: H / 2 };
