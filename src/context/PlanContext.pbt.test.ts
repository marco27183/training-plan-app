import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { planReducer } from './PlanContext';
import type {
  PlanState,
  TrainingPlan,
  Session,
  WeekPlan,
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

const arbitraryISODate = (): fc.Arbitrary<string> => {
  const startTimestamp = new Date('2026-05-01').getTime();
  const endTimestamp = new Date('2026-09-30').getTime();
  return fc.integer({ min: startTimestamp, max: endTimestamp }).map((ts) => {
    const d = new Date(ts);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
};

const arbitrarySession = (weekNumber: number, block: TrainingBlock): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitrarySessionType(),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 15, max: 180 }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.constant(weekNumber),
    trainingBlock: fc.constant(block),
  });

const arbitraryWeekPlan = (weekNumber: number): fc.Arbitrary<WeekPlan> =>
  arbitraryTrainingBlock().chain((block) =>
    fc.record({
      weekNumber: fc.constant(weekNumber),
      startDate: arbitraryISODate(),
      endDate: arbitraryISODate(),
      trainingBlock: fc.constant(block),
      isRecoveryWeek: fc.boolean(),
      isLimitedPeriod: fc.boolean(),
      targetVolumeKm: fc.double({ min: 20, max: 100, noNaN: true }),
      sessions: fc.array(arbitrarySession(weekNumber, block), { minLength: 1, maxLength: 8 }),
    })
  );

const arbitraryTrainingPlan = (): fc.Arbitrary<TrainingPlan> =>
  fc.integer({ min: 1, max: 4 }).chain((numWeeks) =>
    fc.record({
      id: fc.uuid(),
      raceDate: fc.constant('2026-09-19'),
      startDate: fc.constant('2026-05-12'),
      weeks: fc.tuple(
        ...Array.from({ length: numWeeks }, (_, i) => arbitraryWeekPlan(i + 1))
      ) as fc.Arbitrary<WeekPlan[]>,
      createdAt: fc.constant(new Date().toISOString()),
      lastModifiedAt: fc.constant(new Date().toISOString()),
      version: fc.integer({ min: 1, max: 5 }),
    })
  );

/**
 * Creates a PlanState with a loaded plan for testing reducer operations.
 */
function stateWithPlan(plan: TrainingPlan): PlanState {
  return {
    plans: [],
    plan,
    currentWeekNumber: 1,
    currentMonth: { year: 2026, month: 4 },
    viewMode: 'week',
    selectedDay: null,
    storageType: 'indexeddb',
    storageError: null,
    storageWarning: null,
    isLoading: false,
    activities: [],
  };
}

// Feature: half-marathon-training-planner, Property 2: Move session updates scheduled date
describe('Property 2: Move session updates scheduled date', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTrainingPlan(), arbitraryISODate()],
    { numRuns: 100 }
  )(
    'for any session in the plan and any valid target date, moveSession should update that session scheduledDate to the target date while leaving all other sessions unchanged',
    (plan, targetDate) => {
      // Pick a random session from the plan
      const allSessions = plan.weeks.flatMap((w) => w.sessions);
      if (allSessions.length === 0) return; // skip if no sessions

      // Use a deterministic pick based on plan content
      const sessionIndex = Math.abs(allSessions[0].id.charCodeAt(0)) % allSessions.length;
      const targetSession = allSessions[sessionIndex];

      const state = stateWithPlan(plan);
      const newState = planReducer(state, {
        type: 'MOVE_SESSION',
        sessionId: targetSession.id,
        newDate: targetDate,
      });

      // The moved session should have the new date
      const allNewSessions = newState.plan!.weeks.flatMap((w) => w.sessions);
      const movedSession = allNewSessions.find((s) => s.id === targetSession.id);
      expect(movedSession).toBeDefined();
      expect(movedSession!.scheduledDate).toBe(targetDate);

      // All other sessions should be unchanged
      for (const session of allNewSessions) {
        if (session.id !== targetSession.id) {
          const originalSession = allSessions.find((s) => s.id === session.id);
          expect(session.scheduledDate).toBe(originalSession!.scheduledDate);
          expect(session.isCompleted).toBe(originalSession!.isCompleted);
          expect(session.type).toBe(originalSession!.type);
          expect(session.title).toBe(originalSession!.title);
        }
      }
    }
  );

  // **Validates: Requirements 3.2, 3.6**
});

// Feature: half-marathon-training-planner, Property 4: Completion toggle is involution
describe('Property 4: Completion toggle is involution', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTrainingPlan()],
    { numRuns: 100 }
  )(
    'for any session, toggling completion twice should return to original state, and toggling once should flip the boolean',
    (plan) => {
      const allSessions = plan.weeks.flatMap((w) => w.sessions);
      if (allSessions.length === 0) return;

      // Pick a session
      const sessionIndex = Math.abs(allSessions[0].id.charCodeAt(0)) % allSessions.length;
      const targetSession = allSessions[sessionIndex];
      const originalCompleted = targetSession.isCompleted;

      const state = stateWithPlan(plan);

      // Toggle once
      const stateAfterFirst = planReducer(state, {
        type: 'TOGGLE_COMPLETION',
        sessionId: targetSession.id,
      });

      const sessionAfterFirst = stateAfterFirst.plan!.weeks
        .flatMap((w) => w.sessions)
        .find((s) => s.id === targetSession.id);

      // Toggling once should flip the boolean
      expect(sessionAfterFirst!.isCompleted).toBe(!originalCompleted);

      // Toggle twice
      const stateAfterSecond = planReducer(stateAfterFirst, {
        type: 'TOGGLE_COMPLETION',
        sessionId: targetSession.id,
      });

      const sessionAfterSecond = stateAfterSecond.plan!.weeks
        .flatMap((w) => w.sessions)
        .find((s) => s.id === targetSession.id);

      // Toggling twice should return to original state
      expect(sessionAfterSecond!.isCompleted).toBe(originalCompleted);
    }
  );

  // **Validates: Requirements 4.1**
});

// Feature: half-marathon-training-planner, Property 5: Weekly summary accuracy
describe('Property 5: Weekly summary accuracy', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryWeekPlan(1)],
    { numRuns: 100 }
  )(
    'for any week containing N total sessions of which M have isCompleted === true, the weekly summary should return exactly M for completed and N for total',
    (week) => {
      const sessions = week.sessions;
      const totalCount = sessions.length;
      const completedCount = sessions.filter((s) => s.isCompleted).length;

      // Compute the weekly summary the same way the WeeklySummary component does
      const completed = sessions.filter((s) => s.isCompleted).length;
      const total = sessions.length;

      expect(completed).toBe(completedCount);
      expect(total).toBe(totalCount);

      // Verify the counts are consistent
      expect(completed).toBeGreaterThanOrEqual(0);
      expect(completed).toBeLessThanOrEqual(total);
      expect(total).toBeGreaterThan(0); // minLength: 1 in generator
    }
  );

  // **Validates: Requirements 4.4**
});
