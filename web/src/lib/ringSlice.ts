interface RingSlice {
  center: number;
  outerRadius: number;
  innerRadius: number;
  // Clockwise from the top, in radians.
  startAngle: number;
  endAngle: number;
}

/**
 * The SVG path of a slice whose ends are rounded inside its own angles, so that rounding never makes it look larger.
 * A slice too short for full half-circles gets smaller corners. Not for a whole ring, which has no ends.
 */
export function ringSlicePath({ center, outerRadius, innerRadius, startAngle, endAngle }: RingSlice): string {
  const halfAngle = Math.min((endAngle - startAngle) / 2, Math.PI / 2);
  const sine = Math.sin(halfAngle);
  const fullCorner = (outerRadius - innerRadius) / 2;
  const outerCorner = Math.min(fullCorner, (outerRadius * sine) / (1 + sine));
  const innerCorner = sine < 1 ? Math.min(fullCorner, (innerRadius * sine) / (1 - sine)) : fullCorner;
  const outerInset = Math.asin(outerCorner / (outerRadius - outerCorner));
  const innerInset = Math.asin(innerCorner / (innerRadius + innerCorner));
  const outerSide = (outerRadius - outerCorner) * Math.cos(outerInset);
  const innerSide = (innerRadius + innerCorner) * Math.cos(innerInset);

  const point = (radius: number, angle: number) => `${(center + radius * Math.sin(angle)).toFixed(3)} ${(center - radius * Math.cos(angle)).toFixed(3)}`;
  const arc = (radius: number, sweep: 0 | 1, to: string, large = false) => `A${radius} ${radius} 0 ${large ? 1 : 0} ${sweep} ${to}`;
  const isLarge = (inset: number) => endAngle - startAngle - 2 * inset > Math.PI;

  return [
    `M${point(outerRadius, startAngle + outerInset)}`,
    arc(outerRadius, 1, point(outerRadius, endAngle - outerInset), isLarge(outerInset)),
    arc(outerCorner, 1, point(outerSide, endAngle)),
    `L${point(innerSide, endAngle)}`,
    arc(innerCorner, 1, point(innerRadius, endAngle - innerInset)),
    arc(innerRadius, 0, point(innerRadius, startAngle + innerInset), isLarge(innerInset)),
    arc(innerCorner, 1, point(innerSide, startAngle)),
    `L${point(outerSide, startAngle)}`,
    arc(outerCorner, 1, point(outerRadius, startAngle + outerInset)),
    'Z',
  ].join('');
}
