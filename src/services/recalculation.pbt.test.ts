import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { planReducer } from '../context/PlanContext';
import type {
  PlanState,
  TrainingPlan,
  Session,
  WeekPlan,
  SessionType,
  TrainingBlock,
  PlanEntry,
} from '../types/index';

// Feature: training-lifecycle-management, Property 15: Recalculation preserves completed sessions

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
    'strength',
    'race',
    'rest'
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

const arbitrarySession = (weekNumber: number, block: TrainingBlock, completed: boolean): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitrarySessionType(),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 15, max: 180 }),
    estimatedDistanceKm: fc.option(fc.double({ min: 1, max: 42, noNaN: true, noDefaultInfinity: true }), { nil: undefined }),
    isCompleted: fc.constant(completed),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.constant(weekNumber),
    trainingBlock: fc.constant(block),
  });

/**
 * Generates a WeekPlan with a mix of completed and incomplete sessions.
 * Ensures at least one completed session exists in the plan.
 */
const arbitraryWeekPlanWithCompletedSessions = (weekNumber: number): fc.Arbitrary<WeekPlan> =>
  arbitraryTrainingBlock().chain((block) =>
    fc.record({
      weekNumber: fc.constant(weekNumber),
      startDate: arbitraryISODate(),
      endDate: arbitraryISODate(),
      trainingBlock: fc.constant(block),
      isRecoveryWeek: fc.boolean(),
      isLimitedPeriod: fc.constant(false),
      targetVolumeKm: fc.double({ min: 20, max: 100, noNaN: true, noDefaultInfinity: true }),
      sessions: fc.tuple(
        // At least one completed session
        arbitrarySession(weekNumber, block, true),
        // Additional sessions (mix of completed and not)
        ...Array.from({ length: 3 }, () =>
          fc.oneof(
            arbitrarySession(weekNumber, block, true),
            arbitrarySession(weekNumber, block, false)
          )
        )
      ).map((sessions) => sessions as Session[]),
    })
  );

/**
 * Generates a TrainingPlan that has a taper block and some completed sessions.
 * This ensures we can verify both completed session preservation and taper timing preservation.
 */
const arbitraryTrainingPlanWithCompletedSessions = (): fc.Arbitrary<TrainingPlan> =>
  fc.integer({ min: 3, max: 6 }).chain((numWeeks) => {
    // Ensure the last week is always a taper block for testing taper preservation
    const weekArbitraries = Array.from({ length: numWeeks }, (_, i) =>
      arbitraryWeekPlanWithCompletedSessions(i + 1)
    );

    return fc.tuple(...weekArbitraries).chain((weeks) => {
      // Force the last week to be taper block
      const weeksWithTaper = (weeks as WeekPlan[]).map((w, i) =>
        i === (weeks as WeekPlan[]).length - 1
          ? { ...w, trainingBlock: 'taper' as TrainingBlock, sessions: w.sessions.map(s => ({ ...s, trainingBlock: 'taper' as TrainingBlock })) }
          : w
      );

      return fc.record({
        id: fc.uuid(),
        raceDate: fc.constant('2026-09-19'),
        startDate: fc.constant('2026-05-12'),
        weeks: fc.constant(weeksWithTaper),
        createdAt: fc.constant(new Date().toISOString()),
        lastModifiedAt: fc.constant(new Date().toISOString()),
        version: fc.integer({ min: 1, max: 5 }),
      });
    });
  });

/**
 * Creates a PlanState with a loaded plan for testing reducer operations.
 */
function stateWithPlan(plan: TrainingPlan): PlanState {
  const entry: PlanEntry = {
    plan,
    category: 'running',
    label: 'Test Plan',
    isVisible: true,
    isActive: true,
  };
  return {
    plans: [entry],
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
    surveys: [],
    weeklyNotes: [],
    healthEntries: [],
    adjustments: [],
    undoStack: { entries: [], maxSize: 10 },
    injuryMode: { isActive: false },
    weightTrackingEnabled: false,
  };
}

