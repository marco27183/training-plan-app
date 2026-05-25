import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { transformStatsData } from './statsDataTransformer';
import type { TransformInput } from './statsDataTransformer';
import type { ActivityData, Session, SessionType } from '../types/index';
import type { MetricKey } from './statsCalculator';
import { extractMetricValue } from './statsCalculator';

/**
 * Property-based tests for statsDataTransformer service.
 * Validates: Requirements 4.2, 4.3, 5.1, 5.2, 5.4
 */

// === Constants ===

const ALL_SESSION_TYPES: SessionType[] = [
  'easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run',
  'swim', 'strength', 'race', 'rest',
];

const RUNNING_TYPES: SessionType[] = [
  'easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run',
];

const ALL_METRICS: MetricKey[] = ['pace', 'duration', 'heartRate', 'temperature', 'distance'];

// === Arbitrary Generators ===

const arbitrarySessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(...ALL_SESSION_TYPES);

const arbitraryRunningType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(...RUNNING_TYPES);

const arbitraryMetricKey = (): fc.Arbitrary<MetricKey> =>
  fc.constantFrom(...ALL_METRICS);

/**
 * Generates a valid ISO date string (YYYY-MM-DD) within a reasonable range.
 */
const arbitraryIsoDate = (): fc.Arbitrary<string> =>
  fc.integer({ min: 0, max: 1095 }).map((dayOffset) => {
    const base = new Date('2024-01-01T00:00:00');
    base.setDate(base.getDate() + dayOffset);
    const year = base.getFullYear();
    const month = String(base.getMonth() + 1).padStart(2, '0');
    const day = String(base.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

/**
 * Generates a session with a given id and type.
 */
function makeSession(id: string, type: SessionType): Session {
  return {
    id,
    type,
    title: `Session ${id}`,
    durationMinutes: 60,
    isCompleted: false,
    originalDate: '2025-01-01',
    scheduledDate: '2025-01-01',
    weekNumber: 1,
    trainingBlock: 'base',
  };
}

/**
 * Generates a complete test scenario: sessions with types, activities linked to those sessions.
 * Each activity has a unique sessionId so we can trace back which session type it belongs to.
 */
const arbitraryTransformScenario = (): fc.Arbitrary<{
  activities: ActivityData[];
  sessions: Session[];
  sessionTypes: Map<string, SessionType>;
}> =>
  fc.array(
    fc.record({
      sessionType: arbitrarySessionType(),
      recordedDate: arbitraryIsoDate(),
      actualDistanceKm: fc.double({ min: 1, max: 42, noNaN: true }),
      actualDurationMinutes: fc.double({ min: 1, max: 300, noNaN: true }),
      averagePaceSecondsPerKm: fc.integer({ min: 180, max: 600 }),
      averageHeartRate: fc.option(fc.integer({ min: 100, max: 200 }), { nil: undefined }),
      temperature: fc.option(fc.integer({ min: -10, max: 40 }), { nil: undefined }),
    }),
    { minLength: 1, maxLength: 20 }
  ).map((items) => {
    const sessions: Session[] = [];
    const activities: ActivityData[] = [];
    const sessionTypes = new Map<string, SessionType>();

    items.forEach((item, idx) => {
      const sessionId = `session-${idx}`;
      sessions.push(makeSession(sessionId, item.sessionType));
      sessionTypes.set(sessionId, item.sessionType);

      activities.push({
        id: `activity-${idx}`,
        sessionId,
        recordedDate: item.recordedDate,
        actualDistanceKm: item.actualDistanceKm,
        actualDurationMinutes: item.actualDurationMinutes,
        averagePaceSecondsPerKm: item.averagePaceSecondsPerKm,
        averageHeartRate: item.averageHeartRate,
        temperature: item.temperature,
        source: 'manual',
      });
    });

    return { activities, sessions, sessionTypes };
  });

// === Property Tests ===

describe('Property 5: Run type filtering correctness', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTransformScenario(), arbitraryRunningType(), arbitraryMetricKey()],
    { numRuns: 100 }
  )(
    'when filter is a specific type, output contains only data points from activities linked to sessions of that type',
    (scenario, filterType, metric) => {
      const input: TransformInput = {
        activities: scenario.activities,
        sessions: scenario.sessions,
        metric,
        runTypeFilter: filterType,
      };

      const result = transformStatsData(input);

      // Independently compute expected: activities whose session matches filterType AND have defined metric
      const expectedActivities = scenario.activities.filter((activity) => {
        const sessionType = scenario.sessionTypes.get(activity.sessionId);
        if (sessionType !== filterType) return false;
        const value = extractMetricValue(activity, metric);
        return value !== undefined && value !== null;
      });

      // The output count should match
      expect(result.dataPoints.length).toBe(expectedActivities.length);

      // All output values should come from activities with matching session type
      const expectedValues = new Set(
        expectedActivities.map((a) => extractMetricValue(a, metric))
      );
      for (const dp of result.dataPoints) {
        expect(expectedValues.has(dp.value)).toBe(true);
      }
    }
  );

  test.prop(
    [arbitraryTransformScenario(), arbitraryMetricKey()],
    { numRuns: 100 }
  )(
    'when filter is "all", output contains only data points from running session types',
    (scenario, metric) => {
      const input: TransformInput = {
        activities: scenario.activities,
        sessions: scenario.sessions,
        metric,
        runTypeFilter: 'all',
      };

      const result = transformStatsData(input);

      // Independently compute expected: activities whose session is a running type AND have defined metric
      const expectedActivities = scenario.activities.filter((activity) => {
        const sessionType = scenario.sessionTypes.get(activity.sessionId);
        if (!sessionType || !RUNNING_TYPES.includes(sessionType)) return false;
        const value = extractMetricValue(activity, metric);
        return value !== undefined && value !== null;
      });

      expect(result.dataPoints.length).toBe(expectedActivities.length);
    }
  );

  // **Validates: Requirements 4.2, 4.3**
});

