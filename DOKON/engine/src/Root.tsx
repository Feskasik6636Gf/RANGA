import React from 'react';
import { Composition } from 'remotion';
import { ModelSheet, ExprSheet, HandSheet, VisemeSheet, ActionSheet, ArmSheet, CastSheet } from './Sheets';

const common = { width: 1920, height: 1080, fps: 30, durationInFrames: 1 };
export const Root: React.FC = () => (
  <>
    <Composition id="ModelSheet" component={ModelSheet as any} {...common} defaultProps={{ type: 'woman' }} />
    <Composition id="ExprSheet" component={ExprSheet as any} {...common} defaultProps={{ type: 'woman', yaw: 0 }} />
    <Composition id="HandSheet" component={HandSheet as any} {...common} defaultProps={{}} />
    <Composition id="VisemeSheet" component={VisemeSheet as any} {...common} defaultProps={{ type: 'woman' }} />
    <Composition id="ActionSheet" component={ActionSheet as any} {...common} defaultProps={{ type: 'woman', actions: ['idle'] }} />
    <Composition id="ArmSheet" component={ArmSheet as any} {...common} defaultProps={{ type: 'woman', arms: ['down'] }} />
    <Composition id="CastSheet" component={CastSheet as any} {...common} defaultProps={{}} />
  </>
);
