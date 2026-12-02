import React from 'react';
import { CharSpec, dimsOf, Dims } from './spec';
import { Pose } from './pose';
import { clamp, darken, lighten, mix, rad, mulberry32, hashStr } from '../util';

const INK = '#3b2238'; // мягкий контур (тёмно-сливовый)
const K = 0.42;        // множитель толщины контура: «глянцевый 3D-вид без жирных линий»

export type LightCfg = { dir: 1 | -1; rim: string; amb?: number };
type Props = { spec: CharSpec; pose: Pose; uid: string; light?: LightCfg; hairSwing?: number; showGround?: boolean };

// ---------- мини-3D проекция: u — вбок (вправо на экране при взгляде в камеру), f — вперёд, up — вверх
function makeProj(yaw: number, pitch = 0.2) {
  const ph = rad(clamp(yaw, -2.05, 2.05) * 90), c = Math.cos(ph), s = Math.sin(ph), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (u: number, f: number, up: number) => {
    const z = f * c - u * s;
    return { x: u * c + f * s, y: -up * cp + z * sp, z };
  };
}
function limbDir(side: number, a: number, b: number) {
  const A = rad(a), B = rad(b);
  const du = side * Math.sin(A), df0 = 0, dup0 = -Math.cos(A);
  const f = -dup0 * Math.sin(B) + df0 * Math.cos(B);
  const up = dup0 * Math.cos(B) + df0 * Math.sin(B);
  return { u: du, f, up };
}

