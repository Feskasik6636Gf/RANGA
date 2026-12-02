import React from 'react';
import { AbsoluteFill } from 'remotion';
import { BASE, CharSpec, dimsOf, resolveSpec } from './character/spec';
import { Hand } from './character/Character';
import { Fig } from './character/Stick';
import { DEFAULT_POSE, EMOTIONS, HANDS, VISEMES, Pose, applyArmPreset, applyHandPreset, mouthFromViseme } from './character/pose';
import { solvePose, Beat } from './character/solve';

const BG = 'linear-gradient(160deg,#dfe6ee,#b9c7d6)';
const label = { fontFamily: 'Rubik, Arial', fontWeight: 700, fontSize: 22, fill: '#2a1a2e' } as const;

export const specOf = (t: string, over?: Partial<CharSpec>): CharSpec => resolveSpec({ base: t, ...over });

function Frame({ children }: { children: React.ReactNode }) {
  return <AbsoluteFill style={{ background: BG }}>{children}</AbsoluteFill>;
}
export function View({ spec, pose, x, y, h, uid, vb }: { spec: CharSpec; pose: Pose; x: number; y: number; h: number; uid: string; vb?: [number, number, number, number] }) {
  const d = dimsOf(spec);
  const full: [number, number, number, number] = vb || [-170, -(d.legL + d.torsoH + d.neckL + d.headRy * 2 + 40) * d.scale, 340, (d.legL + d.torsoH + d.neckL + d.headRy * 2 + 70) * d.scale];
  const k = h / full[3];
  return (
    <svg x={x} y={y} width={full[2] * k} height={h} viewBox={full.join(' ')} overflow="hidden">
      <Fig spec={spec} pose={pose} uid={uid} showGround />
    </svg>
  );
}
const P = (o: Partial<Pose> = {}): Pose => ({ ...DEFAULT_POSE, ...o });

// 1) Модель-лист: спереди, 3/4, профиль, сзади
export const ModelSheet: React.FC<{ type: string; over?: Partial<CharSpec> }> = ({ type, over }) => {
  const spec = specOf(type, over);
  const views: [string, number][] = [['front', 0], ['3/4', 0.5], ['profile', 1], ['back', 2]];
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <text x={40} y={56} {...label} fontSize={34}>{type} — model sheet ({spec.age}, {spec.build || 'normal'})</text>
        {views.map(([n, yaw], i) => (
          <g key={n}>
            <View spec={spec} pose={P({ yaw })} x={60 + i * 460} y={90} h={900} uid={`ms${i}`} />
            <text x={230 + i * 460} y={1040} textAnchor="middle" {...label}>{n}</text>
          </g>
        ))}
      </svg>
    </Frame>
  );
};

// 2) Выражения (портреты)
export const ExprSheet: React.FC<{ type: string; yaw?: number; over?: Partial<CharSpec> }> = ({ type, yaw = 0, over }) => {
  const spec = specOf(type, over);
  const d = dimsOf(spec);
  const names = Object.keys(EMOTIONS);
  const cols = 5, rows = Math.ceil(names.length / cols);
  const cw = 380, ch = 330;
  const top = -(d.legL + d.torsoH + d.neckL + d.headRy * 2 + 6);
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <text x={30} y={44} {...label} fontSize={30}>{type} — выражения, yaw={yaw}</text>
        {names.map((n, i) => {
          const x = 10 + (i % cols) * (cw + 0), y = 70 + Math.floor(i / cols) * (ch + 10);
          const pose = P({ ...EMOTIONS[n], yaw });
          return <g key={n}><View spec={spec} pose={pose} x={x} y={y} h={ch - 26} uid={`ex${i}`} vb={[-110, top * d.scale - 4, 220, 190 * d.scale + 0]} /><text x={x + cw / 2 - 10} y={y + ch - 2} textAnchor="middle" {...label} fontSize={20}>{n}</text></g>;
        })}
        {void rows}
      </svg>
    </Frame>
  );
};

// 3) Кисти
export const HandSheet: React.FC = () => {
  const names = Object.keys(HANDS);
  const skins = ['#f0c7a0', '#8a5a3c'];
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <text x={30} y={44} {...label} fontSize={30}>Позы кистей (5 пальцев всегда). Верх: правая, низ: левая</text>
        {names.map((n, i) => (
          ['R', 'L'].map((sd, j) => {
            const p = P(); applyHandPreset(p, sd as any, n);
            return <g key={n + sd} transform={`translate(${100 + i * 185} ${210 + j * 340}) scale(3.3)`}><Hand p={p} side={sd as any} skin={skins[j]} scale={1} angle={0} /></g>;
          })
        ))}
        {names.map((n, i) => <text key={n} x={100 + i * 185} y={1010} textAnchor="middle" {...label}>{n}</text>)}
      </svg>
    </Frame>
  );
};

// 4) Виземы
export const VisemeSheet: React.FC<{ type: string }> = ({ type }) => {
  const spec = specOf(type);
  const d = dimsOf(spec);
  const names = Object.keys(VISEMES);
  const top = -(d.legL + d.torsoH + d.neckL + d.headRy * 2 + 6);
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <text x={30} y={44} {...label} fontSize={30}>{type} — виземы Rhubarb (A–H, X); верх: front, низ: 3/4</text>
        {names.map((n, i) => [0, 0.5].map((yaw, j) => {
          const base = P({ yaw });
          const pose = { ...base, ...mouthFromViseme(n, base) };
          return <g key={n + j}><View spec={spec} pose={pose} x={10 + i * 210} y={90 + j * 300} h={230} uid={`vz${i}${j}`} vb={[-100, top * d.scale - 4, 200, 220 * d.scale]} /><text x={110 + i * 210} y={90 + j * 300 + 250} textAnchor="middle" {...label}>{n}</text></g>;
        }))}
      </svg>
    </Frame>
  );
};

