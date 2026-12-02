// Числовая поза персонажа. ВСЁ — числа, поэтому любые две позы смешиваются линейно (никаких «прыжков»,
// ни одного пропавшего пальца: пять пальцев есть всегда, меняется только изгиб).
import { clamp, lerp } from '../util';

export type Pose = Record<string, number>;

const arm = (p: string, a1: number, b1: number, a2: number, b2: number) => ({ [p + '_a1']: a1, [p + '_b1']: b1, [p + '_a2']: a2, [p + '_b2']: b2 });
const hand = (p: string, c: number[], spread: number, rot: number) => ({
  [p + '_c0']: c[0], [p + '_c1']: c[1], [p + '_c2']: c[2], [p + '_c3']: c[3], [p + '_c4']: c[4], [p + '_sp']: spread, [p + '_rot']: rot,
});
const leg = (p: string, a1: number, b1: number, a2: number, b2: number) => ({ [p + '_a1']: a1, [p + '_b1']: b1, [p + '_a2']: a2, [p + '_b2']: b2 });

export const DEFAULT_POSE: Pose = {
  yaw: 0, headYaw: 0, x: 0, y: 0, lean: 0, tilt: 0, nod: 0, squash: 1, rot: 0, sit: 0, hunch: 0, shoulder: 0,
  ...arm('aR', 10, 0, 6, 8), ...arm('aL', 10, 0, 6, 8),
  ...hand('hR', [0.3, 0.3, 0.3, 0.32, 0.36], 0.15, 0), ...hand('hL', [0.3, 0.3, 0.3, 0.32, 0.36], 0.15, 0),
  ...leg('lR', 0, 0, 0, 0), ...leg('lL', 0, 0, 0, 0), stance: 0.06,
  // лицо
  bIn_R: 0, bOut_R: 0, bIn_L: 0, bOut_L: 0, bRaise: 0,
  eyeOpen: 1, lidSlope: 0, lookX: 0, lookY: 0, pupil: 1,
  mW: 1, mH: 0.0, mCurve: 0.15, mRound: 0, mTeeth: 0, mTongue: 0, mOff: 0,
  blush: 0.45, sweat: 0, tear: 0, vein: 0, sparkle: 0, blink: 0,
};

