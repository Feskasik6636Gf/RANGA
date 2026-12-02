// «Stick»-персонаж: шар-голова + трубчатое тело, мягкий объёмный свет. Различие персонажей — цвет тела, рост, толщина,
// размер головы, силуэт причёски/головного убора, одежда (платье/юбка/худи/куртка/шорты), аксессуары. Лица нет (как в референсе),
// эмоции читаются по позе/наклону головы/рукам; опционально face:'eyes' даёт две точки-глаза для крупных планов.
import React from 'react';
import { CharSpec } from './spec';
import { Pose } from './pose';
import { clamp, darken, lighten, mix, rad } from '../util';
import { LightCfg, Character } from './Character';

function makeProj(yaw: number, pitch = 0.2) {
  const ph = rad(clamp(yaw, -2.05, 2.05) * 90), c = Math.cos(ph), s = Math.sin(ph), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (u: number, f: number, up: number) => { const z = f * c - u * s; return { x: u * c + f * s, y: -up * cp + z * sp, z }; };
}
function limbDir(side: number, a: number, b: number) {
  const A = rad(a), B = rad(b);
  const du = side * Math.sin(A), dup0 = -Math.cos(A);
  return { u: du, f: -dup0 * Math.sin(B), up: dup0 * Math.cos(B) };
}
const RC = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export type SD = { legL: number; torsoH: number; headR: number; shW: number; armU: number; armF: number; torsoW: number; armW: number; legW: number; footL: number; hunch: number; neck: number };
export function stickDims(s: CharSpec): SD {
  const age = s.age; const h = s.height ?? 1, t = s.thick ?? 1;
  const B = age === 'child' ? { legL: 58, torsoH: 64, headR: 37, shW: 40, armU: 34, armF: 33, tw: 28, aw: 12, lw: 14, foot: 22 }
    : age === 'teen' ? { legL: 84, torsoH: 84, headR: 37, shW: 46, armU: 44, armF: 42, tw: 31, aw: 13, lw: 15, foot: 26 }
    : age === 'elder' ? { legL: 86, torsoH: 88, headR: 35, shW: 50, armU: 45, armF: 43, tw: 34, aw: 13, lw: 15, foot: 26 }
    : { legL: 100, torsoH: 100, headR: 38, shW: 54, armU: 52, armF: 50, tw: 34, aw: 14, lw: 16, foot: 30 };
  const k = (s.headSize ?? 1);
  return { legL: B.legL * h, torsoH: B.torsoH * h, headR: B.headR * 1.12 * k * (0.9 + 0.1 * h), shW: B.shW * (0.85 + 0.15 * t), armU: B.armU * h, armF: B.armF * h, torsoW: B.tw * t, armW: B.aw * Math.pow(t, 0.6), legW: B.lw * Math.pow(t, 0.6), footL: B.foot, hunch: age === 'elder' ? 1 : 0, neck: 6 };
}

// светотень на трубке: тёмная основа → тело → блик со стороны света
function Limb({ pts, w, col, dir, glow }: { pts: [number, number][]; w: number; col: string; dir: number; glow?: boolean }) {
  const d = 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
  const o = w * 0.1 * dir;
  return (
    <g fill="none" {...RC}>
      <path d={d} stroke={darken(col, 0.28)} strokeWidth={w} />
      <path d={d} stroke={col} strokeWidth={w * 0.84} transform={`translate(${-o} 0)`} />
      <path d={d} stroke={lighten(col, 0.38)} strokeWidth={Math.max(2, w * 0.2)} opacity={0.55} transform={`translate(${-o * 2.4} ${-w * 0.04})`} />
      {glow && <path d={d} stroke={lighten(col, 0.6)} strokeWidth={w * 0.5} opacity={0.25} />}
    </g>
  );
}
// плоский слой одежды поверх тела
function Cloth({ pts, w, col }: { pts: [number, number][]; w: number; col: string }) {
  const d = 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
  return (
    <g fill="none" {...RC}>
      <path d={d} stroke={darken(col, 0.3)} strokeWidth={w} />
      <path d={d} stroke={col} strokeWidth={w * 0.86} transform={`translate(${-w * 0.03} 0)`} />
      <path d={d} stroke={lighten(col, 0.3)} strokeWidth={Math.max(2, w * 0.18)} opacity={0.4} transform={`translate(${-w * 0.2} 0)`} />
    </g>
  );
}

