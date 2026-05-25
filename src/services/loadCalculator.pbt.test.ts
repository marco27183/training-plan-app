import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { calculateACWR } from './loadCalculator';
import type { ActivityData } from '../types/index';

// Feature: training-lifecycle-management, Property 14: ACWR formula correctness

/**
 * Helper: converts a Date to YYYY-MM-DD string.
 */
function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Arbitrary generator for a "today" date within a reasonable range.
 */
const arbitraryToday = (): fc.Arbitrary<Date> =>
  fc.integer({ min: 0, max: 365 }).map((offset) => {
    const base = new Date('2025-01-01');
    base.setDate(base.getDate() + offset);
    return base;
  });

/**
 * Arbitrary generator for an array of ActivityData spanning at least 28 days
 * relative to a given "today" date.
 *
 * Strategy: generate activities with dates distributed across the 28-day window
 * [today-27, today], ensuring at least one activity in each of the four 7-day weeks.
 */
const arbitraryActivitiesFor28Days = (today: Date): fc.Arbitrary<ActivityData[]> => {
  // Generate between 4 and 40 activities spread across the 28-day window
  return fc
    .array(
      fc.record({
        dayOffset: fc.integer({ min: 0, max: 27 }), // 0 = today-27, 27 = today
        distance: fc.double({ min: 0.1, max: 30, noNaN: true, noDefaultInfinity: true }),
      }),
      { minLength: 4, maxLength: 40 }
    )
    .map((entries) => {
      // Ensure at least one activity in each of the four weeks
      // Week 1: days 0-6, Week 2: days 7-13, Week 3: days 14-20, Week 4: days 21-27
      const ensuredEntries = [
        { dayOffset: fc.sample(fc.integer({ min: 0, max: 6 }), 1)[0], distance: 5 },
        { dayOffset: fc.sample(fc.integer({ min: 7, max: 13 }), 1)[0], distance: 5 },
        { dayOffset: fc.sample(fc.integer({ min: 14, max: 20 }), 1)[0], distance: 5 },
        { dayOffset: fc.sample(fc.integer({ min: 21, max: 27 }), 1)[0], distance: 5 },
        ...entries,
      ];

      return ensuredEntries.map((entry, idx) => {
        const activityDate = new Date(today);
        activityDate.setDate(activityDate.getDate() - (27 - entry.dayOffset));
        return {
          id: `activity-${idx}`,
          sessionId: `session-${idx}`,
          recordedDate: toDateString(activityDate),
          actualDistanceKm: entry.distance,
          actualDurationMinutes: entry.distance * 6, // ~6 min/km
          averagePaceSecondsPerKm: 360,
          source: 'manual' as const,
        };
      });
    });
};

/**
 * Independently computes the expected ACWR from activities and a "today" date.
 *
 * Formula:
 *   acuteLoad = sum of distances in [today-6, today] (7 days)
 *   chronicLoad = average of four 7-day sums:
 *     Week 4 (most recent): [today-6, today]
 *     Week 3: [today-13, today-7]
 *     Week 2: [today-20, today-14]
 *     Week 1: [today-27, today-21]
 *   ACWR = acuteLoad / chronicLoad
 */
function computeExpectedACWR(
  activities: ActivityData[],
  today: Date
): { acuteLoad: number; chronicLoad: number; acwr: number } {
  const todayStr = toDateString(today);

  // Helper to sum distances in a date range [start, end] inclusive
  function sumInRange(startDate: Date, endDate: Date): number {
    const startStr = toDateString(startDate);
    const endStr = toDateString(endDate);
    return activities
      .filter((a) => a.recordedDate >= startStr && a.recordedDate <= endStr)
      .reduce((sum, a) => sum + a.actualDistanceKm, 0);
  }

  // Acute load: last 7 days [today-6, today]
  const acuteStart = new Date(today);
  acuteStart.setDate(acuteStart.getDate() - 6);
  const acuteLoad = sumInRange(acuteStart, today);

  // Chronic load: average of four 7-day sums over last 28 days
  const weeklySums: number[] = [];
  for (let i = 0; i < 4; i++) {
    const weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() - i * 7);
    const weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 6);
    weeklySums.push(sumInRange(weekStart, weekEnd));
  }
  const chronicLoad = weeklySums.reduce((sum, v) => sum + v, 0) / 4;

  const acwr = chronicLoad === 0 ? 0 : acuteLoad / chronicLoad;

  return { acuteLoad, chronicLoad, acwr };
}

describe('Property 14: ACWR formula correctness', { timeout: 120000 }, () => {
  test.prop(
    [
      arbitraryToday().chain((today) =>
        fc.tuple(fc.constant(today), arbitraryActivitiesFor28Days(today))
      ),
    ],
    { numRuns: 100 }
  )(
    'calculateACWR computes ratio as (7-day sum) / (average of four 7-day sums over 28 days)',
    ([today, activities]) => {
      const todayStr = toDateString(today);

      // Compute expected values independently
      const expected = computeExpectedACWR(activities, today);

      // Call the implementation
      const result = calculateACWR(activities, todayStr);

      // Verify acute load matches
      expect(result.acuteLoad).toBeCloseTo(expected.acuteLoad, 5);

      // Verify chronic load matches
      expect(result.chronicLoad).toBeCloseTo(expected.chronicLoad, 5);

      // Verify ACWR value matches
      if (expected.chronicLoad === 0) {
        expect(result.value).toBe(0);
      } else {
        expect(result.value).toBeCloseTo(expected.acwr, 5);
      }
    }
  );

  // **Validates: Requirements 6.1**
});
