interface SparklineProps {
  values: Array<number | null>;
  max: number;
  color: string;
  height?: number;
}

/** Tiny SVG area/line chart; null samples break the line. Decorative: the current value is always printed next to it. */
export function Sparkline({ values, max, color, height = 36 }: SparklineProps) {
  const width = 120;
  const n = values.length;
  if (n < 2 || max <= 0) {
    return <div style={{ height }} className="rounded bg-[var(--color-elevated)]" aria-hidden="true" />;
  }
  const step = width / (n - 1);
  const y = (v: number) => height - 2 - (Math.min(Math.max(v, 0), max) / max) * (height - 4);
  const segments: string[] = [];
  let current: string[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (current.length) segments.push(current.join(' '));
      current = [];
    } else {
      current.push(`${(i * step).toFixed(1)},${y(v).toFixed(1)}`);
    }
  });
  if (current.length) segments.push(current.join(' '));
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full rounded bg-[var(--color-elevated)]"
      style={{ height }}
      aria-hidden="true"
    >
      {segments.map((pts, i) => (
        <polyline key={i} points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
