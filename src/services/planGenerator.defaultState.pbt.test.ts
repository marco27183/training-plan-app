import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { generatePlan } from './planGenerator';
import type { PlanConfig } from '../types/index';

// Feature: half-marathon-training-planner, Property 6: Generated sessions default to not-completed

/**
 * Arbitrary generator for valid PlanConfig objects.
 * Varies the initialWeeklyVolumeKm and strengthSessionsPerWeek to test across different configurations.
 */
const arbitraryPlanConfig = (): fc.Arbitrary<PlanConfig> =>
  fc.record({
    raceDate: fc.constant('2026-09-19'),
    startDate: fc.constant('2026-05-12'),
    racePaceSecondsPerKm: fc.constant({ min: 235, max: 240 }),
    runDaysPerWeek: fc.constant(6),
    restDay: fc.constant(1),
    swimSessionsPerWeek: fc.constant(2),
    strengthSessionsPerWeek: fc.constantFrom(2, 3),
    limitedPeriod: fc.constant({ start: '2026-07-15', end: '2026-08-05' }),
    initialWeeklyVolumeKm: fc.integer({ min: 40, max: 80 }),
  });

// Feature: half-marathon-training-planner, Property 6: Generated sessions default to not-completed
describe('Property 6: Generated sessions default to not-completed', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any TrainingPlan produced by the plan generator, every session in every week should have isCompleted === false',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          expect(session.isCompleted).toBe(false);
        }
      }
    }
  );

  // **Validates: Requirements 4.5**
});
