import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { generateRescheduleSuggestions, isKeyWorkout } from './sessionAdvisor';
import type { Session, SessionType, TrainingBlock, TrainingPlan, WeekPlan } from '../types/index';

// Feature: training-lifecycle-management, Property 10: Reschedule suggestions are within 3 days and conflict-free

/**
 * Arbitrary generators for valid Session and TrainingPlan objects.
 */

const arbitraryTrainingBlock = (): fc.Arbitrary<TrainingBlock> =>
  fc.constantFrom('base', 'build', 'peak', 'taper');

const arbitrarySessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(
    'easy_run',
    'long_run',
    'interval',
    'tempo',
    'threshold',
    'recovery_run',
    'swim',
    'strength',
    'rest'
  );

const arbitraryKeyWorkoutType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom('long_run', 'interval', 'tempo', 'threshold');

const arbitraryISODate = (): fc.Arbitrary<string> => {
  const startTimestamp = new Date('2026-01-01').getTime();
  const endTimestamp = new Date('2026-12-31').getTime();
  return fc.integer({ min: startTimestamp, max: endTimestamp }).map((ts) => {
    const d = new Date(ts);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
};

/**
 * Helper to add days to an ISO date string.
 */
function addDays(dateStr: string, days: number): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

/**
 * Generate a session with a specific type and scheduled date.
 */
const arbitrarySessionOnDate = (
  date: string,
  sessionType: fc.Arbitrary<SessionType>
): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: sessionType,
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 20, max: 120 }),
    isCompleted: fc.boolean(),
    originalDate: fc.constant(date),
    scheduledDate: fc.constant(date),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

/**
 * Generate a session with an arbitrary type and scheduled date.
 */
const arbitrarySession = (date: string): fc.Arbitrary<Session> =>
  arbitrarySessionOnDate(date, arbitrarySessionType());

/**
 * Generate a missed key workout session (the session to reschedule).
 */
const arbitraryMissedKeyWorkout = (date: string): fc.Arbitrary<Session> =>
  arbitrarySessionOnDate(date, arbitraryKeyWorkoutType());

/**
 * Generate a training plan with sessions distributed across various dates
 * relative to a "today" date. This creates a realistic plan where some days
 * in the [today+1, today+3] window may have sessions (including key workouts).
 */
const arbitraryPlanWithSessions = (
  today: string
): fc.Arbitrary<TrainingPlan> => {
  // Generate sessions for days around today (today-7 to today+7)
  const dayOffsets = Array.from({ length: 15 }, (_, i) => i - 7); // -7 to +7

  return fc
    .record({
      id: fc.uuid(),
      raceDate: fc.constant(addDays(today, 60)),
      startDate: fc.constant(addDays(today, -30)),
      createdAt: fc.constant(new Date().toISOString()),
      lastModifiedAt: fc.constant(new Date().toISOString()),
      version: fc.constant(1),
      // For each day offset, optionally generate 0-2 sessions
      sessionsByDay: fc.tuple(
        ...dayOffsets.map((offset) => {
          const date = addDays(today, offset);
          return fc.array(arbitrarySession(date), { minLength: 0, maxLength: 2 });
        })
      ),
    })
    .map((data) => {
      const { sessionsByDay, ...planBase } = data;
      const allSessions = sessionsByDay.flat();

      // Group sessions into a single week for simplicity
      const week: WeekPlan = {
        weekNumber: 1,
        startDate: addDays(today, -7),
        endDate: addDays(today, 7),
        trainingBlock: 'build',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 40,
        sessions: allSessions,
      };

      return {
        ...planBase,
        weeks: [week],
      };
    });
};

/**
 * Generate a plan that explicitly has key workouts on specific days within
 * the suggestion window, to test conflict avoidance.
 */