describe('Property 15: Recalculation preserves completed sessions', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryTrainingPlanWithCompletedSessions()],
    { numRuns: 100 }
  )(
    'dispatching RECALCULATE_PLAN preserves all completed sessions and their data unchanged',
    (plan) => {
      const state = stateWithPlan(plan);

      // Collect all completed sessions before recalculation
      const completedSessionsBefore = plan.weeks
        .flatMap((w) => w.sessions)
        .filter((s) => s.isCompleted);

      // There should be at least one completed session (guaranteed by generator)
      expect(completedSessionsBefore.length).toBeGreaterThan(0);

      // Dispatch RECALCULATE_PLAN
      const newState = planReducer(state, { type: 'RECALCULATE_PLAN' });

      // Collect all completed sessions after recalculation
      const completedSessionsAfter = newState.plan!.weeks
        .flatMap((w) => w.sessions)
        .filter((s) => s.isCompleted);

      // Same number of completed sessions
      expect(completedSessionsAfter.length).toBe(completedSessionsBefore.length);

      // Each completed session should be preserved with all data unchanged
      for (const beforeSession of completedSessionsBefore) {
        const afterSession = completedSessionsAfter.find((s) => s.id === beforeSession.id);
        expect(afterSession).toBeDefined();
        expect(afterSession!.id).toBe(beforeSession.id);
        expect(afterSession!.type).toBe(beforeSession.type);
        expect(afterSession!.title).toBe(beforeSession.title);
        expect(afterSession!.durationMinutes).toBe(beforeSession.durationMinutes);
        expect(afterSession!.isCompleted).toBe(true);
        expect(afterSession!.originalDate).toBe(beforeSession.originalDate);
        expect(afterSession!.scheduledDate).toBe(beforeSession.scheduledDate);
        expect(afterSession!.weekNumber).toBe(beforeSession.weekNumber);
        expect(afterSession!.trainingBlock).toBe(beforeSession.trainingBlock);
        expect(afterSession!.estimatedDistanceKm).toBe(beforeSession.estimatedDistanceKm);
      }
    }
  );

  test.prop(
    [arbitraryTrainingPlanWithCompletedSessions()],
    { numRuns: 100 }
  )(
    'dispatching RECALCULATE_PLAN preserves raceDate unchanged',
    (plan) => {
      const state = stateWithPlan(plan);
      const raceDateBefore = plan.raceDate;

      // Dispatch RECALCULATE_PLAN
      const newState = planReducer(state, { type: 'RECALCULATE_PLAN' });

      // raceDate should be preserved
      expect(newState.plan!.raceDate).toBe(raceDateBefore);
    }
  );

  test.prop(
    [arbitraryTrainingPlanWithCompletedSessions()],
    { numRuns: 100 }
  )(
    'dispatching RECALCULATE_PLAN preserves taper block timing unchanged',
    (plan) => {
      const state = stateWithPlan(plan);

      // Collect taper weeks before recalculation
      const taperWeeksBefore = plan.weeks.filter((w) => w.trainingBlock === 'taper');

      // Dispatch RECALCULATE_PLAN
      const newState = planReducer(state, { type: 'RECALCULATE_PLAN' });

      // Collect taper weeks after recalculation
      const taperWeeksAfter = newState.plan!.weeks.filter((w) => w.trainingBlock === 'taper');

      // Same number of taper weeks
      expect(taperWeeksAfter.length).toBe(taperWeeksBefore.length);

      // Each taper week should have the same timing
      for (let i = 0; i < taperWeeksBefore.length; i++) {
        expect(taperWeeksAfter[i].weekNumber).toBe(taperWeeksBefore[i].weekNumber);
        expect(taperWeeksAfter[i].startDate).toBe(taperWeeksBefore[i].startDate);
        expect(taperWeeksAfter[i].endDate).toBe(taperWeeksBefore[i].endDate);
        expect(taperWeeksAfter[i].trainingBlock).toBe('taper');
      }
    }
  );

  // **Validates: Requirements 7.2, 7.3**
});
