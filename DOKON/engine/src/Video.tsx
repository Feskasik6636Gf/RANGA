import React from 'react';
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { Storyboard } from './types';
import { SceneView } from './Scene';
import { Subtitles, groupWords } from './overlays/Overlays';
import { Grain, Letterbox } from './fx';
import { W, H } from './theme';
import { EASE, clamp } from './util';

const OVERLAP = new Set(['fade', 'slide', 'push', 'whip', 'iris', 'wipe', 'zoom']);
export const trFrames = (s: any, fps: number) => (s?.transition && OVERLAP.has(s.transition.type) ? s.transition.frames ?? 10 : 0);

const Incoming: React.FC<{ type: string; frames: number; dir: number; children: React.ReactNode }> = ({ type, frames, dir, children }) => {
  const f = useCurrentFrame();
  const k = clamp(f / Math.max(1, frames), 0, 1);
  const e = EASE.snap(k);
  let style: React.CSSProperties = {};
  if (k < 1) {
    if (type === 'fade') style = { opacity: k };
    else if (type === 'slide' || type === 'push') style = { transform: `translateX(${(1 - e) * W * dir}px)` };
    else if (type === 'whip') style = { transform: `translateX(${(1 - e) * W * 1.1 * dir}px)`, filter: `blur(${(1 - e) * 26}px)` };
    else if (type === 'iris') style = { clipPath: `circle(${e * 78}% at 50% 55%)` };
    else if (type === 'wipe') style = { clipPath: `inset(0 ${(1 - e) * 100}% 0 0)` };
    else if (type === 'zoom') style = { transform: `scale(${1 + (1 - e) * 0.7})`, opacity: clamp(k * 2.2, 0, 1) };
  }
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};

export const Video: React.FC<{ sb: Storyboard }> = ({ sb }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const groups = React.useMemo(() => groupWords(sb.words), [sb.words]);
  const accent = sb.meta.accent || '#ffd23f';
  const sc = sb.scenes;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {sc.map((s, i) => {
        const from = Math.round(s.start * fps);
        const end = i + 1 < sc.length ? Math.round(sc[i + 1].start * fps) : Math.round(s.end * fps);
        const tail = i + 1 < sc.length ? trFrames(sc[i + 1], fps) : 0;
        const tr = s.transition;
        const body = <SceneView scene={s} sb={sb} seed={sb.meta.seed + i} />;
        const incoming = i > 0 && tr && OVERLAP.has(tr.type) ? <Incoming type={tr.type} frames={tr.frames ?? 10} dir={tr.dir ?? 1}>{body}</Incoming> : body;
        return <Sequence key={s.id} from={from} durationInFrames={Math.max(1, end - from + tail)}>{incoming}</Sequence>;
      })}
      {/* вспышка-переход на стыке (не выше 80 %) */}
      {sc.map((s, i) => {
        if (i === 0 || s.transition?.type !== 'flash') return null;
        const from = Math.round(s.start * fps), n = s.transition.frames ?? 8;
        const k = frame - from;
        if (k < 0 || k > n) return null;
        return <div key={'fl' + i} style={{ position: 'absolute', inset: 0, background: '#fff', opacity: 0.78 * (1 - EASE.out(k / n)), pointerEvents: 'none' }} />;
      })}
      {sc.map((s, i) => {
        if (i === 0 || s.transition?.type !== 'blink') return null;
        const from = Math.round(s.start * fps), n = s.transition.frames ?? 10;
        const k = frame - from;
        if (k < 0 || k > n) return null;
        const o = 1 - EASE.inout(k / n);
        return <div key={'bl' + i} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}><div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: `${o * 52}%`, background: '#05030a', borderRadius: '0 0 50% 50% / 0 0 22% 22%' }} /><div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${o * 52}%`, background: '#05030a', borderRadius: '50% 50% 0 0 / 22% 22% 0 0' }} /></div>;
      })}
      <Subtitles groups={groups} t={t} accent={accent} style={sb.meta.subtitleStyle} />
      <Grain frame={frame} />
      {sb.meta.letterbox ? <Letterbox frame={frame} amt={sb.meta.letterbox} /> : null}
    </AbsoluteFill>
  );
};
