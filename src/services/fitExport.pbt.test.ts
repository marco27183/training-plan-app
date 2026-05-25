import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { fitExportService } from './fitExport';
import { Decoder, Stream } from '@garmin/fitsdk';
import type { Session, SessionType, TrainingBlock, PaceTarget, IntervalStep } from '../types/index';

// Feature: half-marathon-training-planner, Property 7: FIT export preserves workout structure
// Feature: half-marathon-training-planner, Property 8: Export availability matches session type

/**
 * Arbitrary generators for valid Session objects used in FIT export testing.
 */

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

/**
 * Generate a valid interval session with structured work + rest steps.
 */
const arbitraryIntervalSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 30, max: 90 }),
    estimatedDistanceKm: fc.option(fc.double({ min: 3, max: 20, noNaN: true }), { nil: undefined }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
    workDistanceMeters: fc.integer({ min: 400, max: 1600 }),
    workDurationSeconds: fc.integer({ min: 60, max: 600 }),
    restDurationSeconds: fc.integer({ min: 60, max: 120 }),
    repetitions: fc.integer({ min: 2, max: 10 }),
    paceTarget: arbitraryPaceTarget(),
  }).map((data) => {
    const { workDistanceMeters, workDurationSeconds, restDurationSeconds, repetitions, paceTarget, ...sessionBase } = data;
    // Randomly choose distance-based or time-based work step
    const useDistance = workDistanceMeters % 2 === 0;
    const workStep: IntervalStep = {
      type: 'work',
      ...(useDistance ? { distanceMeters: workDistanceMeters } : { durationSeconds: workDurationSeconds }),
      paceTarget,
      repetitions,
    };
    const restStep: IntervalStep = {
      type: 'rest',
      durationSeconds: restDurationSeconds,
    };
    return {
      ...sessionBase,
      type: 'interval' as SessionType,
      paceTarget,
      steps: [workStep, restStep],
    };
  });

/**
 * Generate a valid tempo or threshold session.
 */
const arbitraryTempoSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: fc.constantFrom('tempo', 'threshold') as fc.Arbitrary<SessionType>,
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 15, max: 60 }),
    estimatedDistanceKm: fc.option(fc.double({ min: 3, max: 15, noNaN: true }), { nil: undefined }),
    paceTarget: arbitraryPaceTarget(),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

/**
 * Generate a valid easy_run or long_run session with optional pace target.
 */
const arbitraryEasyRunSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: fc.constantFrom('easy_run', 'long_run') as fc.Arbitrary<SessionType>,
    title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
    durationMinutes: fc.integer({ min: 20, max: 150 }),
    estimatedDistanceKm: fc.option(fc.double({ min: 3, max: 25, noNaN: true }), { nil: undefined }),
    paceTarget: fc.option(arbitraryPaceTarget(), { nil: undefined }),
    isCompleted: fc.boolean(),
    originalDate: arbitraryISODate(),
    scheduledDate: arbitraryISODate(),
    weekNumber: fc.integer({ min: 1, max: 19 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

/**
 * Generate any running session (interval, tempo, threshold, easy_run, long_run).
 */
const arbitraryRunningSession = (): fc.Arbitrary<Session> =>
  fc.oneof(
    arbitraryIntervalSession(),
    arbitraryTempoSession(),
    arbitraryEasyRunSession()
  );

/**
 * Generate any session type (including non-exportable swim/strength).
 */
const arbitraryAnySession = (): fc.Arbitrary<Session> =>
  fc.oneof(
    arbitraryRunningSession(),
    // Non-exportable session types
    fc.record({
      id: fc.uuid(),
      type: fc.constantFrom('swim', 'strength', 'recovery_run') as fc.Arbitrary<SessionType>,
      title: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0),
      durationMinutes: fc.integer({ min: 20, max: 60 }),
      isCompleted: fc.boolean(),
      originalDate: arbitraryISODate(),
      scheduledDate: arbitraryISODate(),
      weekNumber: fc.integer({ min: 1, max: 19 }),
      trainingBlock: arbitraryTrainingBlock(),
    })
  );

// Feature: half-marathon-training-planner, Property 7: FIT export preserves workout structure
describe('Property 7: FIT export preserves workout structure', { timeout: 120000 }, () => {
  test.prop([arbitraryIntervalSession()], { numRuns: 100 })(
    'interval sessions: exported FIT contains work + rest + repeat steps with matching structure',
    (session) => {
      const data = fitExportService.exportWorkout(session);
      expect(data).toBeInstanceOf(Uint8Array);
      expect(data.length).toBeGreaterThan(0);

      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      expect(decoder.isFIT()).toBe(true);
      expect(decoder.checkIntegrity()).toBe(true);

      const { messages } = decoder.read();

      // Should have workout message with 3 valid steps (work + rest + repeat)
      expect(messages.workoutMesgs).toHaveLength(1);
      expect(messages.workoutMesgs[0].numValidSteps).toBe(3);
      expect(messages.workoutStepMesgs).toHaveLength(3);

      // Work step
      const workStep = messages.workoutStepMesgs[0];
      expect(workStep.intensity).toBe('active');
      expect(workStep.targetType).toBe('speed');

      const inputWorkStep = session.steps!.find((s) => s.type === 'work')!;
      if (inputWorkStep.distanceMeters) {
        expect(workStep.durationType).toBe('distance');
      } else if (inputWorkStep.durationSeconds) {
        expect(workStep.durationType).toBe('time');
      }

      // Verify pace targets are encoded correctly as mm/s (1000000 / paceSecondsPerKm)
      if (inputWorkStep.paceTarget) {
        const expectedLowSpeed = Math.round(1000000 / inputWorkStep.paceTarget.maxPaceSecondsPerKm);
        const expectedHighSpeed = Math.round(1000000 / inputWorkStep.paceTarget.minPaceSecondsPerKm);
        expect(workStep.customTargetValueLow).toBe(expectedLowSpeed);
        expect(workStep.customTargetValueHigh).toBe(expectedHighSpeed);
      }

      // Rest step
      const restStep = messages.workoutStepMesgs[1];
      expect(restStep.intensity).toBe('rest');
      expect(restStep.targetType).toBe('open');

      const inputRestStep = session.steps!.find((s) => s.type === 'rest')!;
      if (inputRestStep.durationSeconds) {
        expect(restStep.durationType).toBe('time');
      }

      // Repeat step
      const repeatStep = messages.workoutStepMesgs[2];
      expect(repeatStep.durationType).toBe('repeatUntilStepsCmplt');
      expect(repeatStep.durationValue).toBe(0); // repeats back to step 0

      // Repetition count is stored in customTargetValueLow
      const expectedReps = inputWorkStep.repetitions ?? 1;
      expect(repeatStep.customTargetValueLow).toBe(expectedReps);
    }
  );

  test.prop([arbitraryTempoSession()], { numRuns: 100 })(
    'tempo/threshold sessions: exported FIT contains single step with duration and pace target',
    (session) => {
      const data = fitExportService.exportWorkout(session);
      expect(data).toBeInstanceOf(Uint8Array);
      expect(data.length).toBeGreaterThan(0);

      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      expect(decoder.isFIT()).toBe(true);
      expect(decoder.checkIntegrity()).toBe(true);

      const { messages } = decoder.read();

      // Should have 1 workout step
      expect(messages.workoutMesgs).toHaveLength(1);
      expect(messages.workoutMesgs[0].numValidSteps).toBe(1);
      expect(messages.workoutStepMesgs).toHaveLength(1);

      const step = messages.workoutStepMesgs[0];
      expect(step.durationType).toBe('time');
      expect(step.targetType).toBe('speed');
      expect(step.intensity).toBe('active');

      // Verify pace targets encoded as mm/s
      if (session.paceTarget) {
        const expectedLowSpeed = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
        const expectedHighSpeed = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
        expect(step.customTargetValueLow).toBe(expectedLowSpeed);
        expect(step.customTargetValueHigh).toBe(expectedHighSpeed);
      }

      // Verify step name matches session type
      if (session.type === 'tempo') {
        expect(step.wktStepName).toBe('Tempo');
      } else {
        expect(step.wktStepName).toBe('Threshold');
      }
    }
  );

  test.prop([arbitraryEasyRunSession()], { numRuns: 100 })(
    'easy_run/long_run sessions: exported FIT contains single step with open duration and pace range',
    (session) => {
      const data = fitExportService.exportWorkout(session);
      expect(data).toBeInstanceOf(Uint8Array);
      expect(data.length).toBeGreaterThan(0);

      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      expect(decoder.isFIT()).toBe(true);
      expect(decoder.checkIntegrity()).toBe(true);

      const { messages } = decoder.read();

      // Should have 1 workout step
      expect(messages.workoutMesgs).toHaveLength(1);
      expect(messages.workoutMesgs[0].numValidSteps).toBe(1);
      expect(messages.workoutStepMesgs).toHaveLength(1);

      const step = messages.workoutStepMesgs[0];
      expect(step.durationType).toBe('open');
      expect(step.intensity).toBe('active');

      if (session.paceTarget) {
        expect(step.targetType).toBe('speed');
        const expectedLowSpeed = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
        const expectedHighSpeed = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
        expect(step.customTargetValueLow).toBe(expectedLowSpeed);
        expect(step.customTargetValueHigh).toBe(expectedHighSpeed);
      } else {
        expect(step.targetType).toBe('open');
      }

      // Verify step name
      if (session.type === 'long_run') {
        expect(step.wktStepName).toBe('Long Run');
      } else {
        expect(step.wktStepName).toBe('Easy Run');
      }
    }
  );

  // **Validates: Requirements 5.1, 5.2, 5.4**
});

// Feature: half-marathon-training-planner, Property 8: Export availability matches session type
describe('Property 8: Export availability matches session type', { timeout: 120000 }, () => {
  test.prop([arbitraryAnySession()], { numRuns: 100 })(
    'canExport returns true for running types (interval, tempo, threshold, easy_run, long_run) and false for swim/strength/recovery_run',
    (session) => {
      const result = fitExportService.canExport(session);

      const exportableTypes: SessionType[] = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold'];
      const nonExportableTypes: SessionType[] = ['swim', 'strength', 'recovery_run'];

      if (exportableTypes.includes(session.type)) {
        expect(result).toBe(true);
      } else if (nonExportableTypes.includes(session.type)) {
        expect(result).toBe(false);
      }
    }
  );

  // **Validates: Requirements 5.5**
});
