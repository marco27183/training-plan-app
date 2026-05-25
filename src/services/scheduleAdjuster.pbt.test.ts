import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { skipWeek, activateInjuryMode, generateRampBack, setLimitedPeriod, removeLimitedPeriod } from './scheduleAdjuster';
import type {
  TrainingPlan,
  WeekPlan,
  Session,
  SessionType,
  TrainingBlock,
  AdjustmentReason,
} from '../types/index';

// Feature: training-lifecycle-management, Property 4: Race date conflict warning on shift overflow

/**
 * Arbitrary generators for building valid TrainingPlan objects
 * with controlled race dates to test warning behavior.
 */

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

const arbitraryReason = (): fc.Arbitrary<AdjustmentReason> =>
  fc.constantFrom('missed_sessions', 'injury', 'holiday', 'fatigue', 'manual');

/**
 * Generate a valid ISO date string from a base date + offset days.
 */
function dateFromOffset(baseDate: string, offsetDays: number): string {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generate a session for a given week with a specific scheduled date.
 */
function makeSession(
  weekNumber: number,
  scheduledDate: string,
  type: SessionType,
  block: TrainingBlock
): Session {
  return {
    id: `session-w${weekNumber}-${scheduledDate}`,
    type,
    title: `${type} session`,
    durationMinutes: 60,
    isCompleted: false,
    originalDate: scheduledDate,
    scheduledDate,
    weekNumber,
    trainingBlock: block,
  };
}

/**
 * Generate a WeekPlan with sessions spread across the week.
 */
function makeWeek(
  weekNumber: number,
  startDate: string,
  sessionsPerWeek: number,
  sessionType: SessionType,
  block: TrainingBlock
): WeekPlan {
  const sessions: Session[] = [];
  for (let i = 0; i < sessionsPerWeek; i++) {
    const date = dateFromOffset(startDate, i);
    sessions.push(makeSession(weekNumber, date, sessionType, block));
  }
  const endDate = dateFromOffset(startDate, 6);
  return {
    weekNumber,
    startDate,
    endDate,
    trainingBlock: block,
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 50,
    sessions,
  };
}

/**
 * Arbitrary: generates a TrainingPlan where shifting after a skip WILL cause
 * sessions to exceed the race date (warning expected).
 *
 * Strategy: place the race date such that the last week's sessions after a 7-day
 * shift will land beyond it.
 */
const arbitraryPlanWithOverflow = (): fc.Arbitrary<{
  plan: TrainingPlan;
  weekToSkip: number;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 3, max: 12 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 4 }),
      weekToSkipIndex: fc.integer({ min: 0, max: 100 }), // will be modded
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
    })
    .map(({ numWeeks, sessionsPerWeek, weekToSkipIndex, sessionType, block }) => {
      const startDate = '2026-05-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(startDate, i * 7);
        weeks.push(makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block));
      }

      // Place race date so that the last week's last session + 7 days exceeds it.
      // Last week's last session is at startDate + (numWeeks-1)*7 + (sessionsPerWeek-1) days.
      // After shift, it becomes + 7 more days.
      // Set raceDate to be between the original last session and the shifted last session.
      const lastSessionOffset = (numWeeks - 1) * 7 + (sessionsPerWeek - 1);
      // Race date is 3 days after the original last session (so shifted will exceed by ~4 days)
      const raceDateOffset = lastSessionOffset + 3;
      const raceDate = dateFromOffset(startDate, raceDateOffset);

      // Pick a week to skip that is NOT the last week (so there are subsequent weeks to shift)
      const validSkipRange = numWeeks - 1; // weeks 1 to numWeeks-1
      const weekToSkip = (weekToSkipIndex % validSkipRange) + 1;

      const plan: TrainingPlan = {
        id: 'plan-overflow-test',
        raceDate,
        startDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, weekToSkip };
    });

/**
 * Arbitrary: generates a TrainingPlan where shifting after a skip will NOT cause
 * sessions to exceed the race date (no warning expected).
 *
 * Strategy: place the race date far enough in the future that even after shifting,
 * all sessions remain before it.
 */
const arbitraryPlanWithoutOverflow = (): fc.Arbitrary<{
  plan: TrainingPlan;
  weekToSkip: number;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 3, max: 12 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 4 }),
      weekToSkipIndex: fc.integer({ min: 0, max: 100 }), // will be modded
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
    })
    .map(({ numWeeks, sessionsPerWeek, weekToSkipIndex, sessionType, block }) => {
      const startDate = '2026-05-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(startDate, i * 7);
        weeks.push(makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block));
      }

      // Place race date far enough that shifted sessions won't exceed it.
      // Last session after shift: startDate + (numWeeks-1)*7 + (sessionsPerWeek-1) + 7
      // Set raceDate to be at least 14 days beyond that.
      const lastSessionShiftedOffset = (numWeeks - 1) * 7 + (sessionsPerWeek - 1) + 7;
      const raceDateOffset = lastSessionShiftedOffset + 14;
      const raceDate = dateFromOffset(startDate, raceDateOffset);

      // Pick a week to skip that is NOT the last week
      const validSkipRange = numWeeks - 1;
      const weekToSkip = (weekToSkipIndex % validSkipRange) + 1;

      const plan: TrainingPlan = {
        id: 'plan-no-overflow-test',
        raceDate,
        startDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, weekToSkip };
    });

