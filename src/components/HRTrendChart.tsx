import { useMemo } from 'react';
import type { HealthEntry } from '../types';

interface HRTrendChartProps {
  entries: HealthEntry[];
  today: string;
}

/**
 * Filters entries with restingHR within the last 28 days up to and including today,
 * sorted by date ascending.
 */
function getRecentHREntries(entries: HealthEntry[], today: string): HealthEntry[] {
  const todayDate = new Date(today);
  const cutoff = new Date(todayDate);
  cutoff.setDate(cutoff.getDate() - 27); // 28 days including today
  const cutoffStr = cutoff.toISOString().split('T')[0];

  return entries
    .filter((e) => e.restingHR != null && e.date >= cutoffStr && e.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Computes a 7-day rolling average for each entry.
 * For each entry at index i, the rolling average is the mean of entries
 * from index max(0, i-6) to i (inclusive).
 */
function computeRollingAverages(entries: HealthEntry[]): number[] {
  return entries.map((_, i) => {
    const windowStart = Math.max(0, i - 6);
    const window = entries.slice(windowStart, i + 1);
    const sum = window.reduce((acc, e) => acc + (e.restingHR ?? 0), 0);
    return sum / window.length;
  });
}

/**
 * HRTrendChart displays a 28-day resting heart rate trend as a CSS-based line chart
 * with dots connected by lines, plus a 7-day rolling average line.
 *
 * Validates: Requirements 13.2, 13.5
 */
export function HRTrendChart({ entries, today }: HRTrendChartProps) {
  const recentEntries = useMemo(() => getRecentHREntries(entries, today), [entries, today]);
  const rollingAverages = useMemo(() => computeRollingAverages(recentEntries), [recentEntries]);

  if (recentEntries.length === 0) {
    return (
      <section className="hr-trend-chart" aria-label="Heart rate trend chart">
        <h4 style={{ margin: '0 0 8px 0', fontSize: '0.875rem', fontWeight: 600 }}>
          28-Day HR Trend
        </h4>
        <p style={{ fontSize: '0.75rem', color: '#6b7280' }}>No HR data available.</p>
      </section>
    );
  }

  // Determine min/max for scaling
  const allValues = [
    ...recentEntries.map((e) => e.restingHR!),
    ...rollingAverages,
  ];
  const minVal = Math.min(...allValues) - 5;
  const maxVal = Math.max(...allValues) + 5;
  const range = maxVal - minVal || 1;

  const chartWidth = 280;
  const chartHeight = 120;
  const padding = 4;

  // Calculate positions for each data point
  const points = recentEntries.map((entry, i) => {
    const x = padding + (i / Math.max(recentEntries.length - 1, 1)) * (chartWidth - 2 * padding);
    const y = chartHeight - padding - ((entry.restingHR! - minVal) / range) * (chartHeight - 2 * padding);
    return { x, y, hr: entry.restingHR!, date: entry.date };
  });

  const avgPoints = rollingAverages.map((avg, i) => {
    const x = padding + (i / Math.max(recentEntries.length - 1, 1)) * (chartWidth - 2 * padding);
    const y = chartHeight - padding - ((avg - minVal) / range) * (chartHeight - 2 * padding);
    return { x, y, avg };
  });

  // Build SVG path for HR line
  const hrPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  // Build SVG path for rolling average line
  const avgPath = avgPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <section className="hr-trend-chart" aria-label="Heart rate trend chart">
      <h4 style={{ margin: '0 0 8px 0', fontSize: '0.875rem', fontWeight: 600 }}>
        28-Day HR Trend
      </h4>
      <svg
        width={chartWidth}
        height={chartHeight}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        role="img"
        aria-label="Line chart showing resting heart rate over the past 28 days with 7-day rolling average"
        style={{ display: 'block', maxWidth: '100%' }}
      >
        {/* HR data line */}
        <path
          d={hrPath}
          fill="none"
          stroke="#ef4444"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Rolling average line */}
        <path
          d={avgPath}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2"
          strokeDasharray="4 2"
          strokeLinejoin="round"
        />
        {/* HR data dots */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="3"
            fill="#ef4444"
          >
            <title>{`${p.date}: ${p.hr} bpm`}</title>
          </circle>
        ))}
      </svg>
      <div style={{ display: 'flex', gap: '12px', marginTop: '4px', fontSize: '0.7rem', color: '#6b7280' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '12px', height: '2px', backgroundColor: '#ef4444', display: 'inline-block' }} />
          HR
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '12px', height: '2px', backgroundColor: '#3b82f6', display: 'inline-block', borderTop: '1px dashed #3b82f6' }} />
          7-day avg
        </span>
      </div>
    </section>
  );
}
