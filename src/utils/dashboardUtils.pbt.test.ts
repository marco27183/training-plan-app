import { describe, expect, it } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { computeProgressSummary, getSessionsForDate, getUpcomingDays } from './dashboardUtils';
import { SESSION_STYLES } from '../components/WorkoutCard';
import type {
  TrainingPlan,
  WeekPlan,
  Session,
  SessionType,
  TrainingBlock,
} from '../types/index';

// === Arbitrary Generators ===

const arbitrarySessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(
    'easy_run',
    'long_run',
    'interval',
    'tempo',
    'threshold',
    'recovery_run',
    'swim',
    'strength'
  );

const arbitraryTrainingBlock = (): fc.Arbitrary<TrainingBlock> =>
  fc.constantFrom('base', 'build', 'peak', 'taper');

/**
 * Generates a valid TrainingPlan with consistent date ranges and a date for testing.
 * The plan has a startDate, raceDate, and weeks that span the full range.
 * Returns [plan, testDate] where testDate can be before, within, or after the plan range.
 */
const arbitraryPlanAndDate = (): fc.Arbitrary<[TrainingPlan, string]> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 1, max: 6 }),
      startOffset: fc.integer({ min: 0, max: 100 }), // days from a base date
      // dateOffset relative to plan start: can be before (-7), within, or after the plan
      dateOffsetFromStart: fc.integer({ min: -7, max: 60 }),
    })
    .chain(({ numWeeks, startOffset, dateOffsetFromStart }) => {
      const baseDate = new Date('2026-05-01T00:00:00');
      baseDate.setDate(baseDate.getDate() + startOffset);
      const startDate = toISO(baseDate);

      // Each week is 7 days
      const totalDays = numWeeks * 7;
      const raceDate = toISO(addDaysToDate(baseDate, totalDays - 1));

      // Generate weeks with proper date ranges
      const weeks: fc.Arbitrary<WeekPlan[]> = fc.tuple(
        ...Array.from({ length: numWeeks }, (_, i) => {
          const weekStart = toISO(addDaysToDate(baseDate, i * 7));
          const weekEnd = toISO(addDaysToDate(baseDate, i * 7 + 6));
          return arbitraryWeekPlan(i + 1, weekStart, weekEnd);
        })
      ) as fc.Arbitrary<WeekPlan[]>;

      // Compute the test date (clamped to a reasonable range around the plan)
      const clampedOffset = Math.min(dateOffsetFromStart, totalDays + 7);
      const testDate = toISO(addDaysToDate(baseDate, clampedOffset));

      return weeks.map((ws): [TrainingPlan, string] => [
        {
          id: 'test-plan',
          raceDate,
          startDate,
          weeks: ws,
          createdAt: new Date().toISOString(),
          lastModifiedAt: new Date().toISOString(),
          version: 1,
        },
        testDate,
      ]);
    });

const arbitraryWeekPlan = (
  weekNumber: number,
  startDate: string,
  endDate: string
): fc.Arbitrary<WeekPlan> =>
  arbitraryTrainingBlock().chain((block) =>
    fc
      .array(arbitrarySession(weekNumber, block, startDate, endDate), {
        minLength: 0,
        maxLength: 5,
      })
      .map((sessions) => ({
        weekNumber,
        startDate,
        endDate,
        trainingBlock: block,
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 50,
        sessions,
      }))
  );

const arbitrarySession = (
  weekNumber: number,
  block: TrainingBlock,
  weekStart: string,
  weekEnd: string
): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitrarySessionType(),
    title: fc.constant('Test Session'),
    durationMinutes: fc.integer({ min: 15, max: 120 }),
    isCompleted: fc.boolean(),
    originalDate: fc.constant(weekStart),
    scheduledDate: arbitraryDateInRange(weekStart, weekEnd),
    weekNumber: fc.constant(weekNumber),
    trainingBlock: fc.constant(block),
  });

/**
 * Generates an ISO date string within the given range (inclusive).
 */
