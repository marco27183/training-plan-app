import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { computeWeeklyVolume } from './volumeTracker';
import type { WeekPlan, ActivityData, Session, TrainingBlock } from '../types/index';

// Feature: training-lifecycle-management, Property 11: Weekly volume computation is correct sum
// Feature: training-lifecycle-management, Property 12: Volume warning thresholds

/**
 * Arbitrary generators for Property 11
 */

const arbitraryTrainingBlock = (): fc.Arbitrary<TrainingBlock> =>
  fc.constantFrom('base', 'build', 'peak', 'taper');

const formatDate = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Generate a valid ISO date string within a given timestamp range.
 */
const arbitraryISODateInRange = (startTs: number, endTs: number): fc.Arbitrary<string> =>
  fc.integer({ min: startTs, max: endTs }).map((ts) => formatDate(new Date(ts)));

/**
 * Generate a WeekPlan with a valid 7-day date range.
 */
const arbitraryWeekPlan = (): fc.Arbitrary<WeekPlan> =>
  fc.record({
    weekNumber: fc.integer({ min: 1, max: 20 }),
    trainingBlock: arbitraryTrainingBlock(),
    isRecoveryWeek: fc.boolean(),
    isLimitedPeriod: fc.boolean(),
    targetVolumeKm: fc.double({ min: 10, max: 100, noNaN: true }),
    startDateTs: fc.integer({
      min: new Date('2026-01-01').getTime(),
      max: new Date('2026-12-01').getTime(),
    }),
  }).map((data) => {
    const { startDateTs, ...rest } = data;
    const startDate = new Date(startDateTs);
    const endDate = new Date(startDateTs + 6 * 24 * 60 * 60 * 1000);

    return {
      ...rest,
      startDate: formatDate(startDate),
      endDate: formatDate(endDate),
      sessions: [] as Session[],
    };
  });

/**
 * Generate a WeekPlan together with an array of ActivityData records.
 * Activities have dates spanning both inside and outside the week range
 * to verify correct filtering.
 */
const arbitraryWeekAndActivities = (): fc.Arbitrary<{ week: WeekPlan; activities: ActivityData[] }> =>
  arbitraryWeekPlan().chain((week) => {
    const startTs = new Date(week.startDate).getTime();
    const endTs = new Date(week.endDate).getTime();
    // Extend range to include some out-of-range activities
    const extendedStartTs = startTs - 7 * 24 * 60 * 60 * 1000;
    const extendedEndTs = endTs + 7 * 24 * 60 * 60 * 1000;

    const arbitraryActivity: fc.Arbitrary<ActivityData> = fc.record({
      id: fc.uuid(),
      sessionId: fc.uuid(),
      recordedDate: arbitraryISODateInRange(extendedStartTs, extendedEndTs),
      actualDistanceKm: fc.double({ min: 0, max: 50, noNaN: true }),
      actualDurationMinutes: fc.double({ min: 10, max: 180, noNaN: true }),
      averagePaceSecondsPerKm: fc.integer({ min: 200, max: 600 }),
      source: fc.constantFrom('manual', 'garmin_csv') as fc.Arbitrary<'manual' | 'garmin_csv'>,
    });

    return fc.array(arbitraryActivity, { minLength: 0, maxLength: 15 }).map((activities) => ({
      week,
      activities,
    }));
  });

/**
 * **Validates: Requirements 5.1**
 *
 * Property 11: Weekly volume computation is correct sum
 *
 * For any set of ActivityData records within a week's date range,
 * `computeWeeklyVolume` SHALL return an `actualKm` value equal to the sum
 * of all `actualDistanceKm` values from those activities.
 */
describe('Feature: training-lifecycle-management, Property 11: Weekly volume computation is correct sum', { timeout: 120000 }, () => {
  test.prop([arbitraryWeekAndActivities()], { numRuns: 100 })(
    'actualKm equals the sum of actualDistanceKm for activities within the week date range',
    ({ week, activities }) => {
      // Independently compute the expected sum of distances within the week
      const expectedSum = activities
        .filter((a) => a.recordedDate >= week.startDate && a.recordedDate <= week.endDate)
        .reduce((sum, a) => sum + a.actualDistanceKm, 0);

      const result = computeWeeklyVolume(week, activities);

      // The actualKm should equal our independently computed sum
      expect(result.actualKm).toBeCloseTo(expectedSum, 10);
    }
  );
});

/**
 * **Validates: Requirements 5.3, 5.4**
 *
 * Property 12: Volume warning thresholds
 */
describe('Property 12: Volume warning thresholds', { timeout: 120000 }, () => {
  /**
   * Helper: create a minimal WeekPlan with a given targetVolumeKm.
   */
  function makeWeek(targetVolumeKm: number): WeekPlan {
    return {
      weekNumber: 1,
      startDate: '2025-01-06',
      endDate: '2025-01-12',
      trainingBlock: 'base',
      isRecoveryWeek: false,
      isLimitedPeriod: false,
      targetVolumeKm,
      sessions: [],
    };
  }

  /**
   * Helper: create activities that sum to a given total actualDistanceKm,
   * all within the week's date range.
   */
  function makeActivities(totalKm: number): ActivityData[] {
    return [
      {
        id: 'act-1',
        sessionId: 'sess-1',
        recordedDate: '2025-01-08',
        actualDistanceKm: totalKm,
        actualDurationMinutes: 60,
        averagePaceSecondsPerKm: 300,
        source: 'manual',
      },
    ];
  }

  test.prop(
    [
      fc.double({ min: 0.01, max: 200, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 0, max: 500, noNaN: true, noDefaultInfinity: true }),
    ],
    { numRuns: 100 }
  )(
    'returns over_training warning if and only if actual > planned × 1.2',
    (planned, actual) => {
      fc.pre(planned > 0);
      const week = makeWeek(planned);
      const activities = makeActivities(actual);
      const result = computeWeeklyVolume(week, activities);

      if (actual > planned * 1.2) {
        expect(result.warning).toBe('over_training');
      } else {
        expect(result.warning).not.toBe('over_training');
      }
    }
  );

  test.prop(
    [
      fc.double({ min: 0.01, max: 200, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 0, max: 500, noNaN: true, noDefaultInfinity: true }),
    ],
    { numRuns: 100 }
  )(
    'returns under_training warning if and only if actual < planned × 0.7',
    (planned, actual) => {
      fc.pre(planned > 0);
      const week = makeWeek(planned);
      const activities = makeActivities(actual);
      const result = computeWeeklyVolume(week, activities);

      if (actual < planned * 0.7) {
        expect(result.warning).toBe('under_training');
      } else {
        expect(result.warning).not.toBe('under_training');
      }
    }
  );

  test.prop(
    [
      fc.double({ min: 0.01, max: 200, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 0.7, max: 1.2, noNaN: true, noDefaultInfinity: true }),
    ],
    { numRuns: 100 }
  )(
    'returns no warning when actual is between planned × 0.7 and planned × 1.2 (inclusive)',
    (planned, ratio) => {
      fc.pre(planned > 0);
      const actual = planned * ratio;
      const week = makeWeek(planned);
      const activities = makeActivities(actual);
      const result = computeWeeklyVolume(week, activities);

      expect(result.warning).toBeUndefined();
    }
  );

  // **Validates: Requirements 5.3, 5.4**
});