const arbitraryPlanWithKeyWorkoutsInWindow = (
  today: string
): fc.Arbitrary<{ plan: TrainingPlan; keyWorkoutDays: string[] }> => {
  // Choose which days in [today+1, today+3] will have key workouts
  return fc
    .record({
      id: fc.uuid(),
      raceDate: fc.constant(addDays(today, 60)),
      startDate: fc.constant(addDays(today, -30)),
      createdAt: fc.constant(new Date().toISOString()),
      lastModifiedAt: fc.constant(new Date().toISOString()),
      version: fc.constant(1),
      // For each of the 3 days, decide if it has a key workout
      day1HasKey: fc.boolean(),
      day2HasKey: fc.boolean(),
      day3HasKey: fc.boolean(),
      // Generate key workout sessions for days that have them
      day1Session: arbitrarySessionOnDate(addDays(today, 1), arbitraryKeyWorkoutType()),
      day2Session: arbitrarySessionOnDate(addDays(today, 2), arbitraryKeyWorkoutType()),
      day3Session: arbitrarySessionOnDate(addDays(today, 3), arbitraryKeyWorkoutType()),
    })
    .map((data) => {
      const {
        day1HasKey,
        day2HasKey,
        day3HasKey,
        day1Session,
        day2Session,
        day3Session,
        ...planBase
      } = data;

      const sessions: Session[] = [];
      const keyWorkoutDays: string[] = [];

      if (day1HasKey) {
        sessions.push(day1Session);
        keyWorkoutDays.push(addDays(today, 1));
      }
      if (day2HasKey) {
        sessions.push(day2Session);
        keyWorkoutDays.push(addDays(today, 2));
      }
      if (day3HasKey) {
        sessions.push(day3Session);
        keyWorkoutDays.push(addDays(today, 3));
      }

      const week: WeekPlan = {
        weekNumber: 1,
        startDate: addDays(today, -7),
        endDate: addDays(today, 7),
        trainingBlock: 'build',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 40,
        sessions,
      };

      const plan: TrainingPlan = {
        ...planBase,
        weeks: [week],
      };

      return { plan, keyWorkoutDays };
    });
};

