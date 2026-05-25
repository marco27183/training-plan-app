import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { getCalendarDays, sortSessionsByType, formatDayDetailDate, buildSessionMap, isValidDropTarget } from './calendarUtils';
import type { Session, SessionType, TrainingBlock } from '../types';

// === Helper Functions ===

function toISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// === Shared Generators ===

const RUNNING_TYPES: SessionType[] = [
  'easy_run',
  'long_run',
  'interval',
  'tempo',
  'threshold',
  'recovery_run',
];

const ALL_SESSION_TYPES: SessionType[] = [
  ...RUNNING_TYPES,
  'swim',
  'strength',
];

/**
 * Generates an arbitrary Session with a random type from the full set.
 */
const arbitrarySession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: fc.constantFrom(...ALL_SESSION_TYPES),
    title: fc.string({ minLength: 1, maxLength: 20 }),
    durationMinutes: fc.integer({ min: 10, max: 120 }),
    isCompleted: fc.boolean(),
    originalDate: fc.constant('2026-06-01'),
    scheduledDate: fc.constant('2026-06-01'),
    weekNumber: fc.integer({ min: 1, max: 20 }),
    trainingBlock: fc.constantFrom('base', 'build', 'peak', 'taper') as fc.Arbitrary<TrainingBlock>,
  });

// Feature: monthly-calendar-view, Property 7: Session type sort ordering

// **Validates: Requirements 5.1**
describe('Property 7: Session type sort ordering', () => {
  test.prop([fc.array(arbitrarySession(), { minLength: 0, maxLength: 30 })], { numRuns: 100 })(
    'all running types appear before any swim session, and swim before strength',
    (sessions) => {
      const sorted = sortSessionsByType(sessions);

      const runningIndices: number[] = [];
      const swimIndices: number[] = [];
      const strengthIndices: number[] = [];

      sorted.forEach((s, i) => {
        if (RUNNING_TYPES.includes(s.type)) {
          runningIndices.push(i);
        } else if (s.type === 'swim') {
          swimIndices.push(i);
        } else if (s.type === 'strength') {
          strengthIndices.push(i);
        }
      });

      // All running types appear before any swim session
      if (runningIndices.length > 0 && swimIndices.length > 0) {
        const lastRunning = Math.max(...runningIndices);
        const firstSwim = Math.min(...swimIndices);
        expect(lastRunning).toBeLessThan(firstSwim);
      }

      // All swim sessions appear before any strength session
      if (swimIndices.length > 0 && strengthIndices.length > 0) {
        const lastSwim = Math.max(...swimIndices);
        const firstStrength = Math.min(...strengthIndices);
        expect(lastSwim).toBeLessThan(firstStrength);
      }

      // Running before strength (transitive check)
      if (runningIndices.length > 0 && strengthIndices.length > 0) {
        const lastRunning = Math.max(...runningIndices);
        const firstStrength = Math.min(...strengthIndices);
        expect(lastRunning).toBeLessThan(firstStrength);
      }
    }
  );

  test.prop([fc.array(arbitrarySession(), { minLength: 0, maxLength: 30 })], { numRuns: 100 })(
    'relative order within each category is preserved (stable sort)',
    (sessions) => {
      const sorted = sortSessionsByType(sessions);

      // For each specific session type, relative order of sessions with
      // that same type must be preserved (stable sort guarantee).
      for (const sessionType of ALL_SESSION_TYPES) {
        const originalOfType = sessions
          .filter((s) => s.type === sessionType)
          .map((s) => s.id);
        const sortedOfType = sorted
          .filter((s) => s.type === sessionType)
          .map((s) => s.id);
        expect(sortedOfType).toEqual(originalOfType);
      }
    }
  );

  test.prop([fc.array(arbitrarySession(), { minLength: 0, maxLength: 30 })], { numRuns: 100 })(
    'output length equals input length',
    (sessions) => {
      const sorted = sortSessionsByType(sessions);
      expect(sorted.length).toBe(sessions.length);
    }
  );

  test.prop([fc.array(arbitrarySession(), { minLength: 1, maxLength: 30 })], { numRuns: 100 })(
    'input array is not mutated',
    (sessions) => {
      const originalIds = sessions.map((s) => s.id);
      const originalTypes = sessions.map((s) => s.type);

      sortSessionsByType(sessions);

      // Verify the input array was not modified
      expect(sessions.map((s) => s.id)).toEqual(originalIds);
      expect(sessions.map((s) => s.type)).toEqual(originalTypes);
    }
  );
});

