import React from 'react';
import { PALS, Pal, W, H, INK } from '../theme';
import { darken, lighten, mix, mulberry32 } from '../util';
import { Box, Ellipse, Floor, Wall, Window, Tree, House, Building, Sofa, Table, Lamp, Plant, Frame, Shelf, Cloud, OL } from './prims';

export type LocSpec = { type: string; mood?: string; seed?: number; time?: string };
export type LocOut = { back: React.ReactNode; mid: React.ReactNode; floor: React.ReactNode; front: React.ReactNode; h0: number; light: { dir: 1 | -1; rim: string }; pal: Pal; seats?: boolean };

export const LOC_TYPES = ['room', 'kitchen', 'classroom', 'corridor', 'street', 'park', 'office', 'stage', 'space', 'tech', 'rooftop', 'cafe', 'bedroom', 'void'];

export function buildLocation(spec: LocSpec): LocOut {
  const moodDefault: Record<string, string> = { room: 'warm_day', kitchen: 'mint', classroom: 'school', corridor: 'school', street: 'cool_day', park: 'cool_day', office: 'cool_day', stage: 'dusk', space: 'night', tech: 'neon', rooftop: 'dusk', cafe: 'warm_day', bedroom: 'dusk', void: 'mono' };
  const pal = PALS[spec.mood || spec.time || moodDefault[spec.type] || 'warm_day'] || PALS.warm_day;
  const seed = spec.seed ?? 1;
  const r = mulberry32(seed * 977 + spec.type.length);
  const night = pal.dark;
  const light = { dir: (r() > 0.5 ? 1 : -1) as 1 | -1, rim: pal.rim };
  const h0 = spec.type === 'street' || spec.type === 'park' || spec.type === 'rooftop' ? 600 : spec.type === 'void' || spec.type === 'space' || spec.type === 'tech' ? 640 : 560;
  const fl = (kind: string, a: string, b: string, extra: any = {}) => <Floor h0={h0} kind={kind} a={a} b={b} {...extra} />;
  const wallRect = (c1 = pal.wallTop, c2 = pal.wallBot, base?: string) => <Wall y0={-600} y1={h0 + 6} top={c1} bot={c2} base={base} />;
  let back: React.ReactNode = null, mid: React.ReactNode = null, floor: React.ReactNode = null, front: React.ReactNode = null;
  switch (spec.type) {
    case 'room': {
      const sofaCol = pal.a2, rugCol = pal.a1;
      back = <g>{wallRect(pal.wallTop, pal.wallBot, darken(pal.wallBot, 0.14))}
        <Window x={1180} y={130} w={380} h={300} skyTop={pal.skyTop} skyBot={pal.skyBot} frame="#f4efe4" night={night} />
        <Frame x={420} y={150} w={200} h={140} col={pal.a1} /><Frame x={700} y={190} w={110} h={150} col={pal.a3} art="#f0d9ef" />
        <Shelf x={1640} y={420} w={260} seed={seed} />
        {night && <rect x={-900} y={-600} width={W + 1800} height={h0 + 700} fill="#0a0f2a" opacity={0.0} />}</g>;
      floor = <g>{fl(r() > 0.5 ? 'wood' : 'checker', pal.floorA, pal.floorB)}<ellipse cx={980} cy={900} rx={620} ry={110} fill={rugCol} opacity={0.75} /><ellipse cx={980} cy={900} rx={520} ry={86} fill="none" stroke={lighten(rugCol, 0.4)} strokeWidth={6} opacity={0.6} /></g>;
      mid = <g><Sofa x={260} y={h0 + 130} w={560} col={sofaCol} /><Lamp x={1000} y={h0 + 60} col={pal.a3} /><Plant x={1760} y={h0 + 60} s={1.2} pot={pal.a1} /><Table x={1200} y={h0 + 150} w={300} col={darken(pal.floorA, 0.1)} topcol={lighten(pal.floorA, 0.1)} /></g>;
      break;
    }
    case 'bedroom': {
      back = <g>{wallRect(pal.wallTop, pal.wallBot, darken(pal.wallBot, 0.14))}
        <Window x={1250} y={120} w={320} h={320} skyTop={pal.skyTop} skyBot={pal.skyBot} frame="#efe6f4" night={night} />
        <circle cx={500} cy={220} r={64} fill={pal.a3} opacity={0.9} /><circle cx={528} cy={206} r={58} fill={pal.wallTop} />
        <Frame x={640} y={140} w={160} h={190} col={pal.a2} art="#fbe3ef" /></g>;
      floor = <g>{fl('wood', pal.floorA, pal.floorB)}</g>;
      mid = <g><Box x={140} y={h0 - 40} w={640} h={200} fill={pal.a2} r={30} /><Box x={140} y={h0 - 120} w={640} h={100} fill={lighten(pal.a2, 0.25)} r={30} /><Box x={170} y={h0 - 100} w={220} h={70} fill="#fff" r={26} /><Lamp x={1000} y={h0 + 70} col={pal.a3} /><Table x={1360} y={h0 + 120} w={280} col={darken(pal.floorA, 0.1)} /></g>;
      break;
    }
    case 'kitchen': {
      back = <g>{wallRect(pal.wallTop, pal.wallBot)}
        {Array.from({ length: 22 }).map((_, i) => Array.from({ length: 8 }).map((__, j) => <rect key={i + '_' + j} x={-700 + i * 130} y={250 + j * 40} width={126} height={36} fill="#fbfbf6" stroke={INK} strokeOpacity={0.15} strokeWidth={1.5} rx={3} />))}
        <Box x={80} y={40} w={540} h={200} fill={pal.a2} r={10} /><Box x={640} y={40} w={540} h={200} fill={darken(pal.a2, 0.1)} r={10} />
        <Window x={1280} y={140} w={280} h={240} skyTop={pal.skyTop} skyBot={pal.skyBot} frame="#fff" night={night} />
        <Box x={1660} y={110} w={190} h={h0 - 90} fill="#e9ecee" r={16} /></g>;
      floor = fl('checker', '#f1ece0', pal.a2, { cols: 18, rows: 10 });
      mid = <g><Box x={60} y={h0 - 150} w={1100} h={150} fill={pal.a2} r={10} /><Box x={50} y={h0 - 170} w={1120} h={32} fill="#f4f0e8" r={8} /><Table x={1280} y={h0 + 150} w={320} col={pal.a1} topcol={lighten(pal.a1, 0.2)} /></g>;
      break;
    }
    case 'classroom': {
      back = <g>{wallRect(pal.wallTop, pal.wallBot, darken(pal.wallBot, 0.15))}
        <Box x={380} y={110} w={900} h={340} fill="#2f5d4a" r={10} ol={4} /><rect x={380} y={430} width={900} height={20} fill="#8a5a3c" />
        <text x={830} y={300} textAnchor="middle" fontFamily="Rubik" fontWeight={700} fontSize={64} fill="#e8f4ec" opacity={0.85}>A + B = C</text>
        <Window x={1420} y={120} w={420} h={300} skyTop={pal.skyTop} skyBot={pal.skyBot} frame="#f4efe4" cross />
        <circle cx={1300} cy={80} r={42} fill="#fff" stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /><path d="M1300 80 L1300 52 M1300 80 L1318 90" stroke={INK} strokeWidth={4} /></g>;
      floor = fl('wood', pal.floorA, pal.floorB);
      mid = <g>{[0, 1, 2].map((i) => <g key={i}><Box x={200 + i * 520} y={h0 + 40} w={260} h={20} fill={pal.a3} r={5} /><Box x={216 + i * 520} y={h0 + 60} w={14} h={90} fill="#8a6a4a" r={3} /><Box x={236 + i * 520} y={h0 - 24} w={220} h={70} fill={lighten(pal.a3, 0.2)} r={6} /></g>)}</g>;
      break;
    }
    case 'corridor': {
      back = <g>{wallRect(pal.wallTop, pal.wallBot)}
        {Array.from({ length: 13 }).map((_, i) => <Box key={i} x={-760 + i * 230} y={150} w={216} h={h0 - 160} fill={i % 3 === 1 ? pal.a1 : pal.a2} r={8} />)}
        {Array.from({ length: 13 }).map((_, i) => <g key={'l' + i}><rect x={-740 + i * 230} y={200} width={170} height={16} fill={darken(pal.a2, 0.4)} rx={4} /><rect x={-740 + i * 230} y={226} width={170} height={16} fill={darken(pal.a2, 0.4)} rx={4} /><circle cx={-640 + i * 230} cy={330} r={9} fill="#ddd" /></g>)}
        <rect x={-900} y={0} width={W + 1800} height={90} fill={darken(pal.wallTop, 0.1)} />{[300, 900, 1500].map((x) => <rect key={x} x={x} y={20} width={260} height={30} rx={8} fill="#fffbe0" />)}</g>;
      floor = fl('checker', pal.floorA, pal.floorB, { cols: 16, rows: 9 });
      mid = null;
      break;
    }
    case 'street': {
      back = <g><rect x={-900} y={-600} width={W + 1800} height={h0 + 640} fill={pal.skyTop} /><defs><linearGradient id="sk1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={pal.skyTop} /><stop offset="1" stopColor={pal.skyBot} /></linearGradient></defs><rect x={-900} y={-600} width={W + 1800} height={h0 + 640} fill="url(#sk1)" />
        {night && Array.from({ length: 60 }).map((_, i) => <circle key={i} cx={-800 + r() * 3500} cy={-300 + r() * 700} r={1 + r() * 1.8} fill="#fff" opacity={0.8} />)}
        {!night && [[200, 120, 1.2], [900, 60, 0.9], [1550, 150, 1.4]].map(([x, y, s]: any, i) => <Cloud key={i} x={x} y={y} s={s} />)}
        {Array.from({ length: 10 }).map((_, i) => <Building key={i} x={-600 + i * 300} y={h0} w={190 + (i * 53) % 90} h={200 + (i * 97) % 260} col={mix(pal.skyBot, pal.wallBot, 0.4 + (i % 3) * 0.1)} lit={night} seed={seed} />)}</g>;
      floor = <g>{fl('asphalt', darken(pal.floorA, 0.05), pal.floorB, { rows: 8 })}<rect x={-900} y={h0 + 4} width={W + 1800} height={70} fill={lighten(pal.floorA, 0.35)} />{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={-200 + i * 560} y={950} width={260} height={16} fill="#f6efd0" opacity={0.85} />)}</g>;
      mid = <g><House x={120} y={h0 + 40} wall={pal.a3} roof={pal.a1} door={pal.a2} /><House x={820} y={h0 + 40} w={420} wall={lighten(pal.a2, 0.4)} roof={darken(pal.a2, 0.2)} door={pal.a1} /><Tree x={1500} y={h0 + 60} s={1.2} /><Lamp x={700} y={h0 + 70} col={pal.a3} s={0.9} /><Tree x={-120} y={h0 + 60} s={1.1} c1={pal.a3} /></g>;
      break;
    }
    case 'park': {
      back = <g><defs><linearGradient id="sk2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={pal.skyTop} /><stop offset="1" stopColor={pal.skyBot} /></linearGradient></defs><rect x={-900} y={-600} width={W + 1800} height={h0 + 640} fill="url(#sk2)" />
        {[[260, 140, 1.3], [1100, 90, 1], [1650, 190, 1.5]].map(([x, y, s]: any, i) => <Cloud key={i} x={x} y={y} s={s} />)}
        <ellipse cx={500} cy={h0 + 40} rx={760} ry={190} fill="#5fb06a" /><ellipse cx={1500} cy={h0 + 50} rx={820} ry={220} fill="#4c9f5d" />
        {Array.from({ length: 7 }).map((_, i) => <Tree key={i} x={-200 + i * 380} y={h0 + 20} s={0.7 + (i % 3) * 0.15} c1={i % 2 ? '#3f9a52' : '#56b062'} />)}</g>;
      floor = <g>{fl('grass', '#5aa862', '#4f9a58', { rows: 8 })}<polygon points={`${W / 2 - 60},${h0} ${W / 2 + 60},${h0} ${W / 2 + 900},1500 ${W / 2 - 900},1500`} fill="#e2c88f" opacity={0.9} /></g>;
      mid = <g><Box x={240} y={h0 + 30} w={300} h={22} fill="#8a5a3c" r={6} /><Box x={250} y={h0 - 36} w={280} h={18} fill="#a8734a" r={6} /><Box x={250} y={h0 + 50} w={16} h={50} fill="#5a4a38" r={3} /><Box x={512} y={h0 + 50} w={16} h={50} fill="#5a4a38" r={3} /><Tree x={1560} y={h0 + 90} s={1.4} /></g>;
      break;
    }
    case 'rooftop': {
      back = <g><defs><linearGradient id="sk3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={pal.skyTop} /><stop offset="1" stopColor={pal.skyBot} /></linearGradient></defs><rect x={-900} y={-600} width={W + 1800} height={h0 + 640} fill="url(#sk3)" />
        {Array.from({ length: 70 }).map((_, i) => <circle key={i} cx={-800 + r() * 3500} cy={-400 + r() * 600} r={1 + r() * 1.7} fill="#fff" opacity={0.75} />)}
        <circle cx={1480} cy={140} r={72} fill="#f6f1d8" opacity={0.95} />
        {Array.from({ length: 12 }).map((_, i) => <Building key={i} x={-700 + i * 260} y={h0 + 10} w={170 + (i * 61) % 100} h={180 + (i * 131) % 380} col={mix(pal.skyBot, '#1a1f3a', 0.65)} lit seed={seed + i} />)}</g>;
      floor = <g>{fl('tile', pal.floorA, pal.floorB, { rows: 7 })}</g>;
      mid = <g><Box x={0} y={h0 - 10} w={W} h={26} fill={darken(pal.floorA, 0.2)} r={0} /></g>;
      break;
    }
    case 'office': {
      back = <g>{wallRect(pal.wallTop, pal.wallBot, darken(pal.wallBot, 0.12))}
        <Window x={140} y={90} w={1000} h={360} skyTop={pal.skyTop} skyBot={pal.skyBot} frame="#dfe6ee" cross={false} night={night} />
        {Array.from({ length: 6 }).map((_, i) => <Building key={i} x={170 + i * 160} y={440} w={110 + (i * 37) % 40} h={150 + (i * 71) % 160} col={mix(pal.skyBot, pal.wallBot, 0.5)} seed={i + 4} />)}
        <Frame x={1330} y={150} w={260} h={170} col={pal.a2} art="#eaf3fb" /><Plant x={1700} y={h0 + 20} s={1.1} pot={pal.a1} /></g>;
      floor = fl('tile', '#aeb7c4', '#9aa4b2');
      mid = <g><Table x={240} y={h0 + 160} w={560} col={pal.a2} topcol={lighten(pal.a2, 0.3)} /><Box x={420} y={h0 - 40} w={210} h={130} fill="#223" r={10} /><rect x={434} y={h0 - 28} width={182} height={102} fill="#7fd0f5" opacity={0.85} rx={4} /><Table x={1060} y={h0 + 150} w={440} col={pal.a2} topcol={lighten(pal.a2, 0.3)} /></g>;
      break;
    }
    case 'cafe': {
      back = <g>{wallRect(pal.wallTop, pal.wallBot, darken(pal.wallBot, 0.12))}
        <Window x={120} y={110} w={640} h={340} skyTop={pal.skyTop} skyBot={pal.skyBot} frame={pal.a2} cross />
        <Box x={880} y={90} w={600} h={250} fill="#2b3a35" r={8} /><text x={1180} y={230} textAnchor="middle" fontFamily="Rubik" fontWeight={900} fontSize={70} fill="#f3e9d0">MENU</text>
        <Lamp x={1700} y={380} col={pal.a3} s={0.9} /></g>;
      floor = fl('wood', pal.floorA, pal.floorB);
      mid = <g><Box x={820} y={h0 - 150} w={800} h={150} fill={pal.a2} r={14} /><Box x={800} y={h0 - 172} w={840} h={30} fill="#f4efe4" r={8} /><Table x={160} y={h0 + 140} w={280} col={pal.a1} topcol={lighten(pal.a1, 0.2)} /><Table x={1500} y={h0 + 170} w={300} col={pal.a1} topcol={lighten(pal.a1, 0.2)} /><Plant x={760} y={h0 + 10} s={0.9} /></g>;
      break;
    }
    case 'stage': {
      back = <g><rect x={-900} y={-600} width={W + 1800} height={h0 + 640} fill={darken(pal.a2, 0.55)} />
        {Array.from({ length: 13 }).map((_, i) => <rect key={i} x={-800 + i * 240} y={-200} width={230} height={h0 + 220} fill={i % 2 ? pal.a2 : darken(pal.a2, 0.18)} stroke={INK} strokeOpacity={0.25} strokeWidth={2} rx={30} />)}
        <rect x={-900} y={-200} width={W + 1800} height={110} fill={darken(pal.a2, 0.4)} />
        {[400, 960, 1520].map((x, i) => <polygon key={i} points={`${x - 30},-60 ${x + 30},-60 ${x + 260},${h0 + 260} ${x - 260},${h0 + 260}`} fill={pal.key} opacity={0.14} />)}</g>;
      floor = <g>{fl('wood', '#b8814f', '#a97545')}<ellipse cx={960} cy={900} rx={520} ry={90} fill={pal.key} opacity={0.2} /></g>;
      mid = <g><rect x={400} y={20} width={1120} height={90} rx={10} fill={pal.a3} stroke={INK} strokeOpacity={0.5} strokeWidth={OL} /><text x={960} y={86} textAnchor="middle" fontFamily="Rubik" fontWeight={900} fontSize={60} fill={darken(pal.a3, 0.6)} letterSpacing={6}>SHOW</text></g>;
      break;
    }
    case 'space': {
      back = <g><defs><radialGradient id="sp1" cx="50%" cy="50%" r="70%"><stop offset="0" stopColor="#2b1d5a" /><stop offset="1" stopColor="#05060f" /></radialGradient></defs><rect x={-900} y={-600} width={W + 1800} height={H + 1400} fill="url(#sp1)" />
        {Array.from({ length: 140 }).map((_, i) => <circle key={i} cx={-800 + r() * 3500} cy={-500 + r() * 1700} r={0.8 + r() * 2.2} fill="#fff" opacity={0.4 + r() * 0.6} />)}
        <Ellipse cx={1500} cy={260} rx={170} ry={170} fill="#d9824a" /><ellipse cx={1500} cy={260} rx={260} ry={34} fill="none" stroke="#f4cf9a" strokeWidth={10} opacity={0.7} transform="rotate(-18 1500 260)" />
        <Ellipse cx={380} cy={160} rx={70} ry={70} fill="#4fb3bf" /></g>;
      floor = <g><ellipse cx={960} cy={880} rx={760} ry={150} fill="#1b2347" stroke="#6fa3ff" strokeWidth={4} opacity={0.9} /><ellipse cx={960} cy={880} rx={640} ry={118} fill="none" stroke="#6fa3ff" strokeWidth={2} opacity={0.5} /></g>;
      mid = null;
      break;
    }
    case 'tech': {
      back = <g><defs><linearGradient id="tc1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a0820" /><stop offset="1" stopColor="#1d1450" /></linearGradient></defs><rect x={-900} y={-600} width={W + 1800} height={h0 + 700} fill="url(#tc1)" />
        {[0, 1, 2, 3].map((i) => <g key={i} opacity={0.85}><rect x={200 + i * 400} y={120 + (i % 2) * 70} width={300} height={200} rx={14} fill="#0f2a55" stroke={pal.a2} strokeWidth={3} /><polyline fill="none" stroke={pal.a2} strokeWidth={4} points={Array.from({ length: 8 }).map((_, k) => `${220 + i * 400 + k * 38},${300 + (i % 2) * 70 - ((k * 37 + i * 29) % 90)}`).join(' ')} /></g>)}</g>;
      floor = <g><rect x={-900} y={h0} width={W + 1800} height={900} fill="#0f0a2e" />{Array.from({ length: 16 }).map((_, i) => <line key={i} x1={W / 2 + (i - 8) * 40} y1={h0} x2={W / 2 + (i - 8) * 380} y2={1500} stroke={pal.a2} strokeWidth={2} opacity={0.7} />)}{Array.from({ length: 9 }).map((_, i) => <line key={'h' + i} x1={-900} y1={h0 + Math.pow(i / 8, 1.8) * 860} x2={W + 900} y2={h0 + Math.pow(i / 8, 1.8) * 860} stroke={pal.a2} strokeWidth={2} opacity={0.6} />)}</g>;
      mid = null;
      break;
    }
    default: { // void
      back = <g><defs><linearGradient id="vd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={pal.wallTop} /><stop offset="1" stopColor={pal.wallBot} /></linearGradient></defs><rect x={-900} y={-600} width={W + 1800} height={h0 + 700} fill="url(#vd)" /></g>;
      floor = <g><rect x={-900} y={h0} width={W + 1800} height={900} fill={pal.floorA} /><ellipse cx={960} cy={870} rx={700} ry={120} fill="#000" opacity={0.15} /></g>;
    }
  }
  return { back, mid, floor, front, h0, light, pal };
}