// Feature: training-lifecycle-management, Property 4: Race date conflict warning on shift overflow
describe('Property 4: Race date conflict warning on shift overflow', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanWithOverflow(), arbitraryReason()], { numRuns: 100 })(
    'when shifting remaining weeks causes sessions to exceed raceDate, a warning string SHALL be returned',
    ({ plan, weekToSkip }, reason) => {
      const result = skipWeek(plan, {
        weekNumber: weekToSkip,
        reason,
        shiftRemaining: true,
      });

      // A warning must be present
      expect(result.warning).toBeDefined();
      expect(typeof result.warning).toBe('string');
      expect(result.warning!.length).toBeGreaterThan(0);
    }
  );

  test.prop([arbitraryPlanWithoutOverflow(), arbitraryReason()], { numRuns: 100 })(
    'when shifted sessions do not exceed the race date, no warning SHALL be returned',
    ({ plan, weekToSkip }, reason) => {
      const result = skipWeek(plan, {
        weekNumber: weekToSkip,
        reason,
        shiftRemaining: true,
      });

      // No warning should be present
      expect(result.warning).toBeUndefined();
    }
  );

  test.prop([arbitraryPlanWithOverflow(), arbitraryReason()], { numRuns: 100 })(
    'when shiftRemaining is false, no warning SHALL be returned regardless of race date proximity',
    ({ plan }, reason) => {
      // Use week 1 (any valid week) with shiftRemaining=false
      const weekToSkip = plan.weeks[0].weekNumber;
      const result = skipWeek(plan, {
        weekNumber: weekToSkip,
        reason,
        shiftRemaining: false,
      });

      // No warning when not shifting
      expect(result.warning).toBeUndefined();
    }
  );

  // **Validates: Requirements 1.5**
});

/**
 * Arbitrary: generates a TrainingPlan with a random week to skip.
 * Used for Property 1 which tests that all sessions in the skipped week
 * are marked as completed and a PlanAdjustment is produced.
 */
const arbitraryPlanForSkip = (): fc.Arbitrary<{
  plan: TrainingPlan;
  weekToSkip: number;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 2, max: 12 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 7 }),
      weekToSkipIndex: fc.integer({ min: 0, max: 100 }),
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
    })
    .map(({ numWeeks, sessionsPerWeek, weekToSkipIndex, sessionType, block }) => {
      const startDate = '2026-05-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(startDate, i * 7);
        weeks.push(makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block));
      }

      // Place race date well beyond the plan
      const raceDateOffset = numWeeks * 7 + 30;
      const raceDate = dateFromOffset(startDate, raceDateOffset);

      // Pick any valid week to skip
      const weekToSkip = (weekToSkipIndex % numWeeks) + 1;

      const plan: TrainingPlan = {
        id: 'plan-skip-test',
        raceDate,
        startDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, weekToSkip };
    });

// Feature: training-lifecycle-management, Property 1: Skip week marks all sessions as skipped
describe('Property 1: Skip week marks all sessions as skipped', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanForSkip(), arbitraryReason(), fc.boolean()], { numRuns: 100 })(
    'for any valid TrainingPlan and any week number within that plan, calling skipWeek SHALL result in all sessions in that week being marked as skipped (isCompleted=true), and a PlanAdjustment record being produced with the specified reason',
    ({ plan, weekToSkip }, reason, shiftRemaining) => {
      const result = skipWeek(plan, {
        weekNumber: weekToSkip,
        reason,
        shiftRemaining,
      });

      // All sessions in the skipped week should be marked as completed (skipped)
      const skippedWeek = result.updatedPlan.weeks.find(
        (w) => w.weekNumber === weekToSkip
      );
      expect(skippedWeek).toBeDefined();
      expect(skippedWeek!.sessions.length).toBeGreaterThan(0);
      for (const session of skippedWeek!.sessions) {
        expect(session.isCompleted).toBe(true);
      }

      // A PlanAdjustment record should be produced with the specified reason
      expect(result.adjustment).toBeDefined();
      expect(result.adjustment.reason).toBe(reason);
      expect(result.adjustment.planId).toBe(plan.id);
      expect(result.adjustment.skippedWeeks).toContain(weekToSkip);
    }
  );

  // **Validates: Requirements 1.1, 1.4**
});