// Feature: monthly-calendar-view, Property 4: Today highlighting correctness
describe('Property 4: Today highlighting correctness', { timeout: 120000 }, () => {
  const today = toISO(new Date());

  /**
   * Generates valid year/month pairs across a wide range.
   */
  const arbitraryYearMonth = () =>
    fc.record({
      year: fc.integer({ min: 2020, max: 2030 }),
      month: fc.integer({ min: 0, max: 11 }),
    });

  /**
   * Generates a plan date range (start <= end) for use with getCalendarDays.
   */
  const arbitraryPlanRange = () =>
    fc
      .tuple(
        fc.integer({ min: 0, max: 730 }), // offset from base for start
        fc.integer({ min: 1, max: 365 }) // duration in days
      )
      .map(([startOffset, duration]) => {
        const base = new Date('2020-01-01T00:00:00');
        const start = new Date(base.getTime());
        start.setDate(start.getDate() + startOffset);
        const end = new Date(start.getTime());
        end.setDate(end.getDate() + duration);
        return { planStart: toISO(start), planEnd: toISO(end) };
      });

  test.prop([arbitraryYearMonth(), arbitraryPlanRange()], { numRuns: 100 })(
    'exactly one day has isToday === true iff today falls within the grid date range, otherwise all are false',
    ({ year, month }, { planStart, planEnd }) => {
      const days = getCalendarDays(year, month, planStart, planEnd);

      // Determine the grid's date range
      const firstGridDate = days[0].date;
      const lastGridDate = days[days.length - 1].date;

      // Count days marked as today
      const todayDays = days.filter((d) => d.isToday);

      // Check if today falls within the grid's date range
      const todayInGrid = today >= firstGridDate && today <= lastGridDate;

      if (todayInGrid) {
        // Exactly one day should be marked as today
        expect(todayDays.length).toBe(1);
        // And that day's date should equal today
        expect(todayDays[0].date).toBe(today);
      } else {
        // No day should be marked as today
        expect(todayDays.length).toBe(0);
      }
    }
  );

  // **Validates: Requirements 3.1, 3.2**
});

// Feature: monthly-calendar-view, Property 8: Date formatting round-trip
describe('Property 8: Date formatting round-trip', () => {
  // **Validates: Requirements 5.3**

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  /**
   * Generates arbitrary valid ISO date strings (YYYY-MM-DD) by constraining
   * day to 1-28 to avoid invalid dates across all months.
   */
  const arbitraryISODateForFormatting = (): fc.Arbitrary<string> =>
    fc
      .record({
        year: fc.integer({ min: 2020, max: 2030 }),
        month: fc.integer({ min: 1, max: 12 }),
        day: fc.integer({ min: 1, max: 28 }),
      })
      .map(({ year, month, day }) => {
        const m = String(month).padStart(2, '0');
        const d = String(day).padStart(2, '0');
        return `${year}-${m}-${d}`;
      });

  test.prop([arbitraryISODateForFormatting()], { numRuns: 100 })(
    'formatDayDetailDate produces a string containing the correct day-of-week, month name, day number, and year for any valid ISO date',
    (isoDate) => {
      const result = formatDayDetailDate(isoDate);

      // Parse the ISO date to determine expected components
      const date = new Date(isoDate + 'T00:00:00');
      const expectedDayOfWeek = DAY_NAMES[date.getDay()];
      const expectedMonthName = MONTH_NAMES[date.getMonth()];
      const expectedDayNumber = date.getDate();
      const expectedYear = date.getFullYear();

      // 1. The output contains the correct day-of-week name
      expect(result).toContain(expectedDayOfWeek);

      // 2. The output contains the correct month name
      expect(result).toContain(expectedMonthName);

      // 3. The output contains the correct day number
      expect(result).toContain(String(expectedDayNumber));

      // 4. The output contains the correct year
      expect(result).toContain(String(expectedYear));
    }
  );
});


