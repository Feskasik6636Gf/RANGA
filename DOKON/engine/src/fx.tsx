import React from 'react';
import { staticFile } from 'remotion';
import { W, H, Pal } from './theme';
import { EASE, clamp, mulberry32 } from './util';
import { FxSpec } from './types';

export const Vignette: React.FC<{ pal: Pal; amt?: number }> = ({ pal, amt }) => (
  <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 75% 70% at 50% 46%, rgba(0,0,0,0) 45%, ${pal.shadow}${Math.round(clamp(amt ?? pal.vign, 0, 0.9) * 255).toString(16).padStart(2, '0')} 100%)`, pointerEvents: 'none' }} />
);
// мягкий ключевой свет с угла (screen), даёт «объём» плоской векторной сцене
export const KeyLight: React.FC<{ pal: Pal; dir: number }> = ({ pal, dir }) => (
  <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 60% 55% at ${dir > 0 ? 22 : 78}% 18%, ${pal.key}55, rgba(0,0,0,0) 70%)`, mixBlendMode: 'screen', pointerEvents: 'none' }} />
);
export const Grain: React.FC<{ frame: number; amt?: number }> = ({ frame, amt = 0.07 }) => (
  <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${staticFile('grain.png')})`, backgroundSize: '256px 256px', backgroundPosition: `${(frame * 53) % 256}px ${(frame * 97) % 256}px`, opacity: amt, mixBlendMode: 'overlay', pointerEvents: 'none' }} />
);
export const Letterbox: React.FC<{ frame: number; amt: number; anim?: number }> = ({ frame, amt, anim = 0 }) => {
  const k = anim > 0 ? EASE.inout(clamp(frame / anim, 0, 1)) : 1;
  const h = H * amt * k;
  return <><div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: '#000' }} /><div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, background: '#000' }} /></>;
};
export const Flash: React.FC<{ f: FxSpec; t: number }> = ({ f, t }) => {
  const a = t - (f.at ?? 0), d = f.dur ?? 0.3;
  if (a < 0 || a > d) return null;
  const peak = Math.min(0.8, f.peak ?? 0.75); // потолок 80 %: не «бьём по глазам» (ошибка конкурента)
  const v = peak * (1 - EASE.out(a / d));
  return <div style={{ position: 'absolute', inset: 0, background: f.color || '#fff', opacity: v, pointerEvents: 'none' }} />;
};
export const SpeedLines: React.FC<{ f: FxSpec; t: number }> = ({ f, t }) => {
  const a = t - (f.at ?? 0), d = f.dur ?? 0.5;
  if (a < 0 || a > d) return null;
  const r = mulberry32(5);
  const op = Math.sin((a / d) * Math.PI) * 0.8;
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0, opacity: op, pointerEvents: 'none' }}>
      {Array.from({ length: 46 }).map((_, i) => { const ang = r() * Math.PI * 2, r0 = 420 + r() * 220, r1 = 1300; return <line key={i} x1={W / 2 + Math.cos(ang) * r0} y1={H / 2 + Math.sin(ang) * r0 * 0.7} x2={W / 2 + Math.cos(ang) * r1} y2={H / 2 + Math.sin(ang) * r1 * 0.7} stroke="#fff" strokeWidth={3 + r() * 6} strokeLinecap="round" />; })}
    </svg>
  );
};
export const Particles: React.FC<{ f: FxSpec; t: number; pal: Pal }> = ({ f, t, pal }) => {
  const n = f.count ?? 40;
  const kind = f.kind || 'dust';
  const r = mulberry32((f.seed ?? 3) * 31);
  const col = f.color || pal.rim;
  const els: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = r() * W, y0 = r() * H, sp = 0.3 + r() * 0.9, ph = r() * 6.28, sz = 3 + r() * 9;
    let x = x0, y = y0, el: React.ReactNode;
    if (kind === 'snow') { y = (y0 + t * 120 * sp) % (H + 40) - 20; x = x0 + Math.sin(t * 1.2 + ph) * 40; el = <circle cx={x} cy={y} r={sz * 0.6} fill="#fff" opacity={0.85} />; }
    else if (kind === 'rain') { y = (y0 + t * 1400 * sp) % (H + 100) - 50; x = x0 - (y - y0) * 0.1; el = <line x1={x} y1={y} x2={x - 10} y2={y + 46} stroke="#cfe9ff" strokeWidth={2.4} opacity={0.5} />; }
    else if (kind === 'confetti') { y = (y0 + t * 260 * sp) % (H + 60) - 30; x = x0 + Math.sin(t * 2 + ph) * 60; el = <rect x={x} y={y} width={sz * 1.6} height={sz * 0.8} fill={['#ff4f6d', '#ffd23f', '#35e0ff', '#7cf08c'][i % 4]} transform={`rotate(${t * 240 * sp + ph * 50} ${x} ${y})`} />; }
    else if (kind === 'hearts') { y = H - ((t * 110 * sp + y0) % (H + 80)) + 20; x = x0 + Math.sin(t * 1.6 + ph) * 50; el = <text x={x} y={y} fontSize={sz * 4} fill="#ff6f9d" opacity={0.85} textAnchor="middle">♥</text>; }
    else if (kind === 'sparks') { const a = ((t * sp * 0.9 + ph) % 1); x = W / 2 + (x0 - W / 2) * (0.3 + a); y = H * 0.6 - a * 500 * sp + (y0 - H / 2) * 0.1; el = <circle cx={x} cy={y} r={sz * 0.45 * (1 - a)} fill="#ffcf5a" opacity={1 - a} />; }
    else if (kind === 'stars') { const tw = 0.5 + 0.5 * Math.sin(t * 3 + ph); el = <circle cx={x} cy={y} r={sz * 0.3 * (0.6 + tw)} fill="#fff" opacity={0.5 + 0.5 * tw} />; }
    else { y = (y0 - t * 18 * sp + H * 4) % H; x = x0 + Math.sin(t * 0.5 + ph) * 30; el = <circle cx={x} cy={y} r={sz * 0.5} fill={col} opacity={0.22 + 0.2 * Math.sin(t + ph)} />; }
    els.push(<g key={i}>{el}</g>);
  }
  return <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{els}</svg>;
};
export const Rays: React.FC<{ pal: Pal; t: number; dir?: number }> = ({ pal, t, dir = 1 }) => (
  <svg width={W} height={H} style={{ position: 'absolute', inset: 0, mixBlendMode: 'screen', opacity: 0.35, pointerEvents: 'none' }}>
    {[0, 1, 2, 3].map((i) => <polygon key={i} points={`${dir > 0 ? 200 : 1720},-40 ${(dir > 0 ? 200 : 1720) + 140},-40 ${(dir > 0 ? 700 : 1220) + i * 220},${H} ${(dir > 0 ? 420 : 1500) + i * 220 - 120},${H}`} fill={pal.key} opacity={0.12 + 0.06 * Math.sin(t * 0.8 + i)} />)}
  </svg>
);