// Feature: training-lifecycle-management, Property 10: Reschedule suggestions are within 3 days and conflict-free
describe(
  'Feature: training-lifecycle-management, Property 10: Reschedule suggestions are within 3 days and conflict-free',
  { timeout: 120000 },
  () => {
    test.prop(
      [arbitraryISODate(), arbitraryPlanWithSessions(addDays('2026-06-15', 0))],
      { numRuns: 100 }
    )(
      'all suggestions have dates within [today+1, today+3]',
      (today, plan) => {
        // Create a missed key workout for today
        const missedSession: Session = {
          id: 'missed-1',
          type: 'interval',
          title: 'Missed Interval',
          durationMinutes: 45,
          isCompleted: false,
          originalDate: today,
          scheduledDate: today,
          weekNumber: 1,
          trainingBlock: 'build',
        };

        const suggestions = generateRescheduleSuggestions(missedSession, plan, today);

        // All suggestions must be within [today+1, today+3]
        const minDate = addDays(today, 1);
        const maxDate = addDays(today, 3);

        for (const suggestion of suggestions) {
          expect(suggestion.date >= minDate).toBe(true);
          expect(suggestion.date <= maxDate).toBe(true);
        }
      }
    );

    test.prop(
      [
        arbitraryISODate().map((d) => {
          // Ensure the date is within a reasonable range for plan generation
          return d;
        }),
      ],
      { numRuns: 100 }
    )(
      'suggestions never fall on days with existing key workouts',
      (today) => {
        // Generate a plan with known key workout placements
        const keyWorkoutDays: string[] = [];
        const sessions: Session[] = [];

        // Place key workouts on day+1 and day+3
        const day1 = addDays(today, 1);
        const day3 = addDays(today, 3);
        keyWorkoutDays.push(day1, day3);

        sessions.push({
          id: 'key-1',
          type: 'long_run',
          title: 'Long Run',
          durationMinutes: 90,
          isCompleted: false,
          originalDate: day1,
          scheduledDate: day1,
          weekNumber: 1,
          trainingBlock: 'build',
        });

        sessions.push({
          id: 'key-2',
          type: 'tempo',
          title: 'Tempo Run',
          durationMinutes: 45,
          isCompleted: false,
          originalDate: day3,
          scheduledDate: day3,
          weekNumber: 1,
          trainingBlock: 'build',
        });

        const plan: TrainingPlan = {
          id: 'plan-1',
          raceDate: addDays(today, 60),
          startDate: addDays(today, -30),
          weeks: [
            {
              weekNumber: 1,
              startDate: addDays(today, -7),
              endDate: addDays(today, 7),
              trainingBlock: 'build',
              isRecoveryWeek: false,
              isLimitedPeriod: false,
              targetVolumeKm: 40,
              sessions,
            },
          ],
          createdAt: new Date().toISOString(),
          lastModifiedAt: new Date().toISOString(),
          version: 1,
        };

        const missedSession: Session = {
          id: 'missed-1',
          type: 'interval',
          title: 'Missed Interval',
          durationMinutes: 45,
          isCompleted: false,
          originalDate: today,
          scheduledDate: today,
          weekNumber: 1,
          trainingBlock: 'build',
        };

        const suggestions = generateRescheduleSuggestions(missedSession, plan, today);

        // No suggestion should be on a day with a key workout
        for (const suggestion of suggestions) {
          expect(keyWorkoutDays).not.toContain(suggestion.date);
        }

        // Specifically, day+2 should be the only suggestion since day+1 and day+3 have key workouts
        if (suggestions.length > 0) {
          const day2 = addDays(today, 2);
          expect(suggestions.every((s) => s.date === day2)).toBe(true);
        }
      }
    );

    test.prop(
      [arbitraryISODate()],
      { numRuns: 100 }
    )(
      'suggestions from arbitrary plans with key workouts in window are conflict-free',
      (today) => {
        // Use the generator that places key workouts in the window
        // We'll manually construct the scenario inline for determinism
        const fc_run = fc.sample(arbitraryPlanWithKeyWorkoutsInWindow(today), 1)[0];
        const { plan, keyWorkoutDays } = fc_run;

        const missedSession: Session = {
          id: 'missed-1',
          type: 'threshold',
          title: 'Missed Threshold',
          durationMinutes: 40,
          isCompleted: false,
          originalDate: today,
          scheduledDate: today,
          weekNumber: 1,
          trainingBlock: 'build',
        };

        const suggestions = generateRescheduleSuggestions(missedSession, plan, today);

        // Verify all suggestions are within range
        const minDate = addDays(today, 1);
        const maxDate = addDays(today, 3);

        for (const suggestion of suggestions) {
          // Date within range
          expect(suggestion.date >= minDate).toBe(true);
          expect(suggestion.date <= maxDate).toBe(true);

          // No conflict with key workouts
          expect(keyWorkoutDays).not.toContain(suggestion.date);
        }
      }
    );

    test.prop(
      [
        arbitraryISODate(),
        fc.record({
          id: fc.uuid(),
          raceDate: fc.constant('2026-12-31'),
          startDate: fc.constant('2026-01-01'),
          createdAt: fc.constant(new Date().toISOString()),
          lastModifiedAt: fc.constant(new Date().toISOString()),
          version: fc.constant(1),
        }),
      ],
      { numRuns: 100 }
    )(
      'empty plan produces suggestions for all 3 days (no conflicts possible)',
      (today, planBase) => {
        const plan: TrainingPlan = {
          ...planBase,
          weeks: [
            {
              weekNumber: 1,
              startDate: addDays(today, -7),
              endDate: addDays(today, 7),
              trainingBlock: 'build',
              isRecoveryWeek: false,
              isLimitedPeriod: false,
              targetVolumeKm: 40,
              sessions: [], // No sessions at all
            },
          ],
        };

        const missedSession: Session = {
          id: 'missed-1',
          type: 'long_run',
          title: 'Missed Long Run',
          durationMinutes: 90,
          isCompleted: false,
          originalDate: today,
          scheduledDate: today,
          weekNumber: 1,
          trainingBlock: 'build',
        };

        const suggestions = generateRescheduleSuggestions(missedSession, plan, today);

        // With no sessions in the plan, all 3 days should be suggested
        expect(suggestions).toHaveLength(3);

        const expectedDates = [addDays(today, 1), addDays(today, 2), addDays(today, 3)];
        expect(suggestions.map((s) => s.date)).toEqual(expectedDates);

        // All should have 'none' conflict level
        for (const suggestion of suggestions) {
          expect(suggestion.conflictLevel).toBe('none');
        }
      }
    );

    // **Validates: Requirements 4.1, 4.2, 4.5**
  }
);