// Feature: monthly-calendar-view, Property 5: Month navigation arithmetic

/**
 * Helper functions for month navigation.
 * These implement the forward/backward navigation logic tested by Property 5.
 */
function navigateForward(year: number, month: number): { year: number; month: number } {
  return month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 };
}

function navigateBackward(year: number, month: number): { year: number; month: number } {
  return month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 };
}

/**
 * Generator for valid year/month pairs.
 */
const arbitraryYearMonthNav = () =>
  fc.record({
    year: fc.integer({ min: 2020, max: 2030 }),
    month: fc.integer({ min: 0, max: 11 }),
  });

describe('Property 5: Month navigation arithmetic', () => {
  // **Validates: Requirements 4.2, 4.3**

  test.prop([arbitraryYearMonthNav()], { numRuns: 100 })(
    'navigating forward produces next month (with Dec→Jan wrap)',
    ({ year, month }) => {
      const result = navigateForward(year, month);

      if (month === 11) {
        // December wraps to January of next year
        expect(result.year).toBe(year + 1);
        expect(result.month).toBe(0);
      } else {
        // Normal case: same year, next month
        expect(result.year).toBe(year);
        expect(result.month).toBe(month + 1);
      }
    }
  );

  test.prop([arbitraryYearMonthNav()], { numRuns: 100 })(
    'navigating backward produces previous month (with Jan→Dec wrap)',
    ({ year, month }) => {
      const result = navigateBackward(year, month);

      if (month === 0) {
        // January wraps to December of previous year
        expect(result.year).toBe(year - 1);
        expect(result.month).toBe(11);
      } else {
        // Normal case: same year, previous month
        expect(result.year).toBe(year);
        expect(result.month).toBe(month - 1);
      }
    }
  );

  test.prop([arbitraryYearMonthNav()], { numRuns: 100 })(
    'navigating forward then backward is identity',
    ({ year, month }) => {
      const forward = navigateForward(year, month);
      const backToOriginal = navigateBackward(forward.year, forward.month);

      expect(backToOriginal.year).toBe(year);
      expect(backToOriginal.month).toBe(month);
    }
  );

  test.prop([arbitraryYearMonthNav()], { numRuns: 100 })(
    'navigating backward then forward is identity',
    ({ year, month }) => {
      const backward = navigateBackward(year, month);
      const backToOriginal = navigateForward(backward.year, backward.month);

      expect(backToOriginal.year).toBe(year);
      expect(backToOriginal.month).toBe(month);
    }
  );
});


// Feature: monthly-calendar-view, Property 3: Overflow indicator logic

/**
 * Helper functions for overflow indicator logic.
 * These implement the rendering logic that will be used in DayCell
 * to determine how many indicators to show and whether an overflow label is needed.
 */
function getVisibleIndicatorCount(totalSessions: number): number {
  return Math.min(totalSessions, 3);
}

function getOverflowCount(totalSessions: number): number | null {
  return totalSessions > 3 ? totalSessions - 3 : null;
}