// Feature: training-lifecycle-management, Property 6: Injury mode shifts sessions by pause duration

/**
 * Arbitrary: generates a TrainingPlan with sessions and an arbitrary pause period.
 * The pause date falls within the plan's date range, and the pause duration (N days)
 * is the difference between pauseDate and expectedReturnDate.
 *
 * Strategy: generate a multi-week plan, pick a pause date that falls within the plan,
 * and generate a pause duration between 1 and 28 days.
 */
const arbitraryPlanForInjuryMode = (): fc.Arbitrary<{
  plan: TrainingPlan;
  pauseDate: string;
  expectedReturnDate: string;
  pauseDays: number;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 4, max: 16 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 5 }),
      pauseWeekIndex: fc.integer({ min: 0, max: 100 }),
      pauseDayInWeek: fc.integer({ min: 0, max: 6 }),
      pauseDays: fc.integer({ min: 1, max: 28 }),
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
    })
    .map(({ numWeeks, sessionsPerWeek, pauseWeekIndex, pauseDayInWeek, pauseDays, sessionType, block }) => {
      const startDate = '2026-03-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(startDate, i * 7);
        weeks.push(makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block));
      }

      // Pick a pause date that is NOT in the last week (so there are sessions after it to shift)
      const validPauseWeeks = numWeeks - 1; // weeks 0 to numWeeks-2
      const pauseWeek = pauseWeekIndex % validPauseWeeks;
      const pauseDate = dateFromOffset(startDate, pauseWeek * 7 + pauseDayInWeek);

      const expectedReturnDate = dateFromOffset(pauseDate, pauseDays);

      // Place race date far enough to avoid interference
      const raceDateOffset = numWeeks * 7 + 60;
      const raceDate = dateFromOffset(startDate, raceDateOffset);

      const plan: TrainingPlan = {
        id: 'plan-injury-test',
        raceDate,
        startDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, pauseDate, expectedReturnDate, pauseDays };
    });

describe('Property 6: Injury mode shifts sessions by pause duration', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanForInjuryMode()], { numRuns: 100 })(
    'activating injury mode SHALL shift all sessions after the pause date forward by exactly N days',
    ({ plan, pauseDate, expectedReturnDate, pauseDays }) => {
      const result = activateInjuryMode(plan, { pauseDate, expectedReturnDate });

      const pauseMs = new Date(pauseDate).getTime();

      // Collect all sessions from the original plan that are on or after the pause date
      const originalSessionsAfterPause: Session[] = [];
      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          if (new Date(session.scheduledDate).getTime() >= pauseMs) {
            originalSessionsAfterPause.push(session);
          }
        }
      }

      // Collect all sessions from the updated plan (build a map by id)
      const updatedSessionMap = new Map<string, Session>();
      for (const week of result.updatedPlan.weeks) {
        for (const session of week.sessions) {
          updatedSessionMap.set(session.id, session);
        }
      }

      // Verify each session after pause date is shifted forward by exactly N days
      for (const originalSession of originalSessionsAfterPause) {
        const updatedSession = updatedSessionMap.get(originalSession.id);
        expect(updatedSession).toBeDefined();

        const originalDate = new Date(originalSession.scheduledDate);
        const expectedDate = new Date(originalDate);
        expectedDate.setDate(expectedDate.getDate() + pauseDays);
        const expectedDateStr = expectedDate.toISOString().split('T')[0];

        expect(updatedSession!.scheduledDate).toBe(expectedDateStr);
      }

      // Verify sessions BEFORE the pause date are NOT shifted
      const originalSessionsBeforePause: Session[] = [];
      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          if (new Date(session.scheduledDate).getTime() < pauseMs) {
            originalSessionsBeforePause.push(session);
          }
        }
      }

      for (const originalSession of originalSessionsBeforePause) {
        const updatedSession = updatedSessionMap.get(originalSession.id);
        expect(updatedSession).toBeDefined();
        expect(updatedSession!.scheduledDate).toBe(originalSession.scheduledDate);
      }
    }
  );

  test.prop([arbitraryPlanForInjuryMode()], { numRuns: 100 })(
    'activating injury mode SHALL produce a PlanAdjustment with reason "injury"',
    ({ plan, pauseDate, expectedReturnDate }) => {
      const result = activateInjuryMode(plan, { pauseDate, expectedReturnDate });

      // The adjustment must have reason "injury"
      expect(result.adjustment).toBeDefined();
      expect(result.adjustment.reason).toBe('injury');
      expect(result.adjustment.planId).toBe(plan.id);
      expect(result.adjustment.returnDate).toBe(expectedReturnDate);
    }
  );

  // **Validates: Requirements 2.4, 2.6**
});

