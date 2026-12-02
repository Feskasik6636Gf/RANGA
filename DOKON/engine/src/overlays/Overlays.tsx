import React from 'react';
import { useVideoConfig } from 'remotion';
import { FONT, MONO, W, H, INK } from '../theme';
import { EASE, clamp, contrast, darken, lighten, lerp, springT } from '../util';
import { OverlaySpec, Word } from '../types';

// появление: пружина-«поп» (overshoot) → пауза → быстрое исчезновение
export function life(t: number, at: number, dur: number, inDur = 0.28, outDur = 0.18) {
  const a = t - at;
  if (a < 0 || a > dur) return { v: 0, s: 0 };
  const pin = clamp(a / inDur, 0, 1), pout = clamp((dur - a) / outDur, 0, 1);
  const s = EASE.overshoot(pin) * EASE.out(pout);
  return { v: Math.min(EASE.out(pin), EASE.out(pout)), s };
}
const strokeText = (w: number): React.CSSProperties => ({ paintOrder: 'stroke fill', WebkitTextStroke: `${w}px ${INK}`, strokeLinejoin: 'round' } as any);

// ---------- Субтитры по 1–3 слова, ключевое слово — акцентным цветом
const STOP = new Set('the a an and or but of to in on at is are was were be it this that you your i me my we our they them he she his her for with as by from so not no do does did have has had will would can could just very then than if'.split(' ').concat('и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между'.split(' ')));
export function groupWords(words: Word[]) {
  const groups: { w: Word[]; s: number; e: number }[] = [];
  let cur: Word[] = [];
  const flush = () => { if (cur.length) { groups.push({ w: cur, s: cur[0].s, e: cur[cur.length - 1].e }); cur = []; } };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = cur[cur.length - 1];
    const chars = cur.reduce((a, x) => a + x.w.length + 1, 0) + w.w.length;
    if (prev && (w.s - prev.e > 0.38 || /[.!?…,;:]$/.test(prev.w) || cur.length >= 3 || chars > 22)) flush();
    cur.push(w);
    if (/[.!?…]$/.test(w.w) && cur.length) flush();
  }
  flush();
  return groups;
}
export const Subtitles: React.FC<{ groups: ReturnType<typeof groupWords>; t: number; accent: string; style?: any }> = ({ groups, t, accent, style }) => {
  let gi = -1;
  for (let i = 0; i < groups.length; i++) if (t >= groups[i].s - 0.02) gi = i;
  if (gi < 0) return null;
  const g = groups[gi];
  const nextS = groups[gi + 1]?.s ?? 1e9;
  const endAt = Math.min(g.e + 0.35, nextS);
  if (t > endAt) return null;
  const txt = g.w.map((x) => x.w.replace(/^["'«“(]+|["'»”)]+$/g, ''));
  const n = txt.join(' ').length;
  const size = clamp(Math.floor(1560 / (Math.max(8, n) * 0.6)), 52, 82);
  // ключевое слово: помечено в раскадровке (kw) или самое длинное «содержательное»
  let ki = g.w.findIndex((x) => x.kw);
  if (ki < 0) { let best = -1, bl = 0; txt.forEach((x, i) => { const c = x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); if (!STOP.has(c) && c.length > bl) { bl = c.length; best = i; } }); ki = best; }
  const a = (t - g.s) * 30;
  const pop = a < 5 ? lerp(0.82, 1.0, EASE.overshoot(clamp(a / 5, 0, 1))) : 1;
  const stroke = style?.stroke ?? 9;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 118, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ transform: `scale(${pop})`, transformOrigin: '50% 90%', fontFamily: FONT, fontWeight: 900, fontSize: size, letterSpacing: 1, textAlign: 'center', lineHeight: 1.05, whiteSpace: 'nowrap', textTransform: 'uppercase', filter: 'drop-shadow(0 5px 0 rgba(20,10,30,0.55))' }}>
        {txt.map((x, i) => <span key={i} style={{ color: i === ki ? accent : '#ffffff', ...strokeText(stroke), marginRight: i < txt.length - 1 ? '0.28em' : 0 }}>{x}</span>)}
      </div>
    </div>
  );
};