const arbitraryDateInRange = (start: string, end: string): fc.Arbitrary<string> => {
  const startMs = new Date(start + 'T00:00:00').getTime();
  const endMs = new Date(end + 'T00:00:00').getTime();
  return fc.integer({ min: startMs, max: endMs }).map((ms) => {
    const d = new Date(ms);
    return toISO(d);
  });
};

// === Helper Functions ===

function toISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysToDate(base: Date, days: number): Date {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Computes the expected number of calendar days between two ISO date strings.
 * Returns a positive number if target is after source.
 */
function expectedDaysBetween(source: string, target: string): number {
  const sourceDate = new Date(source + 'T00:00:00');
  const targetDate = new Date(target + 'T00:00:00');
  const diffMs = targetDate.getTime() - sourceDate.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

// Feature: dashboard-home-page, Property 1: Session date filtering correctness
describe('Property 1: Session date filtering correctness', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanAndDate()], { numRuns: 100 })(
    'getSessionsForDate returns exactly sessions whose scheduledDate matches the given date',
    ([plan, date]) => {
      const result = getSessionsForDate(plan, date);

      // Collect all sessions from the plan that match the query date
      const expectedSessions: Session[] = [];
      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          if (session.scheduledDate === date) {
            expectedSessions.push(session);
          }
        }
      }

      // The result should contain exactly the same sessions (by id)
      const resultIds = result.map((s) => s.id).sort();
      const expectedIds = expectedSessions.map((s) => s.id).sort();
      expect(resultIds).toEqual(expectedIds);

      // Every returned session must have scheduledDate === date
      for (const session of result) {
        expect(session.scheduledDate).toBe(date);
      }

      // The count should match
      expect(result.length).toBe(expectedSessions.length);
    }
  );

  // **Validates: Requirements 1.1**
});

// Feature: dashboard-home-page, Property 7: Days until race correctness
describe('Property 7: Days until race correctness', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanAndDate()], { numRuns: 100 })(
    'daysUntilRace equals calendar days from date to raceDate, min 0',
    ([plan, date]) => {
      const result = computeProgressSummary(plan, date);

      const expectedDays = expectedDaysBetween(date, plan.raceDate);
      const expectedDaysUntilRace = Math.max(0, expectedDays);

      expect(result.daysUntilRace).toBe(expectedDaysUntilRace);
    }
  );

  test.prop(
    [
      fc.integer({ min: 0, max: 100 }).map((offset) => {
        const baseDate = new Date('2026-05-01T00:00:00');
        baseDate.setDate(baseDate.getDate() + offset);
        const startDate = toISO(baseDate);
        const raceDate = toISO(addDaysToDate(baseDate, 42)); // 6 weeks later
        return { startDate, raceDate };
      }),
    ],
    { numRuns: 100 }
  )(
    'on race day itself, daysUntilRace is exactly 0',
    ({ startDate, raceDate }) => {
      // Create a minimal plan where we test on race day
      const plan: TrainingPlan = {
        id: 'test-plan',
        raceDate,
        startDate,
        weeks: [
          {
            weekNumber: 1,
            startDate,
            endDate: raceDate,
            trainingBlock: 'base',
            isRecoveryWeek: false,
            isLimitedPeriod: false,
            targetVolumeKm: 50,
            sessions: [],
          },
        ],
        createdAt: new Date().toISOString(),
        lastModifiedAt: new Date().toISOString(),
        version: 1,
      };

      const result = computeProgressSummary(plan, raceDate);
      expect(result.daysUntilRace).toBe(0);
    }
  );

  // **Validates: Requirements 3.5**
});

// Feature: dashboard-home-page, Property 8: Full adherence equivalence