// 5) Позы рук/действия: ряд кадров одного персонажа
export const ActionSheet: React.FC<{ type: string; actions: string[]; t?: number; yaw?: number; emotion?: string; over?: Partial<CharSpec> }> = ({ type, actions, t = 0.6, yaw = 0, emotion = 'neutral', over }) => {
  const spec = specOf(type, over);
  const n = actions.length, cols = Math.min(n, 6), rows = Math.ceil(n / cols);
  const cw = 1920 / cols, chh = (1040 / rows);
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        {actions.map((a, i) => {
          const beats: Beat[] = [{ t: 0, emotion, action: a, yaw }];
          const { pose, swing } = solvePose(beats, t, type + a, null, { fps: 30 });
          void swing;
          const x = (i % cols) * cw, y = 30 + Math.floor(i / cols) * chh;
          return <g key={a + i}><View spec={spec} pose={pose} x={x + 20} y={y} h={chh - 40} uid={`ac${i}`} /><text x={x + cw / 2} y={y + chh - 8} textAnchor="middle" {...label} fontSize={20}>{a}</text></g>;
        })}
      </svg>
    </Frame>
  );
};

// 6) Руки-пресеты на одном персонаже
export const ArmSheet: React.FC<{ type: string; arms: string[]; yaw?: number; hand?: string }> = ({ type, arms, yaw = 0, hand = 'open' }) => {
  const spec = specOf(type);
  const cols = Math.min(arms.length, 6), rows = Math.ceil(arms.length / cols);
  const cw = 1920 / cols, chh = 1040 / rows;
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        {arms.map((a, i) => {
          const p = P({ yaw }); applyArmPreset(p, 'R', a); applyArmPreset(p, 'L', a); applyHandPreset(p, 'R', hand); applyHandPreset(p, 'L', hand);
          const x = (i % cols) * cw, y = 30 + Math.floor(i / cols) * chh;
          return <g key={a}><View spec={spec} pose={p} x={x + 20} y={y} h={chh - 40} uid={`am${i}`} /><text x={x + cw / 2} y={y + chh - 8} textAnchor="middle" {...label} fontSize={20}>{a}</text></g>;
        })}
      </svg>
    </Frame>
  );
};

// 7) Весь каст: 8 базовых типов, спереди и 3/4
export const CastSheet: React.FC<{ types?: string[]; over?: Record<string, Partial<CharSpec>> }> = ({ types = Object.keys(BASE).slice(0, 5), over = {} }) => {
  const cw = 1920 / types.length;
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        {types.map((t, i) => {
          const spec = specOf(t, over[t]);
          return <g key={t}>
            <View spec={spec} pose={P({ yaw: 0.0 })} x={i * cw + 5} y={60} h={480} uid={`c0${i}`} vb={[-150, -440, 300, 470]} />
            <View spec={spec} pose={P({ yaw: 0.55, tilt: 2 })} x={i * cw + 5} y={540} h={480} uid={`c1${i}`} vb={[-150, -440, 300, 470]} />
            <text x={i * cw + cw / 2} y={50} textAnchor="middle" {...label} fontSize={24}>{t}</text>
          </g>;
        })}
      </svg>
    </Frame>
  );
};

// 8) Риск-лист: случайная (по seed) выборка СЛОЖНЫХ сочетаний тип × действие × ракурс × выражение × время
export const RiskSheet: React.FC<{ seed?: number; n?: number; types?: string[] }> = ({ seed = 1, n = 24, types = Object.keys(BASE) }) => {
  const risky = ['run', 'jump', 'facepalm', 'hide_face', 'scared', 'shout', 'sit', 'sit_lean', 'cheer', 'slump', 'turn_away', 'dance', 'argue', 'cry', 'laugh', 'tremble', 'bow', 'cross_arms', 'hands_hips', 'think', 'shrug', 'wave', 'point', 'lean_in'];
  const yaws = [-1, -0.6, 0.6, 1, 1.8, 0.3, -0.3];
  const emos = Object.keys(EMOTIONS);
  let s = seed * 2654435761 % 4294967296;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const cols = 6, rows = Math.ceil(n / cols), cw = 1920 / cols, chh = 1040 / rows;
  return (
    <Frame>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        {Array.from({ length: n }).map((_, i) => {
          const type = pick(types), act = pick(risky), yaw = pick(yaws), emo = pick(emos), t = 0.3 + rnd() * 1.2;
          const spec = specOf(type);
          const { pose } = solvePose([{ t: 0, emotion: emo, action: act, yaw } as Beat], t, type + act + i, null, { fps: 30 });
          const x = (i % cols) * cw, y = 30 + Math.floor(i / cols) * chh;
          return <g key={i}><View spec={spec} pose={pose} x={x + 20} y={y} h={chh - 56} uid={`rk${i}`} /><text x={x + cw / 2} y={y + chh - 22} textAnchor="middle" {...label} fontSize={15}>{type} · {act}</text><text x={x + cw / 2} y={y + chh - 4} textAnchor="middle" {...label} fontSize={13}>yaw {yaw} · {emo} · t={t.toFixed(2)}</text></g>;
        })}
      </svg>
    </Frame>
  );
};
