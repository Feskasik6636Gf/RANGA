// Сборка позы персонажа на кадр: эмоция + жест + действие + губы + idle. Только чистые функции от кадра.
import { DEFAULT_POSE, EMOTIONS, Pose, applyArmPreset, applyHandPreset, lerpPose, mouthFromViseme, LEGS } from './pose';
import { ACTIONS } from './actions';
import { EASE, clamp, hashStr, lerp, mulberry32 } from '../util';

export type Beat = {
  t: number;               // начало, с
  emotion?: string;
  action?: string;         // idle | walk | sit | think | surprise | argue | show | laugh | scared | nod | shake | wave | shrug | facepalm | run | cheer | point | cross_arms | lean_in | turn_away | ...
  armR?: string; armL?: string; handR?: string; handL?: string;
  look?: string | [number, number];  // 'cam' | 'left' | 'right' | 'up' | 'down' | [x,y]
  yaw?: number;            // -1..1 (профиль..профиль), 2 = спиной
  headYaw?: number;
  speak?: boolean;         // губы идут по виземам озвучки
  intensity?: number;      // сила действия 0..1.5
  blend?: number;          // длительность перехода, с (по умолчанию 0.25)
};
export type Cue = { start: number; end: number; value: string };

const LOOKS: Record<string, [number, number]> = { cam: [0, 0], left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 0.9], upleft: [-0.8, -0.8], upright: [0.8, -0.8], downleft: [-0.8, 0.8], downright: [0.8, 0.8] };

function beatTarget(b: Beat): Pose {
  const p: Pose = { ...DEFAULT_POSE };
  Object.assign(p, EMOTIONS[b.emotion || 'neutral'] || {});
  if (b.yaw !== undefined) p.yaw = b.yaw;
  if (b.headYaw !== undefined) p.headYaw = b.headYaw;
  const lk = typeof b.look === 'string' ? LOOKS[b.look] || [0, 0] : b.look || null;
  if (lk) { p.lookX = lk[0]; p.lookY = lk[1]; }
  if (b.armR) applyArmPreset(p, 'R', b.armR);
  if (b.armL) applyArmPreset(p, 'L', b.armL);
  if (b.handR) applyHandPreset(p, 'R', b.handR);
  if (b.handL) applyHandPreset(p, 'L', b.handL);
  return p;
}

export function solvePose(beats: Beat[], tSec: number, seedKey: string, cues: Cue[] | null, opts: { fps: number }): { pose: Pose; swing: number } {
  const bs = [...beats].sort((a, b) => a.t - b.t);
  let i = 0;
  while (i + 1 < bs.length && bs[i + 1].t <= tSec) i++;
  const cur = bs[i] || { t: 0 };
  const prev = i > 0 ? bs[i - 1] : cur;
  // Накопление «липких» параметров: цель каждого бита = DEFAULT + то, что он задаёт; незаданное наследуется от предыдущего
  const targets: Pose[] = [];
  const acc: Beat = { t: 0 };
  const merged: Beat[] = bs.map((b) => { Object.assign(acc, Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined))); return { ...acc, t: b.t, action: b.action ?? 'idle', speak: b.speak, intensity: b.intensity, blend: b.blend } as Beat; });
  const m = merged[i] || { t: 0 }, mp = merged[i - 1] || m;
  const tgtCur = beatTarget(m), tgtPrev = beatTarget(mp);
  const blendT = m.blend ?? 0.28;
  const u = clamp((tSec - m.t) / Math.max(0.01, blendT), 0, 1);
  const e = EASE.overshoot(u);
  let pose = i > 0 ? lerpPose(tgtPrev, tgtCur, e) : tgtCur;
  void targets; void prev; void cur;
  const sec = tSec - m.t;
  // действие накладывается поверх (как смещения)
  const act = ACTIONS[m.action || 'idle'] || ACTIONS.idle;
  const durNext = i + 1 < bs.length ? bs[i + 1].t - m.t : 3;
  const inten = m.intensity ?? 1;
  const aStart = EASE.out(clamp(sec / 0.3, 0, 1));
  const lowerAct = ACTIONS[mp.action || 'idle'] || ACTIONS.idle;
  // затухание предыдущего действия при переходе
  const prevMods = i > 0 && u < 1 ? lowerAct(tSec - m.t + (m.t - (bs[i - 1]?.t ?? 0)), m.t - (bs[i - 1]?.t ?? 0), 1, pose, seedKey) : null;
  const mods = act(sec, durNext, inten, pose, seedKey);
  const applyMods = (mm: Record<string, number> | null, k: number) => { if (!mm) return; for (const key in mm) { if (key.startsWith('=')) pose[key.slice(1)] = lerp(pose[key.slice(1)], mm[key], k); else pose[key] = (pose[key] ?? 0) + mm[key] * k; } };
  if (prevMods) applyMods(prevMods, 1 - e);
  applyMods(mods, aStart);

  // ----- idle (всегда): дыхание, покачивание, микродвижения головы и взгляда, моргание
  const r = mulberry32(hashStr(seedKey));
  const ph1 = r() * 6.28, ph2 = r() * 6.28, ph3 = r() * 6.28;
  const breath = Math.sin(tSec * 2.1 + ph1);
  pose.squash *= 1 + breath * 0.007;
  pose.shoulder += breath * 0.25;
  pose.tilt += Math.sin(tSec * 0.9 + ph2) * 0.9 + Math.sin(tSec * 0.37 + ph3) * 0.7;
  pose.lean += Math.sin(tSec * 0.7 + ph2) * 0.5;
  pose.x += Math.sin(tSec * 0.5 + ph3) * 1.6;
  pose.aR_a1 += Math.sin(tSec * 1.3 + ph1) * 1.1; pose.aL_a1 += Math.sin(tSec * 1.3 + ph2 + 1) * 1.1;
  pose.nod += Math.sin(tSec * 0.8 + ph1) * 0.04;
  // взгляд: редкие саккады
  const sacc = Math.floor(tSec / 1.1 + r() * 3);
  const sr = mulberry32(hashStr(seedKey + 's' + sacc));
  pose.lookX += (sr() - 0.5) * 0.22; pose.lookY += (sr() - 0.5) * 0.14;
  // моргание: период 2.2–4.6 с, 5 кадров (детерминированно от seed)
  const period = 2.2 + (hashStr(seedKey) % 24) / 10;
  const bt = (tSec + (hashStr(seedKey) % 100) / 40) % period;
  const blinkDur = 5 / opts.fps;
  pose.blink = bt < blinkDur ? Math.sin((bt / blinkDur) * Math.PI) : 0;
  // губы
  if (m.speak && cues) {
    const cue = cues.find((c) => tSec >= c.start && tSec < c.end);
    if (cue) {
      const sm = mouthFromViseme(cue.value, pose);
      // сглаживание на границах (≈ 2 кадра)
      const k = 1 - Math.exp(-((tSec - cue.start) * opts.fps) / 1.2);
      const prevC = cues.find((c) => c.end === cue.start);
      const psm = prevC ? mouthFromViseme(prevC.value, pose) : {};
      for (const key in sm) pose[key] = lerp((psm as any)[key] ?? pose[key], (sm as any)[key], clamp(k, 0.35, 1));
    }
    // говорящий слегка кивает
    pose.nod += 0.05 * Math.sin(tSec * 7.5) ;
  }
  // вторичное движение: «хвост»/волосы отстают от поворота головы
  const swing = -(pose.tilt) * 1.2 - (pose.x * 0.05);
  return { pose, swing };
}
void LEGS;
