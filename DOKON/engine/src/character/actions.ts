// Библиотека действий. Каждое действие = функция (время в действии, длительность, сила, поза, seed) → правки позы.
// Ключ с «=» — перейти к значению, без «=» — прибавить смещение. Везде: anticipation → основное → overshoot → возврат.
import { EASE, clamp, rad } from '../util';
import { Pose } from './pose';

type Mods = Record<string, number>;
export type Action = (t: number, dur: number, k: number, base: Pose, seed: string) => Mods;
const S = Math.sin, C = Math.cos, PI = Math.PI;
// импульс с anticipation: небольшой «замах» назад, потом выброс вперёд и возврат (0→-a→1→0.7)
const punch = (t: number, t0: number, len = 0.5) => {
  const x = (t - t0) / len;
  if (x < 0) return 0;
  if (x < 0.25) return -0.18 * EASE.out(x / 0.25);
  if (x < 0.6) return -0.18 + 1.18 * EASE.overshoot((x - 0.25) / 0.35);
  return 1 - 0.25 * EASE.inout(clamp((x - 0.6) / 0.4, 0, 1));
};
const pose = (kv: Record<string, number>, w = 1): Mods => { const o: Mods = {}; for (const k in kv) o['=' + k] = kv[k]; return o; };

const walkCycle = (t: number, k: number, speed: number, amp: number): Mods => {
  const ph = t * speed * 2 * PI;
  const s = S(ph), s2 = S(ph + PI);
  const lift = (x: number) => Math.max(0, C(x));
  return {
    '=lR_b1': amp * s * k, '=lL_b1': amp * s2 * k,
    '=lR_b2': (amp * s - 28 * lift(ph + 0.5)) * k, '=lL_b2': (amp * s2 - 28 * lift(ph + PI + 0.5)) * k,
    '=aR_b1': -amp * 0.8 * s * k, '=aL_b1': -amp * 0.8 * s2 * k,
    '=aR_b2': (-amp * 0.9 * s + 10) * k, '=aL_b2': (-amp * 0.9 * s2 + 10) * k,
    '=aR_a1': 8, '=aL_a1': 8, '=aR_a2': 8, '=aL_a2': 8,
    '=stance': 0.02,
    lean: -2 * k, tilt: S(ph * 2) * 0.8, x: 0,
  };
};