function HairBack({ spec, R, dir, back }: { spec: CharSpec; R: number; dir: number; back: boolean }) {
  const c = spec.hair.color, st = spec.hair.style;
  const side = dir || 1;
  if (st === 'afro') return <circle cx={-dir * R * 0.12} cy={-R * 0.12} r={R * 1.38} fill={c} />;
  if (st === 'long') return <path d={`M${-R * 1.02} -${R * 0.1} Q${-R * 1.1} ${R * 1.5} ${-R * 0.55} ${R * 1.8} L${R * 0.55} ${R * 1.8} Q${R * 1.1} ${R * 1.5} ${R * 1.02} -${R * 0.1} Z`} fill={darken(c, 0.12)} opacity={dir === 0 ? 1 : 0.0} />;
  if (st === 'ponytail') return <path d={`M${-dir * R * 0.7 || R * 0.8} -${R * 0.45} Q${(-dir || 1) * R * 1.8} -${R * 0.2} ${(-dir || 1) * R * 1.45} ${R * 1.15} Q${(-dir || 1) * R * 1.1} ${R * 0.4} ${-dir * R * 0.7 || R * 0.5} ${R * 0.05} Z`} fill={darken(c, 0.1)} />;
  if (st === 'braid') return <path d={`M${side * R * 0.2} 0 Q${-side * R * 1.4} ${R * 0.6} ${-side * R * 0.9} ${R * 2}`} stroke={c} strokeWidth={R * 0.38} fill="none" {...RC} />;
  void back;
  return null;
}
function HairFront({ spec, R, dir, back }: { spec: CharSpec; R: number; dir: number; back: boolean }) {
  const c = spec.hair.color, st = spec.hair.style, side = dir || 1;
  const dome = (k: number, low = 0.1) => `M${-R * 1.0} ${-R * low} A${R} ${R} 0 0 1 ${R * 1.0} ${-R * low} Q${R * 0.2 * side} ${-R * k} ${-R * 1.0} ${-R * low} Z`;
  const hl = <ellipse cx={-R * 0.3} cy={-R * 0.62} rx={R * 0.32} ry={R * 0.13} fill="#fff" opacity={0.22} transform="rotate(-20)" />;
  if (back) return <circle cx={0} cy={0} r={R * 1.02} fill={c} />;
  switch (st) {
    case 'bald': case 'none': return null;
    case 'buzz': return <path d={`M${-R * 0.98} -${R * 0.12} A${R} ${R} 0 0 1 ${R * 0.98} -${R * 0.12} Q0 -${R * 0.62} ${-R * 0.98} -${R * 0.12} Z`} fill={c} opacity={0.85} />;
    case 'crop': case 'short': return <g><path d={`M${-R * 0.99} -${R * 0.18} A${R} ${R} 0 0 1 ${R * 0.99} -${R * 0.18} Q${R * 0.55} -${R * 0.7} ${R * 0.05} -${R * 0.62} Q${-R * 0.5} -${R * 0.55} ${-R * 0.99} -${R * 0.18} Z`} fill={c} />{hl}</g>;
    case 'spiky': return <g><path d={dome(0.5, 0.05)} fill={c} />{[-0.8, -0.4, 0, 0.4, 0.8].map((k, i) => <path key={i} d={`M${k * R - R * 0.2} ${-R * (0.86 - Math.abs(k) * 0.3)} L${k * R + (i - 2) * R * 0.06} ${-R * (1.5 - Math.abs(k) * 0.35)} L${k * R + R * 0.2} ${-R * (0.86 - Math.abs(k) * 0.3)} Z`} fill={c} />)}</g>;
    case 'mohawk': return <g>{[-0.5, -0.25, 0, 0.25, 0.5].map((k, i) => <path key={i} d={`M${k * R - R * 0.14} ${-R * 0.85} L${k * R} ${-R * (1.7 - Math.abs(k) * 0.5)} L${k * R + R * 0.14} ${-R * 0.85} Z`} fill={c} />)}</g>;
    case 'bun': return <g><circle cx={dir === 0 ? 0 : -dir * R * 0.3} cy={-R * 1.12} r={R * 0.42} fill={c} /><path d={dome(0.55)} fill={c} />{hl}</g>;
    case 'twin_buns': return <g><circle cx={-R * 0.82} cy={-R * 0.82} r={R * 0.36} fill={c} /><circle cx={R * 0.82} cy={-R * 0.82} r={R * 0.36} fill={c} /><path d={dome(0.55)} fill={c} />{hl}</g>;
    case 'ponytail': return <g><path d={dome(0.55)} fill={c} />{hl}<circle cx={(-dir || 1) * R * 0.78} cy={-R * 0.3} r={R * 0.14} fill={lighten(spec.accent || '#e04a4a', 0.1)} /></g>;
    case 'long': return <g><path d={`M${-R * 1.04} ${R * 0.1} A${R * 1.04} ${R * 1.04} 0 0 1 ${R * 1.04} ${R * 0.1} L${R * 1.0} ${R * 1.25} Q${R * 0.86} ${R * 1.4} ${R * 0.7} ${R * 1.2} L${R * 0.6} ${R * 0.1} Q0 -${R * 0.5} ${-R * 0.6} ${R * 0.1} L${-R * 0.7} ${R * 1.2} Q${-R * 0.86} ${R * 1.4} ${-R * 1.0} ${R * 1.25} Z`} fill={c} />{hl}</g>;
    case 'bob': return <g><path d={`M${-R * 1.06} ${R * 0.5} A${R * 1.06} ${R * 1.06} 0 0 1 ${R * 1.06} ${R * 0.5} Q${R * 1.0} ${R * 0.78} ${R * 0.7} ${R * 0.62} L${R * 0.6} ${R * 0.1} Q0 -${R * 0.52} ${-R * 0.6} ${R * 0.1} L${-R * 0.7} ${R * 0.62} Q${-R * 1.0} ${R * 0.78} ${-R * 1.06} ${R * 0.5} Z`} fill={c} />{hl}</g>;
    case 'curly': return <g>{Array.from({ length: 9 }).map((_, i) => { const a = Math.PI * (1.0 + i / 8); return <circle key={i} cx={Math.cos(a) * R * 0.98} cy={Math.sin(a) * R * 0.95 + R * 0.05} r={R * 0.3} fill={c} />; })}<path d={dome(0.5)} fill={c} />{hl}</g>;
    case 'afro': return <g><path d={dome(0.45, 0.2)} fill={c} /></g>;
    case 'elder_thin': return <g><path d={`M${-R * 1.0} ${R * 0.15} Q${-R * 1.08} -${R * 0.3} ${-R * 0.65} -${R * 0.55} Q${-R * 0.95} -${R * 0.1} ${-R * 0.78} ${R * 0.3} Z`} fill={c} /><path d={`M${R * 1.0} ${R * 0.15} Q${R * 1.08} -${R * 0.3} ${R * 0.65} -${R * 0.55} Q${R * 0.95} -${R * 0.1} ${R * 0.78} ${R * 0.3} Z`} fill={c} /></g>;
    case 'braid': return <g><path d={dome(0.55)} fill={c} />{hl}</g>;
    default: return <g><path d={dome(0.55)} fill={c} />{hl}</g>;
  }
}

