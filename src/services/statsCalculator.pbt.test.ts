import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import {
  linearRegression,
  extractMetricValue,
  formatMetricValue,
  type MetricKey,
} from './statsCalculator';
import type { ActivityData } from '../types/index';

/**
 * Feature: activity-stats-graphs
 * Property tests for statsCalculator service
 * Validates: Requirements 3.3, 3.4, 6.1, 6.3
 */

// --- Generators ---

const arbitraryMetricKey: fc.Arbitrary<MetricKey> = fc.constantFrom(
  'pace',
  'duration',
  'heartRate',
  'temperature',
  'distance'
);

const arbitraryActivityData: fc.Arbitrary<ActivityData> = fc.record({
  id: fc.uuid(),
  sessionId: fc.uuid(),
  recordedDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2026-12-31'), noInvalidDate: true }).map(
    (d) => d.toISOString().split('T')[0]
  ),
  actualDistanceKm: fc.oneof(
    fc.double({ min: 0.1, max: 50, noNaN: true, noDefaultInfinity: true }),
    fc.constant(0)
  ),
  actualDurationMinutes: fc.oneof(
    fc.double({ min: 0.1, max: 300, noNaN: true, noDefaultInfinity: true }),
    fc.constant(0)
  ),
  averagePaceSecondsPerKm: fc.oneof(
    fc.integer({ min: 1, max: 900 }),
    fc.constant(0)
  ),
  averageHeartRate: fc.option(fc.integer({ min: 40, max: 220 }), { nil: undefined }),
  temperature: fc.option(fc.integer({ min: -20, max: 45 }), { nil: undefined }),
  source: fc.constantFrom('manual' as const, 'garmin_csv' as const),
});

const arbitraryPoint = fc.record({
  x: fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true }),
  y: fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true }),
});

// --- Property 3: Metric extraction correctness ---

describe('Feature: activity-stats-graphs, Property 3: Metric extraction correctness', () => {
  /**
   * Validates: Requirements 3.3
   *
   * For any valid ActivityData and MetricKey, extractMetricValue returns
   * the correct field or undefined.
   */
  test.prop(
    [arbitraryActivityData, arbitraryMetricKey],
    { numRuns: 100 }
  )(
    'extractMetricValue returns the correct field value or undefined for any activity and metric',
    (activity, metric) => {
      const result = extractMetricValue(activity, metric);

      switch (metric) {
        case 'pace': {
          const expected = activity.averagePaceSecondsPerKm || undefined;
          expect(result).toBe(expected);
          break;
        }
        case 'duration': {
          const expected = activity.actualDurationMinutes || undefined;
          expect(result).toBe(expected);
          break;
        }
        case 'heartRate': {
          expect(result).toBe(activity.averageHeartRate);
          break;
        }
        case 'temperature': {
          expect(result).toBe(activity.temperature);
          break;
        }
        case 'distance': {
          const expected = activity.actualDistanceKm || undefined;
          expect(result).toBe(expected);
          break;
        }
      }
    }
  );
});

// --- Property 4: Pace formatting validity ---

describe('Feature: activity-stats-graphs, Property 4: Pace formatting validity', () => {
  /**
   * Validates: Requirements 3.4
   *
   * For any positive integer (seconds/km), formatMetricValue produces
   * "M:SS" pattern with zero-padded seconds 00–59.
   */
  test.prop(
    [fc.integer({ min: 1, max: 3600 })],
    { numRuns: 100 }
  )(
    'formatMetricValue with pace produces M:SS pattern with valid seconds',
    (paceSeconds) => {
      const result = formatMetricValue(paceSeconds, 'pace');

      // Should match M:SS or MM:SS pattern (minutes:seconds)
      const match = result.match(/^(\d+):(\d{2})$/);
      expect(match).not.toBeNull();

      if (match) {
        const minutes = parseInt(match[1], 10);
        const seconds = parseInt(match[2], 10);

        // Seconds should be 00-59
        expect(seconds).toBeGreaterThanOrEqual(0);
        expect(seconds).toBeLessThanOrEqual(59);

        // The formatted value should reconstruct to the original
        const expectedMinutes = Math.floor(paceSeconds / 60);
        const expectedSeconds = Math.round(paceSeconds % 60);

        // Handle the edge case where rounding seconds gives 60
        if (expectedSeconds === 60) {
          expect(minutes).toBe(expectedMinutes + 1);
          expect(seconds).toBe(0);
        } else {
          expect(minutes).toBe(expectedMinutes);
          expect(seconds).toBe(expectedSeconds);
        }
      }
    }
  );
});

// --- Property 9: Trend line threshold ---

describe('Feature: activity-stats-graphs, Property 9: Trend line threshold', () => {
  /**
   * Validates: Requirements 6.1, 6.3
   *
   * linearRegression returns non-null iff input has ≥3 points, null otherwise.
   */
  test.prop(
    [fc.array(arbitraryPoint, { minLength: 0, maxLength: 20 })],
    { numRuns: 100 }
  )(
    'linearRegression returns non-null iff input has >= 3 points',
    (points) => {
      const result = linearRegression(points);

      if (points.length >= 3) {
        expect(result).not.toBeNull();
      } else {
        expect(result).toBeNull();
      }
    }
  );
});