describe('Property 6: Chronological ordering', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTransformScenario(), arbitraryMetricKey()],
    { numRuns: 100 }
  )(
    'output dataPoints are sorted ascending by timestamp',
    (scenario, metric) => {
      const input: TransformInput = {
        activities: scenario.activities,
        sessions: scenario.sessions,
        metric,
        runTypeFilter: 'all',
      };

      const result = transformStatsData(input);

      for (let i = 0; i < result.dataPoints.length - 1; i++) {
        expect(result.dataPoints[i].timestamp).toBeLessThanOrEqual(
          result.dataPoints[i + 1].timestamp
        );
      }
    }
  );

  // **Validates: Requirements 5.1**
});

describe('Property 7: Date label formatting', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTransformScenario(), arbitraryMetricKey()],
    { numRuns: 100 }
  )(
    'dateLabel matches "MMM DD" format',
    (scenario, metric) => {
      const input: TransformInput = {
        activities: scenario.activities,
        sessions: scenario.sessions,
        metric,
        runTypeFilter: 'all',
      };

      const result = transformStatsData(input);
      const dateLabelPattern = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}$/;

      for (const dp of result.dataPoints) {
        expect(dp.dateLabel).toMatch(dateLabelPattern);
      }
    }
  );

  // **Validates: Requirements 5.2**
});

describe('Property 8: Undefined metric omission', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTransformScenario(), arbitraryMetricKey()],
    { numRuns: 100 }
  )(
    'output count equals input activities with defined metric values that match the filter',
    (scenario, metric) => {
      const input: TransformInput = {
        activities: scenario.activities,
        sessions: scenario.sessions,
        metric,
        runTypeFilter: 'all',
      };

      const result = transformStatsData(input);

      // Count activities that should appear: matching filter AND have defined metric
      const expectedCount = scenario.activities.filter((activity) => {
        const sessionType = scenario.sessionTypes.get(activity.sessionId);
        if (!sessionType || !RUNNING_TYPES.includes(sessionType)) return false;
        const value = extractMetricValue(activity, metric);
        return value !== undefined && value !== null;
      }).length;

      expect(result.dataPoints.length).toBe(expectedCount);
    }
  );

  // **Validates: Requirements 5.4**
});