describe('Property 8: Full adherence equivalence', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanAndDate()], { numRuns: 100 })(
    'isFullAdherence is true iff all sessions with scheduledDate <= date are completed',
    ([plan, date]) => {
      const progress = computeProgressSummary(plan, date);

      // Collect all sessions with scheduledDate <= date
      const sessionsUpToDate: Session[] = [];
      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          if (session.scheduledDate <= date) {
            sessionsUpToDate.push(session);
          }
        }
      }

      if (sessionsUpToDate.length === 0) {
        // If there are no sessions up to that date, isFullAdherence should be true
        expect(progress.isFullAdherence).toBe(true);
      } else {
        // isFullAdherence should be true iff every session up to date is completed
        const allCompleted = sessionsUpToDate.every((s) => s.isCompleted === true);
        expect(progress.isFullAdherence).toBe(allCompleted);
      }
    }
  );

  // **Validates: Requirements 3.6, 3.7**
});

// Feature: dashboard-home-page, Property 12: Session type visual uniqueness

/**
 * All session types for exhaustive pair enumeration.
 */
const ALL_SESSION_TYPES_LIST: SessionType[] = [
  'easy_run',
  'long_run',
  'interval',
  'tempo',
  'threshold',
  'recovery_run',
  'swim',
  'strength',
];

describe('Property 12: Session type visual uniqueness', () => {
  // **Validates: Requirements 6.1**
  // This is an exhaustive test over all 28 distinct pairs of session types.
  // Since the domain is finite (8 session types), we enumerate all pairs
  // rather than using random generation.

  const pairs: [SessionType, SessionType][] = [];
  for (let i = 0; i < ALL_SESSION_TYPES_LIST.length; i++) {
    for (let j = i + 1; j < ALL_SESSION_TYPES_LIST.length; j++) {
      pairs.push([ALL_SESSION_TYPES_LIST[i], ALL_SESSION_TYPES_LIST[j]]);
    }
  }

  it.each(pairs)(
    'SESSION_STYLES for %s and %s differ in at least one of color, backgroundColor, or icon',
    (typeA, typeB) => {
      const styleA = SESSION_STYLES[typeA];
      const styleB = SESSION_STYLES[typeB];

      const hasDifference =
        styleA.color !== styleB.color ||
        styleA.backgroundColor !== styleB.backgroundColor ||
        styleA.icon !== styleB.icon;

      expect(hasDifference).toBe(true);
    }
  );
});


// Feature: dashboard-home-page, Property 6: Elapsed proportion bounds and monotonicity

/**
 * Generates a TrainingPlan and two dates d1 <= d2 within the plan's date range.
 */
const arbitraryPlanWithTwoDates = (): fc.Arbitrary<[TrainingPlan, string, string]> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 2, max: 6 }),
      startOffset: fc.integer({ min: 0, max: 100 }),
      dateOffset1: fc.integer({ min: 0, max: 100 }),
      dateOffset2: fc.integer({ min: 0, max: 100 }),
    })
    .chain(({ numWeeks, startOffset, dateOffset1, dateOffset2 }) => {
      const baseDate = new Date('2026-05-01T00:00:00');
      baseDate.setDate(baseDate.getDate() + startOffset);
      const startDate = toISO(baseDate);

      const totalDays = numWeeks * 7;
      const raceDate = toISO(addDaysToDate(baseDate, totalDays - 1));

      // Clamp offsets to plan range and ensure d1 <= d2
      const offset1 = Math.min(dateOffset1, totalDays - 1);
      const offset2 = Math.min(dateOffset2, totalDays - 1);
      const sortedOffsets = [offset1, offset2].sort((a, b) => a - b);
      const d1 = toISO(addDaysToDate(baseDate, sortedOffsets[0]));
      const d2 = toISO(addDaysToDate(baseDate, sortedOffsets[1]));

      // Generate weeks with proper date ranges
      const weeks: fc.Arbitrary<WeekPlan[]> = fc.tuple(
        ...Array.from({ length: numWeeks }, (_, i) => {
          const weekStart = toISO(addDaysToDate(baseDate, i * 7));
          const weekEnd = toISO(addDaysToDate(baseDate, i * 7 + 6));
          return arbitraryWeekPlan(i + 1, weekStart, weekEnd);
        })
      ) as fc.Arbitrary<WeekPlan[]>;

      return weeks.map((ws): [TrainingPlan, string, string] => [
        {
          id: 'test-plan',
          raceDate,
          startDate,
          weeks: ws,
          createdAt: new Date().toISOString(),
          lastModifiedAt: new Date().toISOString(),
          version: 1,
        },
        d1,
        d2,
      ]);
    });