/**
 * Generate a session with a specific type and date.
 */
function makeSessionWithType(
  weekNumber: number,
  scheduledDate: string,
  type: SessionType,
  block: TrainingBlock,
  durationMinutes: number
): Session {
  return {
    id: `session-w${weekNumber}-${scheduledDate}-${type}`,
    type,
    title: `${type} session`,
    durationMinutes,
    isCompleted: false,
    originalDate: scheduledDate,
    scheduledDate,
    weekNumber,
    trainingBlock: block,
  };
}

/**
 * All session types including those that should be restricted during limited periods.
 */
const allSessionTypes: SessionType[] = [
  'easy_run',
  'long_run',
  'interval',
  'tempo',
  'threshold',
  'recovery_run',
  'swim',
  'strength',
  'race',
  'rest',
];

const allowedLimitedPeriodTypes: ReadonlySet<string> = new Set([
  'easy_run',
  'recovery_run',
  'rest',
]);

/**
 * Arbitrary: generates a TrainingPlan with mixed session types across weeks,
 * plus a date range that overlaps at least one week (the limited period).
 */
const arbitraryPlanWithLimitedPeriod = (): fc.Arbitrary<{
  plan: TrainingPlan;
  startDate: string;
  endDate: string;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 2, max: 10 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 5 }),
      block: arbitraryTrainingBlock(),
      // Which weeks the limited period should overlap (as start/end week indices)
      limitedStartWeekIdx: fc.integer({ min: 0, max: 100 }),
      limitedEndWeekIdx: fc.integer({ min: 0, max: 100 }),
      sessionTypes: fc.array(
        fc.constantFrom(...allSessionTypes),
        { minLength: 1, maxLength: 7 }
      ),
      durationMinutes: fc.integer({ min: 15, max: 120 }),
    })
    .map(({
      numWeeks,
      sessionsPerWeek,
      block,
      limitedStartWeekIdx,
      limitedEndWeekIdx,
      sessionTypes,
      durationMinutes,
    }) => {
      const planStartDate = '2026-03-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(planStartDate, i * 7);
        const weekEnd = dateFromOffset(planStartDate, i * 7 + 6);
        const sessions: Session[] = [];

        for (let j = 0; j < sessionsPerWeek; j++) {
          const sessionDate = dateFromOffset(weekStart, j);
          const sessionType = sessionTypes[j % sessionTypes.length];
          sessions.push(
            makeSessionWithType(i + 1, sessionDate, sessionType, block, durationMinutes)
          );
        }

        weeks.push({
          weekNumber: i + 1,
          startDate: weekStart,
          endDate: weekEnd,
          trainingBlock: block,
          isRecoveryWeek: false,
          isLimitedPeriod: false,
          targetVolumeKm: 40,
          sessions,
        });
      }

      // Determine limited period range ensuring it overlaps at least one week
      const startIdx = limitedStartWeekIdx % numWeeks;
      const endIdx = Math.max(startIdx, limitedEndWeekIdx % numWeeks);

      // Limited period starts at the beginning of startIdx week and ends at end of endIdx week
      const limitedStart = weeks[startIdx].startDate;
      const limitedEnd = weeks[endIdx].endDate;

      const plan: TrainingPlan = {
        id: 'plan-limited-period-test',
        raceDate: dateFromOffset(planStartDate, numWeeks * 7 + 14),
        startDate: planStartDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, startDate: limitedStart, endDate: limitedEnd };
    });

// Feature: training-lifecycle-management, Property 7: Limited period restricts session types
describe('Property 7: Limited period restricts session types', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanWithLimitedPeriod()], { numRuns: 100 })(
    'for any valid TrainingPlan and any date range set as a limited period, all weeks overlapping that range SHALL have isLimitedPeriod=true and SHALL contain only sessions of type easy_run, recovery_run, or rest',
    ({ plan, startDate, endDate }) => {
      const { updatedPlan } = setLimitedPeriod(plan, { startDate, endDate });

      const rangeStartMs = new Date(startDate).getTime();
      const rangeEndMs = new Date(endDate).getTime();

      for (const week of updatedPlan.weeks) {
        const weekStartMs = new Date(week.startDate).getTime();
        const weekEndMs = new Date(week.endDate).getTime();

        const overlaps = weekStartMs <= rangeEndMs && weekEndMs >= rangeStartMs;

        if (overlaps) {
          // Affected weeks must have isLimitedPeriod=true
          expect(week.isLimitedPeriod).toBe(true);

          // All sessions in affected weeks must be of allowed types only
          for (const session of week.sessions) {
            expect(
              allowedLimitedPeriodTypes.has(session.type),
              `Session type "${session.type}" is not allowed during limited period (week ${week.weekNumber}, session ${session.id})`
            ).toBe(true);
          }
        }
      }
    }
  );

  test.prop([arbitraryPlanWithLimitedPeriod()], { numRuns: 100 })(
    'weeks NOT overlapping the limited period SHALL NOT have isLimitedPeriod changed to true',
    ({ plan, startDate, endDate }) => {
      const { updatedPlan } = setLimitedPeriod(plan, { startDate, endDate });

      const rangeStartMs = new Date(startDate).getTime();
      const rangeEndMs = new Date(endDate).getTime();

      for (const week of updatedPlan.weeks) {
        const weekStartMs = new Date(week.startDate).getTime();
        const weekEndMs = new Date(week.endDate).getTime();

        const overlaps = weekStartMs <= rangeEndMs && weekEndMs >= rangeStartMs;

        if (!overlaps) {
          // Non-affected weeks should retain their original isLimitedPeriod value (false)
          expect(week.isLimitedPeriod).toBe(false);
        }
      }
    }
  );

  // **Validates: Requirements 3.1, 3.2**
});