// ---------- HUD-счётчик «пилюля со стрелкой»
export const Counter: React.FC<{ o: OverlaySpec; t: number; px?: number; py?: number }> = ({ o, t, px, py }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  const k = clamp((t - o.at) / Math.max(0.2, o.count ?? o.dur * 0.7), 0, 1);
  const val = Math.round(lerp(o.from ?? 0, o.to ?? 100, EASE.inout(k)));
  const col = o.color || '#ffd23f';
  const x = px ?? o.x ?? W / 2, y = py ?? o.y ?? 160;
  const txt = (o.prefix || '') + val.toLocaleString('en-US').replace(/,/g, ' ') + (o.suffix || '');
  const shake = k < 1 ? Math.sin(t * 60) * 1.2 : 0;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%,-50%) scale(${s}) translateX(${shake}px)`, opacity: v, textAlign: 'center' }}>
      <div style={{ background: 'linear-gradient(180deg,#1a1f3c,#0e1226)', border: `5px solid ${col}`, borderRadius: 26, padding: '6px 34px 8px', boxShadow: `0 0 28px ${col}88, 0 8px 0 rgba(0,0,0,0.35)`, minWidth: 220 }}>
        {o.label && <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 24, color: lighten(col, 0.45), letterSpacing: 5, textTransform: 'uppercase' }}>{o.label}</div>}
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: o.size ?? 76, color: col, lineHeight: 1.05, textShadow: `0 0 18px ${col}` }}>{txt}</div>
      </div>
      <div style={{ width: 0, height: 0, margin: '0 auto', borderLeft: '18px solid transparent', borderRight: '18px solid transparent', borderTop: `22px solid ${col}` }} />
    </div>
  );
};

// ---------- Большое слово: буквы вылетают по очереди
export const BigText: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const a = t - o.at;
  if (a < 0 || a > o.dur) return null;
  const letters = String(o.text).split('');
  const col = o.color || '#ffffff';
  const out = clamp((o.dur - a) / 0.15, 0, 1);
  return (
    <div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? H / 2, transform: `translate(-50%,-50%) rotate(${o.rot ?? -3}deg)`, opacity: out, whiteSpace: 'nowrap', fontFamily: FONT, fontWeight: 900, fontSize: o.size ?? 200, textTransform: 'uppercase', filter: 'drop-shadow(0 10px 0 rgba(20,10,30,0.5))' }}>
      {letters.map((ch, i) => { const p = clamp((a - i * 0.04) / 0.22, 0, 1); const e = EASE.overshoot(p); return <span key={i} style={{ display: 'inline-block', color: col, ...strokeText(12), transform: `translateY(${(1 - e) * -120}px) scale(${0.4 + 0.6 * e}) rotate(${(1 - e) * (i % 2 ? 25 : -25)}deg)`, opacity: p }}>{ch === ' ' ? ' ' : ch}</span>; })}
    </div>
  );
};

// ---------- Карточка с заголовком и цифрой
export const Card: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  const bg = o.bg || '#fff8e6', ink = contrast(bg, '#1b1530') > 7 ? '#1b1530' : '#ffffff';
  return (
    <div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? 400, transform: `translate(-50%,-50%) rotate(${o.rot ?? -2}deg) scale(${s})`, opacity: v, width: o.w ?? 620, background: bg, borderRadius: 30, border: `6px solid ${o.color || '#f2b63f'}`, boxShadow: '0 16px 0 rgba(0,0,0,0.25)', padding: '26px 36px', textAlign: 'center', fontFamily: FONT }}>
      {o.title && <div style={{ fontWeight: 900, fontSize: 40, color: ink, textTransform: 'uppercase', letterSpacing: 2 }}>{o.title}</div>}
      {o.value && <div style={{ fontWeight: 900, fontSize: o.vsize ?? 130, color: o.color || '#e0553a', lineHeight: 1.05 }}>{o.value}</div>}
      {o.sub && <div style={{ fontWeight: 500, fontSize: 32, color: ink, opacity: 0.85 }}>{o.sub}</div>}
    </div>
  );
};

// ---------- Диаграмма (линия/столбцы), рисуется по времени
export const Chart: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  const pts: number[] = o.points || [1, 3, 2, 5, 4, 7];
  const mx = Math.max(...pts) * 1.15, w = o.w ?? 760, h = o.h ?? 380;
  const prog = EASE.inout(clamp((t - o.at) / Math.max(0.3, o.dur * 0.55), 0, 1));
  const col = o.color || '#35e0ff';
  const X = (i: number) => 50 + (i / (pts.length - 1)) * (w - 100), Y = (val: number) => h - 50 - (val / mx) * (h - 110);
  const bars = o.kind === 'bar';
  return (
    <div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? 420, transform: `translate(-50%,-50%) scale(${s})`, opacity: v, background: 'linear-gradient(180deg,#141a38,#0b0f24)', border: `5px solid ${col}`, borderRadius: 28, boxShadow: `0 0 30px ${col}66, 0 14px 0 rgba(0,0,0,0.3)` }}>
      <svg width={w} height={h}>
        {o.title && <text x={w / 2} y={42} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={30} fill="#fff" letterSpacing={3}>{String(o.title).toUpperCase()}</text>}
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={40} x2={w - 40} y1={h - 50 - g * (h - 110)} y2={h - 50 - g * (h - 110)} stroke="#fff" opacity={0.12} />)}
        {bars ? pts.map((p, i) => { const bw = (w - 120) / pts.length - 14; const hh = (h - 110) * (p / mx) * clamp(prog * pts.length - i * 0.6, 0, 1); return <rect key={i} x={55 + i * (bw + 14)} y={h - 50 - hh} width={bw} height={hh} rx={8} fill={col} opacity={0.95} />; })
          : <polyline fill="none" stroke={col} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" points={pts.map((p, i) => ({ x: X(i), y: Y(p), i })).filter((q) => q.i <= prog * (pts.length - 1) + 0.0001).map((q) => `${q.x},${q.y}`).join(' ')} style={{ filter: `drop-shadow(0 0 10px ${col})` }} />}
        {!bars && (() => { const idx = prog * (pts.length - 1); const i0 = Math.floor(idx), i1 = Math.min(pts.length - 1, i0 + 1); const px = lerp(X(i0), X(i1), idx - i0), py = lerp(Y(pts[i0]), Y(pts[i1]), idx - i0); return <circle cx={px} cy={py} r={13} fill="#fff" stroke={col} strokeWidth={5} />; })()}
        {(o.labels || []).map((lb: string, i: number) => <text key={i} x={bars ? 55 + i * (((w - 120) / pts.length - 14) + 14) + ((w - 120) / pts.length - 14) / 2 : X(i)} y={h - 18} textAnchor="middle" fontFamily={FONT} fontSize={22} fill="#fff" opacity={0.8}>{lb}</text>)}
      </svg>
    </div>
  );
};

// ---------- Пузырь мысли / иконка-реакция (?, !, сердце, идея, ...)
export const Bubble: React.FC<{ o: OverlaySpec; t: number; px?: number; py?: number }> = ({ o, t, px, py }) => {
  const { v, s } = life(t, o.at, o.dur, 0.3);
  if (v <= 0) return null;
  const x = px ?? o.x ?? 900, y = py ?? o.y ?? 260;
  const icon = o.icon as string | undefined;
  const bob = Math.sin((t - o.at) * 5) * 4;
  return (
    <div style={{ position: 'absolute', left: x, top: y + bob, transform: `translate(-50%,-50%) scale(${s}) rotate(${Math.sin((t - o.at) * 3) * 3}deg)`, opacity: v }}>
      {o.kind === 'icon' ? <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: o.size ?? 150, color: o.color || '#ffd23f', ...strokeText(10), lineHeight: 1 }}>{icon}</div> : (
        <div style={{ position: 'relative', background: '#fff', borderRadius: 60, padding: '20px 38px', border: `5px solid ${INK}`, boxShadow: '0 10px 0 rgba(0,0,0,0.2)', fontFamily: FONT, fontWeight: 700, fontSize: o.fs ?? 42, color: '#241a33', maxWidth: 520, textAlign: 'center', lineHeight: 1.12 }}>
          {o.text}
          <div style={{ position: 'absolute', left: 40, bottom: -34, width: 26, height: 26, borderRadius: 26, background: '#fff', border: `5px solid ${INK}` }} />
          <div style={{ position: 'absolute', left: 14, bottom: -62, width: 14, height: 14, borderRadius: 14, background: '#fff', border: `4px solid ${INK}` }} />
        </div>)}
    </div>
  );
};

// ---------- Записка/бумага
export const Note: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur, 0.35);
  if (v <= 0) return null;
  return (
    <div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? 480, transform: `translate(-50%,-50%) rotate(${o.rot ?? 4}deg) scale(${s})`, opacity: v, width: o.w ?? 640, minHeight: 300, background: o.bg || '#e6f1ff', borderRadius: 22, border: '8px solid #f3e4c8', boxShadow: '0 18px 0 rgba(0,0,0,0.22)', padding: '36px 44px', fontFamily: FONT, color: '#1f2433', backgroundImage: 'repeating-linear-gradient(transparent 0 60px, rgba(200,120,140,0.35) 60px 62px)' }}>
      <div style={{ fontWeight: 900, fontSize: 56, lineHeight: 1.15 }}>{o.text}</div>
      {o.sub && <div style={{ fontWeight: 500, fontSize: 36, marginTop: 14, opacity: 0.8 }}>{o.sub}</div>}
    </div>
  );
};

// ---------- Шкала-прогресс
export const Meter: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  const k = EASE.inout(clamp((t - o.at) / Math.max(0.3, o.dur * 0.6), 0, 1));
  const val = lerp(o.from ?? 0, o.to ?? 100, k);
  const col = o.color || '#35e0ff';
  const w = o.w ?? 760;
  return (
    <div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? 170, transform: `translate(-50%,-50%) scale(${s})`, opacity: v, width: w }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: FONT, fontWeight: 900, fontSize: 34, color: '#fff', ...strokeText(6), textTransform: 'uppercase' }}><span>{o.label}</span><span style={{ color: col }}>{Math.round(val)}{o.suffix ?? '%'}</span></div>
      <div style={{ height: 38, borderRadius: 24, background: '#0f1230', border: '5px solid #fff', overflow: 'hidden', boxShadow: '0 8px 0 rgba(0,0,0,0.3)' }}>
        <div style={{ width: `${clamp(val, 0, 100)}%`, height: '100%', background: `linear-gradient(90deg,${darken(col, 0.15)},${col})`, boxShadow: `0 0 22px ${col}` }} />
      </div>
    </div>
  );
};

// ---------- Штамп
export const Stamp: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const a = t - o.at;
  if (a < 0 || a > o.dur) return null;
  const e = a < 0.18 ? lerp(2.2, 1, EASE.out(a / 0.18)) : 1;
  return (<div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? 500, transform: `translate(-50%,-50%) rotate(${o.rot ?? -12}deg) scale(${e})`, opacity: clamp(a / 0.1, 0, 1) * clamp((o.dur - a) / 0.2, 0, 1), fontFamily: FONT, fontWeight: 900, fontSize: o.size ?? 120, color: o.color || '#e5383b', border: `12px solid ${o.color || '#e5383b'}`, borderRadius: 18, padding: '4px 34px', textTransform: 'uppercase', letterSpacing: 6, mixBlendMode: 'normal' as any }}>{o.text}</div>);
};

// ---------- Телефон с сообщениями
export const Phone: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur, 0.35);
  if (v <= 0) return null;
  const msgs: { text: string; me?: boolean }[] = o.messages || [];
  return (
    <div style={{ position: 'absolute', left: o.x ?? W / 2, top: o.y ?? 540, transform: `translate(-50%,-50%) rotate(${o.rot ?? 0}deg) scale(${s})`, opacity: v, width: 430, height: 780, background: '#10131f', borderRadius: 64, border: '10px solid #2b3047', boxShadow: '0 20px 0 rgba(0,0,0,0.3)', padding: '70px 26px 30px', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 18, left: '50%', width: 130, height: 24, borderRadius: 14, background: '#000', transform: 'translateX(-50%)' }} />
      {msgs.map((m, i) => { const p = clamp((t - o.at - 0.4 - i * (o.gap ?? 0.8)) / 0.25, 0, 1); return <div key={i} style={{ transform: `scale(${EASE.overshoot(p)})`, opacity: p, transformOrigin: m.me ? '100% 50%' : '0% 50%', margin: '14px 0', padding: '16px 22px', borderRadius: 28, fontFamily: FONT, fontWeight: 500, fontSize: 32, color: m.me ? '#fff' : '#111', background: m.me ? '#2f8cff' : '#e8ecf4', marginLeft: m.me ? 70 : 0, marginRight: m.me ? 0 : 70 }}>{m.text}</div>; })}
    </div>
  );
};

// ---------- Таймер / часы-табло
export const Timer: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  const k = clamp((t - o.at) / Math.max(0.3, o.dur * 0.8), 0, 1);
  const secs = lerp(o.from ?? 0, o.to ?? 60, k);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0'), ss = String(Math.floor(secs % 60)).padStart(2, '0'), cs = String(Math.floor((secs % 1) * 100)).padStart(2, '0');
  const col = o.color || '#ff4f6d';
  return (<div style={{ position: 'absolute', left: o.x ?? 1560, top: o.y ?? 120, transform: `translate(-50%,-50%) scale(${s})`, opacity: v, background: '#0b0e1c', border: `5px solid ${col}`, borderRadius: 22, padding: '8px 28px', boxShadow: `0 0 26px ${col}77`, fontFamily: MONO, fontWeight: 700, fontSize: 78, color: col }}>{mm}:{ss}<span style={{ fontSize: 44, opacity: 0.8 }}>.{cs}</span></div>);
};

// ---------- Стрелка-указатель
export const Pointer: React.FC<{ o: OverlaySpec; t: number }> = ({ o, t }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  const bob = Math.sin((t - o.at) * 8) * 10;
  return (<div style={{ position: 'absolute', left: o.x ?? 900, top: (o.y ?? 400) + bob, transform: `translate(-50%,-50%) rotate(${o.rot ?? 0}deg) scale(${s})`, opacity: v }}><svg width={140} height={170} viewBox="0 0 140 170"><path d="M70 160 L8 80 L48 80 L48 10 L92 10 L92 80 L132 80Z" fill={o.color || '#ffd23f'} stroke={INK} strokeWidth={7} strokeLinejoin="round" /></svg></div>);
};

// ---------- Подпись имени
export const Label: React.FC<{ o: OverlaySpec; t: number; px?: number; py?: number }> = ({ o, t, px, py }) => {
  const { v, s } = life(t, o.at, o.dur);
  if (v <= 0) return null;
  return (<div style={{ position: 'absolute', left: px ?? o.x ?? 600, top: py ?? o.y ?? 700, transform: `translate(-50%,-50%) scale(${s})`, opacity: v, background: o.color || '#ffd23f', color: '#241a33', fontFamily: FONT, fontWeight: 900, fontSize: 38, borderRadius: 40, padding: '6px 28px', border: `5px solid ${INK}`, boxShadow: '0 7px 0 rgba(0,0,0,0.3)', textTransform: 'uppercase' }}>{o.text}</div>);
};

export const OVERLAYS: Record<string, React.FC<any>> = { counter: Counter, bigtext: BigText, card: Card, chart: Chart, bubble: Bubble, note: Note, meter: Meter, stamp: Stamp, phone: Phone, timer: Timer, pointer: Pointer, label: Label };
