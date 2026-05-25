import type { ActivityData, Session, SessionType } from '../types/index';
import {
  type MetricKey,
  type TrendLineResult,
  linearRegression,
  extractMetricValue,
} from './statsCalculator';

/**
 * Stats data transformer service — joins activities with sessions,
 * filters by run type, extracts metrics, and computes trend lines
 * for the activity stats graphs feature.
 */

export interface ChartDataPoint {
  date: string;        // ISO date
  dateLabel: string;   // "MMM DD" format
  value: number;       // metric value
  timestamp: number;   // for x-axis positioning
}

export interface TransformInput {
  activities: ActivityData[];
  sessions: Session[];
  metric: MetricKey;
  runTypeFilter: SessionType | 'all';
}

export interface TransformOutput {
  dataPoints: ChartDataPoint[];
  trendLine: TrendLineResult | null;
}

/** Running session types included when filter is "all" */
const RUNNING_TYPES: SessionType[] = [
  'easy_run',
  'long_run',
  'interval',
  'tempo',
  'threshold',
  'recovery_run',
];

const MONTH_ABBREVIATIONS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Formats a date string into "MMM DD" format (e.g., "Jun 15", "Dec 3").
 */
function formatDateLabel(isoDate: string): string {
  const date = new Date(isoDate + 'T00:00:00');
  const month = MONTH_ABBREVIATIONS[date.getMonth()];
  const day = date.getDate();
  return `${month} ${day}`;
}

/**
 * Transforms raw activity and session data into chart-ready data points
 * with an optional trend line.
 *
 * Steps:
 * 1. Join activities with sessions by sessionId to resolve session type
 * 2. Filter by run type (specific type or "all" running types)
 * 3. Extract selected metric, omit activities with undefined/null values
 * 4. Sort data points chronologically by date
 * 5. Generate dateLabel in "MMM DD" format
 * 6. Compute trend line via linearRegression if ≥3 valid data points
 */
export function transformStatsData(input: TransformInput): TransformOutput {
  const { activities, sessions, metric, runTypeFilter } = input;

  // Build a lookup map from sessionId to session for efficient joining
  const sessionMap = new Map<string, Session>();
  for (const session of sessions) {
    sessionMap.set(session.id, session);
  }

  // Process activities: join with sessions, filter, extract metric
  const dataPoints: ChartDataPoint[] = [];

  for (const activity of activities) {
    // Step 1: Join with session to get session type
    const session = sessionMap.get(activity.sessionId);
    if (!session) {
      continue; // Skip activities without a matching session
    }

    // Step 2: Filter by run type
    if (runTypeFilter === 'all') {
      if (!RUNNING_TYPES.includes(session.type)) {
        continue;
      }
    } else {
      if (session.type !== runTypeFilter) {
        continue;
      }
    }

    // Step 3: Extract metric value, omit if undefined/null
    const value = extractMetricValue(activity, metric);
    if (value === undefined || value === null) {
      continue;
    }

    // Build data point
    const date = activity.recordedDate;
    const timestamp = new Date(date + 'T00:00:00').getTime();
    const dateLabel = formatDateLabel(date);

    dataPoints.push({
      date,
      dateLabel,
      value,
      timestamp,
    });
  }

  // Step 4: Sort chronologically by date
  dataPoints.sort((a, b) => a.timestamp - b.timestamp);

  // Step 6: Compute trend line if ≥3 valid data points
  let trendLine: TrendLineResult | null = null;
  if (dataPoints.length >= 3) {
    const points = dataPoints.map((dp) => ({
      x: dp.timestamp,
      y: dp.value,
    }));
    trendLine = linearRegression(points);
  }

  return {
    dataPoints,
    trendLine,
  };
}