// Feature: training-lifecycle-management, Property 8: Limited period round-trip restores original plan

/**
 * Arbitrary: generates a TrainingPlan with varied session types across multiple weeks,
 * along with a limited period date range that overlaps at least one week.
 */
const arbitraryPlanForLimitedPeriodRoundTrip = (): fc.Arbitrary<{
  plan: TrainingPlan;
  startDate: string;
  endDate: string;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 2, max: 10 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 5 }),
      // Which weeks to overlap with the limited period (start and end week indices)
      limitedStartWeekIndex: fc.integer({ min: 0, max: 100 }),
      limitedEndWeekOffset: fc.integer({ min: 0, max: 3 }),
      block: arbitraryTrainingBlock(),
    })
    .chain(({ numWeeks, sessionsPerWeek, limitedStartWeekIndex, limitedEndWeekOffset, block }) =>
      fc
        .array(arbitrarySessionType(), { minLength: numWeeks * sessionsPerWeek, maxLength: numWeeks * sessionsPerWeek })
        .map((sessionTypes) => {
          const planStartDate = '2026-06-01';
          const weeks: WeekPlan[] = [];

          let typeIndex = 0;
          for (let i = 0; i < numWeeks; i++) {
            const weekStart = dateFromOffset(planStartDate, i * 7);
            const weekEnd = dateFromOffset(planStartDate, i * 7 + 6);
            const sessions: Session[] = [];

            for (let j = 0; j < sessionsPerWeek; j++) {
              const sessionDate = dateFromOffset(weekStart, j);
              const sessionType = sessionTypes[typeIndex++];
              sessions.push({
                id: `session-w${i + 1}-d${j}`,
                type: sessionType,
                title: `${sessionType} session`,
                durationMinutes: 30 + j * 15,
                isCompleted: false,
                originalDate: sessionDate,
                scheduledDate: sessionDate,
                weekNumber: i + 1,
                trainingBlock: block,
              });
            }

            weeks.push({
              weekNumber: i + 1,
              startDate: weekStart,
              endDate: weekEnd,
              trainingBlock: block,
              isRecoveryWeek: false,
              isLimitedPeriod: false,
              targetVolumeKm: 40,
              sessions,
            });
          }

          // Determine limited period range that overlaps at least one week
          const startWeekIdx = limitedStartWeekIndex % numWeeks;
          const endWeekIdx = Math.min(startWeekIdx + limitedEndWeekOffset, numWeeks - 1);
          const limitedStart = weeks[startWeekIdx].startDate;
          const limitedEnd = weeks[endWeekIdx].endDate;

          const plan: TrainingPlan = {
            id: 'plan-limited-roundtrip-test',
            raceDate: dateFromOffset(planStartDate, numWeeks * 7 + 30),
            startDate: planStartDate,
            weeks,
            createdAt: '2026-01-01T00:00:00Z',
            lastModifiedAt: '2026-01-01T00:00:00Z',
            version: 1,
          };

          return { plan, startDate: limitedStart, endDate: limitedEnd };
        })
    );

