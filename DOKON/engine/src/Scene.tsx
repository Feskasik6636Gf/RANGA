import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { W, H, PALS } from './theme';
import { buildLocation } from './locations/Location';
import { Fig } from './character/Stick';
import { solvePose } from './character/solve';
import { dimsOf, CharSpec, resolveSpec } from './character/spec';
import { camAt } from './camera';
import { SceneJSON, Storyboard, CastEntry } from './types';
import { PropView } from './props';
import { OVERLAYS } from './overlays/Overlays';
import { Vignette, KeyLight, Flash, SpeedLines, Particles, Rays } from './fx';
import { EASE, clamp, lerp, hashStr, darken } from './util';

// положение персонажа в мире (px кадра)
function place(c: CastEntry, t: number, h0: number) {
  let x = c.x, depth = c.depth ?? 0.5;
  if (c.path && c.path.length) {
    const ps = [...c.path].sort((a, b) => a.t - b.t);
    if (t <= ps[0].t) { x = ps[0].x; depth = ps[0].depth ?? depth; }
    else if (t >= ps[ps.length - 1].t) { const q = ps[ps.length - 1]; x = q.x; depth = q.depth ?? depth; }
    else for (let i = 0; i < ps.length - 1; i++) if (t >= ps[i].t && t <= ps[i + 1].t) { const k = (EASE[ps[i + 1].ease || 'soft'] || EASE.soft)((t - ps[i].t) / (ps[i + 1].t - ps[i].t)); x = lerp(ps[i].x, ps[i + 1].x, k); depth = lerp(ps[i].depth ?? depth, ps[i + 1].depth ?? depth, k); }
  }
  const gy = h0 + 70 + depth * 350;
  const s = (0.85 + 0.95 * depth) * (c.scale ?? 1);
  return { wx: x * W, gy, s };
}

