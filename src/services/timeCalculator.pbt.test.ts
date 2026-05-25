import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { computeDuration } from './timeCalculator';

// Feature: manual-activity-entry, Property 2: Interval Duration Computation

/**
 * **Validates: Requirements 7.3**
 *
 * Property 2: Interval Duration Computation
 *
 * For any valid work pace, rest pace, work distance, rest distance, and repetitions (≥1),
 * when all interval parameters are provided to computeDuration, the result SHALL equal
 * ((workPace × workDist) + (restPace × restDist)) × repetitions / 60 minutes.
 */
describe('Property 2: Interval Duration Computation', { timeout: 120000 }, () => {
  test.prop(
    [
      fc.double({ min: 1, max: 1200, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 1, max: 1200, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 0.1, max: 50, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: 0.1, max: 50, noNaN: true, noDefaultInfinity: true }),
      fc.integer({ min: 1, max: 50 }),
    ],
    { numRuns: 100 }
  )(
    'computeDuration computes interval duration as ((workPace × workDist) + (restPace × restDist)) × repetitions / 60',
    (workPace, restPace, workDistance, restDistance, repetitions) => {
      const result = computeDuration({
        workPaceSecondsPerKm: workPace,
        restPaceSecondsPerKm: restPace,
        workDistanceKm: workDistance,
        restDistanceKm: restDistance,
        repetitions,
      });

      // With all interval parameters provided and valid (> 0), result should not be null
      expect(result).not.toBeNull();

      // Compute expected duration using the formula
      const expectedDuration =
        ((workPace * workDistance) + (restPace * restDistance)) * repetitions / 60;

      expect(result!.durationMinutes).toBeCloseTo(expectedDuration, 5);
      expect(result!.isComputed).toBe(true);
    }
  );
});