// Feature: training-lifecycle-management, Property 8: Limited period round-trip restores original plan
describe('Property 8: Limited period round-trip restores original plan', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanForLimitedPeriodRoundTrip()], { numRuns: 100 })(
    'for any valid TrainingPlan, applying a limited period and then removing it SHALL produce a plan equivalent to the original (all sessions restored, all isLimitedPeriod flags cleared)',
    ({ plan, startDate, endDate }) => {
      // Apply limited period
      const { updatedPlan: planWithLimited } = setLimitedPeriod(plan, { startDate, endDate });

      // Remove limited period
      const restoredPlan = removeLimitedPeriod(planWithLimited, { startDate, endDate });

      // Verify: same number of weeks
      expect(restoredPlan.weeks.length).toBe(plan.weeks.length);

      for (let i = 0; i < plan.weeks.length; i++) {
        const originalWeek = plan.weeks[i];
        const restoredWeek = restoredPlan.weeks[i];

        // isLimitedPeriod should be cleared (back to false)
        expect(restoredWeek.isLimitedPeriod).toBe(false);

        // Same number of sessions
        expect(restoredWeek.sessions.length).toBe(originalWeek.sessions.length);

        for (let j = 0; j < originalWeek.sessions.length; j++) {
          const originalSession = originalWeek.sessions[j];
          const restoredSession = restoredWeek.sessions[j];

          // Session type should match original
          expect(restoredSession.type).toBe(originalSession.type);

          // originalType field should be cleared (undefined)
          expect(restoredSession.originalType).toBeUndefined();

          // Other session fields should be preserved
          expect(restoredSession.id).toBe(originalSession.id);
          expect(restoredSession.scheduledDate).toBe(originalSession.scheduledDate);
          expect(restoredSession.durationMinutes).toBe(originalSession.durationMinutes);
          expect(restoredSession.isCompleted).toBe(originalSession.isCompleted);
          expect(restoredSession.weekNumber).toBe(originalSession.weekNumber);
        }
      }
    }
  );

  // **Validates: Requirements 3.3**
});

// Feature: training-lifecycle-management, Property 5: Ramp-back protocol produces correct volume percentages

/**
 * Arbitrary: generates a TrainingPlan with a known targetVolumeKm and an injury pause,
 * along with arbitrary pause/return dates.
 *
 * Strategy: create a plan with at least 4 weeks, set a known targetVolumeKm on the
 * pre-pause week, then generate pause and return dates that fall after that week.
 * We test both on-time and early returns.
 */
const arbitraryPlanWithInjuryPause = (): fc.Arbitrary<{
  plan: TrainingPlan;
  pauseDate: string;
  actualReturnDate: string;
  prePauseVolume: number;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 4, max: 16 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 5 }),
      targetVolumeKm: fc.integer({ min: 10, max: 120 }),
      pauseWeekIndex: fc.integer({ min: 1, max: 100 }), // will be modded to valid range
      pauseDays: fc.integer({ min: 7, max: 42 }), // 1-6 weeks of pause
      earlyReturnDays: fc.integer({ min: 0, max: 100 }), // 0 means on-time, >0 means early
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
    })
    .map(
      ({
        numWeeks,
        sessionsPerWeek,
        targetVolumeKm,
        pauseWeekIndex,
        pauseDays,
        earlyReturnDays,
        sessionType,
        block,
      }) => {
        const startDate = '2026-03-01';
        const weeks: WeekPlan[] = [];

        for (let i = 0; i < numWeeks; i++) {
          const weekStart = dateFromOffset(startDate, i * 7);
          const week = makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block);
          // Set targetVolumeKm on all weeks (the pre-pause week will be the reference)
          week.targetVolumeKm = targetVolumeKm;
          weeks.push(week);
        }

        // Pick a pause week that leaves at least one week before it for pre-pause reference
        // pauseWeekIndex is modded to range [1, numWeeks-2] so there's a week before and after
        const validRange = Math.max(1, numWeeks - 2);
        const pauseWeekIdx = (pauseWeekIndex % validRange) + 1; // 1-based, at least week 2

        // Pause date is the start of the pause week
        const pauseDate = weeks[pauseWeekIdx].startDate;

        // Expected return date is pauseDate + pauseDays
        const expectedReturnDate = dateFromOffset(pauseDate, pauseDays);

        // Actual return date: either on-time or early
        const maxEarlyDays = Math.max(0, pauseDays - 1); // can't return before pause
        const actualEarlyDays = maxEarlyDays > 0 ? earlyReturnDays % maxEarlyDays : 0;
        const actualReturnDate = dateFromOffset(pauseDate, pauseDays - actualEarlyDays);

        const raceDate = dateFromOffset(startDate, numWeeks * 7 + 60);

        const plan: TrainingPlan = {
          id: 'plan-rampback-test',
          raceDate,
          startDate,
          weeks,
          createdAt: '2026-01-01T00:00:00Z',
          lastModifiedAt: '2026-01-01T00:00:00Z',
          version: 1,
        };

        return { plan, pauseDate, actualReturnDate, prePauseVolume: targetVolumeKm };
      }
    );

