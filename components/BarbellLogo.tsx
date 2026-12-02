import React from 'react';
import Svg, { Rect } from 'react-native-svg';
import { useColors } from '../theme';

// Plates on the left side, drawn on a 200 x 100 grid. The right side is the mirror image.
const PLATES = [
  { x: 6, y: 40, w: 10, h: 20, r: 4 },
  { x: 14, y: 28, w: 12, h: 44, r: 5 },
  { x: 24, y: 18, w: 14, h: 64, r: 6 },
  { x: 36, y: 6, w: 18, h: 88, r: 7 },
];

/** The barbell logo. By default it follows the theme: outline in the accent color. */
export default function BarbellLogo({
  width = 120,
  color,
  fill,
  strokeWidth = 4.5,
}: {
  width?: number;
  color?: string;
  fill?: string;
  strokeWidth?: number;
}) {
  const c = useColors();
  const stroke = color ?? c.accent;
  const inner = fill ?? c.panelRaised;
  const props = { fill: inner, stroke, strokeWidth, strokeLinejoin: 'round' as const };

  return (
    <Svg width={width} height={(width * 108) / 208} viewBox="-4 -4 208 108">
      <Rect x={54} y={44} width={92} height={12} rx={2} {...props} />
      {PLATES.map((p, i) => (
        <Rect key={`l${i}`} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.r} {...props} />
      ))}
      {PLATES.map((p, i) => (
        <Rect key={`r${i}`} x={200 - p.x - p.w} y={p.y} width={p.w} height={p.h} rx={p.r} {...props} />
      ))}
    </Svg>
  );
}
