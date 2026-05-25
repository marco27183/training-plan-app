import { render, screen } from '@testing-library/react';
import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { RunningDetail } from './RunningDetail';
import { SwimDetail } from './SwimDetail';
import { StrengthDetail } from './StrengthDetail';
import { PlanProvider } from '../context/PlanContext';
import type { Session, SessionType, TrainingBlock, PaceTarget, IntervalStep } from '../types/index';

// Feature: half-marathon-training-planner, Property 29: Session detail completeness

// === Arbitrary Generators ===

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

const arbitraryPaceTarget = (): fc.Arbitrary<PaceTarget> =>
  fc.record({
    minPaceSecondsPerKm: fc.integer({ min: 200, max: 320 }),
    maxPaceSecondsPerKm: fc.integer({ min: 200, max: 320 }),
  }).map((pt) => ({
    minPaceSecondsPerKm: Math.min(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
    maxPaceSecondsPerKm: Math.max(pt.minPaceSecondsPerKm, pt.maxPaceSecondsPerKm),
  }));

const arbitraryRunningSessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom('easy_run', 'long_run', 'tempo', 'threshold', 'recovery_run');

/**
 * Generates a running session (non-interval) with pace targets, estimated distance, and duration.
 */
const arbitraryRunningSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitraryRunningSessionType(),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 20, max: 180 }),
    estimatedDistanceKm: fc.double({ min: 3, max: 30, noNaN: true }),
    paceTarget: arbitraryPaceTarget(),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  }).map((s) => ({
    ...s,
    estimatedDistanceKm: Math.round(s.estimatedDistanceKm * 10) / 10,
  }));

/**
 * Generates an interval session with steps including work and rest.
 */
const arbitraryIntervalSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: fc.constant('interval' as SessionType),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 30, max: 90 }),
    estimatedDistanceKm: fc.double({ min: 5, max: 20, noNaN: true }),
    paceTarget: arbitraryPaceTarget(),
    steps: fc.tuple(
      fc.record({
        type: fc.constant('work' as const),
        repetitions: fc.integer({ min: 4, max: 10 }),
        distanceMeters: fc.integer({ min: 400, max: 1600 }),
        paceTarget: arbitraryPaceTarget(),
      }),
      fc.record({
        type: fc.constant('rest' as const),
        durationSeconds: fc.integer({ min: 60, max: 120 }),
      })
    ).map(([work, rest]): IntervalStep[] => [work, rest]),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  }).map((s) => ({
    ...s,
    estimatedDistanceKm: Math.round(s.estimatedDistanceKm * 10) / 10,
  }));

/**
 * Generates a swim session with type, duration, and description.
 */
const arbitrarySwimSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: fc.constant('swim' as SessionType),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    description: fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 40, max: 50 }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

/**
 * Generates a strength session with type, duration, and description.
 */
const arbitraryStrengthSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: fc.constant('strength' as SessionType),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    description: fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 30, max: 45 }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

// === Property Tests ===

// Feature: half-marathon-training-planner, Property 29: Session detail completeness
describe('Property 29: Session detail completeness', { timeout: 120000 }, () => {
  // (a) Running sessions: pace targets, estimated distance, and total duration
  test.prop([arbitraryRunningSession()], { numRuns: 100 })(
    'running session detail includes pace targets, estimated distance, and total duration',
    (session) => {
      const { container } = render(
        <PlanProvider>
          <RunningDetail session={session} />
        </PlanProvider>
      );
      const text = container.textContent || '';

      // Should display duration
      expect(text).toContain(`${session.durationMinutes} min`);

      // Should display estimated distance
      expect(text).toContain(`${session.estimatedDistanceKm!.toFixed(1)} km`);

      // Should display pace target (formatted as M:SS)
      expect(text).toContain('/km');
    }
  );

  // (b) Interval sessions: additionally repetition count, per-rep distance/duration, and rest duration
  test.prop([arbitraryIntervalSession()], { numRuns: 100 })(
    'interval session detail includes repetition count, per-rep distance/duration, rest duration, pace targets, estimated distance, and total duration',
    (session) => {
      const { container } = render(
        <PlanProvider>
          <RunningDetail session={session} />
        </PlanProvider>
      );
      const text = container.textContent || '';

      // Should display duration
      expect(text).toContain(`${session.durationMinutes} min`);

      // Should display estimated distance
      expect(text).toContain(`${session.estimatedDistanceKm!.toFixed(1)} km`);

      // Should display pace target
      expect(text).toContain('/km');

      // Should display interval structure
      const workStep = session.steps!.find((s) => s.type === 'work')!;
      const restStep = session.steps!.find((s) => s.type === 'rest')!;

      // Repetition count
      expect(text).toContain(`${workStep.repetitions}`);

      // Per-rep distance
      if (workStep.distanceMeters) {
        expect(text).toContain(`${workStep.distanceMeters}m`);
      }

      // Rest duration
      expect(text).toContain(`${restStep.durationSeconds}s`);
    }
  );

  // (c) Swim sessions: session type, duration, and description/notes
  test.prop([arbitrarySwimSession()], { numRuns: 100 })(
    'swim session detail includes session type, duration, and description/notes',
    (session) => {
      const { container } = render(<SwimDetail session={session} />);
      const text = container.textContent || '';

      // Should display session type
      expect(text).toContain('Swim');

      // Should display duration
      expect(text).toContain(`${session.durationMinutes} min`);

      // Should display description/notes
      expect(text).toContain(session.description!);
    }
  );

  // (c) Strength sessions: session type, duration, and description/notes
  test.prop([arbitraryStrengthSession()], { numRuns: 100 })(
    'strength session detail includes session type, duration, and description/notes',
    (session) => {
      const { container } = render(<StrengthDetail session={session} />);
      const text = container.textContent || '';

      // Should display session type
      expect(text).toContain('Strength');

      // Should display duration
      expect(text).toContain(`${session.durationMinutes} min`);

      // Should display description/notes
      expect(text).toContain(session.description!);
    }
  );

  // **Validates: Requirements 11.3, 11.4, 11.5, 11.6**
});