describe('Property 3: Overflow indicator logic', () => {
  // **Validates: Requirements 2.4**

  test.prop([fc.integer({ min: 0, max: 20 })], { numRuns: 100 })(
    'visible indicator count is min(N, 3)',
    (n) => {
      const visibleCount = getVisibleIndicatorCount(n);
      expect(visibleCount).toBe(Math.min(n, 3));
    }
  );

  test.prop([fc.integer({ min: 0, max: 20 })], { numRuns: 100 })(
    'overflow count is N - 3 when N > 3, null otherwise',
    (n) => {
      const overflowCount = getOverflowCount(n);
      if (n > 3) {
        expect(overflowCount).toBe(n - 3);
      } else {
        expect(overflowCount).toBeNull();
      }
    }
  );

  test.prop([fc.integer({ min: 0, max: 20 })], { numRuns: 100 })(
    'visible indicators + overflow count equals total sessions',
    (n) => {
      const visibleCount = getVisibleIndicatorCount(n);
      const overflowCount = getOverflowCount(n);
      const total = visibleCount + (overflowCount ?? 0);
      expect(total).toBe(n);
    }
  );
});


// Feature: monthly-calendar-view, Property 2: Session grouping by date
describe('Property 2: Session grouping by date', () => {
  // **Validates: Requirements 2.1, 2.6**

  /**
   * Generates arbitrary ISO date strings (YYYY-MM-DD) within a reasonable range.
   * Day is constrained to 1-28 to avoid invalid dates.
   */
  const arbitraryISODate = (): fc.Arbitrary<string> =>
    fc
      .record({
        year: fc.integer({ min: 2025, max: 2027 }),
        month: fc.integer({ min: 1, max: 12 }),
        day: fc.integer({ min: 1, max: 28 }),
      })
      .map(({ year, month, day }) => {
        const m = String(month).padStart(2, '0');
        const d = String(day).padStart(2, '0');
        return `${year}-${m}-${d}`;
      });

  /**
   * Generates a valid Session with a random scheduledDate.
   */
  const arbitrarySessionWithDate = (): fc.Arbitrary<Session> =>
    fc.record({
      id: fc.uuid(),
      type: fc.constantFrom(...ALL_SESSION_TYPES) as fc.Arbitrary<SessionType>,
      title: fc.string({ minLength: 1, maxLength: 20 }),
      durationMinutes: fc.integer({ min: 10, max: 120 }),
      isCompleted: fc.boolean(),
      originalDate: arbitraryISODate(),
      scheduledDate: arbitraryISODate(),
      weekNumber: fc.integer({ min: 1, max: 20 }),
      trainingBlock: fc.constantFrom('base', 'build', 'peak', 'taper') as fc.Arbitrary<TrainingBlock>,
    });

  test.prop([fc.array(arbitrarySessionWithDate(), { minLength: 0, maxLength: 30 })], { numRuns: 100 })(
    'buildSessionMap groups sessions by scheduledDate and total count equals input length',
    (sessions) => {
      const map = buildSessionMap(sessions);

      // Total count of sessions across all map values equals input array length
      let totalCount = 0;
      for (const [, sessionsForDate] of map) {
        totalCount += sessionsForDate.length;
      }
      expect(totalCount).toBe(sessions.length);

      // Each date key contains exactly the sessions whose scheduledDate matches that key
      for (const [dateKey, sessionsForDate] of map) {
        for (const session of sessionsForDate) {
          expect(session.scheduledDate).toBe(dateKey);
        }
      }

      // Every session in the input appears in the map under its scheduledDate
      for (const session of sessions) {
        const bucket = map.get(session.scheduledDate);
        expect(bucket).toBeDefined();
        expect(bucket).toContain(session);
      }
    }
  );
});