// Feature: training-lifecycle-management, Property 5: Ramp-back protocol produces correct volume percentages
describe(
  'Property 5: Ramp-back protocol produces correct volume percentages',
  { timeout: 120000 },
  () => {
    test.prop([arbitraryPlanWithInjuryPause()], { numRuns: 100 })(
      'week 1 volume SHALL be within ±1km of 50% of pre-pause weekly volume',
      ({ plan, pauseDate, actualReturnDate, prePauseVolume }) => {
        const result = generateRampBack(plan, actualReturnDate, pauseDate);

        const expectedWeek1Volume = Math.round(prePauseVolume * 0.5);
        const week1 = result.adjustedWeeks[0];

        expect(week1).toBeDefined();
        expect(Math.abs(week1.targetVolumeKm - expectedWeek1Volume)).toBeLessThanOrEqual(1);
      }
    );

    test.prop([arbitraryPlanWithInjuryPause()], { numRuns: 100 })(
      'week 2 volume SHALL be within ±1km of 75% of pre-pause weekly volume',
      ({ plan, pauseDate, actualReturnDate, prePauseVolume }) => {
        const result = generateRampBack(plan, actualReturnDate, pauseDate);

        const expectedWeek2Volume = Math.round(prePauseVolume * 0.75);
        const week2 = result.adjustedWeeks[1];

        expect(week2).toBeDefined();
        expect(Math.abs(week2.targetVolumeKm - expectedWeek2Volume)).toBeLessThanOrEqual(1);
      }
    );

    test.prop([arbitraryPlanWithInjuryPause()], { numRuns: 100 })(
      'ramp-back protocol SHALL produce exactly two adjusted weeks regardless of return timing',
      ({ plan, pauseDate, actualReturnDate }) => {
        const result = generateRampBack(plan, actualReturnDate, pauseDate);

        expect(result.adjustedWeeks).toHaveLength(2);
        expect(result.week1VolumePercent).toBe(50);
        expect(result.week2VolumePercent).toBe(75);
      }
    );

    // **Validates: Requirements 2.3, 2.5**
  }
);

// Feature: training-lifecycle-management, Property 9: Limited period race week warning

/**
 * Arbitrary generators for building valid TrainingPlan objects
 * with controlled race dates and limited period ranges to test
 * race week overlap warning behavior.
 */

/**
 * Generate a plan with a known race date and a limited period that overlaps the race week.
 * Strategy: The race week is identified by the week containing the raceDate.
 * We generate a limited period that overlaps with that week's start/end dates.
 */
const arbitraryPlanWithRaceWeekOverlap = (): fc.Arbitrary<{
  plan: TrainingPlan;
  limitedStart: string;
  limitedEnd: string;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 4, max: 16 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 4 }),
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
      // Offset within the race week for the limited period start (0-6 means within the race week)
      overlapStartOffset: fc.integer({ min: -3, max: 6 }),
      // Duration of limited period in days (at least 1 day)
      limitedDuration: fc.integer({ min: 1, max: 10 }),
    })
    .map(({ numWeeks, sessionsPerWeek, sessionType, block, overlapStartOffset, limitedDuration }) => {
      const startDate = '2026-03-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(startDate, i * 7);
        weeks.push(makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block));
      }

      // Place race date in the middle of the plan (in the race week)
      const raceWeekIndex = Math.floor(numWeeks / 2);
      const raceWeekStart = dateFromOffset(startDate, raceWeekIndex * 7);
      const raceWeekEnd = dateFromOffset(startDate, raceWeekIndex * 7 + 6);
      // Race date is mid-week (day 3 of the race week)
      const raceDate = dateFromOffset(raceWeekStart, 3);

      // Generate a limited period that overlaps the race week.
      // overlapStartOffset is relative to the race week start, clamped so it overlaps.
      // If overlapStartOffset is negative, the limited period starts before the race week
      // but extends into it. If positive, it starts within the race week.
      const limitedStart = dateFromOffset(raceWeekStart, overlapStartOffset);
      // Ensure the limited period actually overlaps the race week:
      // It overlaps if limitedStart <= raceWeekEnd AND limitedEnd >= raceWeekStart
      const limitedEnd = dateFromOffset(limitedStart, limitedDuration - 1);

      // Verify overlap condition: limitedStart <= raceWeekEnd && limitedEnd >= raceWeekStart
      const limitedStartMs = new Date(limitedStart).getTime();
      const limitedEndMs = new Date(limitedEnd).getTime();
      const raceWeekStartMs = new Date(raceWeekStart).getTime();
      const raceWeekEndMs = new Date(raceWeekEnd).getTime();

      // If somehow no overlap (shouldn't happen with our offsets), force overlap
      let finalLimitedStart = limitedStart;
      let finalLimitedEnd = limitedEnd;
      if (limitedStartMs > raceWeekEndMs || limitedEndMs < raceWeekStartMs) {
        // Force overlap by placing limited period within race week
        finalLimitedStart = raceWeekStart;
        finalLimitedEnd = raceWeekEnd;
      }

      const plan: TrainingPlan = {
        id: 'plan-race-week-overlap-test',
        raceDate,
        startDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, limitedStart: finalLimitedStart, limitedEnd: finalLimitedEnd };
    });

