import { useMemo } from 'react';
import type { HealthEntry } from '../types';

interface WeightTrendChartProps {
  entries: HealthEntry[];
  today: string;
}

/**
 * Filters entries with weight within the last 28 days up to and including today,
 * sorted by date ascending.
 */
function getRecentWeightEntries(entries: HealthEntry[], today: string): HealthEntry[] {
  const todayDate = new Date(today);
  const cutoff = new Date(todayDate);
  cutoff.setDate(cutoff.getDate() - 27); // 28 days including today
  const cutoffStr = cutoff.toISOString().split('T')[0];

  return entries
    .filter((e) => e.weight != null && e.date >= cutoffStr && e.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * WeightTrendChart displays a 28-day body weight trend as a CSS-based line chart
 * with dots connected by lines.
 *
 * Validates: Requirements 14.2
 */
export function WeightTrendChart({ entries, today }: WeightTrendChartProps) {
  const recentEntries = useMemo(() => getRecentWeightEntries(entries, today), [entries, today]);

  if (recentEntries.length === 0) {
    return (
      <section className="weight-trend-chart" aria-label="Weight trend chart">
        <h4 style={{ margin: '0 0 8px 0', fontSize: '0.875rem', fontWeight: 600 }}>
          28-Day Weight Trend
        </h4>
        <p style={{ fontSize: '0.75rem', color: '#6b7280' }}>No weight data available.</p>
      </section>
    );
  }

  // Determine min/max for scaling
  const allValues = recentEntries.map((e) => e.weight!);
  const minVal = Math.min(...allValues) - 1;
  const maxVal = Math.max(...allValues) + 1;
  const range = maxVal - minVal || 1;

  const chartWidth = 280;
  const chartHeight = 120;
  const padding = 4;

  // Calculate positions for each data point
  const points = recentEntries.map((entry, i) => {
    const x = padding + (i / Math.max(recentEntries.length - 1, 1)) * (chartWidth - 2 * padding);
    const y = chartHeight - padding - ((entry.weight! - minVal) / range) * (chartHeight - 2 * padding);
    return { x, y, weight: entry.weight!, date: entry.date };
  });

  // Build SVG path for weight line
  const weightPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <section className="weight-trend-chart" aria-label="Weight trend chart">
      <h4 style={{ margin: '0 0 8px 0', fontSize: '0.875rem', fontWeight: 600 }}>
        28-Day Weight Trend
      </h4>
      <svg
        width={chartWidth}
        height={chartHeight}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label="Line chart showing body weight over the past 28 days"
        style={{ display: 'block', maxWidth: '100%' }}
      >
        {/* Weight data line */}
        <path
          d={weightPath}
          fill="none"
          stroke="#8b5cf6"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Weight data dots */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="3"
            fill="#8b5cf6"
          >
            <title>{`${p.date}: ${p.weight.toFixed(1)} kg`}</title>
          </circle>
        ))}
      </svg>
      <div style={{ marginTop: '4px', fontSize: '0.7rem', color: '#6b7280' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '12px', height: '2px', backgroundColor: '#8b5cf6', display: 'inline-block' }} />
          Weight (kg)
        </span>
      </div>
    </section>
  );
}
