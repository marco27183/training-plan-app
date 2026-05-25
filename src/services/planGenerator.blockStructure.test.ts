import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { generatePlan } from './planGenerator';
import type { PlanConfig, TrainingBlock } from '../types/index';

/**
 * Arbitrary generator for valid PlanConfig objects.
 * Varies the initialWeeklyVolumeKm to test volume calculations across different starting points.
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

// Feature: half-marathon-training-planner, Property 9: Training blocks are correctly ordered
describe('Property 9: Training blocks are correctly ordered', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'training blocks follow the pattern base -> build -> peak -> taper with no block appearing after a later block',
    (config) => {
      const plan = generatePlan(config);

      // Define the valid block order
      const blockOrder: TrainingBlock[] = ['base', 'build', 'peak', 'taper'];

      // Extract the sequence of blocks across weeks in order
      const weekBlocks = plan.weeks.map((w) => w.trainingBlock);

      // Track the highest block index seen so far
      let maxBlockIndex = 0;

      for (let i = 0; i < weekBlocks.length; i++) {
        const currentBlockIndex = blockOrder.indexOf(weekBlocks[i]);

        // Every block must be a valid training block
        expect(currentBlockIndex).toBeGreaterThanOrEqual(0);

        // The block index should never go backwards (no earlier block after a later one)
        expect(currentBlockIndex).toBeGreaterThanOrEqual(maxBlockIndex);

        maxBlockIndex = currentBlockIndex;
      }

      // Verify all four blocks are present
      const uniqueBlocks = [...new Set(weekBlocks)];
      expect(uniqueBlocks).toEqual(['base', 'build', 'peak', 'taper']);
    }
  );

  // **Validates: Requirements 6.2**
});

// Feature: half-marathon-training-planner, Property 10: Volume progression within blocks
describe('Property 10: Volume progression within blocks', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'consecutive non-recovery weeks within the same block have at most 110% volume increase; recovery weeks are 70-80% of preceding',
    (config) => {
      const plan = generatePlan(config);
      const weeks = plan.weeks;

      for (let i = 1; i < weeks.length; i++) {
        const currentWeek = weeks[i];
        const precedingWeek = weeks[i - 1];

        // Skip taper weeks (they have their own reduction logic)
        if (currentWeek.trainingBlock === 'taper') continue;

        // Skip limited period weeks (they have their own reduction logic)
        if (currentWeek.isLimitedPeriod) continue;

        if (currentWeek.isRecoveryWeek) {
          // Recovery weeks: volume should be 70-80% of the preceding week
          const minExpected = precedingWeek.targetVolumeKm * 0.7 - 0.2;
          const maxExpected = precedingWeek.targetVolumeKm * 0.8 + 0.2;

          expect(currentWeek.targetVolumeKm).toBeGreaterThanOrEqual(minExpected);
          expect(currentWeek.targetVolumeKm).toBeLessThanOrEqual(maxExpected);
        } else if (
          !precedingWeek.isRecoveryWeek &&
          !precedingWeek.isLimitedPeriod &&
          precedingWeek.trainingBlock === currentWeek.trainingBlock
        ) {
          // Two consecutive non-recovery weeks in the same block:
          // later week's volume should be at most 110% of the earlier week's volume
          const maxAllowed = precedingWeek.targetVolumeKm * 1.10 + 0.2;
          expect(currentWeek.targetVolumeKm).toBeLessThanOrEqual(maxAllowed);
        }
      }
    }
  );

  // **Validates: Requirements 6.3**
});

// Feature: half-marathon-training-planner, Property 11: Taper volume reduction
describe('Property 11: Taper volume reduction', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'each taper week has volume that is 60-80% of the preceding week',
    (config) => {
      const plan = generatePlan(config);
      const weeks = plan.weeks;

      for (let i = 1; i < weeks.length; i++) {
        const currentWeek = weeks[i];

        if (currentWeek.trainingBlock === 'taper') {
          const precedingWeek = weeks[i - 1];
          const precedingVolume = precedingWeek.targetVolumeKm;

          // Taper volume should be 60-80% of preceding week (reduced by 20-40%)
          const minExpected = precedingVolume * 0.6 - 0.2;
          const maxExpected = precedingVolume * 0.8 + 0.2;

          expect(currentWeek.targetVolumeKm).toBeGreaterThanOrEqual(minExpected);
          expect(currentWeek.targetVolumeKm).toBeLessThanOrEqual(maxExpected);
        }
      }
    }
  );

  // **Validates: Requirements 6.4**
});

// Feature: half-marathon-training-planner, Property 12: Limited period volume reduction
describe('Property 12: Limited period volume reduction', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'weeks overlapping the limited period have volume that is 50-70% of the last non-limited-period week',
    (config) => {
      const plan = generatePlan(config);
      const weeks = plan.weeks;

      // Find the last non-limited-period, non-recovery, non-taper week's volume before each limited week
      for (let i = 0; i < weeks.length; i++) {
        const currentWeek = weeks[i];

        if (currentWeek.isLimitedPeriod) {
          // Find the last non-limited-period standard week's volume
          let lastNonLimitedVolume: number | null = null;
          for (let j = i - 1; j >= 0; j--) {
            if (
              !weeks[j].isLimitedPeriod &&
              !weeks[j].isRecoveryWeek &&
              weeks[j].trainingBlock !== 'taper'
            ) {
              lastNonLimitedVolume = weeks[j].targetVolumeKm;
              break;
            }
          }

          if (lastNonLimitedVolume !== null) {
            // Limited period volume should be 50-70% of last non-limited week
            const minExpected = lastNonLimitedVolume * 0.5 - 0.2;
            const maxExpected = lastNonLimitedVolume * 0.7 + 0.2;

            expect(currentWeek.targetVolumeKm).toBeGreaterThanOrEqual(minExpected);
            expect(currentWeek.targetVolumeKm).toBeLessThanOrEqual(maxExpected);
          }
        }
      }
    }
  );

  // **Validates: Requirements 6.5**
});