// ---------- ВЫРАЖЕНИЯ (лицо + немного осанки)
export const EMOTIONS: Record<string, Pose> = {
  neutral: {},
  joy: { bIn_R: -2, bOut_R: -6, bIn_L: -2, bOut_L: -6, bRaise: -3, eyeOpen: 0.78, mCurve: 0.95, mH: 0.35, mW: 1.25, mTeeth: 1, blush: 0.25, lean: -2 },
  excited: { bIn_R: -4, bOut_R: -9, bIn_L: -4, bOut_L: -9, bRaise: -6, eyeOpen: 1.15, mCurve: 0.9, mH: 0.7, mW: 1.3, mTeeth: 1, mTongue: 0.5, pupil: 1.15, sparkle: 1, blush: 0.2, lean: -4 },
  sad: { bIn_R: -9, bOut_R: 6, bIn_L: -9, bOut_L: 6, eyeOpen: 0.7, lidSlope: 0.25, mCurve: -0.8, mW: 0.8, mOff: 4, tear: 0.6, nod: 0.4, lean: 5, hunch: 0.6, pupil: 1.05 },
  angry: { bIn_R: 9, bOut_R: -5, bIn_L: 9, bOut_L: -5, eyeOpen: 0.72, lidSlope: -0.45, mCurve: -0.7, mW: 1.1, mH: 0.15, mTeeth: 1, vein: 1, nod: 0.15, lean: -3, pupil: 0.85 },
  surprise: { bIn_R: -5, bOut_R: -8, bIn_L: -5, bOut_L: -8, bRaise: -9, eyeOpen: 1.3, mCurve: 0, mW: 0.95, mH: 1.05, mRound: 0.7, pupil: 0.7, lean: 4 },
  fear: { bIn_R: -9, bOut_R: -1, bIn_L: -9, bOut_L: -1, bRaise: -5, eyeOpen: 1.28, mCurve: -0.35, mW: 0.95, mH: 0.5, mTeeth: 1, pupil: 0.6, sweat: 1, lean: 6, hunch: 0.4 },
  doubt: { bIn_R: 5, bOut_R: -2, bIn_L: -6, bOut_L: -9, eyeOpen: 0.82, lidSlope: -0.1, mCurve: -0.25, mW: 0.7, mOff: 6, tilt: -4, lookX: 0.5, lookY: -0.2 },
  tired: { bIn_R: -3, bOut_R: 3, bIn_L: -3, bOut_L: 3, eyeOpen: 0.42, lidSlope: 0.1, mCurve: -0.15, mW: 0.9, nod: 0.3, lean: 6, hunch: 0.7, tilt: 5 },
  irony: { bIn_R: 5, bOut_R: -8, bIn_L: -1, bOut_L: 2, eyeOpen: 0.62, lidSlope: -0.2, mCurve: 0.5, mW: 0.9, mOff: -7, tilt: 6, lookX: 0.4 },
  embarrassed: { bIn_R: -7, bOut_R: 2, bIn_L: -7, bOut_L: 2, eyeOpen: 0.8, mCurve: 0.1, mW: 0.7, mH: 0.1, blush: 1, sweat: 0.7, lookX: -0.6, lookY: 0.4, nod: 0.3, hunch: 0.3 },
  thinking: { bIn_R: 3, bOut_R: -3, bIn_L: -3, bOut_L: -7, eyeOpen: 0.85, mCurve: -0.1, mW: 0.65, mOff: 5, lookX: 0.55, lookY: -0.7, tilt: -5 },
  smug: { bIn_R: 3, bOut_R: -4, bIn_L: 3, bOut_L: -4, eyeOpen: 0.6, lidSlope: -0.2, mCurve: 0.8, mW: 1.0, mOff: -5, tilt: 4, nod: -0.15, lean: -3 },
  disgust: { bIn_R: 6, bOut_R: -1, bIn_L: 6, bOut_L: -1, eyeOpen: 0.55, lidSlope: -0.3, mCurve: -0.6, mW: 0.9, mH: 0.2, mTeeth: 1, nod: 0.1, lean: 5, tilt: -3 },
  love: { bIn_R: -3, bOut_R: -5, bIn_L: -3, bOut_L: -5, eyeOpen: 0.95, mCurve: 0.7, mW: 0.85, blush: 0.9, sparkle: 1, pupil: 1.2, tilt: 4 },
  determined: { bIn_R: 6, bOut_R: -3, bIn_L: 6, bOut_L: -3, eyeOpen: 0.9, mCurve: 0.1, mW: 1.0, nod: -0.1, lean: -5, pupil: 0.9 },
};

// ---------- ВИЗЕМЫ (Rhubarb A–H, X). mW — ширина, mH — раскрытие, mRound — «трубочкой».
export const VISEMES: Record<string, { w: number; h: number; round: number; teeth: number; tongue: number; curl: number }> = {
  X: { w: 1.0, h: 0.0, round: 0, teeth: 0, tongue: 0, curl: 1 },   // закрыт (покой)
  A: { w: 0.95, h: 0.0, round: 0, teeth: 0, tongue: 0, curl: 0 },  // M B P — сжатые губы
  B: { w: 1.15, h: 0.18, round: 0, teeth: 1, tongue: 0, curl: 0.6 }, // K S T — зубы
  C: { w: 1.05, h: 0.62, round: 0.1, teeth: 0.6, tongue: 0.2, curl: 0.3 }, // EH
  D: { w: 1.1, h: 1.0, round: 0, teeth: 0.5, tongue: 0.3, curl: 0.2 },    // AA — широко
  E: { w: 0.8, h: 0.7, round: 0.65, teeth: 0, tongue: 0.2, curl: 0 },     // AO — «о»
  F: { w: 0.55, h: 0.42, round: 1, teeth: 0, tongue: 0, curl: 0 },        // UW — «у»
  G: { w: 1.05, h: 0.18, round: 0, teeth: 1, tongue: 0, curl: 0.3 },      // F V — зубы на нижней губе
  H: { w: 1.0, h: 0.55, round: 0, teeth: 0.7, tongue: 1, curl: 0.2 },     // L — язык
};

