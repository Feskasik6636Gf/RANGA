import React from 'react';
import { INK, Pal, W, H } from '../theme';
import { darken, lighten, mix, mulberry32 } from '../util';

export const OL = 2.2; // мягкий контур предметов
let gid = 0;
const nid = (p: string) => `${p}${gid++}`;

export function Box({ x, y, w, h, fill, r = 8, ol = OL, hi = true, sh = 0.22 }: any) {
  const id = nid('bx');
  return (
    <g>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={hi ? lighten(fill, 0.18) : fill} /><stop offset="1" stopColor={darken(fill, sh)} /></linearGradient></defs>
      <rect x={x} y={y} width={w} height={h} rx={r} fill={`url(#${id})`} stroke={INK} strokeWidth={ol} strokeOpacity={0.55} />
    </g>
  );
}
export function Ellipse({ cx, cy, rx, ry, fill, ol = OL }: any) {
  const id = nid('el');
  return (<g><defs><radialGradient id={id} cx="35%" cy="30%" r="80%"><stop offset="0" stopColor={lighten(fill, 0.28)} /><stop offset="1" stopColor={darken(fill, 0.22)} /></radialGradient></defs><ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id})`} stroke={INK} strokeWidth={ol} strokeOpacity={0.5} /></g>);
}

// Пол в перспективе: клетка / доски / плитка / асфальт / трава. Виртуальный горизонт выше видимой границы пола (мягкая перспектива, без «тоннеля»)
export function Floor({ h0, bottom = 1500, vpx = W / 2, a, b, kind = 'checker', cols = 22, rows = 11, x0 = -3200, x1 = W + 3200 }: any) {
  const polys: React.ReactNode[] = [];
  const vy = h0 - 520;
  const dFar = (bottom - vy) / (h0 - vy);
  const yAt = (i: number) => vy + (bottom - vy) / Math.pow(dFar, 1 - i / rows);
  const xAt = (j: number, y: number) => {
    const xb = x0 + (x1 - x0) * (j / cols);
    return vpx + (xb - vpx) * ((y - vy) / (bottom - vy));
  };
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const ya = yAt(i), yb = yAt(i + 1);
      const col = kind === 'checker' ? ((i + j) % 2 ? a : b) : kind === 'wood' ? ((j + (i % 3 === 0 ? 1 : 0)) % 2 ? a : b) : kind === 'tile' ? ((i + j) % 2 ? a : mix(a, b, 0.5)) : kind === 'grass' ? ((i + j) % 3 ? a : b) : (i % 2 ? a : mix(a, b, 0.6));
      polys.push(<polygon key={i + '-' + j} points={`${xAt(j, ya)},${ya} ${xAt(j + 1, ya)},${ya} ${xAt(j + 1, yb)},${yb} ${xAt(j, yb)},${yb}`} fill={col} stroke={kind === 'asphalt' || kind === 'grass' ? 'none' : darken(col, 0.16)} strokeWidth={1.2} strokeOpacity={0.45} />);
    }
  }
  const id = nid('fl');
  return (
    <g>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity={0.3} /><stop offset="0.3" stopColor="#000" stopOpacity={0} /><stop offset="1" stopColor="#fff" stopOpacity={0.05} /></linearGradient></defs>
      {polys}
      <rect x={x0} y={h0} width={x1 - x0} height={bottom - h0} fill={`url(#${id})`} />
    </g>
  );
}

export function Wall({ y0 = -500, y1, top, bot, x0 = -900, x1 = W + 900, base }: any) {
  const id = nid('wl');
  return (
    <g>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bot} /></linearGradient></defs>
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={`url(#${id})`} />
      {base && <rect x={x0} y={y1 - 38} width={x1 - x0} height={38} fill={base} stroke={INK} strokeOpacity={0.3} strokeWidth={2} />}
    </g>
  );
}

