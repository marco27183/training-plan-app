import type { ActivityData } from '../types/index';

/**
 * Stats calculator service — provides linear regression, metric extraction,
 * and metric formatting utilities for the activity stats graphs feature.
 */

export type MetricKey = 'pace' | 'duration' | 'heartRate' | 'temperature' | 'distance';

export interface TrendLineResult {
  slope: number;
  intercept: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

/**
 * Computes ordinary least squares linear regression.
 * Returns null if fewer than 3 points.
 *
 * Formula:
 *   slope = (n * Σ(xi*yi) - Σxi * Σyi) / (n * Σ(xi²) - (Σxi)²)
 *   intercept = (Σyi - slope * Σxi) / n
 */
export function linearRegression(
  points: { x: number; y: number }[]
): TrendLineResult | null {
  if (points.length < 3) {
    return null;
  }

  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;

  for (const { x, y } of points) {
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
  }

  const denominator = n * sumX2 - sumX * sumX;

  // If all x values are the same, we can't compute a meaningful slope
  if (denominator === 0) {
    const avgY = sumY / n;
    const xVal = points[0].x;
    return {
      slope: 0,
      intercept: avgY,
      startX: xVal,
      startY: avgY,
      endX: xVal,
      endY: avgY,
    };
  }

  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;

  const xValues = points.map((p) => p.x);
  const startX = Math.min(...xValues);
  const endX = Math.max(...xValues);
  const startY = slope * startX + intercept;
  const endY = slope * endX + intercept;

  return {
    slope,
    intercept,
    startX,
    startY,
    endX,
    endY,
  };
}

/**
 * Extracts the metric value from an ActivityData record.
 * Returns undefined if the metric field is not available.
 *
 * Mapping:
 * - pace → averagePaceSecondsPerKm
 * - duration → actualDurationMinutes
 * - heartRate → averageHeartRate
 * - temperature → temperature
 * - distance → actualDistanceKm
 */
export function extractMetricValue(
  activity: ActivityData,
  metric: MetricKey
): number | undefined {
  switch (metric) {
    case 'pace':
      return activity.averagePaceSecondsPerKm || undefined;
    case 'duration':
      return activity.actualDurationMinutes || undefined;
    case 'heartRate':
      return activity.averageHeartRate;
    case 'temperature':
      return activity.temperature;
    case 'distance':
      return activity.actualDistanceKm || undefined;
    default:
      return undefined;
  }
}

/**
 * Formats a metric value for display.
 *
 * Format rules:
 * - pace: "M:SS" (e.g., 330 seconds/km → "5:30")
 * - duration: value + " min"
 * - heartRate: value + " bpm"
 * - temperature: value + " °C"
 * - distance: value + " km"
 */
export function formatMetricValue(value: number, metric: MetricKey): string {
  switch (metric) {
    case 'pace': {
      const minutes = Math.floor(value / 60);
      const seconds = Math.round(value % 60);
      return `${minutes}:${String(seconds).padStart(2, '0')}`;
    }
    case 'duration':
      return `${value} min`;
    case 'heartRate':
      return `${value} bpm`;
    case 'temperature':
      return `${value} °C`;
    case 'distance':
      return `${value} km`;
    default:
      return String(value);
  }
}