function Head({ spec, d, p, uid, dir, back, light }: { spec: CharSpec; d: SD; p: Pose; uid: string; dir: number; back: boolean; light: LightCfg }) {
  const R = d.headR, body = spec.body || spec.skin, acc = spec.accessories || [];
  const g = `hg${uid}`;
  const glow = p.glow > 0;
  const accent = spec.accent || '#d9534f';
  const hx = dir * R * 0.12;
  const eyes = spec.face === 'eyes' && !back;
  const ex = dir === 0 ? R * 0.34 : R * 0.2, ey = R * 0.02;
  const eo = clamp(p.eyeOpen * (1 - p.blink), 0.06, 1.3);
  return (
    <g>
      <defs><radialGradient id={g} cx={light.dir > 0 ? 0.34 : 0.66} cy={0.3} r={0.9}><stop offset="0" stopColor={lighten(body, 0.34)} /><stop offset="0.5" stopColor={body} /><stop offset="1" stopColor={darken(body, 0.32)} /></radialGradient></defs>
      <HairBack spec={spec} R={R} dir={dir} back={back} />
      {acc.includes('backpack') ? null : null}
      <circle cx={0} cy={0} r={R} fill={`url(#${g})`} />
      {glow && <circle cx={0} cy={0} r={R} fill={lighten(body, 0.5)} opacity={0.22} />}
      {/* ухо в профиле */}
      {dir !== 0 && !back && <ellipse cx={-dir * R * 0.18} cy={R * 0.12} rx={R * 0.14} ry={R * 0.2} fill={darken(body, 0.2)} opacity={0.3} />}
      <g transform={`translate(${hx} 0)`}>
        <HairFront spec={spec} R={R} dir={dir} back={back} />
        {!back && acc.includes('beard') && <path d={`M${-R * 0.92} ${R * 0.05} Q${-R * 0.9} ${R * 1.0} 0 ${R * 1.02} Q${R * 0.9} ${R * 1.0} ${R * 0.92} ${R * 0.05} Q${R * 0.7} ${R * 0.62} 0 ${R * 0.6} Q${-R * 0.7} ${R * 0.62} ${-R * 0.92} ${R * 0.05} Z`} fill={spec.hair.color} />}
        {!back && acc.includes('stubble') && <path d={`M${-R * 0.9} ${R * 0.2} Q0 ${R * 1.15} ${R * 0.9} ${R * 0.2} Q0 ${R * 0.7} ${-R * 0.9} ${R * 0.2} Z`} fill="#000" opacity={0.22} />}
        {!back && acc.includes('mustache') && <path d={`M${-R * 0.42} ${R * 0.38} Q0 ${R * 0.2} ${R * 0.42} ${R * 0.38} Q0 ${R * 0.5} ${-R * 0.42} ${R * 0.38} Z`} fill={spec.hair.color} />}
        {eyes && (
          <g fill="#241a20">
            <ellipse cx={dir === 0 ? -ex : dir * R * 0.32} cy={ey} rx={R * 0.085} ry={R * 0.12 * eo} />
            {dir === 0 && <ellipse cx={ex} cy={ey} rx={R * 0.085} ry={R * 0.12 * eo} />}
            {dir !== 0 && <ellipse cx={dir * R * 0.6} cy={ey} rx={R * 0.07} ry={R * 0.11 * eo} />}
            <path d={`M${(dir === 0 ? 0 : dir * R * 0.35) - R * 0.16 * p.mW} ${R * 0.42} Q${dir === 0 ? 0 : dir * R * 0.35} ${R * (0.42 + 0.26 * p.mCurve + 0.3 * p.mH)} ${(dir === 0 ? 0 : dir * R * 0.35) + R * 0.16 * p.mW} ${R * 0.42}`} stroke="#241a20" strokeWidth={R * 0.07} fill="none" {...RC} />
          </g>
        )}
        {!back && (acc.includes('glasses_round') || acc.includes('glasses_square')) && (
          <g fill="none" stroke="#2a2430" strokeWidth={R * 0.07}>
            {dir === 0 ? <>{acc.includes('glasses_round') ? <><circle cx={-R * 0.4} cy={R * 0.02} r={R * 0.28} /><circle cx={R * 0.4} cy={R * 0.02} r={R * 0.28} /></> : <><rect x={-R * 0.68} y={-R * 0.22} width={R * 0.56} height={R * 0.44} rx={R * 0.08} /><rect x={R * 0.12} y={-R * 0.22} width={R * 0.56} height={R * 0.44} rx={R * 0.08} /></>}<path d={`M${-R * 0.12} 0 L${R * 0.12} 0`} /></>
              : <><circle cx={dir * R * 0.48} cy={R * 0.02} r={R * 0.27} /><path d={`M${dir * R * 0.2} 0 L${-dir * R * 0.95} -${R * 0.1}`} /></>}
          </g>
        )}
        {acc.includes('headphones') && <g><path d={`M${-R * 1.02} ${R * 0.1} A${R * 1.06} ${R * 1.1} 0 0 1 ${R * 1.02} ${R * 0.1}`} fill="none" stroke="#2a2d38" strokeWidth={R * 0.14} {...RC} /><rect x={-R * 1.14} y={-R * 0.12} width={R * 0.3} height={R * 0.5} rx={R * 0.12} fill={accent} /><rect x={R * 0.84} y={-R * 0.12} width={R * 0.3} height={R * 0.5} rx={R * 0.12} fill={accent} /></g>}
        {acc.includes('beanie') && <g><path d={`M${-R * 1.04} -${R * 0.05} A${R * 1.04} ${R * 1.04} 0 0 1 ${R * 1.04} -${R * 0.05} Z`} fill={accent} /><rect x={-R * 1.06} y={-R * 0.22} width={R * 2.12} height={R * 0.2} rx={R * 0.08} fill={darken(accent, 0.18)} /><circle cx={0} cy={-R * 1.06} r={R * 0.18} fill={lighten(accent, 0.25)} /></g>}
        {acc.includes('cap') && <g><path d={`M${-R * 1.03} -${R * 0.05} A${R * 1.03} ${R * 1.0} 0 0 1 ${R * 1.03} -${R * 0.05} Z`} fill={accent} /><path d={dir === 0 ? `M${-R * 0.9} -${R * 0.06} L${R * 0.9} -${R * 0.06} L${R * 0.75} ${R * 0.16} L${-R * 0.75} ${R * 0.16} Z` : `M${dir * R * 0.2} -${R * 0.1} L${dir * R * 1.55} ${R * 0.05} L${dir * R * 0.2} ${R * 0.14} Z`} fill={darken(accent, 0.22)} /></g>}
        {acc.includes('hat') && <g><ellipse cx={0} cy={-R * 0.68} rx={R * 1.55} ry={R * 0.2} fill={darken(accent, 0.2)} /><path d={`M${-R * 0.7} -${R * 0.68} L${-R * 0.58} -${R * 1.5} L${R * 0.58} -${R * 1.5} L${R * 0.7} -${R * 0.68} Z`} fill={accent} /><rect x={-R * 0.7} y={-R * 0.9} width={R * 1.4} height={R * 0.18} fill={darken(accent, 0.35)} /></g>}
        {acc.includes('bow') && <g fill={accent}><path d={`M0 -${R * 0.98} L${-R * 0.42} -${R * 1.28} L${-R * 0.42} -${R * 0.7} Z`} /><path d={`M0 -${R * 0.98} L${R * 0.42} -${R * 1.28} L${R * 0.42} -${R * 0.7} Z`} /><circle cx={0} cy={-R * 0.98} r={R * 0.1} fill={darken(accent, 0.25)} /></g>}
        {acc.includes('bandage') && <rect x={R * 0.15} y={-R * 0.45} width={R * 0.4} height={R * 0.16} rx={R * 0.04} fill="#f4e4cc" transform="rotate(-18)" />}
      </g>
      {(p.sweat || 0) > 0.3 && <path d={`M${R * 0.9} -${R * 0.2} Q${R * 1.05} ${R * 0.1} ${R * 0.9} ${R * 0.2} Q${R * 0.75} ${R * 0.1} ${R * 0.9} -${R * 0.2} Z`} fill="#8fd3ff" opacity={clamp(p.sweat, 0, 1)} />}
    </g>
  );
}

