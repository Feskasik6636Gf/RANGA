import React from 'react';
import { Composition } from 'remotion';
import { ModelSheet, ExprSheet, HandSheet, VisemeSheet, ActionSheet, ArmSheet, CastSheet, RiskSheet } from './Sheets';
import { Video } from './Video';
import { Storyboard } from './types';
import './theme';

const common = { width: 1920, height: 1080, fps: 30, durationInFrames: 1 };
const emptySb: Storyboard = { meta: { fps: 30, width: 1920, height: 1080, seed: 1, duration: 1 }, cast: {}, scenes: [], words: [], cues: [] };
export const Root: React.FC = () => (
  <>
    <Composition id="Video" component={Video as any} width={1920} height={1080} fps={30} durationInFrames={30} defaultProps={{ sb: emptySb }}
      calculateMetadata={async ({ props }: any) => ({ durationInFrames: Math.max(1, Math.round(props.sb.meta.duration * props.sb.meta.fps)), fps: props.sb.meta.fps, width: props.sb.meta.width, height: props.sb.meta.height })} />
    <Composition id="ModelSheet" component={ModelSheet as any} {...common} defaultProps={{ type: 'woman' }} />
    <Composition id="ExprSheet" component={ExprSheet as any} {...common} defaultProps={{ type: 'woman', yaw: 0 }} />
    <Composition id="HandSheet" component={HandSheet as any} {...common} defaultProps={{}} />
    <Composition id="VisemeSheet" component={VisemeSheet as any} {...common} defaultProps={{ type: 'woman' }} />
    <Composition id="ActionSheet" component={ActionSheet as any} {...common} defaultProps={{ type: 'woman', actions: ['idle'] }} />
    <Composition id="ArmSheet" component={ArmSheet as any} {...common} defaultProps={{ type: 'woman', arms: ['down'] }} />
    <Composition id="CastSheet" component={CastSheet as any} {...common} defaultProps={{}} />
    <Composition id="RiskSheet" component={RiskSheet as any} {...common} defaultProps={{ seed: 1 }} />
  </>
);