// ---------- ПОЗЫ КИСТИ: 5 изгибов пальцев [большой, указ., средний, безымянный, мизинец], разведение, поворот запястья
export const HANDS: Record<string, number[]> = {
  relaxed: [0.3, 0.3, 0.3, 0.32, 0.36, 0.15, 0],
  open: [0.05, 0.05, 0.05, 0.05, 0.08, 0.55, 0],
  palm: [0.1, 0.0, 0.0, 0.0, 0.0, 0.0, 0],       // пальцы вместе, ладонь
  fist: [0.9, 1, 1, 1, 1, 0, 0],
  point: [0.7, 0.0, 1, 1, 1, 0, 0],
  wave: [0.05, 0.02, 0.02, 0.02, 0.05, 0.9, 0],
  pinch: [0.55, 0.55, 0.35, 0.4, 0.45, 0.1, 0],
  thumbsup: [0.0, 1, 1, 1, 1, 0, 0],
  hold: [0.45, 0.6, 0.6, 0.62, 0.65, 0.1, 0],    // держит предмет
  claw: [0.3, 0.45, 0.5, 0.5, 0.5, 0.8, 0],      // «когти» — злость/напряжение
};

// ---------- ПОЗЫ РУК [a1,b1,a2,b2]: a — отведение вбок, b — вперёд (градусы), для верхней и нижней части руки
export const ARMS: Record<string, number[]> = {
  down: [10, 0, 6, 8],
  relaxed: [14, 2, 12, 14],
  out: [78, 0, 80, 0],                // в сторону
  show: [52, 18, 80, 40],             // «показывает»: предплечье вперёд-вверх
  point: [82, 30, 86, 32],            // указывает
  up: [165, 0, 172, 0],               // вверх
  wave: [100, 8, 150, 10],            // машет (колебание — в actions)
  chest: [28, 14, 135, 55],           // рука к груди
  chin: [12, 28, 204, 40],            // рука к подбородку
  face: [26, 26, 196, 60],            // ладонь к лицу
  hips: [48, 0, -6, 0],               // руки на поясе
  cross: [20, 20, 105, 70],           // руки скрещены
  shrug: [36, 8, 68, 20],             // пожимает плечами
  guard: [50, 18, 128, 52],           // защита перед собой
  fistup: [60, 20, 150, 30],          // кулак вверх
  reach: [64, 70, 70, 74],            // тянется вперёд
  behind: [14, -22, 8, -26],          // руки за спиной
  hold: [34, 40, 96, 60],             // держит предмет перед собой
};

export const LEGS = {
  stand: [0, 0, 0, 0],
  sit: [0, 88, 0, 2],
  cross: [0, 70, 0, 20],
  kneel: [0, 0, 0, -88],
};

export function mouthFromViseme(vis: string, base: Pose): Partial<Pose> {
  const v = VISEMES[vis] || VISEMES.X;
  // говорящий рот: форма виземы + улыбка/хмурость от эмоции; закрытый X = рот эмоции
  const emoOpen = base.mH, emoW = base.mW;
  if (vis === 'X') return {};
  return {
    mW: lerp(emoW, v.w * Math.max(0.8, emoW), 0.85),
    mH: Math.max(emoOpen * 0.35, v.h) * (0.75 + 0.35 * base.eyeOpen),
    mRound: Math.max(v.round, base.mRound * 0.3),
    mTeeth: v.teeth, mTongue: v.tongue,
    mCurve: base.mCurve * (0.35 + 0.65 * v.curl),
  };
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const o: Pose = {};
  for (const k in a) o[k] = lerp(a[k], b[k] ?? a[k], t);
  for (const k in b) if (!(k in a)) o[k] = b[k];
  return o;
}
export function applyArmPreset(p: Pose, side: 'R' | 'L', name: string) {
  const a = ARMS[name] || ARMS.down;
  p['a' + side + '_a1'] = a[0]; p['a' + side + '_b1'] = a[1]; p['a' + side + '_a2'] = a[2]; p['a' + side + '_b2'] = a[3];
}
export function applyHandPreset(p: Pose, side: 'R' | 'L', name: string) {
  const h = HANDS[name] || HANDS.relaxed;
  ['c0', 'c1', 'c2', 'c3', 'c4', 'sp', 'rot'].forEach((k, i) => { p['h' + side + '_' + k] = h[i]; });
}
export const emotionNames = Object.keys(EMOTIONS);
export const clampPose = (p: Pose) => { p.eyeOpen = clamp(p.eyeOpen, 0, 1.4); return p; };