export const SceneView: React.FC<{ scene: SceneJSON; sb: Storyboard; seed: number }> = ({ scene, sb, seed }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const dur = scene.end - scene.start;
  const loc = React.useMemo(() => buildLocation(scene.location), [scene.location]);
  const pal = loc.pal;
  const cam = camAt(scene.camera, t, dur, seed);
  const cast = scene.cast || [];
  const localCues = React.useMemo(() => sb.cues.filter((q) => q.end > scene.start - 0.1 && q.start < scene.end + 0.5).map((q) => ({ ...q, start: q.start - scene.start, end: q.end - scene.start })), [sb.cues, scene.start, scene.end]);
  // слежение камеры за персонажем
  let cx = cam.x, cy = cam.y;
  const fol = scene.camera?.follow;
  if (fol) {
    const ce = cast.find((c) => c.char === fol);
    if (ce) { const pl = place(ce, t, loc.h0); const d = dimsOf(resolveSpec(sb.cast[ce.char])); const headY = pl.gy - (d.legL + d.torsoH + d.headRy) * pl.s; cx += clamp((pl.wx - W / 2) * 0.85, -520, 520); cy += clamp((headY - H * 0.45) * (cam.zoom > 1.25 ? 0.9 : 0.35), -400, 300); }
  }
  const layer = (p: number, children: React.ReactNode, blur = 0, key?: string) => {
    const z = 1 + (cam.zoom - 1) * (0.72 + 0.28 * p);
    return (
      <svg key={key} width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', filter: blur > 0 ? `blur(${blur}px)` : undefined }}>
        <g transform={`translate(${W / 2} ${H / 2}) rotate(${cam.rot}) scale(${z}) translate(${-W / 2 - cx * p} ${-H / 2 - cy * p})`}>{children}</g>
      </svg>
    );
  };
  const dof = scene.camera?.dof ?? 0;
  // персонажи
  const chars = cast.map((c) => {
    const spec: CharSpec = resolveSpec(sb.cast[c.char]);
    const pl = place(c, t, loc.h0);
    const beats = c.beats.map((b) => ({ ...b, speak: b.speak ?? (c.speaker ? true : undefined) }));
    const { pose, swing } = solvePose(beats, t, c.char, localCues, { fps });
    pose.glow = c.glow ? 1 : 0; pose.speakAmt = pose.mH || 0;
    // моргание/поворот при перемещении: yaw из направления движения
    if (c.path && c.path.length > 1) { const pl2 = place(c, t + 0.1, loc.h0); const dx = pl2.wx - pl.wx; if (Math.abs(dx) > 0.6 && beats.every((b) => b.yaw === undefined)) pose.yaw = clamp(dx / 4, -1, 1) * 0.95; }
    return { c, spec, pl, pose, swing };
  }).sort((a, b) => a.pl.gy - b.pl.gy);
  const headPos = (id: string) => {
    const k = chars.find((q) => q.c.char === id);
    if (!k) return null;
    const d = dimsOf(k.spec);
    const wx = k.pl.wx, wy = k.pl.gy - (d.legL + d.torsoH + d.headRy * 2 + 30) * k.pl.s;
    const z = 1 + (cam.zoom - 1) * 1.0;
    const a = (cam.rot * Math.PI) / 180;
    const dx = (wx - W / 2 - cx), dy = (wy - H / 2 - cy);
    return { x: W / 2 + z * (dx * Math.cos(a) - dy * Math.sin(a)), y: H / 2 + z * (dx * Math.sin(a) + dy * Math.cos(a)) };
  };
  const g = scene.grade || {};
  const filter = `saturate(${g.sat ?? 1.08}) contrast(${g.contrast ?? 1.04}) brightness(${g.bright ?? 1}) ${g.hue ? `hue-rotate(${g.hue}deg)` : ''} ${g.mono ? 'grayscale(1)' : ''}`;
  const shakeFx = (scene.fx || []).find((f) => f.type === 'shake' && t >= (f.at ?? 0) && t <= (f.at ?? 0) + (f.dur ?? 0.4));
  const sh = shakeFx ? (1 - (t - (shakeFx.at ?? 0)) / (shakeFx.dur ?? 0.4)) * (shakeFx.amp ?? 14) : 0;
  const shx = sh * Math.sin(frame * 2.7), shy = sh * Math.cos(frame * 3.1);
  const mono = (scene.fx || []).some((f) => f.type === 'mono_world');
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: pal.wallBot }}>
      <AbsoluteFill style={{ filter, transform: `translate(${shx}px,${shy}px)` }}>
        <div style={{ position: 'absolute', inset: 0, filter: mono ? 'grayscale(1) contrast(1.1)' : undefined }}>
          {layer(0.35, loc.back, Math.max(dof * 1.0, 0.0), 'b')}
          {layer(1, loc.floor, 0, 'f')}
          {layer(0.9, loc.mid, dof * 0.3, 'm')}
        </div>
        {layer(1, <g>
          {(scene.props || []).filter((p) => p.layer !== 'front' && t >= (p.at ?? 0) && t <= (p.at ?? 0) + (p.dur ?? 99)).map((p, i) => <PropView key={i} p={{ ...p, y: p.y ?? loc.h0 + 300 }} t={t} />)}
          {chars.map(({ c, spec, pl, pose, swing }, i) => {
            const d = dimsOf(spec);
            return (
              <g key={c.char + i} transform={`translate(${pl.wx} ${pl.gy}) scale(${pl.s})`}>
                <ellipse cx={0} cy={4} rx={72 * d.scale} ry={14} fill={pal.shadow} opacity={0.38} />
                <ellipse cx={0} cy={4} rx={46 * d.scale} ry={8} fill="#000" opacity={0.2} />
                {pose.sit > 0.0 || pose.lR_b1 > 60 ? <g><rect x={-62} y={-d.legL * 0.5 - 12} width={124} height={22} rx={8} fill={pal.a1} stroke="#2a1a2e" strokeOpacity={0.5} strokeWidth={3} /><rect x={-50} y={-d.legL * 0.5 + 8} width={12} height={d.legL * 0.5 - 8} fill={darken(pal.a1, 0.3)} /><rect x={38} y={-d.legL * 0.5 + 8} width={12} height={d.legL * 0.5 - 8} fill={darken(pal.a1, 0.3)} /></g> : null}
                <Fig spec={spec} pose={pose} uid={`${scene.id}${c.char}${i}`} light={{ dir: loc.light.dir, rim: pal.rim }} hairSwing={swing} />
              </g>
            );
          })}
        </g>)}
        {layer(1.3, <g>{(scene.props || []).filter((p) => p.layer === 'front' && t >= (p.at ?? 0) && t <= (p.at ?? 0) + (p.dur ?? 99)).map((p, i) => <PropView key={i} p={{ ...p, y: p.y ?? 1100 }} t={t} />)}</g>, Math.max(dof * 1.6, 0))}
        <KeyLight pal={pal} dir={loc.light.dir} />
        {(scene.fx || []).some((f) => f.type === 'rays') && <Rays pal={pal} t={t} dir={loc.light.dir} />}
        {(scene.fx || []).filter((f) => f.type === 'particles').map((f, i) => <Particles key={i} f={f} t={t} pal={pal} />)}
        <Vignette pal={pal} />
      </AbsoluteFill>
      {(scene.overlays || []).map((o, i) => {
        const Cmp = OVERLAYS[o.type];
        if (!Cmp) return null;
        let pxy: any = {};
        if (o.attach) { const hp = headPos(o.attach); if (hp) pxy = { px: hp.x + (o.dx ?? 0), py: hp.y + (o.dy ?? -40) }; }
        return <Cmp key={i} o={o} t={t} {...pxy} />;
      })}
      {(scene.fx || []).filter((f) => f.type === 'flash').map((f, i) => <Flash key={i} f={f} t={t} />)}
      {(scene.fx || []).filter((f) => f.type === 'speedlines').map((f, i) => <SpeedLines key={i} f={f} t={t} />)}
    </AbsoluteFill>
  );
};
