import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
  Brush,
  Legend,
} from 'recharts';
import type { ChartDataPoint } from '../services/statsDataTransformer';
import type { MetricKey } from '../services/statsCalculator';
import type { HrZone } from '../services/hrZones';
import { formatMetricValue, linearRegression } from '../services/statsCalculator';
import type { ChartSeries } from './StatsView';

export interface StatsChartProps {
  series: ChartSeries[];
  metric: MetricKey;
  invertYAxis: boolean;
  targetValue?: number;
  targetLabel?: string;
  raceDate?: string;
  hrZones?: HrZone[];
}

function formatYAxisTick(value: number, metric: MetricKey): string {
  if (metric === 'pace') {
    const minutes = Math.floor(value / 60);
    const seconds = Math.round(value % 60);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
  return String(Math.round(value));
}

interface CustomTooltipPayload {
  payload: { date: string; dateLabel: string; [key: string]: number | string };
  dataKey: string;
  color: string;
  name: string;
  value: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayload[];
  metric: MetricKey;
}

function ChartTooltip({ active, payload, metric }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const dateLabel = payload[0]?.payload?.dateLabel;

  return (
    <div
      className="stats-chart-tooltip"
      style={{
        background: 'var(--bg, #fff)',
        border: '1px solid var(--border, #ccc)',
        borderRadius: '6px',
        padding: '8px 12px',
        fontSize: '13px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      <p style={{ margin: 0, fontWeight: 600, fontSize: '12px' }}>{dateLabel}</p>
      {payload.map((entry, i) => (
        entry.value !== undefined && entry.value !== null ? (
          <p key={i} style={{ margin: '3px 0 0', color: entry.color }}>
            {entry.name}: {formatMetricValue(entry.value, metric)}
          </p>
        ) : null
      ))}
    </div>
  );
}

export function StatsChart({ series, metric, invertYAxis, targetValue, targetLabel, raceDate, hrZones }: StatsChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Merge all series data into a single array with per-series value keys
  const { mergedData, seriesKeys } = useMemo(() => {
    // Collect all unique dates across all series
    const dateMap = new Map<string, { date: string; dateLabel: string; timestamp: number; [key: string]: number | string }>();

    for (const s of series) {
      for (const dp of s.data) {
        if (!dateMap.has(dp.date)) {
          dateMap.set(dp.date, { date: dp.date, dateLabel: dp.dateLabel, timestamp: dp.timestamp });
        }
        const entry = dateMap.get(dp.date)!;
        entry[s.key] = dp.value;
      }
    }

    // Sort by timestamp
    const merged = Array.from(dateMap.values()).sort((a, b) => (a.timestamp as number) - (b.timestamp as number));
    const keys = series.map((s) => s.key);

    return { mergedData: merged, seriesKeys: keys };
  }, [series]);

  // Compute trend line extended to race date (only if ≥5 data points in the first series)
  const trendLineData = useMemo(() => {
    if (series.length === 0) return null;
    // Use the first (or only) series for trend
    const primarySeries = series[0];
    if (primarySeries.data.length < 5) return null;

    const points = primarySeries.data.map((dp) => ({ x: dp.timestamp, y: dp.value }));
    const regression = linearRegression(points);
    if (!regression) return null;

    // Extend to race date if available
    let endTimestamp = primarySeries.data[primarySeries.data.length - 1].timestamp;
    if (raceDate) {
      const raceDateTs = new Date(raceDate + 'T00:00:00').getTime();
      if (raceDateTs > endTimestamp) {
        endTimestamp = raceDateTs;
      }
    }

    // Generate trend line points
    const startTs = primarySeries.data[0].timestamp;
    const startY = regression.slope * startTs + regression.intercept;
    const endY = regression.slope * endTimestamp + regression.intercept;

    // Create a few points for the trend line
    const trendPoints: { date: string; dateLabel: string; timestamp: number; trend: number }[] = [];
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const ts = startTs + (endTimestamp - startTs) * (i / steps);
      const y = regression.slope * ts + regression.intercept;
      const d = new Date(ts);
      const month = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
      trendPoints.push({
        date: d.toISOString().split('T')[0],
        dateLabel: `${month} ${d.getDate()}`,
        timestamp: ts,
        trend: y,
      });
    }

    return trendPoints;
  }, [series, raceDate]);

  // Merge trend line data into the main data
  const chartData = useMemo(() => {
    if (!trendLineData) return mergedData;

    // Add trend points that extend beyond existing data
    const existingDates = new Set(mergedData.map((d) => d.date));
    const extraPoints = trendLineData
      .filter((tp) => !existingDates.has(tp.date))
      .map((tp) => ({ ...tp }));

    // Add trend values to existing data points
    const withTrend = mergedData.map((dp) => {
      const trendPoint = trendLineData.find((tp) => Math.abs((tp.timestamp as number) - (dp.timestamp as number)) < 86400000);
      return trendPoint ? { ...dp, trend: trendPoint.trend } : dp;
    });

    return [...withTrend, ...extraPoints].sort((a, b) => (a.timestamp as number) - (b.timestamp as number));
  }, [mergedData, trendLineData]);

  // Compute y-axis domain that includes the target value and HR zones (if any)
  const yDomain: [string | number, string | number] = useMemo(() => {
    // Gather all data values across all series
    const allValues: number[] = [];
    for (const s of series) {
      for (const dp of s.data) {
        if (dp.value != null) allValues.push(dp.value);
      }
    }
    if (targetValue !== undefined) {
      allValues.push(targetValue);
    }
    // Include HR zone boundaries in the domain
    if (hrZones && hrZones.length > 0) {
      for (const zone of hrZones) {
        allValues.push(zone.min, zone.max);
      }
    }
    if (allValues.length === 0) return ['auto', 'auto'];

    const min = Math.min(...allValues);
    const max = Math.max(...allValues);
    const padding = (max - min) * 0.05 || 5; // 5% padding

    return [Math.floor(min - padding), Math.ceil(max + padding)];
  }, [series, targetValue, hrZones]);

  if (!chartData || chartData.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="stats-chart"
      role="img"
      aria-label={`Chart showing ${metric} over time`}
    >
      <ResponsiveContainer width="100%" height={350} minWidth={0}>
        <ComposedChart
          data={chartData}
          margin={{ top: 20, right: 20, bottom: 40, left: 10 }}
        >
          <XAxis
            dataKey="dateLabel"
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-border, #ccc)' }}
            interval="preserveStartEnd"
          />
          <YAxis
            reversed={invertYAxis}
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-border, #ccc)' }}
            tickFormatter={(value: number) => formatYAxisTick(value, metric)}
            width={45}
            domain={yDomain}
          />
          <Tooltip content={<ChartTooltip metric={metric} />} />
          {series.length > 1 && (
            <Legend
              wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
            />
          )}

          {/* Data lines for each series */}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              dot={{ r: 4, fill: s.color, stroke: '#fff', strokeWidth: 1.5 }}
              activeDot={{ r: 6 }}
              connectNulls={false}
            />
          ))}

          {/* Trend line extended to race date */}
          {trendLineData && (
            <Line
              type="monotone"
              dataKey="trend"
              name="Trend"
              stroke="var(--color-trend, #e67e22)"
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              activeDot={false}
              connectNulls
            />
          )}

          {/* HR zone background areas */}
          {hrZones && hrZones.map((zone) => (
            <ReferenceArea
              key={zone.name}
              y1={zone.min}
              y2={zone.max}
              fill={zone.color}
              fillOpacity={0.15}
              stroke={zone.color}
              strokeOpacity={0.3}
              strokeWidth={0.5}
              label={{
                value: zone.label,
                position: 'insideTopLeft',
                style: { fontSize: 9, fill: zone.color, fontWeight: 500, opacity: 0.8 },
              }}
            />
          ))}

          {/* Target pace/value reference line */}
          {targetValue !== undefined && (
            <ReferenceLine
              y={targetValue}
              stroke="#16a34a"
              strokeWidth={2}
              strokeDasharray="4 3"
              label={{
                value: targetLabel || 'Target',
                position: 'insideTopLeft',
                style: { fontSize: 11, fill: '#16a34a', fontWeight: 700 },
              }}
            />
          )}

          {/* Brush for zoom/pan */}
          <Brush
            dataKey="dateLabel"
            height={24}
            stroke="var(--accent, #2563eb)"
            fill="var(--code-bg, #f5f5f5)"
            travellerWidth={8}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
