import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { createIndexedDBStorageService } from './storage';
import type {
  TrainingPlan,
  Session,
  WeekPlan,
  SessionType,
  TrainingBlock,
  PaceTarget,
  IntervalStep,
} from '../types/index';

// Feature: half-marathon-training-planner, Property 1: Persistence round-trip

/**
 * Arbitrary generators for valid TrainingPlan objects with all possible
 * combinations of completion states, moved dates, and modifications.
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

const arbitraryPaceTarget = (): fc.Arbitrary<PaceTarget> =>
  fc.record({
    minPaceSecondsPerKm: fc.integer({ min: 200, max: 360 }),
    maxPaceSecondsPerKm: fc.integer({ min: 200, max: 360 }),
  }).map((pt) => ({
    minPaceSecondsPerKm: Math.min(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
    maxPaceSecondsPerKm: Math.max(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
  }));

const arbitraryIntervalStep = (): fc.Arbitrary<IntervalStep> =>
  fc.record({
    type: fc.constantFrom('work', 'rest') as fc.Arbitrary<'work' | 'rest'>,
    durationSeconds: fc.option(fc.integer({ min: 30, max: 600 }), { nil: undefined }),
    distanceMeters: fc.option(fc.integer({ min: 100, max: 2000 }), { nil: undefined }),
    paceTarget: fc.option(arbitraryPaceTarget(), { nil: undefined }),
    repetitions: fc.option(fc.integer({ min: 1, max: 12 }), { nil: undefined }),
  });

const arbitraryISODate = (): fc.Arbitrary<string> => {
  // Generate dates as year-month-day components to avoid invalid Date issues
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
    title: fc.string({ minLength: 1, maxLength: 50 }).filter((s) => s.trim().length > 0),
    description: fc.option(fc.string({ minLength: 0, maxLength: 200 }), { nil: undefined }),
    durationMinutes: fc.integer({ min: 15, max: 180 }),
    estimatedDistanceKm: fc.option(fc.double({ min: 1, max: 30, noNaN: true }), { nil: undefined }),
    paceTarget: fc.option(arbitraryPaceTarget(), { nil: undefined }),
    steps: fc.option(fc.array(arbitraryIntervalStep(), { minLength: 1, maxLength: 6 }), { nil: undefined }),
    strides: fc.option(
      fc.record({
        count: fc.integer({ min: 4, max: 8 }),
        distanceMeters: fc.integer({ min: 80, max: 100 }),
      }),
      { nil: undefined }
    ),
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

// Feature: half-marathon-training-planner, Property 1: Persistence round-trip
describe('Property 1: Persistence round-trip', { timeout: 120000 }, () => {
  test.prop([arbitraryTrainingPlan()], { numRuns: 100 })(
    'for any valid TrainingPlan, serializing to IndexedDB and deserializing should produce a deeply equal object',
    async (plan) => {
      // Use a consistent plan ID so each iteration overwrites the previous one
      // This avoids the overhead of deleting/recreating the database
      const planWithFixedId = { ...plan, id: 'pbt-roundtrip-test' };

      const storage = createIndexedDBStorageService();
      await storage.savePlan(planWithFixedId);
      const loaded = await storage.getPlan();
      expect(loaded).toEqual(planWithFixedId);
    }
  );

  // **Validates: Requirements 2.1, 2.2, 2.3**
});