/**
 * Generate a plan with a known race date and a limited period that does NOT overlap the race week.
 * Strategy: Place the limited period entirely before or after the race week.
 */
const arbitraryPlanWithoutRaceWeekOverlap = (): fc.Arbitrary<{
  plan: TrainingPlan;
  limitedStart: string;
  limitedEnd: string;
}> =>
  fc
    .record({
      numWeeks: fc.integer({ min: 6, max: 16 }),
      sessionsPerWeek: fc.integer({ min: 1, max: 4 }),
      sessionType: arbitrarySessionType(),
      block: arbitraryTrainingBlock(),
      // Whether to place limited period before or after race week
      placeBefore: fc.boolean(),
      // How many weeks away from race week (1 = adjacent, 2+ = further)
      weeksAway: fc.integer({ min: 1, max: 3 }),
      // Duration of limited period in days
      limitedDuration: fc.integer({ min: 1, max: 6 }),
    })
    .map(({ numWeeks, sessionsPerWeek, sessionType, block, placeBefore, weeksAway, limitedDuration }) => {
      const startDate = '2026-03-01';
      const weeks: WeekPlan[] = [];

      for (let i = 0; i < numWeeks; i++) {
        const weekStart = dateFromOffset(startDate, i * 7);
        weeks.push(makeWeek(i + 1, weekStart, sessionsPerWeek, sessionType, block));
      }

      // Place race date in the middle of the plan
      const raceWeekIndex = Math.floor(numWeeks / 2);
      const raceWeekStart = dateFromOffset(startDate, raceWeekIndex * 7);
      // Race date is mid-week
      const raceDate = dateFromOffset(raceWeekStart, 3);

      let limitedStart: string;
      let limitedEnd: string;

      if (placeBefore) {
        // Place limited period weeksAway weeks before the race week
        const targetWeekIndex = raceWeekIndex - weeksAway;
        const safeIndex = Math.max(0, targetWeekIndex);
        const targetWeekStart = dateFromOffset(startDate, safeIndex * 7);
        limitedStart = targetWeekStart;
        // Ensure it ends before the race week starts
        const maxEndOffset = Math.min(limitedDuration - 1, 6); // stay within the target week
        limitedEnd = dateFromOffset(targetWeekStart, maxEndOffset);
      } else {
        // Place limited period weeksAway weeks after the race week
        const targetWeekIndex = raceWeekIndex + weeksAway;
        const safeIndex = Math.min(numWeeks - 1, targetWeekIndex);
        const targetWeekStart = dateFromOffset(startDate, safeIndex * 7);
        limitedStart = targetWeekStart;
        const maxEndOffset = Math.min(limitedDuration - 1, 6);
        limitedEnd = dateFromOffset(targetWeekStart, maxEndOffset);
      }

      const plan: TrainingPlan = {
        id: 'plan-no-race-week-overlap-test',
        raceDate,
        startDate,
        weeks,
        createdAt: '2026-01-01T00:00:00Z',
        lastModifiedAt: '2026-01-01T00:00:00Z',
        version: 1,
      };

      return { plan, limitedStart, limitedEnd };
    });

// Feature: training-lifecycle-management, Property 9: Limited period race week warning
describe('Property 9: Limited period race week warning', { timeout: 120000 }, () => {
  test.prop([arbitraryPlanWithRaceWeekOverlap()], { numRuns: 100 })(
    'a warning SHALL be returned when the limited period overlaps the week containing the raceDate',
    ({ plan, limitedStart, limitedEnd }) => {
      const result = setLimitedPeriod(plan, {
        startDate: limitedStart,
        endDate: limitedEnd,
      });

      // A warning must be present when overlapping race week
      expect(result.warning).toBeDefined();
      expect(typeof result.warning).toBe('string');
      expect(result.warning!.length).toBeGreaterThan(0);
    }
  );

  test.prop([arbitraryPlanWithoutRaceWeekOverlap()], { numRuns: 100 })(
    'no warning SHALL be returned when the limited period does NOT overlap the week containing the raceDate',
    ({ plan, limitedStart, limitedEnd }) => {
      const result = setLimitedPeriod(plan, {
        startDate: limitedStart,
        endDate: limitedEnd,
      });

      // No warning should be present when not overlapping race week
      expect(result.warning).toBeUndefined();
    }
  );

  // **Validates: Requirements 3.5**
});