export function Window({ x, y, w, h, skyTop, skyBot, frame, cross = true, night = false }: any) {
  const id = nid('wn');
  const r = mulberry32(Math.floor(x + y));
  return (
    <g>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={skyTop} /><stop offset="1" stopColor={skyBot} /></linearGradient></defs>
      <rect x={x - 10} y={y - 10} width={w + 20} height={h + 20} rx={8} fill={frame} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} />
      <rect x={x} y={y} width={w} height={h} fill={`url(#${id})`} />
      {night && Array.from({ length: 10 }).map((_, i) => <circle key={i} cx={x + 14 + r() * (w - 28)} cy={y + 12 + r() * (h * 0.6)} r={1.6 + r() * 1.4} fill="#fff" opacity={0.85} />)}
      {!night && <ellipse cx={x + w * 0.3} cy={y + h * 0.3} rx={w * 0.2} ry={h * 0.07} fill="#fff" opacity={0.7} />}
      {cross && <g stroke={frame} strokeWidth={8}><line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} /><line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} /></g>}
      <polygon points={`${x},${y + h} ${x + w * 0.45},${y} ${x + w * 0.62},${y} ${x + w * 0.17},${y + h}`} fill="#fff" opacity={0.12} />
    </g>
  );
}

export function Tree({ x, y, s = 1, c1 = '#3f9a52', c2 = '#2f7a42', trunk = '#7a5236' }: any) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-14} y={-150} width={28} height={150} fill={trunk} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} rx={6} />
      <Ellipse cx={0} cy={-230} rx={110} ry={96} fill={c1} />
      <Ellipse cx={-62} cy={-178} rx={74} ry={62} fill={c2} />
      <Ellipse cx={66} cy={-186} rx={72} ry={60} fill={c1} />
    </g>
  );
}
export function House({ x, y, w = 360, h = 260, wall, roof, door, glow }: any) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Box x={0} y={-h} w={w} h={h} fill={wall} r={4} />
      <polygon points={`${-24},${-h} ${w / 2},${-h - 130} ${w + 24},${-h}`} fill={roof} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} strokeLinejoin="round" />
      <Box x={w * 0.42} y={-h * 0.62} w={w * 0.16} h={h * 0.62} fill={door} r={6} />
      {[0.12, 0.7].map((t, i) => <g key={i}><rect x={w * t} y={-h * 0.72} width={w * 0.18} height={h * 0.3} fill={glow || '#cfe9fb'} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} rx={4} /><line x1={w * t + w * 0.09} y1={-h * 0.72} x2={w * t + w * 0.09} y2={-h * 0.42} stroke={INK} strokeOpacity={0.4} strokeWidth={2} /></g>)}
    </g>
  );
}
export function Building({ x, y, w, h, col, win = '#bfe0f5', lit = false, seed = 1 }: any) {
  const r = mulberry32(seed + Math.floor(x));
  const cols = Math.max(2, Math.floor(w / 46)), rows = Math.max(3, Math.floor(h / 56));
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={0} y={-h} width={w} height={h} fill={col} stroke={INK} strokeOpacity={0.4} strokeWidth={OL} />
      {Array.from({ length: rows }).map((_, i) => Array.from({ length: cols }).map((__, j) => {
        const on = lit ? r() > 0.45 : true;
        return <rect key={i + '_' + j} x={12 + j * ((w - 24) / cols)} y={-h + 16 + i * ((h - 30) / rows)} width={(w - 24) / cols - 10} height={(h - 30) / rows - 14} fill={on ? (lit ? '#ffd98a' : win) : darken(col, 0.2)} opacity={lit && on ? 0.95 : 0.85} rx={2} />;
      }))}
    </g>
  );
}
export function Sofa({ x, y, w = 520, col }: any) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Box x={0} y={-150} w={w} h={110} fill={darken(col, 0.1)} r={34} />
      <Box x={-30} y={-110} w={60} h={96} fill={col} r={28} /><Box x={w - 30} y={-110} w={60} h={96} fill={col} r={28} />
      <Box x={20} y={-84} w={w - 40} h={72} fill={col} r={24} />
      <Box x={w * 0.12} y={-120} w={84} h={70} fill={lighten(col, 0.25)} r={22} />
    </g>
  );
}
export function Table({ x, y, w = 360, col, topcol }: any) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Box x={w * 0.08} y={-96} w={26} h={96} fill={darken(col, 0.1)} r={4} /><Box x={w * 0.84} y={-96} w={26} h={96} fill={darken(col, 0.1)} r={4} />
      <Box x={0} y={-120} w={w} h={34} fill={topcol || col} r={14} />
    </g>
  );
}
export function Lamp({ x, y, col = '#f2c24f', glow = true, s = 1 }: any) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {glow && <g><defs><radialGradient id="lg"><stop offset="0" stopColor={col} stopOpacity={0.45} /><stop offset="1" stopColor={col} stopOpacity={0} /></radialGradient></defs><circle cx={0} cy={-280} r={190} fill="url(#lg)" /></g>}
      <rect x={-5} y={-260} width={10} height={260} fill="#5a4a50" stroke={INK} strokeOpacity={0.5} strokeWidth={2} />
      <ellipse cx={0} cy={0} rx={46} ry={10} fill="#4a3a42" />
      <path d="M-52 -250 L-30 -330 L30 -330 L52 -250Z" fill={col} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} strokeLinejoin="round" />
    </g>
  );
}
export function Plant({ x, y, s = 1, pot = '#c9663f' }: any) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[-50, -25, 0, 25, 50].map((a, i) => <ellipse key={i} cx={a * 1.1} cy={-120 - (i % 2) * 24} rx={16} ry={64} fill={i % 2 ? '#3f9a52' : '#2f7a42'} stroke={INK} strokeOpacity={0.45} strokeWidth={2} transform={`rotate(${a} ${a * 0.6} -60)`} />)}
      <path d="M-34 -64 L34 -64 L26 0 L-26 0Z" fill={pot} stroke={INK} strokeOpacity={0.55} strokeWidth={OL} strokeLinejoin="round" />
    </g>
  );
}
export function Frame({ x, y, w, h, col = '#8a5a3c', art }: any) {
  return (<g><rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} rx={4} fill={col} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /><rect x={x} y={y} width={w} height={h} fill={art || '#f4e9d4'} />{art === undefined && <g><circle cx={x + w * 0.3} cy={y + h * 0.35} r={h * 0.14} fill="#f2c24f" /><path d={`M${x} ${y + h} L${x + w * 0.4} ${y + h * 0.55} L${x + w * 0.65} ${y + h * 0.8} L${x + w * 0.8} ${y + h * 0.6} L${x + w} ${y + h}Z`} fill="#6aa86f" /></g>}</g>);
}
export function Shelf({ x, y, w = 300, seed = 3, cols }: any) {
  const r = mulberry32(seed);
  const palette = cols || ['#d4553a', '#2f8f83', '#f1b73f', '#6d5aa8', '#3b6ea8'];
  return (
    <g transform={`translate(${x} ${y})`}>
      <Box x={0} y={-12} w={w} h={12} fill="#8a5a3c" r={3} />
      {Array.from({ length: Math.floor(w / 24) }).map((_, i) => { const bh = 56 + r() * 34; return <rect key={i} x={6 + i * 24} y={-12 - bh} width={20} height={bh} fill={palette[Math.floor(r() * palette.length)]} stroke={INK} strokeOpacity={0.45} strokeWidth={1.6} rx={2} />; })}
    </g>
  );
}
export function Cloud({ x, y, s = 1, op = 0.95 }: any) {
  return (<g transform={`translate(${x} ${y}) scale(${s})`} opacity={op} fill="#fff"><ellipse cx={0} cy={0} rx={90} ry={34} /><ellipse cx={-50} cy={-18} rx={50} ry={36} /><ellipse cx={30} cy={-28} rx={58} ry={42} /></g>);
}