describe('Property 6: Elapsed proportion bounds and monotonicity', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanWithTwoDates()], { numRuns: 100 })(
    'for any plan and two dates d1 <= d2 within range, elapsedProportion(d1) <= elapsedProportion(d2) and both in [0, 1]',
    ([plan, d1, d2]) => {
      const progress1 = computeProgressSummary(plan, d1);
      const progress2 = computeProgressSummary(plan, d2);

      // Both values should be in [0, 1]
      expect(progress1.elapsedProportion).toBeGreaterThanOrEqual(0);
      expect(progress1.elapsedProportion).toBeLessThanOrEqual(1);
      expect(progress2.elapsedProportion).toBeGreaterThanOrEqual(0);
      expect(progress2.elapsedProportion).toBeLessThanOrEqual(1);

      // Monotonicity: d1 <= d2 implies elapsedProportion(d1) <= elapsedProportion(d2)
      expect(progress1.elapsedProportion).toBeLessThanOrEqual(
        progress2.elapsedProportion
      );
    }
  );

  // **Validates: Requirements 3.4**
});

// Feature: dashboard-home-page, Property 11: Rest day detection
describe('Property 11: Rest day detection', { timeout: 120000 }, () => {
  /**
   * Generates a TrainingPlan and a date within range that leaves room for
   * at least 3 upcoming days. Sessions are generated with minLength: 0 to
   * ensure some days will naturally be rest days (no sessions scheduled).
   */
  const arbitraryPlanWithDateForUpcoming = (): fc.Arbitrary<[TrainingPlan, string]> =>
    fc
      .record({
        numWeeks: fc.integer({ min: 2, max: 6 }),
        startOffset: fc.integer({ min: 0, max: 50 }),
      })
      .chain(({ numWeeks, startOffset }) => {
        const baseDate = new Date('2026-05-01T00:00:00');
        baseDate.setDate(baseDate.getDate() + startOffset);
        const startDate = toISO(baseDate);

        const totalDays = numWeeks * 7;
        const raceDate = toISO(addDaysToDate(baseDate, totalDays - 1));

        // Ensure the test date leaves room for at least 3 upcoming days
        const maxDateOffset = Math.max(0, totalDays - 4);
        const dateArb = fc.integer({ min: 0, max: maxDateOffset }).map((offset) =>
          toISO(addDaysToDate(baseDate, offset))
        );

        // Generate weeks with 0-5 sessions per week to create rest days
        const weeks: fc.Arbitrary<WeekPlan[]> = fc.tuple(
          ...Array.from({ length: numWeeks }, (_, i) => {
            const weekStart = toISO(addDaysToDate(baseDate, i * 7));
            const weekEnd = toISO(addDaysToDate(baseDate, i * 7 + 6));
            return arbitraryWeekPlan(i + 1, weekStart, weekEnd);
          })
        ) as fc.Arbitrary<WeekPlan[]>;

        return fc.tuple(weeks, dateArb).map(([ws, testDate]): [TrainingPlan, string] => [
          {
            id: 'test-plan',
            raceDate,
            startDate,
            weeks: ws,
            createdAt: new Date().toISOString(),
            lastModifiedAt: new Date().toISOString(),
            version: 1,
          },
          testDate,
        ]);
      });

  test.prop([arbitraryPlanWithDateForUpcoming()], { numRuns: 100 })(
    'isRestDay is true if and only if sessions array is empty for that day',
    ([plan, dateInRange]) => {
      const upcomingDays = getUpcomingDays(plan, dateInRange, 3);

      for (const dayGroup of upcomingDays) {
        if (dayGroup.sessions.length === 0) {
          expect(dayGroup.isRestDay).toBe(true);
        } else {
          expect(dayGroup.isRestDay).toBe(false);
        }
      }
    }
  );

  // **Validates: Requirements 4.3**
});
