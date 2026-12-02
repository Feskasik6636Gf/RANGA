import React from 'react';
import { INK, FONT } from './theme';
import { Box, Ellipse, OL } from './locations/prims';
import { darken, lighten } from './util';
import { PropSpec } from './types';

// Предметы-«актёры»: рисуются у линии земли (0,0 внизу по центру)
export const PropView: React.FC<{ p: PropSpec; t: number }> = ({ p, t }) => {
  const c = p.color || '#f2b63f';
  const s = p.scale ?? 1;
  const bob = Math.sin(t * 3) * 4;
  let body: React.ReactNode = null;
  switch (p.type) {
    case 'phone': body = <g><Box x={-40} y={-150} w={80} h={150} fill="#1b1f33" r={14} /><rect x={-33} y={-140} width={66} height={118} fill={c} rx={6} opacity={0.9} /><text x={0} y={-72} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={26} fill="#fff">{p.text || '1'}</text></g>; break;
    case 'heart': body = <path d="M0 -20 C-90 -90 -40 -150 0 -110 C40 -150 90 -90 0 -20Z" fill={c} stroke={INK} strokeOpacity={0.55} strokeWidth={OL} transform={`translate(0 ${bob})`} />; break;
    case 'qmark': body = <text x={0} y={-10} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={190} fill={c} stroke={INK} strokeWidth={8} paintOrder="stroke" transform={`translate(0 ${bob}) rotate(${Math.sin(t * 2) * 6})`}>?</text>; break;
    case 'exclam': body = <text x={0} y={-10} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={190} fill={c} stroke={INK} strokeWidth={8} paintOrder="stroke" transform={`translate(0 ${bob})`}>!</text>; break;
    case 'bulb': body = <g transform={`translate(0 ${bob})`}><circle cx={0} cy={-100} r={60} fill="#ffe46a" stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /><circle cx={0} cy={-100} r={96} fill="#ffe46a" opacity={0.2} /><rect x={-24} y={-44} width={48} height={34} rx={8} fill="#8d8f99" stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /></g>; break;
    case 'trophy': body = <g><path d="M-50 -170 H50 V-120 Q50 -70 0 -66 Q-50 -70 -50 -120Z" fill="#f2c24f" stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /><rect x={-10} y={-66} width={20} height={36} fill="#d9a62e" /><Box x={-44} y={-30} w={88} h={30} fill="#8a5a3c" r={6} /></g>; break;
    case 'money': body = <g>{[0, 1, 2, 3].map((i) => <Box key={i} x={-70 + i * 8} y={-30 - i * 22} w={140} h={46} fill={i % 2 ? '#5fb06a' : '#4a9a57'} r={6} />)}<text x={0} y={-58} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={34} fill="#e8f9e0">$</text></g>; break;
    case 'door': body = <g><Box x={-70} y={-300} w={140} h={300} fill={c} r={10} /><circle cx={44} cy={-150} r={9} fill="#f2c24f" /></g>; break;
    case 'box': body = <g><Box x={-70} y={-110} w={140} h={110} fill={c} r={6} /><rect x={-12} y={-110} width={24} height={110} fill={lighten(c, 0.3)} /></g>; break;
    case 'sign': body = <g><rect x={-8} y={-190} width={16} height={190} fill="#6b5240" /><Box x={-130} y={-290} w={260} h={120} fill={c} r={14} /><text x={0} y={-216} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={40} fill="#1b1530">{p.text}</text></g>; break;
    case 'tv': body = <g><Box x={-150} y={-230} w={300} h={190} fill="#161a2c" r={12} /><rect x={-136} y={-216} width={272} height={162} fill={c} rx={6} /><text x={0} y={-120} textAnchor="middle" fontFamily={FONT} fontWeight={900} fontSize={46} fill="#fff">{p.text}</text><rect x={-60} y={-40} width={120} height={14} fill="#161a2c" /></g>; break;
    case 'laptop': body = <g><Box x={-90} y={-130} w={180} h={116} fill="#2b3047" r={8} /><rect x={-80} y={-120} width={160} height={96} fill={c} rx={4} /><Box x={-110} y={-14} w={220} h={14} fill="#aab0c4" r={6} /></g>; break;
    case 'clock': body = <g><circle cx={0} cy={-100} r={80} fill="#fff" stroke={INK} strokeOpacity={0.6} strokeWidth={6} /><line x1={0} y1={-100} x2={0} y2={-150} stroke={INK} strokeWidth={7} strokeLinecap="round" transform={`rotate(${t * 60} 0 -100)`} /><line x1={0} y1={-100} x2={40} y2={-100} stroke={INK} strokeWidth={7} strokeLinecap="round" transform={`rotate(${t * 5} 0 -100)`} /></g>; break;
    case 'key': body = <g transform={`rotate(-20) translate(0 ${bob})`}><circle cx={-40} cy={-60} r={34} fill="none" stroke="#f2c24f" strokeWidth={14} /><rect x={-10} y={-68} width={90} height={16} fill="#f2c24f" rx={5} /><rect x={50} y={-68} width={12} height={34} fill="#f2c24f" /></g>; break;
    case 'letter': body = <g><Box x={-90} y={-120} w={180} h={120} fill="#fff8e6" r={8} /><path d="M-90 -120 L0 -55 L90 -120" fill="none" stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /></g>; break;
    default: body = <Ellipse cx={0} cy={-60} rx={60} ry={60} fill={c} />;
  }
  return <g transform={`translate(${p.x} ${p.y ?? 0}) rotate(${p.rot ?? 0}) scale(${s})`}>{body}</g>;
};
