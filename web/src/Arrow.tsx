export type Line = { x1: number; y1: number; x2: number; y2: number };

export function Arrow({ line, className }: { line: Line; className: string }) {
  const { x1, y1, x2, y2 } = line;
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <g className={className}>
      <line {...line} />
      <path d="M-11,-7 L2,0 L-11,7 Z" transform={`translate(${x2} ${y2}) rotate(${angle})`} />
    </g>
  );
}