const sw = (w: number) => ({ strokeWidth: w, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

// трубка с контуром: сначала обводка, потом заливка
function Tube({ pts, w, fill, ow = 1.5, hi }: { pts: [number, number][]; w: number; fill: string; ow?: number; hi?: string }) {
  const d = 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
  return (
    <g fill="none">
      <path d={d} stroke={INK} {...sw(w + ow * 2)} />
      <path d={d} stroke={fill} {...sw(w)} />
      {hi && <path d={d} stroke={hi} {...sw(Math.max(2, w * 0.22))} opacity={0.55} transform="translate(-1.5,-1.5)" />}
    </g>
  );
}

// ---------- КИСТЬ: 5 пальцев всегда, меняется только изгиб
export function Hand({ p, side, skin, scale, angle }: { p: Pose; side: 'R' | 'L'; skin: string; scale: number; angle: number }) {
  const pre = 'h' + side + '_';
  const c = [p[pre + 'c0'], p[pre + 'c1'], p[pre + 'c2'], p[pre + 'c3'], p[pre + 'c4']];
  const sp = p[pre + 'sp'];
  const mirror = side === 'L' ? -1 : 1; // большой палец «внутрь»
  const fingers: [number, number, number, number][] = [ // x основания, длина, фаза разведения, толщина
    [-8, 15, -1.0, 6.2], [-2.8, 17, -0.35, 6.4], [2.8, 16.5, 0.35, 6.2], [8, 14, 1.0, 5.6],
  ];
  const parts: React.ReactNode[] = [];
  const items: { d: string }[] = [];
  const fs = (i: number) => c[i + 1];
  fingers.forEach((f, i) => {
    const curl = fs(i);
    const base = rad(f[2] * sp * 22);
    const a1 = base + rad(curl * 62), a2 = a1 + rad(curl * 78);
    const l1 = f[1] * 0.55, l2 = f[1] * 0.45;
    const x0 = f[0], y0 = -9;
    const x1 = x0 + Math.sin(a1) * l1, y1 = y0 - Math.cos(a1) * l1;
    const a1b = a1 * 1, x2 = x1 + Math.sin(a2) * l2, y2 = y1 - Math.cos(a2) * l2;
    items.push({ d: `M${x0} ${y0} L${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)}` });
    void a1b;
  });
  // большой палец
  const tc = c[0];
  const ta = rad(-48 - sp * 14 + tc * 52);
  const tx0 = 8.5, ty0 = 1;
  const tx1 = tx0 + Math.sin(-ta) * 6.5, ty1 = ty0 - Math.cos(-ta) * 6.5;
  const tx2 = tx1 + Math.sin(-ta + rad(tc * 60 - 20)) * 6, ty2 = ty1 - Math.cos(-ta + rad(tc * 60 - 20)) * 5.5;
  items.push({ d: `M${tx0} ${ty0} L${tx1.toFixed(2)} ${ty1.toFixed(2)} L${tx2.toFixed(2)} ${ty2.toFixed(2)}` });
  const rot = p[pre + 'rot'];
  const palm = 'M-11 -8 Q-12 8 -6 12 Q0 15 6 12 Q12 8 11 -8 Q0 -13 -11 -8Z';
  return (
    <g transform={`rotate(${angle + rot}) scale(${scale * mirror},${scale})`}>
      <g fill="none" stroke={INK} {...sw(8.6)}>
        {items.map((it, i) => <path key={i} d={it.d} strokeWidth={i === 4 ? 7.4 : 9} />)}
      </g>
      <path d={palm} fill={INK} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <g fill="none" stroke={skin} {...sw(5.6)}>
        {items.map((it, i) => <path key={i} d={it.d} strokeWidth={i === 4 ? 5.4 : 6} />)}
      </g>
      <path d={palm} fill={skin} />
      <path d="M-5 -2 Q0 -6 6 -3" stroke={darken(skin, 0.2)} strokeWidth={1.6} fill="none" opacity={0.5} {...sw(1.6)} />
      {parts}
    </g>
  );
}

// ---------- ГОЛОВА
function headPath(rx: number, ry: number, shape: string) {
  const sq = shape === 'square' ? 0.68 : shape === 'round' ? 0.56 : 0.55;
  const chin = shape === 'heart' ? 0.55 : shape === 'square' ? 0.85 : shape === 'oval' ? 0.78 : 0.95;
  const ryt = shape === 'oval' ? ry * 1.07 : ry;
  const ryb = shape === 'oval' ? ry * 1.07 : ry;
  const k = sq;
  return `M0 ${-ryt} C${rx * k} ${-ryt} ${rx} ${-ryt * k} ${rx} 0 C${rx} ${ryb * k * 0.95} ${rx * chin * k * 1.1} ${ryb} 0 ${ryb} C${-rx * chin * k * 1.1} ${ryb} ${-rx} ${ryb * k * 0.95} ${-rx} 0 C${-rx} ${-ryt * k} ${-rx * k} ${-ryt} 0 ${-ryt}Z`;
}

function Eye({ cx, cy, w, open, slope, look, pupil, spec, skin, uid, side, vis, sparkle, lashes, flip }: any) {
  const dot = spec.faceStyle === 'dot';
  const rx = (dot ? 8.4 : 15.5) * w, ry = dot ? 10.5 : 18;
  const o = clamp(open, 0, 1.3);
  const id = `${uid}e${side}`;
  const ery = ry * Math.min(1.15, 0.5 + o * 0.5 + 0.08);
  const lidY = -ry + (1 - Math.min(1, o)) * 2 * ry;
  const sl = slope * ry * 0.9 * flip;
  const irisR = dot ? 0 : 11.6 * Math.min(1.1, pupil * 0.35 + 0.78) * Math.max(0.8, w);
  const px = clamp(look[0] * (dot ? 2.6 : 4.6), -5, 5) * w, py = clamp(look[1] * (dot ? 2.6 : 4.4), -4.5, 4.5);
  const ic = spec.eye || '#3b2a20';
  return (
    <g transform={`translate(${cx} ${cy})`} opacity={vis}>
      <defs><radialGradient id={id + 'g'} cx="50%" cy="35%" r="70%"><stop offset="0" stopColor={lighten(ic, 0.45)} /><stop offset="0.6" stopColor={ic} /><stop offset="1" stopColor={darken(ic, 0.45)} /></radialGradient></defs>
      <clipPath id={id}><ellipse cx={0} cy={0} rx={rx} ry={ery} /></clipPath>
      {dot ? <ellipse cx={0} cy={0} rx={rx} ry={ery} fill="#1d1220" /> : <ellipse cx={0} cy={0} rx={rx} ry={ery} fill="#fffdf8" />}
      <g clipPath={`url(#${id})`}>
        {dot ? <g><ellipse cx={px * 0.6 - rx * 0.28} cy={py * 0.6 - ery * 0.34} rx={rx * 0.3} ry={rx * 0.3} fill="#fff" opacity={0.9} /></g> : <g>
          <circle cx={px} cy={py} r={irisR} fill={`url(#${id}g)`} />
          <circle cx={px} cy={py} r={irisR * 0.52 * pupil} fill="#120a12" />
          <circle cx={px - irisR * 0.36} cy={py - irisR * 0.38} r={irisR * 0.34} fill="#fff" />
          <circle cx={px + irisR * 0.38} cy={py + irisR * 0.34} r={irisR * (sparkle > 0.1 ? 0.2 : 0.12)} fill="#fff" opacity={0.9} />
        </g>}
        <polygon points={`${-rx - 2},${-ry * 1.4} ${rx + 2},${-ry * 1.4} ${rx + 2},${lidY + sl} ${-rx - 2},${lidY - sl}`} fill={skin} />
        <line x1={-rx - 2} y1={lidY - sl} x2={rx + 2} y2={lidY + sl} stroke={INK} strokeWidth={dot ? 2 : 3.4} />
      </g>
      {!dot && <ellipse cx={0} cy={0} rx={rx} ry={ery} fill="none" stroke={INK} strokeWidth={1.6} opacity={0.7} />}
      {lashes && !dot && <g stroke={INK} strokeWidth={3.4} {...sw(3.4)}><path d={`M${rx * 0.62 * flip} ${lidY - 1} l${7 * flip} -7`} /><path d={`M${rx * 0.92 * flip} ${lidY + 3} l${8 * flip} -3`} /><path d={`M${rx * 0.3 * flip} ${lidY - 3} l${3 * flip} -8`} /></g>}
    </g>
  );
}

function Mouth({ p, cx, cy, wScale, teethCol }: { p: Pose; cx: number; cy: number; wScale: number; teethCol: string }) {
  const rd = clamp(p.mRound, 0, 1);
  const w = Math.max(5, 15 * p.mW * wScale * (1 - 0.45 * rd));
  const H = clamp(p.mH, 0, 1.2) * 22;
  const c = p.mCurve * 8; // + улыбка
  const lx = -w, rxp = w;
  const ly = -c * 0.55, ry2 = -c * 0.55;
  const idc = 'm' + cx.toFixed(0);
  if (H < 1.4) {
    const d = `M${lx} ${ly} Q0 ${ly + c * 1.7 + 1} ${rxp} ${ry2}`;
    return (
      <g transform={`translate(${cx} ${cy})`} fill="none">
        <path d={d} stroke={INK} strokeWidth={4.2 * K} {...sw(4.2 * K)} />
        {p.mCurve > 0.5 && <path d={`M${lx} ${ly} l-3 -3`} stroke={INK} strokeWidth={3 * K} {...sw(3 * K)} />}
        {p.mCurve > 0.5 && <path d={`M${rxp} ${ry2} l3 -3`} stroke={INK} strokeWidth={3 * K} {...sw(3 * K)} />}
      </g>
    );
  }
  const topC = -H * 0.18 + c * 0.2 * (1 - rd);
  const botC = H * 1.18 + c * 0.9 * (1 - rd) * 0.6;
  const d = `M${lx} ${ly} Q${lx * 0.35} ${topC - 1} 0 ${topC * 0.9} Q${rxp * 0.35} ${topC - 1} ${rxp} ${ry2} Q${rxp * 0.9} ${botC} 0 ${botC} Q${lx * 0.9} ${botC} ${lx} ${ly}Z`;
  const th = Math.min(H * 0.5, 8) * p.mTeeth;
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <clipPath id={idc}><path d={d} /></clipPath>
      <path d={d} fill="#4a1a28" />
      <g clipPath={`url(#${idc})`}>
        {p.mTongue > 0.1 && <ellipse cx={0} cy={botC * 0.92} rx={w * 0.62} ry={Math.max(3, H * 0.42 * p.mTongue + 2)} fill="#e0707f" />}
        {th > 0.5 && <rect x={-w * 0.8} y={topC * 0.9 - 1} width={w * 1.6} height={th + 1} fill={teethCol} />}
      </g>
      <path d={d} fill="none" stroke={INK} strokeWidth={3.8 * K} {...sw(3.8 * K)} />
    </g>
  );
}

// ---------- ПРИЧЁСКИ: слой «сзади» и слой «спереди» относительно головы
function hairLayers(style: string, o: { rx: number; ry: number; fcx: number; c: number; s: number; col: string; swing: number; id: string; seed: number }) {
  const { rx, ry, fcx, c, s, col, swing } = o;
  const dk = darken(col, 0.28), lt = lighten(col, 0.22);
  const stroke = { stroke: INK, strokeWidth: 3.6, strokeLinejoin: 'round' as const };
  const back: React.ReactNode[] = [], front: React.ReactNode[] = [];
  const fw = rx * 0.92 * Math.max(c, 0.34); // полуширина «лицевой» области
  const R = 1.1;
  // общий колпак: внешняя дуга минус лицевая область
  const cap = (hy: number, side = 0.28, thick = R) => {
    const xl = fcx - fw, xr = fcx + fw;
    const ox = rx * thick, oy = ry * thick;
    const yS = ry * side;
    return `M${-ox} ${yS} C${-ox} ${-oy * 0.75} ${-ox * 0.55} ${-oy} 0 ${-oy} C${ox * 0.55} ${-oy} ${ox} ${-oy * 0.75} ${ox} ${yS} C${ox} ${yS + ry*0.08} ${Math.min(ox, xr + 4)} ${yS} ${Math.min(ox, xr + 4)} ${yS} C${xr + 2} ${-ry * 0.1} ${xr - fw * 0.25} ${hy * 0.9} ${fcx + fw * 0.2} ${hy} C${fcx - fw * 0.3} ${hy * 1.15} ${xl + fw * 0.25} ${hy * 0.85} ${xl - 2} ${-ry * 0.1} L${Math.max(-ox, xl - 4)} ${yS} C${Math.max(-ox, xl - 4) - (xl+ox)*0.3} ${yS + ry*0.12} ${-ox} ${yS + ry*0.02} ${-ox} ${yS}Z`;
  };
  const shine = (x: number, y: number, w: number) => <ellipse cx={x} cy={y} rx={w} ry={w * 0.32} fill={lt} opacity={0.5} transform={`rotate(-18 ${x} ${y})`} />;
  switch (style) {
    case 'bald': break;
    case 'buzz': front.push(<path key="c" d={cap(-ry * 0.55, 0.1, 1.02)} fill={dk} {...stroke} strokeWidth={2.6} />); break;
    case 'crop':
      front.push(<path key="c" d={cap(-ry * 0.5, 0.22, 1.06)} fill={col} {...stroke} />, shine(-rx * 0.2 + fcx * 0.3, -ry * 0.82, rx * 0.3)); break;
    case 'short':
      front.push(<path key="c" d={cap(-ry * 0.42, 0.3, 1.08)} fill={col} {...stroke} />,
        <path key="f" d={`M${fcx - fw * 0.9} ${-ry * 0.42} Q${fcx - fw * 0.2} ${-ry * 0.1} ${fcx + fw * 0.55} ${-ry * 0.46}`} fill="none" stroke={dk} strokeWidth={2.4} opacity={0.6} />, shine(-rx * 0.15, -ry * 0.84, rx * 0.3)); break;
    case 'spiky': {
      const sp: React.ReactNode[] = [];
      for (let i = 0; i < 7; i++) {
        const a = rad(-160 + i * 22), bx = Math.cos(a) * rx * 0.98, by = Math.sin(a) * ry * 0.98;
        const tx = Math.cos(a) * rx * 1.28 + (i - 3) * 2, ty = Math.sin(a) * ry * 1.3 - 4;
        const na = a + rad(12), cx2 = Math.cos(na) * rx * 0.98, cy2 = Math.sin(na) * ry * 0.98;
        sp.push(<path key={i} d={`M${bx} ${by} L${tx} ${ty} L${cx2} ${cy2}Z`} fill={col} {...stroke} />);
      }
      back.push(...sp);
      front.push(<path key="c" d={cap(-ry * 0.46, 0.2, 1.05)} fill={col} {...stroke} />, shine(-rx * 0.15, -ry * 0.8, rx * 0.3)); break;
    }
    case 'bob':
      back.push(<path key="b" d={`M${-rx * 1.12} ${-ry * 0.3} C${-rx * 1.3} ${ry * 0.6} ${-rx * 1.1} ${ry * 0.95} ${-rx * 0.7} ${ry * 0.98} L${rx * 0.7} ${ry * 0.98} C${rx * 1.1} ${ry * 0.95} ${rx * 1.3} ${ry * 0.6} ${rx * 1.12} ${-ry * 0.3} Z`} fill={col} {...stroke} />);
      front.push(<path key="c" d={cap(-ry * 0.36, 0.36, 1.1)} fill={col} {...stroke} />,
        <path key="fr" d={`M${fcx - fw} ${-ry * 0.36} Q${fcx} ${-ry * 0.12} ${fcx + fw} ${-ry * 0.36}`} fill="none" stroke={dk} strokeWidth={2.4} opacity={0.5} />, shine(-rx * 0.2, -ry * 0.86, rx * 0.32)); break;
    case 'long':
      back.push(<path key="b" d={`M${-rx * 1.1} ${-ry * 0.3} C${-rx * 1.5} ${ry * 0.8} ${-rx * 1.3} ${ry * 1.7} ${-rx * 0.8} ${ry * 1.9} L${rx * 0.8} ${ry * 1.9} C${rx * 1.3} ${ry * 1.7} ${rx * 1.5} ${ry * 0.8} ${rx * 1.1} ${-ry * 0.3} Z`} fill={col} {...stroke} />);
      front.push(<path key="c" d={cap(-ry * 0.4, 0.42, 1.1)} fill={col} {...stroke} />, shine(-rx * 0.2, -ry * 0.86, rx * 0.32)); break;
    case 'ponytail': {
      const dir = -(s >= 0 ? 1 : -1) * (Math.abs(s) > 0.2 ? 1 : 0.0001); // хвост — на затылке
      const sideSign = Math.abs(s) > 0.2 ? dir : 1;
      const tx = sideSign * rx * (0.95 + Math.abs(s) * 0.4), ty = -ry * 0.1;
      back.push(<g key="t" transform={`translate(${tx} ${ty}) rotate(${swing * 1.4 + sideSign * 8})`}>
        <path d={`M0 0 C${sideSign * 22} ${-6} ${sideSign * 38} ${18} ${sideSign * 30} ${ry * 1.0} C${sideSign * 22} ${ry * 1.15} ${sideSign * 6} ${ry * 0.9} ${-sideSign * 2} ${ry * 0.2}Z`} fill={col} {...stroke} />
        <rect x={-6} y={-8} width={14} height={14} rx={5} fill="#f2c94c" stroke={INK} strokeWidth={3 * K} /></g>);
      front.push(<path key="c" d={cap(-ry * 0.4, 0.3, 1.07)} fill={col} {...stroke} />, shine(-rx * 0.15, -ry * 0.85, rx * 0.3)); break;
    }
    case 'twin_buns': {
      [-1, 1].forEach((k) => back.push(<circle key={'b' + k} cx={k * rx * 0.78 * (0.6 + 0.4 * c) + (k * s * 0 )} cy={-ry * 0.86} r={rx * 0.34} fill={col} {...stroke} />));
      front.push(<path key="c" d={cap(-ry * 0.4, 0.3, 1.07)} fill={col} {...stroke} />, shine(-rx * 0.15, -ry * 0.85, rx * 0.3)); break;
    }
    case 'bun':
      back.push(<circle key="bun" cx={-s * rx * 0.5} cy={-ry * 1.03} r={rx * 0.38} fill={col} {...stroke} />);
      front.push(<path key="c" d={cap(-ry * 0.46, 0.25, 1.07)} fill={col} {...stroke} />, shine(-rx * 0.1, -ry * 0.88, rx * 0.28)); break;
    case 'curly': case 'afro': {
      const r = mulberry32(o.seed);
      const n = style === 'afro' ? 16 : 12;
      const big = style === 'afro' ? 1.4 : 1.12;
      for (let i = 0; i < n; i++) {
        const a = rad(-198 + (i / (n - 1)) * 216);
        const cx = Math.cos(a) * rx * big, cy = Math.sin(a) * ry * big * 0.98 - 2;
        back.push(<circle key={i} cx={cx} cy={cy} r={rx * (0.25 + r() * 0.07) * (style === 'afro' ? 1.35 : 1)} fill={col} {...stroke} />);
      }
      front.push(<path key="c" d={cap(-ry * 0.5, 0.18, 1.04)} fill={col} stroke="none" />, shine(-rx * 0.15, -ry * 0.78, rx * 0.3)); break;
    }
    case 'elder_thin':
      [-1, 1].forEach((k) => back.push(<path key={'t' + k} d={`M${k * rx * 1.0} ${-ry * 0.45} C${k * rx * 1.25} ${-ry * 0.3} ${k * rx * 1.22} ${ry * 0.3} ${k * rx * 0.98} ${ry * 0.34} C${k * rx * 0.95} ${ry * 0.1} ${k * rx * 0.96} ${-ry * 0.2} ${k * rx * 0.9} ${-ry * 0.4}Z`} fill={col} {...stroke} />));
      front.push(<path key="w" d={`M${-rx * 0.5} ${-ry * 0.82} Q${-rx * 0.1} ${-ry * 0.98} ${rx * 0.4} ${-ry * 0.84}`} fill="none" stroke={darken(col, 0.3)} strokeWidth={3} {...sw(3)} />); break;
    default: break;
  }
  return { back, front };
}

function BackHair({ spec, rx, ry, col, shape }: any) {
  const st = spec.hair.style;
  if (st === 'bald') return null;
  if (st === 'elder_thin') return <path d={headPath(rx * 1.0, ry * 1.0, shape)} fill="none" />;
  const sc = st === 'buzz' ? 1.0 : 1.04;
  return <g><path d={headPath(rx * sc, ry * sc, shape)} fill={col} stroke={INK} strokeWidth={3.8 * K} strokeLinejoin="round" />
    <path d={`M${-rx * 0.45} ${-ry * 0.55} Q0 ${-ry * 0.3} ${rx * 0.45} ${-ry * 0.55}`} fill="none" stroke={darken(col, 0.3)} strokeWidth={3} opacity={0.5} />
    <ellipse cx={-rx * 0.3} cy={-ry * 0.62} rx={rx * 0.3} ry={ry * 0.09} fill={lighten(col, 0.25)} opacity={0.4} /></g>;
}

// ---------- ЛИЦО + ГОЛОВА
function Head({ spec, d, p, uid, light, swing, blink }: { spec: CharSpec; d: Dims; p: Pose; uid: string; light: LightCfg; swing: number; blink: number }) {
  const rx = d.headRx, ry = d.headRy;
  const ph = rad(clamp(p.yaw + p.headYaw, -2.05, 2.05) * 90);
  const c = Math.cos(ph), s = Math.sin(ph);
  const fcx = s * rx * 0.62;
  const nod = p.nod; // + вниз
  const fy = nod * 9;
  const skin = spec.skin;
  const sh = darken(skin, 0.14);
  const acc = spec.accessories || [];
  const hairCol = spec.hair.color;
  const browCol = spec.brow || darken(hairCol, 0.15);
  const back = c < -0.1;
  const faceC = Math.max(c, 0.34);
  const eyeY = 8 + fy + (spec.age === 'child' ? 4 : 0);
  const eyeDX = rx * (spec.faceStyle === 'dot' ? 0.36 : 0.38) * faceC;
  const eyeOpen = clamp(p.eyeOpen * (1 - p.blink), 0, 1.35);
  const blinkAmt = blink;
  const eo = clamp(eyeOpen * (1 - blinkAmt), 0, 1.35);
  const farSide = s > 0 ? 1 : -1; // экранный знак дальнего глаза
  const vis = (side: number) => (Math.abs(s) > 0.74 && side === farSide ? clamp(1 - (Math.abs(s) - 0.74) / 0.2, 0, 1) : 1);
  const gid = uid + 'hg';
  const hl = light.dir;
  const faceW = faceC;
  const mouthY = ry * 0.52 + fy * 0.9 + p.mOff * 0.5 + (spec.age === 'child' ? 2 : 0);
  const hairL = hairLayers(spec.hair.style, { rx, ry, fcx, c, s, col: hairCol, swing, id: uid, seed: hashStr(spec.id) });
  const noseBump = clamp((Math.abs(s) - 0.35) / 0.4, 0, 1);
  const noseFront = clamp((c - 0.45) / 0.5, 0, 1);
  const earVis = (side: number) => (Math.abs(s) > 0.3 && side === farSide ? clamp(1 - (Math.abs(s) - 0.3) / 0.5, 0, 1) : 1);
  const wr = acc.includes('wrinkles');
  const brows: React.ReactNode[] = [];
  [-1, 1].forEach((sd) => {
    const isR = sd === -1; // экранный левый = правая бровь персонажа
    const inn = isR ? p.bIn_R : p.bIn_L, out = isR ? p.bOut_R : p.bOut_L;
    const ex = sd * eyeDX + fcx * 0.95;
    const by = eyeY - 30 - d.browY + p.bRaise + fy * 0.4;
    const x1 = ex - sd * 12 * faceW, x2 = ex + sd * 15 * faceW;
    brows.push(<g key={sd} opacity={vis(sd)}><path d={`M${x1} ${by + inn} Q${(x1 + x2) / 2} ${by + (inn + out) / 2 - 4} ${x2} ${by + out}`} fill="none" stroke={browCol} strokeWidth={d.browW} {...sw(d.browW)} /></g>);
  });
  const shapePath = headPath(rx, ry, spec.headShape || 'round');
  return (
    <g>
      <defs>
        <radialGradient id={gid} cx={hl > 0 ? '36%' : '64%'} cy="30%" r="80%">
          <stop offset="0%" stopColor={lighten(skin, 0.28)} /><stop offset="55%" stopColor={skin} /><stop offset="100%" stopColor={darken(skin, 0.16)} />
        </radialGradient>
      </defs>
      {hairL.back}
      <path d={shapePath} fill={`url(#${gid})`} stroke={INK} strokeWidth={4.4 * K} strokeLinejoin="round" />
      {[-1, 1].map((sd) => <g key={'ear' + sd} opacity={earVis(sd)} transform={`translate(${sd * (rx * c * 0.98 + (c > 0.2 ? 2 : 0)) - (Math.abs(s) > 0.5 ? s * 4 : 0)} ${fy * 0.3 + 6})`}>
        <ellipse cx={0} cy={0} rx={9} ry={13} fill={skin} stroke={INK} strokeWidth={3.6 * K} /><ellipse cx={0} cy={1} rx={3.4} ry={6} fill={sh} opacity={0.55} />
        {acc.includes('earrings') && <circle cx={0} cy={17} r={4} fill="#f2c94c" stroke={INK} strokeWidth={2.2 * K} />}
      </g>)}
      {/* глянец и контровой свет */}
      <ellipse cx={-hl * rx * 0.38} cy={-ry * 0.5} rx={rx * 0.3} ry={ry * 0.12} fill="#fff" opacity={0.32} transform={`rotate(${-hl * 28} ${-hl * rx * 0.38} ${-ry * 0.5})`} />
      <path d={shapePath} fill="none" stroke={light.rim} strokeWidth={3} opacity={0.55} clipPath={`url(#${uid}rimc)`} />
      <clipPath id={uid + 'rimc'}><rect x={hl > 0 ? rx * 0.55 : -rx * 1.2} y={-ry * 1.2} width={rx * 0.7} height={ry * 2.4} /></clipPath>
      {!back && <g>
      {/* щёки */}
      {p.blush > 0.02 && [-1, 1].map((sd) => <ellipse key={sd} cx={sd * eyeDX * 1.3 + fcx} cy={eyeY + 26 + fy} rx={14 * faceW} ry={8.5} fill="#ff6f7d" opacity={0.55 * p.blush * vis(sd)} />)}
      {acc.includes('freckles') && [-1, 1].map((sd) => <g key={sd} opacity={0.75 * vis(sd)} fill={darken(skin, 0.28)}>{[[-6, 0], [4, -3], [0, 6], [9, 4]].map(([a, b], i) => <circle key={i} cx={sd * eyeDX * 1.05 + fcx + a * faceW} cy={eyeY + 20 + b + fy} r={1.9} />)}</g>)}
      {wr && <g stroke={darken(skin, 0.3)} strokeWidth={2.2} fill="none" opacity={0.7} {...sw(2.2)}>{[-1, 1].map((sd) => <g key={sd} opacity={vis(sd)}><path d={`M${sd * eyeDX + fcx - 10 * faceW} ${eyeY + 20 + fy} q10 5 20 0`} /><path d={`M${sd * eyeDX + fcx - 14 * faceW} ${eyeY - 38 + fy} q14 -4 28 0`} /></g>)}</g>}
      {/* глаза */}
      {[-1, 1].map((sd) => (
        <Eye key={sd} cx={sd * eyeDX + fcx} cy={eyeY} w={faceW} open={eo} slope={p.lidSlope} look={[p.lookX, p.lookY]} pupil={p.pupil} spec={spec} skin={sd === -1 ? skin : skin} uid={uid} side={sd < 0 ? 'a' : 'b'} vis={vis(sd)} sparkle={p.sparkle} lashes={spec.lashes} flip={sd} />
      ))}
      {brows}
      {/* нос: спереди — дуга, в профиль — выступ */}
      <g opacity={noseFront}><path d={`M${fcx - 5 * faceW} ${eyeY + 26 + fy} q${5 * faceW} 6 ${10 * faceW} 0`} fill="none" stroke={darken(skin, 0.35)} strokeWidth={2.4} opacity={spec.faceStyle === 'dot' ? 0 : 0.8} {...sw(2.4)} /></g>
      {noseBump > 0.02 && <g opacity={noseBump}><path d={`M${(s > 0 ? 1 : -1) * rx * 0.9} ${eyeY + 8 + fy} c${(s > 0 ? 1 : -1) * 22} 2 ${(s > 0 ? 1 : -1) * 22} 22 ${(s > 0 ? -1 : 1) * 2} 26Z`} fill={skin} stroke={INK} strokeWidth={3.6 * K} strokeLinejoin="round" /></g>}
      {/* усы/борода */}
      {acc.includes('mustache') && <path d={`M${fcx - 20 * faceW} ${mouthY - 9} Q${fcx - 8 * faceW} ${mouthY - 20} ${fcx} ${mouthY - 11} Q${fcx + 8 * faceW} ${mouthY - 20} ${fcx + 20 * faceW} ${mouthY - 9} Q${fcx + 10 * faceW} ${mouthY - 5} ${fcx} ${mouthY - 7} Q${fcx - 10 * faceW} ${mouthY - 5} ${fcx - 20 * faceW} ${mouthY - 9}Z`} fill={hairCol} stroke={INK} strokeWidth={3 * K} strokeLinejoin="round" />}
      {acc.includes('beard') && <ellipse cx={fcx} cy={mouthY} rx={20 * faceW + 6} ry={13 + p.mH * 10} fill={mix(skin, hairCol, 0.12)} opacity={0.0} />}
      {acc.includes('beard') && <path d={`M${-rx * 0.92} ${ry * 0.05} C${-rx * 0.9} ${ry * 0.7} ${-rx * 0.4} ${ry * 1.12} 0 ${ry * 1.1} C${rx * 0.4} ${ry * 1.12} ${rx * 0.9} ${ry * 0.7} ${rx * 0.92} ${ry * 0.05} C${rx * 0.7} ${ry * 0.3} ${rx * 0.5} ${mouthY - 4} ${fcx + rx * 0.2} ${mouthY - 8} L${fcx - rx * 0.2} ${mouthY - 8} C${-rx * 0.5} ${mouthY - 4} ${-rx * 0.7} ${ry * 0.3} ${-rx * 0.92} ${ry * 0.05}Z`} fill={hairCol} stroke={INK} strokeWidth={3.6 * K} strokeLinejoin="round" opacity={0.96} clipPath={`url(#${uid}beardc)`} />}
      <clipPath id={uid + 'beardc'}><path d={shapePath} transform="scale(1.04)" /></clipPath>
      {acc.includes('beard') && <ellipse cx={fcx} cy={mouthY + 1} rx={(16 + p.mW * 6) * faceW + 4} ry={9 + p.mH * 12} fill={mix(skin, '#c98f6b', 0.35)} stroke={INK} strokeWidth={2.6 * K} />}
      <Mouth p={p} cx={fcx} cy={mouthY} wScale={faceW} teethCol="#fffdf4" />
      {acc.includes('stubble') && <path d={shapePath} fill="none" stroke={darken(hairCol, 0.1)} strokeWidth={0} />}
      {/* спец-эффекты эмоций */}
      {p.sweat > 0.1 && <path d={`M${rx * 0.78} ${-ry * 0.35} q9 14 0 22 q-9 -8 0 -22Z`} fill="#8fd4ff" stroke={INK} strokeWidth={2.6 * K} opacity={p.sweat} />}
      {p.tear > 0.1 && <path d={`M${-eyeDX + fcx} ${eyeY + 18 + fy} q8 14 0 20 q-8 -6 0 -20Z`} fill="#8fd4ff" stroke={INK} strokeWidth={2.2 * K} opacity={p.tear} />}
      {p.vein > 0.1 && <g stroke="#e5383b" strokeWidth={3.4} {...sw(3.4)} opacity={p.vein} transform={`translate(${rx * 0.62} ${-ry * 0.62})`}><path d="M-8 -3 q5 3 8 -3 M-8 5 q5 -3 8 3 M3 -6 q3 6 9 4 M3 8 q3 -6 9 -4" fill="none" /></g>}
      </g>}
      {back ? <BackHair spec={spec} rx={rx} ry={ry} col={hairCol} shape={spec.headShape || 'round'} /> : hairL.front}
      {/* аксессуары */}
      {(acc.includes('glasses_round') || acc.includes('glasses_square')) && (
        <g fill="none" stroke={INK} strokeWidth={3.6 * K}>
          {[-1, 1].map((sd) => acc.includes('glasses_round')
            ? <ellipse key={sd} cx={sd * eyeDX + fcx} cy={eyeY} rx={19 * faceW} ry={19} opacity={vis(sd)} fill="#a8d8ff" fillOpacity={0.14} />
            : <rect key={sd} x={sd * eyeDX + fcx - 19 * faceW} y={eyeY - 16} width={38 * faceW} height={32} rx={7} opacity={vis(sd)} fill="#a8d8ff" fillOpacity={0.14} />)}
          <path d={`M${fcx - eyeDX + 19 * faceW} ${eyeY - 4} Q${fcx} ${eyeY - 10} ${fcx + eyeDX - 19 * faceW} ${eyeY - 4}`} opacity={faceW > 0.5 ? 1 : 0} />
          <path d={`M${fcx - eyeDX - 19 * faceW} ${eyeY - 2} L${-rx * 1.0} ${eyeY - 6}`} opacity={0.8} /><path d={`M${fcx + eyeDX + 19 * faceW} ${eyeY - 2} L${rx * 1.0} ${eyeY - 6}`} opacity={0.8} />
        </g>
      )}
      {acc.includes('headphones') && <g><path d={`M${-rx * 1.04} 4 C${-rx * 1.1} ${-ry * 1.4} ${rx * 1.1} ${-ry * 1.4} ${rx * 1.04} 4`} fill="none" stroke={INK} strokeWidth={9 * K} {...sw(9 * K)} /><path d={`M${-rx * 1.04} 4 C${-rx * 1.1} ${-ry * 1.4} ${rx * 1.1} ${-ry * 1.4} ${rx * 1.04} 4`} fill="none" stroke={spec.accent || '#e0793a'} strokeWidth={4 * K} {...sw(4 * K)} />{[-1, 1].map((sd) => <rect key={sd} x={sd * rx * 1.04 - 9} y={-10} width={18} height={30} rx={8} fill={spec.accent || '#e0793a'} stroke={INK} strokeWidth={3.4 * K} opacity={earVis(sd)} />)}</g>}
      {acc.includes('beanie') && <g><path d={`M${-rx * 1.06} -4 C${-rx * 1.1} ${-ry * 1.35} ${rx * 1.1} ${-ry * 1.35} ${rx * 1.06} -4 Q0 ${-ry * 0.45} ${-rx * 1.06} -4Z`} fill={spec.accent || '#d9496b'} stroke={INK} strokeWidth={3.8 * K} strokeLinejoin="round" /><circle cx={0} cy={-ry * 1.2} r={rx * 0.22} fill={lighten(spec.accent || '#d9496b', 0.35)} stroke={INK} strokeWidth={3.4 * K} /></g>}
      {acc.includes('cap') && <g><path d={`M${-rx * 1.04} -6 C${-rx * 1.05} ${-ry * 1.3} ${rx * 1.05} ${-ry * 1.3} ${rx * 1.04} -6 Q0 ${-ry * 0.5} ${-rx * 1.04} -6Z`} fill={spec.accent || '#3a7d5c'} stroke={INK} strokeWidth={3.8 * K} /><path d={`M${(s >= 0 ? 1 : -1) * rx * 0.1} ${-ry * 0.5} q${(s >= 0 ? 1 : -1) * rx * 0.8} ${-4} ${(s >= 0 ? 1 : -1) * rx * 1.0} 8 q${-(s >= 0 ? 1 : -1) * rx * 0.6} 6 ${-(s >= 0 ? 1 : -1) * rx * 1.0} -2Z`} fill={darken(spec.accent || '#3a7d5c', 0.2)} stroke={INK} strokeWidth={3.4 * K} /></g>}
      {acc.includes('bow') && <g transform={`translate(${-rx * 0.62} ${-ry * 0.92})`}><path d="M0 0 L-16 -10 L-16 10Z M0 0 L16 -10 L16 10Z" fill="#e5383b" stroke={INK} strokeWidth={3 * K} strokeLinejoin="round" /><circle r={4.5} fill="#e5383b" stroke={INK} strokeWidth={2.6 * K} /></g>}
      {acc.includes('bandage') && <g transform={`translate(${rx * 0.4} ${ry * 0.12}) rotate(-24)`}><rect x={-13} y={-6} width={26} height={12} rx={4} fill="#f4dcc0" stroke={INK} strokeWidth={2.6 * K} /><rect x={-4} y={-6} width={8} height={12} fill="#e8c6a0" /></g>}
    </g>
  );
}

// ---------- ОДЕЖДА (верх): внешний вид торса
function Torso({ spec, d, p, uid, proj }: { spec: CharSpec; d: Dims; p: Pose; uid: string; proj: ReturnType<typeof makeProj> }) {
  const ph = rad(clamp(p.yaw, -2.05, 2.05) * 90);
  const c = Math.cos(ph), s = Math.sin(ph);
  const back = c < -0.1;
  const cw = 0.6 + 0.4 * Math.abs(c);
  const top = d.torsoH, bw = d.shW * cw, hw = d.hipW * (0.66 + 0.34 * Math.abs(c));
  const col = spec.top.color, col2 = spec.top.color2 || lighten(col, 0.35);
  const style = spec.top.style;
  const gid = uid + 'tg';
  const belly = spec.age === 'elder' || spec.build === 'broad' ? 6 : 0;
  const cx = s * 6;
  const sh = d.shW * cw;
  const path = `M${-bw / 2 + 12} ${-top} Q${-bw / 2} ${-top} ${-bw / 2} ${-top + 14} L${-hw / 2 - belly} ${-14} Q${-hw / 2 - belly} 2 ${-hw / 2 + 12} 2 L${hw / 2 - 12} 2 Q${hw / 2 + belly} 2 ${hw / 2 + belly} ${-14} L${bw / 2} ${-top + 14} Q${bw / 2} ${-top} ${bw / 2 - 12} ${-top}Z`;
  const dress = style === 'dress' || style === 'cardigan' && false;
  const skirtOut = spec.bottom.style === 'skirt' || spec.bottom.style === 'dress';
  const skirtLen = spec.bottom.style === 'dress' ? 0.38 : 0.26;
  return (
    <g>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={lighten(col, 0.22)} /><stop offset="0.5" stopColor={col} /><stop offset="1" stopColor={darken(col, 0.22)} /></linearGradient></defs>
      {skirtOut && <path d={`M${-hw / 2 - 2} -16 L${-hw / 2 - 22 * cw} ${d.legL * skirtLen} Q0 ${d.legL * skirtLen + 10} ${hw / 2 + 22 * cw} ${d.legL * skirtLen} L${hw / 2 + 2} -16Z`} fill={spec.bottom.color} stroke={INK} strokeWidth={4.2 * K} strokeLinejoin="round" transform={`translate(0 ${d.legL * skirtLen * 0 })`} />}
      <path d={path} fill={`url(#${gid})`} stroke={INK} strokeWidth={4.4 * K} strokeLinejoin="round" />
      {/* детали */}
      {!back && <g>
      {style === 'hoodie' && <g><path d={`M${-bw * 0.26 + cx} ${-top + 2} Q${cx} ${-top + 24} ${bw * 0.26 + cx} ${-top + 2}`} fill={darken(col, 0.3)} stroke={INK} strokeWidth={3.4 * K} /><path d={`M${-bw * 0.28 + cx} ${-top * 0.28} h${bw * 0.56} l-5 22 h${-bw * 0.46}Z`} fill={darken(col, 0.12)} stroke={INK} strokeWidth={3 * K} strokeLinejoin="round" /></g>}
      {style === 'tshirt' && <path d={`M${-bw * 0.17 + cx} ${-top + 1} Q${cx} ${-top + 20} ${bw * 0.17 + cx} ${-top + 1}`} fill="none" stroke={INK} strokeWidth={3.4 * K} />}
      {style === 'shirt' && <g><path d={`M${-bw * 0.2 + cx} ${-top + 1} L${cx} ${-top + 24} L${bw * 0.2 + cx} ${-top + 1}`} fill="#fff" stroke={INK} strokeWidth={3.2 * K} strokeLinejoin="round" opacity={0.95} /><path d={`M${cx} ${-top + 22} L${cx} -2`} stroke={darken(col, 0.3)} strokeWidth={2.4 * K} />{[0.35, 0.55, 0.75].map((t, i) => <circle key={i} cx={cx} cy={-top + t * top} r={2.2} fill={darken(col, 0.4)} />)}</g>}
      {style === 'sweater' && [0.3, 0.6, 0.9].map((t, i) => <path key={i} d={`M${-bw / 2 + 6} ${-top * t} h${bw - 12}`} stroke={darken(col, 0.15)} strokeWidth={2.6} opacity={0.5} />)}
      {style === 'jacket' && <g><path d={`M${cx} ${-top + 2} L${cx} 0`} stroke={INK} strokeWidth={3.4 * K} /><path d={`M${cx - 16} ${-top + 1} L${cx} ${-top + 20} L${cx + 16} ${-top + 1}`} fill={col2} stroke={INK} strokeWidth={3 * K} strokeLinejoin="round" /></g>}
      {style === 'cardigan' && <g><path d={`M${cx} ${-top + 2} L${cx} 0`} stroke={INK} strokeWidth={3.4 * K} /><path d={`M${cx - 14} ${-top + 1} Q${cx} ${-top + 30} ${cx + 14} ${-top + 1}`} fill={col2} stroke={INK} strokeWidth={3 * K} />{[0.4, 0.62, 0.84].map((t, i) => <circle key={i} cx={cx} cy={-top + t * top} r={2.6} fill={col2} stroke={INK} strokeWidth={1.8 * K} />)}</g>}
      {style === 'dress' && <path d={`M${-bw / 2 + 4} ${-top * 0.38} h${bw - 8}`} stroke={col2} strokeWidth={7} opacity={0.9} />}
      {(spec.top.style === 'tshirt' || style === 'hoodie') && spec.top.color2 && <path d={`M${-bw / 2 + 4} ${-top * 0.55} h${bw - 8}`} stroke={col2} strokeWidth={5} opacity={0.35} />}
      {style === 'tshirt' && spec.accent && null}
      </g>}
      {/* пояс */}
      <rect x={-hw / 2 - belly} y={-12} width={hw + belly * 2} height={9} rx={3} fill={darken(spec.bottom.color, 0.25)} stroke={INK} strokeWidth={2.6 * K} opacity={skirtOut ? 0 : 1} />
      {(spec.accessories || []).includes('scarf') && <path d={`M${-bw * 0.3} ${-top - 4} Q0 ${-top + 14} ${bw * 0.3} ${-top - 4} L${bw * 0.24} ${-top + 10} Q0 ${-top + 26} ${-bw * 0.24} ${-top + 10}Z`} fill={spec.accent || '#d9496b'} stroke={INK} strokeWidth={3.4 * K} strokeLinejoin="round" />}
      {(spec.accessories || []).includes('backpack') && <g><path d={`M${-bw * 0.32} ${-top + 4} L${-bw * 0.25} -20`} stroke={darken(spec.accent || '#c9503a', 0.1)} strokeWidth={7} {...sw(7)} /><path d={`M${bw * 0.32} ${-top + 4} L${bw * 0.25} -20`} stroke={darken(spec.accent || '#c9503a', 0.1)} strokeWidth={7} {...sw(7)} /></g>}
      {void proj}
    </g>
  );
}

// ---------- ПЕРСОНАЖ
export const Character: React.FC<Props> = ({ spec, pose: p, uid, light = { dir: 1, rim: '#bfe6ff' }, hairSwing = 0, showGround = false }) => {
  const d = dimsOf(spec);
  const proj = makeProj(p.yaw);
  const skin = spec.skin;
  const sleeve = spec.top.style === 'tshirt' || spec.top.style === 'dress' || spec.top.style === 'tank' ? 'short' : 'long';
  const topCol = spec.top.color;
  const ph = rad(clamp(p.yaw, -1.2, 1.2) * 90);
  const c = Math.cos(ph), s = Math.sin(ph);

  // --- ноги (определяют высоту таза: автозаземление)
  const legPts = (side: number, pre: string) => {
    const hu = side * d.hipW * 0.30 * (p.stance * 3 + 0.4 + 0.0) * 1.0;
    const hip = proj(hu * 0 + side * d.hipW * 0.24 + side * p.stance * 40, 0, 0);
    const d1 = limbDir(side * (0.0 + 1), p[pre + '_a1'] + side * 0, p[pre + '_b1']);
    // отведение вбок ноги: небольшое наружу при stance
    const t = d.legL / 2;
    const dd1 = limbDir(side, p[pre + '_a1'] + p.stance * 28, p[pre + '_b1']);
    const dd2 = limbDir(side, p[pre + '_a2'] + p.stance * 28, p[pre + '_b2']);
    void d1;
    const hu3 = side * d.hipW * 0.24;
    const kn = { u: hu3 + dd1.u * t, f: dd1.f * t, up: dd1.up * t };
    const an = { u: kn.u + dd2.u * t, f: kn.f + dd2.f * t, up: kn.up + dd2.up * t };
    void hip;
    return { hip: { u: hu3, f: 0, up: 0 }, kn, an };
  };
  const LR = legPts(-1, 'lR'), LL = legPts(1, 'lL');
  const lowest = Math.max(-LR.an.up, -LL.an.up);
  const pelvisUp = lowest + 7 + p.y; // 7 — подошва/каблук
  const scaleSquash = p.squash;
  // --- проекция в экран: общий хелпер; точка в локальном пространстве таза (up вверх от таза)
  const P = (q: { u: number; f: number; up: number }) => proj(q.u, q.f, q.up);
  const pelvisY = -pelvisUp;

  // --- ступни
  const foot = (an: any, side: number, pre: string) => {
    const ang = p[pre + '_b2'];
    const toe = { u: an.u + side * 2, f: an.f + d.footL * 0.95, up: an.up - 4 + Math.sin(rad(-ang)) * 0 };
    const a = P(an), t = P(toe);
    return { a, t };
  };
  const shoeCol = spec.shoes?.color || '#3a2a22';
  const legCol = spec.bottom.style === 'shorts' ? skin : spec.bottom.color;
  const shortsCut = spec.bottom.style === 'shorts' ? 0.38 : 1;
  const legNodes = (L: any, side: number, pre: string) => {
    const h = P(L.hip), k = P(L.kn), a = P(L.an);
    const f = foot(L.an, side, pre);
    return { h, k, a, f, z: (h.z + k.z + a.z) / 3 };
  };
  const nR = legNodes(LR, -1, 'lR'), nL = legNodes(LL, 1, 'lL');
  const drawLeg = (n: any, key: string) => {
    const kx = n.h.x + (n.k.x - n.h.x) * shortsCut, ky = n.h.y + (n.k.y - n.h.y) * shortsCut;
    return (
      <g key={key}>
        <Tube pts={[[n.h.x, n.h.y], [n.k.x, n.k.y], [n.a.x, n.a.y]]} w={d.legW} fill={skin} hi={lighten(skin, 0.3)} />
        {spec.bottom.style !== 'dress' && spec.bottom.style !== 'skirt' && <Tube pts={[[n.h.x, n.h.y], [spec.bottom.style === 'shorts' ? kx : n.k.x, spec.bottom.style === 'shorts' ? ky : n.k.y], ...(spec.bottom.style === 'shorts' ? [] : [[n.a.x, n.a.y] as [number, number]])]} w={d.legW + 1} fill={legCol} hi={lighten(legCol, 0.25)} />}
        <Shoe a={n.f.a} t={n.f.t} w={d.footW} col={shoeCol} style={spec.shoes?.style || 'sneaker'} legW={d.legW} />
      </g>
    );
  };
  // --- руки
  const armNodes = (side: number, pre: string, hp: string) => {
    const shU = side * d.shW * (0.5 * (0.6 + 0.4 * Math.abs(c)) + 0.0) * 1.0 / (1) * 1;
    const shUreal = side * (d.shW * 0.5 - 6);
    const shoulderUp = d.torsoH - 8 + p.shoulder * 7 - d.hunch * 0;
    const d1 = limbDir(side, p[pre + '_a1'], p[pre + '_b1']);
    const d2 = limbDir(side, p[pre + '_a2'], p[pre + '_b2']);
    const el = { u: shUreal + d1.u * d.armU, f: d1.f * d.armU, up: shoulderUp + d1.up * d.armU };
    const wr = { u: el.u + d2.u * d.armF, f: el.f + d2.f * d.armF, up: el.up + d2.up * d.armF };
    const sh = { u: shUreal, f: 0, up: shoulderUp };
    const S = P(sh), E = P(el), W = P(wr);
    const fa = Math.atan2(W.x - E.x, -(W.y - E.y)) * 180 / Math.PI;
    void shU;
    return { S, E, W, fa, z: S.z, side };
  };
  const aR = armNodes(-1, 'aR', 'hR'), aL = armNodes(1, 'aL', 'hL');
  const drawArm = (n: any, pre: string, hp: 'R' | 'L', key: string) => {
    const upperCol = sleeve === 'short' ? topCol : topCol;
    const forearmCol = sleeve === 'short' ? skin : topCol;
    const midx = n.E.x, midy = n.E.y;
    return (
      <g key={key}>
        <Tube pts={[[n.S.x, n.S.y], [midx, midy]]} w={d.armW} fill={upperCol} hi={lighten(upperCol, 0.3)} />
        <Tube pts={[[midx, midy], [n.W.x, n.W.y]]} w={d.armW - (sleeve === 'short' ? 1 : 0)} fill={forearmCol} hi={lighten(forearmCol, 0.3)} />
        <circle cx={midx} cy={midy} r={d.armW / 2 + 0.4} fill={upperCol} />
        <g transform={`translate(${n.W.x} ${n.W.y})`}><Hand p={p} side={hp} skin={skin} scale={d.handS * 1.05} angle={n.fa} /></g>
      </g>
    );
  };
  // порядок: дальние ноги → дальняя рука → торс → ближние ноги → голова → ближние руки
  const farFirst = (a: any, b: any) => (a.z <= b.z ? [a, b] : [b, a]);
  const legs = nR.z <= nL.z ? [[nR, 'R'], [nL, 'L']] : [[nL, 'L'], [nR, 'R']];
  const farArm = aR.z <= aL.z ? aR : aL, nearArm = aR.z <= aL.z ? aL : aR;
  const armKey = (a: any) => (a === aR ? ['aR', 'R'] : ['aL', 'L']);
  void farFirst;
  const torsoRot = p.lean + p.hunch * 6 * (d.hunch ? 1.4 : 0.8) + p.rot;
  const hunchOff = (spec.age === 'elder' ? 7 : 0) + p.hunch * 5;
  const headBaseUp = d.torsoH + d.neckL * 0.4;
  const sx = 1, sy = scaleSquash;
  const hs = hairSwing;
  const blink = 0;
  const farK = armKey(farArm), nearK = armKey(nearArm);
  const headRot = p.tilt - torsoRot * 0.5;
  const headCenterUp = d.torsoH + d.neckL + d.headRy - 6;
  const flip = 1;
  return (
    <g transform={`scale(${d.scale})`}>
      {showGround && <ellipse cx={0} cy={0} rx={70} ry={12} fill="#000" opacity={0.2} />}
      <g transform={`translate(${p.x} ${pelvisY})`}>{legs.map(([n, k]: any) => drawLeg(n, k))}</g>
      <g transform={`translate(${p.x} ${pelvisY}) scale(${sx} ${sy})`}>
        <g transform={`rotate(${torsoRot} 0 0)`}>
          {drawArm(farArm, farK[0], farK[1] as any, 'far')}
          <g transform={`translate(0 ${hunchOff * 0})`}>
            <rect x={-8} y={-d.torsoH - d.neckL} width={16} height={d.neckL + 16} fill={darken(skin, 0.1)} stroke={INK} strokeWidth={3.6 * K} transform={`translate(${s * 4} 0)`} />
            <Torso spec={spec} d={d} p={p} uid={uid} proj={proj} />
          </g>
          <g transform={`translate(${s * 3 + p.hunch * 6 * (spec.age === 'elder' ? 1.2 : 0.6) * 0} ${-headCenterUp + (p.nod * 2) + hunchOff * -0.2}) rotate(${headRot} 0 ${d.headRy - 4})`}>
            <HeadWrap spec={spec} d={d} p={p} uid={uid} light={light} swing={hs} blinkIn={p.blink} />
          </g>
          {drawArm(nearArm, nearK[0], nearK[1] as any, 'near')}
          {void blink}{void flip}
        </g>
      </g>
    </g>
  );
};

const HeadWrap = ({ spec, d, p, uid, light, swing, blinkIn }: any) => <Head spec={spec} d={d} p={p} uid={uid} light={light} swing={swing} blink={blinkIn} />;

function Shoe({ a, t, w, col, style, legW }: { a: { x: number; y: number }; t: { x: number; y: number }; w: number; col: string; style: string; legW: number }) {
  let dx = t.x - a.x, dy = t.y - a.y;
  // в фас ступня почти не имеет длины по x: рисуем «башмак» шириной w вниз
  const len = Math.hypot(dx, dy);
  const pts: [number, number][] = [[a.x, a.y + 1], [a.x + dx * 0.85, a.y + dy * 0.85 + 2]];
  const boot = style === 'boot';
  return (
    <g>
      <Tube pts={pts} w={w + (boot ? 2 : 0)} fill={col} ow={1.5} hi={lighten(col, 0.35)} />
      <path d={`M${pts[0][0] - w * 0.4} ${pts[0][1] + w * 0.38} L${pts[1][0] + (dx >= 0 ? 1 : -1) * w * 0.3} ${pts[1][1] + w * 0.38}`} stroke={'#f4efe4'} strokeWidth={3.2} opacity={style === 'sneaker' ? 0.9 : 0} {...sw(3.2)} />
      {void len}{void legW}
    </g>
  );
}