export const ACTIONS: Record<string, Action> = {
  idle: () => ({}),
  walk: (t, d, k) => walkCycle(t, k, 1.0, 26),
  run: (t, d, k) => ({ ...walkCycle(t, k, 1.7, 44), lean: -9 * k, '=aR_b2': 70 * k, '=aL_b2': 70 * k }),
  sit: (t, d, k) => pose({ lR_b1: 88, lL_b1: 88, lR_b2: 2, lL_b2: 2, lR_a1: 0, lL_a1: 0, stance: 0.05, sit: 1 }),
  sit_lean: (t, d, k) => ({ ...pose({ lR_b1: 88, lL_b1: 88, lR_b2: 2, lL_b2: 2, sit: 1, stance: 0.1 }), lean: -10 * k, '=aR_b1': 40, '=aR_b2': 60, '=aR_a1': 20, '=aR_a2': 40 }),
  think: (t, d, k) => ({ ...pose({ aR_a1: 12, aR_b1: 28, aR_a2: 204, aR_b2: 40, hR_c0: 0.3, hR_c1: 0.4, hR_c2: 0.8, hR_c3: 0.9, hR_c4: 0.9 }), tilt: -5 * k, '=lookY': -0.5 }),
  surprise: (t, d, k) => {
    const p = punch(t, 0, 0.45);
    return { y: 14 * Math.max(0, p) * k * (t < 0.4 ? 1 : 0.2), lean: 10 * p * k, nod: -0.25 * p, '=aR_a1': 50 * p + 10, '=aL_a1': 50 * p + 10, '=aR_b2': 40 * p, '=aL_b2': 40 * p, squash: -0.04 * Math.max(0, -p) };
  },
  scared: (t, d, k) => ({ ...pose({ aR_a1: 40, aR_b1: 20, aR_a2: 130, aR_b2: 50, aL_a1: 40, aL_b1: 20, aL_a2: 130, aL_b2: 50, hR_c0: 0.6, hR_c1: 0.5, hR_c2: 0.5, hR_c3: 0.5, hR_c4: 0.5, hL_c0: 0.6, hL_c1: 0.5, hL_c2: 0.5, hL_c3: 0.5, hL_c4: 0.5 }), x: S(t * 55) * 1.6 * k, lean: 8 * k, hunch: 0.5 }),
  argue: (t, d, k) => {
    const p = S(t * 6.2) * 0.5 + 0.5;
    return { ...pose({ aR_a1: 70, aR_b1: 20, aR_a2: 120, aR_b2: 40, hR_c0: 0.7, hR_c1: 0, hR_c2: 1, hR_c3: 1, hR_c4: 1 }), aR_a2: -20 * p * k, tilt: S(t * 3.1) * 2 * k, nod: 0.08 * S(t * 6.2), lean: -3 * k };
  },
  show: (t, d, k) => { const p = punch(t, 0.05, 0.6); return { ...pose({ aR_a1: 40, aR_b1: 26, aR_a2: 86, aR_b2: 46 }), aR_a2: 6 * p * k, aR_b2: 8 * p * k, '=hR_c0': 0.1, '=hR_c1': 0, '=hR_c2': 0, '=hR_c3': 0, '=hR_c4': 0, '=hR_sp': 0.2 }; },
  point: (t, d, k) => { const p = punch(t, 0, 0.5); return { '=aR_a1': 70 + 12 * p, '=aR_b1': 30 + 25 * p, '=aR_a2': 78 + 10 * p, '=aR_b2': 36 + 28 * p, '=hR_c0': 0.7, '=hR_c1': 0, '=hR_c2': 1, '=hR_c3': 1, '=hR_c4': 1, '=hR_sp': 0 }; },
  laugh: (t, d, k) => ({ y: S(t * 22) * 2.2 * k, nod: -0.12 + S(t * 22) * 0.06, lean: -6 * k + S(t * 11) * 1.4, '=mH': 0.85 + S(t * 22) * 0.12, '=mTeeth': 1, '=mCurve': 1, '=eyeOpen': 0.35, '=mW': 1.35, '=aR_a1': 20, '=aL_a1': 20, '=aR_b2': 50, '=aL_b2': 50, tilt: S(t * 11) * 1.5 }),
  shout: (t, d, k) => ({ '=mH': 0.95, '=mTeeth': 1, '=mW': 1.2, '=bIn_R': 8, '=bIn_L': 8, lean: -8 * k, nod: -0.2, '=aR_a1': 30 + 20 * S(t * 12), '=aL_a1': 30 + 20 * S(t * 12 + 1), '=hR_c1': 1, '=hL_c1': 1, '=hR_c2': 1, '=hL_c2': 1 }),
  nod: (t, d, k) => ({ nod: 0.35 * S(t * 9) * Math.max(0, 1 - t / 1.2) * k }),
  shake: (t, d, k) => ({ headYaw: 0.35 * S(t * 11) * Math.max(0, 1 - t / 1.4) * k, tilt: 2 * S(t * 11) * k }),
  wave: (t, d, k) => ({ '=aR_a1': 118, '=aR_b1': 6, '=aR_a2': 150 + 22 * S(t * 11), '=aR_b2': 8, '=hR_c0': 0.05, '=hR_c1': 0.03, '=hR_c2': 0.03, '=hR_c3': 0.03, '=hR_c4': 0.05, '=hR_sp': 0.9, '=hR_rot': 8 * S(t * 11) }),
  shrug: (t, d, k) => { const p = punch(t, 0, 0.5); return { shoulder: 4 * p * k, '=aR_a1': 38, '=aL_a1': 38, '=aR_a2': 72, '=aL_a2': 72, '=aR_b2': 18, '=aL_b2': 18, '=hR_sp': 0.7, '=hL_sp': 0.7, '=hR_c1': 0.05, '=hL_c1': 0.05, tilt: 6 * p * k, nod: 0.12 * p }; },
  facepalm: (t, d, k) => ({ '=aR_a1': 30, '=aR_b1': 24, '=aR_a2': 182, '=aR_b2': 72, '=hR_c0': 0.1, '=hR_c1': 0, '=hR_c2': 0, '=hR_c3': 0, '=hR_c4': 0, '=hR_sp': 0.05, nod: 0.3 * k, lean: 6 * k, hunch: 0.5 }),
  cheer: (t, d, k) => ({ y: Math.abs(S(t * 8)) * 10 * k, '=aR_a1': 150 + 12 * S(t * 8), '=aL_a1': 150 - 12 * S(t * 8), '=aR_a2': 160, '=aL_a2': 160, '=hR_c0': 0.9, '=hR_c1': 1, '=hR_c2': 1, '=hR_c3': 1, '=hR_c4': 1, '=hL_c0': 0.9, '=hL_c1': 1, '=hL_c2': 1, '=hL_c3': 1, '=hL_c4': 1, nod: -0.15, lean: -3, '=lR_b1': -8 * Math.abs(S(t * 8)), '=lL_b1': 8 * Math.abs(S(t * 8)), '=lR_b2': -22 * Math.abs(S(t * 8)), '=lL_b2': -22 * Math.abs(S(t * 8)) }),
  clap: (t, d, k) => { const c = Math.abs(S(t * 9)); return { '=aR_a1': 22, '=aL_a1': 22, '=aR_b1': 36 - 10 * c, '=aL_b1': 36 - 10 * c, '=aR_a2': 40 - 22 * c, '=aL_a2': 40 - 22 * c, '=aR_b2': 62, '=aL_b2': 62, '=hR_sp': 0, '=hL_sp': 0, '=hR_c0': 0, '=hL_c0': 0, '=hR_c1': 0, '=hL_c1': 0, '=hR_c2': 0, '=hL_c2': 0, '=hR_c3': 0, '=hL_c3': 0, '=hR_c4': 0, '=hL_c4': 0 }; },
  cross_arms: () => pose({ aR_a1: 20, aR_b1: 22, aR_a2: 104, aR_b2: 76, aL_a1: 20, aL_b1: 22, aL_a2: 104, aL_b2: 76, hR_c0: 0.4, hR_c1: 0.6, hR_c2: 0.7, hR_c3: 0.7, hR_c4: 0.7, hL_c0: 0.4, hL_c1: 0.6, hL_c2: 0.7, hL_c3: 0.7, hL_c4: 0.7 }),
  hands_hips: () => pose({ aR_a1: 48, aR_b1: 0, aR_a2: -6, aR_b2: 0, aL_a1: 48, aL_b1: 0, aL_a2: -6, aL_b2: 0, hR_c0: 0.3, hR_c1: 0.5, hR_c2: 0.5, hR_c3: 0.5, hR_c4: 0.5, hL_c0: 0.3, hL_c1: 0.5, hL_c2: 0.5, hL_c3: 0.5, hL_c4: 0.5 }),
  lean_in: (t, d, k) => ({ lean: -9 * EASE.out(clamp(t / 0.5, 0, 1)) * k, nod: 0.1, x: 12 * k }),
  turn_away: (t, d, k) => ({ headYaw: 0.4 * EASE.out(clamp(t / 0.4, 0, 1)) * k, nod: 0.15, hunch: 0.4 }),
  slump: (t, d, k) => ({ hunch: 1.0 * EASE.out(clamp(t / 0.8, 0, 1)) * k, lean: 8 * k, nod: 0.45, '=aR_a1': 4, '=aL_a1': 4, '=aR_b2': 4, '=aL_b2': 4, y: -2 }),
  cry: (t, d, k) => ({ ...pose({ aR_a1: 28, aR_b1: 22, aR_a2: 168, aR_b2: 62 }), '=tear': 1, '=mCurve': -0.9, '=mH': 0.35, '=mW': 1.0, y: S(t * 14) * 1.1, hunch: 0.8, nod: 0.4 }),
  jump: (t, d, k) => { const x = clamp(t / 0.9, 0, 1); const y = Math.sin(x * PI) * 46 * k; const ant = x < 0.15 ? (x / 0.15) * 0.1 : 0; return { y, squash: x < 0.2 ? -0.08 * S((x / 0.2) * PI) : 0.04 * S(clamp((x - 0.2) / 0.6, 0, 1) * PI) - ant, '=aR_a1': 130 * S(x * PI), '=aL_a1': 130 * S(x * PI), '=lR_b2': -30 * S(x * PI), '=lL_b2': -30 * S(x * PI) }; },
  bow: (t, d, k) => ({ lean: 24 * S(clamp(t / 1.2, 0, 1) * PI) * k, nod: 0.3 * S(clamp(t / 1.2, 0, 1) * PI) }),
  hold_phone: (t, d, k) => ({ ...pose({ aR_a1: 30, aR_b1: 40, aR_a2: 96, aR_b2: 66, hR_c0: 0.5, hR_c1: 0.6, hR_c2: 0.6, hR_c3: 0.62, hR_c4: 0.65 }), '=lookY': 0.6, nod: 0.25, hunch: 0.3 }),
  tremble: (t, d, k) => ({ x: S(t * 70) * 1.4 * k, tilt: S(t * 60) * 1.2 * k }),
  dance: (t, d, k) => { const b = S(t * 7); return { y: Math.abs(b) * 7 * k, tilt: 6 * b, lean: 4 * S(t * 3.5), '=aR_a1': 100 + 40 * b, '=aL_a1': 100 - 40 * b, '=aR_a2': 120, '=aL_a2': 120, '=hR_sp': 0.8, '=hL_sp': 0.8, '=hR_c1': 0.05, '=hL_c1': 0.05, '=lR_b1': 10 * b, '=lL_b1': -10 * b }; },
  sleep: (t, d, k) => ({ '=eyeOpen': 0, nod: 0.5 + 0.05 * S(t * 2), tilt: 10, hunch: 0.8 }),
  hide_face: () => pose({ aR_a1: 40, aR_b1: 30, aR_a2: 172, aR_b2: 80, aL_a1: 40, aL_b1: 30, aL_a2: 172, aL_b2: 80, hR_c0: 0.1, hR_c1: 0, hR_c2: 0, hR_c3: 0, hR_c4: 0, hR_sp: 0, hL_c0: 0.1, hL_c1: 0, hL_c2: 0, hL_c3: 0, hL_c4: 0, hL_sp: 0 }),
};
void rad;