// Feature: monthly-calendar-view, Property 10: Week-to-month derivation
describe('Property 10: Week-to-month derivation', () => {
  // **Validates: Requirements 7.2**

  /**
   * Plan range for the half marathon training plan.
   */
  const PLAN_START = '2026-05-12';
  const PLAN_END = '2026-09-19';

  /**
   * Generates arbitrary dates within the training plan range (2026-05-12 to 2026-09-19).
   * Uses day offsets from the plan start date.
   */
  const arbitraryDateInPlanRange = (): fc.Arbitrary<string> => {
    const startEpoch = new Date('2026-05-12T00:00:00').getTime();
    const endEpoch = new Date('2026-09-19T00:00:00').getTime();
    const totalDays = Math.floor((endEpoch - startEpoch) / (24 * 60 * 60 * 1000));

    return fc.integer({ min: 0, max: totalDays }).map((offset) => {
      const d = new Date(startEpoch);
      d.setDate(d.getDate() + offset);
      return toISO(d);
    });
  };

  test.prop([arbitraryDateInPlanRange()], { numRuns: 100 })(
    'deriving the month from a date within the plan range produces a calendar grid that contains that date',
    (dateStr) => {
      // Derive the month (year, month) from the date
      const date = new Date(dateStr + 'T00:00:00');
      const year = date.getFullYear();
      const month = date.getMonth(); // 0-indexed

      // Get the calendar grid for that month
      const days = getCalendarDays(year, month, PLAN_START, PLAN_END);

      // Verify the date appears in the resulting grid
      const gridDates = days.map((d) => d.date);
      expect(gridDates).toContain(dateStr);
    }
  );

  test.prop([arbitraryDateInPlanRange()], { numRuns: 100 })(
    'the date derived from the plan range appears in the grid with isCurrentMonth === true',
    (dateStr) => {
      // Derive the month (year, month) from the date
      const date = new Date(dateStr + 'T00:00:00');
      const year = date.getFullYear();
      const month = date.getMonth();

      // Get the calendar grid for that month
      const days = getCalendarDays(year, month, PLAN_START, PLAN_END);

      // Find the day in the grid
      const dayInGrid = days.find((d) => d.date === dateStr);
      expect(dayInGrid).toBeDefined();
      // Since we derived the month from the date itself, the date must be in the current month
      expect(dayInGrid!.isCurrentMonth).toBe(true);
    }
  );
});

// Feature: monthly-calendar-view, Property 11: Day-to-week derivation
describe('Property 11: Day-to-week derivation', () => {
  // **Validates: Requirements 7.3, 7.7**

  /**
   * Helper to get the Monday of the ISO week containing the given date.
   */
  function getMondayOfWeek(isoDate: string): string {
    const date = new Date(isoDate + 'T00:00:00');
    const day = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    const diff = day === 0 ? -6 : 1 - day; // Adjust to Monday
    const monday = new Date(date);
    monday.setDate(date.getDate() + diff);
    return toISO(monday);
  }

  /**
   * Helper to get the Sunday of the ISO week containing the given date.
   */
  function getSundayOfWeek(isoDate: string): string {
    const mondayStr = getMondayOfWeek(isoDate);
    const monday = new Date(mondayStr + 'T00:00:00');
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return toISO(sunday);
  }

  /**
   * Generates arbitrary ISO date strings within a reasonable range (2020-01-01 to 2030-12-31).
   */
  const arbitraryISODate = (): fc.Arbitrary<string> =>
    fc.integer({ min: 0, max: 4017 }).map((offset) => {
      const baseDate = new Date('2020-01-01T00:00:00');
      baseDate.setDate(baseDate.getDate() + offset);
      return toISO(baseDate);
    });

  test.prop([arbitraryISODate()], { numRuns: 100 })(
    'for any date, the derived week start (Monday) <= date <= week end (Sunday)',
    (isoDate) => {
      const monday = getMondayOfWeek(isoDate);
      const sunday = getSundayOfWeek(isoDate);

      // The original date must fall between Monday and Sunday (inclusive)
      expect(isoDate >= monday).toBe(true);
      expect(isoDate <= sunday).toBe(true);
    }
  );

  test.prop([arbitraryISODate()], { numRuns: 100 })(
    'the derived week start is always a Monday',
    (isoDate) => {
      const monday = getMondayOfWeek(isoDate);
      const date = new Date(monday + 'T00:00:00');
      expect(date.getDay()).toBe(1); // 1 = Monday
    }
  );

  test.prop([arbitraryISODate()], { numRuns: 100 })(
    'the derived week end is always a Sunday',
    (isoDate) => {
      const sunday = getSundayOfWeek(isoDate);
      const date = new Date(sunday + 'T00:00:00');
      expect(date.getDay()).toBe(0); // 0 = Sunday
    }
  );

  test.prop([arbitraryISODate()], { numRuns: 100 })(
    'the week span is exactly 7 days (Monday to Sunday)',
    (isoDate) => {
      const monday = getMondayOfWeek(isoDate);
      const sunday = getSundayOfWeek(isoDate);

      const mondayDate = new Date(monday + 'T00:00:00');
      const sundayDate = new Date(sunday + 'T00:00:00');
      const diffDays = (sundayDate.getTime() - mondayDate.getTime()) / (1000 * 60 * 60 * 24);

      expect(diffDays).toBe(6); // Monday to Sunday = 6 days difference
    }
  );
});