type Props = { spec: CharSpec; pose: Pose; uid: string; light?: LightCfg; hairSwing?: number; showGround?: boolean };
export const StickCharacter: React.FC<Props> = ({ spec, pose: p, uid, light = { dir: 1, rim: '#bfe6ff' }, showGround = false }) => {
  const d = stickDims(spec);
  const proj = makeProj(p.yaw);
  const body = spec.body || spec.skin;
  const yaw = clamp(p.yaw, -2.05, 2.05);
  const back = Math.abs(yaw) >= 1.45;
  const dir = back ? 0 : Math.abs(yaw) < 0.14 ? 0 : yaw > 0 ? 1 : -1;
  const ph = rad(clamp(yaw, -1.2, 1.2) * 90), cs = Math.cos(ph);
  const ld = light.dir;
  const top = spec.top, bot = spec.bottom;
  const longSleeves = !['tshirt', 'tank', 'dress', 'none'].includes(top.style);
  const dressy = top.style === 'dress' || bot.style === 'dress';
  const clothed = top.style !== 'none';
  const glow = p.glow > 0;

  // ноги
  const legPts = (side: number, pre: string) => {
    const t = d.legL / 2, hu = side * (d.torsoW * 0.22);
    const dd1 = limbDir(side, p[pre + '_a1'] + p.stance * 28, p[pre + '_b1']), dd2 = limbDir(side, p[pre + '_a2'] + p.stance * 28, p[pre + '_b2']);
    const kn = { u: hu + dd1.u * t, f: dd1.f * t, up: dd1.up * t };
    const an = { u: kn.u + dd2.u * t, f: kn.f + dd2.f * t, up: kn.up + dd2.up * t };
    return { hip: { u: hu, f: 0, up: 0 }, kn, an };
  };
  const LR = legPts(-1, 'lR'), LL = legPts(1, 'lL');
  const pelvisUp = Math.max(-LR.an.up, -LL.an.up) + d.legW * 0.5 + p.y;
  const P = (q: { u: number; f: number; up: number }) => proj(q.u, q.f, q.up);
  const legNodes = (L: any, side: number) => {
    const h = P(L.hip), k = P(L.kn), a = P(L.an);
    const toe = P({ u: L.an.u, f: L.an.f + d.footL * 0.9, up: L.an.up - 2 });
    let fx = toe.x - a.x; if (Math.abs(fx) < 7) fx = side * 7 * (dir === 0 ? 1 : 0.4);
    return { h, k, a, fx, z: (h.z + k.z + a.z) / 3 };
  };
  const nR = legNodes(LR, -1), nL = legNodes(LL, 1);
  const shoeCol = spec.shoes?.color || darken(body, 0.35);
  const drawLeg = (n: any, key: string) => {
    const pants = !dressy && bot.style !== 'shorts' && bot.style !== 'skirt' && bot.style !== 'none';
    const sh = bot.style === 'shorts';
    const kx = n.h.x + (n.k.x - n.h.x) * 0.45, ky = n.h.y + (n.k.y - n.h.y) * 0.45;
    return (
      <g key={key}>
        <Limb pts={[[n.h.x, n.h.y], [n.k.x, n.k.y], [n.a.x, n.a.y]]} w={d.legW} col={body} dir={ld} glow={glow} />
        {pants && <Cloth pts={[[n.h.x, n.h.y], [n.k.x, n.k.y], [n.a.x, n.a.y - d.legW * 0.15]]} w={d.legW * 1.04} col={bot.color} />}
        {sh && <Cloth pts={[[n.h.x, n.h.y], [kx, ky]]} w={d.legW * 1.1} col={bot.color} />}
        <path d={`M${n.a.x} ${n.a.y + 1} L${n.a.x + n.fx * 0.8} ${n.a.y + 2}`} stroke={darken(shoeCol, 0.25)} strokeWidth={d.legW * 0.95} {...RC} />
        <path d={`M${n.a.x} ${n.a.y} L${n.a.x + n.fx * 0.8} ${n.a.y + 1}`} stroke={shoeCol} strokeWidth={d.legW * 0.8} {...RC} />
      </g>
    );
  };
  // руки
  const armNodes = (side: number, pre: string) => {
    const shU = side * (d.shW * 0.5 - 4);
    const shUp = d.torsoH - d.armW * 0.55 + p.shoulder * 6;
    const d1 = limbDir(side, p[pre + '_a1'], p[pre + '_b1']), d2 = limbDir(side, p[pre + '_a2'], p[pre + '_b2']);
    const el = { u: shU + d1.u * d.armU, f: d1.f * d.armU, up: shUp + d1.up * d.armU };
    const wr = { u: el.u + d2.u * d.armF, f: el.f + d2.f * d.armF, up: el.up + d2.up * d.armF };
    const S = P({ u: shU, f: 0, up: shUp }), E = P(el), W = P(wr);
    return { S, E, W, z: S.z };
  };
  const aR = armNodes(-1, 'aR'), aL = armNodes(1, 'aL');
  const lerpPt = (a: any, b: any, k: number) => [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k] as [number, number];
  const drawArm = (n: any, key: string) => {
    const cl = clothed && top.style !== 'dress';
    const sleeveEnd = longSleeves ? 0.93 : 0.0;
    const upperEnd = longSleeves ? 1 : 0.62;
    return (
      <g key={key}>
        <Limb pts={[[n.S.x, n.S.y], [n.E.x, n.E.y], [n.W.x, n.W.y]]} w={d.armW} col={body} dir={ld} glow={glow} />
        {cl && <Cloth pts={[[n.S.x, n.S.y], lerpPt(n.S, n.E, upperEnd)]} w={d.armW * 1.08} col={top.color} />}
        {cl && longSleeves && <Cloth pts={[lerpPt(n.S, n.E, 0.98), lerpPt(n.E, n.W, sleeveEnd)]} w={d.armW * 1.08} col={top.color} />}
        {cl && longSleeves && <path d={`M${lerpPt(n.E, n.W, sleeveEnd)[0]} ${lerpPt(n.E, n.W, sleeveEnd)[1]} L${n.W.x} ${n.W.y}`} stroke={lighten(top.color, 0.5)} strokeWidth={d.armW * 0.45} opacity={0.0} {...RC} />}
        <circle cx={n.W.x} cy={n.W.y} r={d.armW * 0.64} fill={mix(body, '#ffffff', 0.05)} stroke={darken(body, 0.28)} strokeWidth={1.2} />
      </g>
    );
  };
  const farArm = aR.z <= aL.z ? aR : aL, nearArm = aR.z <= aL.z ? aL : aR;
  const legs: [any, string][] = nR.z <= nL.z ? [[nR, 'R'], [nL, 'L']] : [[nL, 'L'], [nR, 'R']];
  const torsoRot = p.lean + p.hunch * 6 * (d.hunch ? 1.4 : 0.8) + p.rot;
  const headRot = p.tilt - torsoRot * 0.5;
  const headCy = d.torsoH + d.neck + d.headR * 0.92;
  const tw = d.torsoW * (0.92 + 0.08 * Math.abs(cs));
  const chest = proj(0, 0, d.torsoH - tw * 0.3), pel = proj(0, 0, tw * 0.28);
  const spk = p.speakAmt || 0;
  // платье / юбка
  const hem = (up: number, w: number) => { const a = proj(-w / 2, 0, up), b = proj(w / 2, 0, up); return [a, b]; };
  const dressPoly = () => {
    const [ta, tb] = hem(d.torsoH - tw * 0.35, tw * 0.95);
    const [ba, bb] = hem(-d.legL * 0.42, tw * 2.6 * (0.55 + 0.45 * Math.abs(cs)));
    return `M${ta.x} ${ta.y} L${tb.x} ${tb.y} L${bb.x} ${bb.y} L${ba.x} ${ba.y} Z`;
  };
  const skirtPoly = () => {
    const [ta, tb] = hem(tw * 0.55, tw * 1.05);
    const [ba, bb] = hem(-d.legL * 0.28, tw * 2.2 * (0.55 + 0.45 * Math.abs(cs)));
    return `M${ta.x} ${ta.y} L${tb.x} ${tb.y} L${bb.x} ${bb.y} L${ba.x} ${ba.y} Z`;
  };
  const dc = top.style === 'dress' ? top.color : bot.color;
  return (
    <g transform={`translate(0 0)`} style={glow ? { filter: `drop-shadow(0 0 ${14 + p.glow * 10}px ${spec.glow || '#ffd23f'})` } : undefined}>
      {showGround && <ellipse cx={0} cy={0} rx={60} ry={10} fill="#000" opacity={0.2} />}
      <g transform={`translate(${p.x} ${-pelvisUp})`}>{legs.map(([n, k]) => drawLeg(n, k))}</g>
      <g transform={`translate(${p.x} ${-pelvisUp}) scale(1 ${p.squash})`}>
        <g transform={`rotate(${torsoRot})`}>
          {drawArm(farArm, 'far')}
          {spec.accessories?.includes('backpack') && <rect x={-d.torsoW * 0.5 - (dir === 1 ? 14 : dir === -1 ? -2 : 8) } y={-d.torsoH * 0.95} width={d.torsoW * 1.0} height={d.torsoH * 0.72} rx={12} fill={spec.accent || '#c9503a'} opacity={dir === 0 && !back ? 0.0 : 1} />}
          {/* торс */}
          <Limb pts={[[pel.x, pel.y], [chest.x, chest.y]]} w={tw} col={body} dir={ld} glow={glow} />
          {clothed && top.style !== 'dress' && <Cloth pts={[[pel.x, pel.y - tw * 0.05], [chest.x, chest.y]]} w={tw * 1.05} col={top.color} />}
          {top.style === 'jacket' && <path d={`M${chest.x} ${chest.y} L${pel.x} ${pel.y}`} stroke={top.color2 || lighten(top.color, 0.5)} strokeWidth={3} opacity={0.8} />}
          {top.style === 'hoodie' && <path d={`M${chest.x - tw * 0.36} ${chest.y - 2} Q${chest.x} ${chest.y + tw * 0.5} ${chest.x + tw * 0.36} ${chest.y - 2}`} fill="none" stroke={darken(top.color, 0.3)} strokeWidth={4} {...RC} />}
          {top.style === 'shirt' && top.color2 && <path d={`M${chest.x - tw * 0.18} ${chest.y} L${chest.x} ${chest.y + tw * 0.42} L${chest.x + tw * 0.18} ${chest.y} Z`} fill={top.color2} />}
          {top.style === 'cardigan' && <path d={`M${chest.x} ${chest.y} L${pel.x} ${pel.y}`} stroke={top.color2 || '#e6d7c2'} strokeWidth={4} opacity={0.9} />}
          {(top.style === 'dress' || bot.style === 'dress') && <path d={dressPoly()} fill={dc} stroke={darken(dc, 0.3)} strokeWidth={2} {...RC} />}
          {bot.style === 'skirt' && top.style !== 'dress' && <path d={skirtPoly()} fill={bot.color} stroke={darken(bot.color, 0.3)} strokeWidth={2} {...RC} />}
          {clothed && ['jeans', 'trousers', 'shorts'].includes(bot.style) && <path d={`M${pel.x - tw * 0.5} ${pel.y - tw * 0.05} L${pel.x + tw * 0.5} ${pel.y - tw * 0.05}`} stroke={darken(bot.color, 0.35)} strokeWidth={5} {...RC} />}
          {spec.accessories?.includes('scarf') && <g><path d={`M${chest.x - tw * 0.5} ${chest.y - 4} L${chest.x + tw * 0.5} ${chest.y - 4}`} stroke={spec.accent || '#d9534f'} strokeWidth={tw * 0.4} {...RC} />{dir === 0 && <path d={`M${chest.x + tw * 0.15} ${chest.y} L${chest.x + tw * 0.3} ${chest.y + tw * 1.0}`} stroke={spec.accent || '#d9534f'} strokeWidth={tw * 0.3} {...RC} />}</g>}
          {spec.accessories?.includes('tie') && dir === 0 && <path d={`M${chest.x} ${chest.y + 2} L${chest.x - 5} ${chest.y + 16} L${chest.x} ${chest.y + tw * 1.2} L${chest.x + 5} ${chest.y + 16} Z`} fill={spec.accent || '#b0413e'} />}
          {/* шея + голова */}
          <path d={`M${chest.x} ${chest.y} L${chest.x} ${chest.y - d.neck - 6}`} stroke={darken(body, 0.1)} strokeWidth={d.armW * 0.9} {...RC} />
          <g transform={`translate(${dir * 2 + p.hunch * 5 * (d.hunch ? 1.4 : 0.6)} ${-headCy + p.nod * 3 + spk * -1.5}) rotate(${headRot} 0 ${d.headR * 0.9}) scale(${1 + spk * 0.012})`}>
            <Head spec={spec} d={d} p={p} uid={uid} dir={dir} back={back} light={light} />
          </g>
          {drawArm(nearArm, 'near')}
        </g>
      </g>
    </g>
  );
};

export const Fig: React.FC<Props> = (props) => (props.spec.look === 'toon' ? <Character {...props} /> : <StickCharacter {...props} />);