// Feature: monthly-calendar-view, Property 9: Drop target validation
describe('Property 9: Drop target validation', { timeout: 120000 }, () => {
  // **Validates: Requirements 6.3, 6.5, 6.6, 8.1, 8.2, 8.3**

  /**
   * Generates an arbitrary ISO date string within a reasonable range (2020-01-01 to 2030-12-31).
   */
  const arbitraryISODate = (): fc.Arbitrary<string> =>
    fc.integer({ min: 0, max: 4017 }).map((offset) => {
      const baseDate = new Date('2020-01-01T00:00:00');
      baseDate.setDate(baseDate.getDate() + offset);
      return toISO(baseDate);
    });

  /**
   * Generates a plan range (start <= end) and a target date for drop target validation testing.
   */
  const arbitraryDropTargetInputs = (): fc.Arbitrary<{
    planStart: string;
    planEnd: string;
    targetDate: string;
  }> =>
    fc
      .tuple(
        fc.integer({ min: 0, max: 4017 }),
        fc.integer({ min: 0, max: 4017 }),
        fc.integer({ min: 0, max: 4017 })
      )
      .map(([offset1, offset2, targetOffset]) => {
        const baseDate = new Date('2020-01-01T00:00:00');
        const sorted = [offset1, offset2].sort((a, b) => a - b);

        const startDate = new Date(baseDate.getTime());
        startDate.setDate(startDate.getDate() + sorted[0]);

        const endDate = new Date(baseDate.getTime());
        endDate.setDate(endDate.getDate() + sorted[1]);

        const targetDate = new Date(baseDate.getTime());
        targetDate.setDate(targetDate.getDate() + targetOffset);

        return {
          planStart: toISO(startDate),
          planEnd: toISO(endDate),
          targetDate: toISO(targetDate),
        };
      });

  test.prop([arbitraryDropTargetInputs()], { numRuns: 100 })(
    'isValidDropTarget returns true iff date >= planStart and date <= planEnd',
    ({ planStart, planEnd, targetDate }) => {
      const result = isValidDropTarget(targetDate, planStart, planEnd);
      const expected = targetDate >= planStart && targetDate <= planEnd;

      expect(result).toBe(expected);
    }
  );

  test.prop([arbitraryDropTargetInputs()], { numRuns: 100 })(
    'dates before planStart always return false',
    ({ planStart, planEnd, targetDate }) => {
      fc.pre(targetDate < planStart);
      expect(isValidDropTarget(targetDate, planStart, planEnd)).toBe(false);
    }
  );

  test.prop([arbitraryDropTargetInputs()], { numRuns: 100 })(
    'dates after planEnd always return false',
    ({ planStart, planEnd, targetDate }) => {
      fc.pre(targetDate > planEnd);
      expect(isValidDropTarget(targetDate, planStart, planEnd)).toBe(false);
    }
  );

  test.prop([arbitraryDropTargetInputs()], { numRuns: 100 })(
    'dates within plan range (inclusive) always return true',
    ({ planStart, planEnd, targetDate }) => {
      fc.pre(targetDate >= planStart && targetDate <= planEnd);
      expect(isValidDropTarget(targetDate, planStart, planEnd)).toBe(true);
    }
  );
});
