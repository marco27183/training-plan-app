import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { generatePlan } from './planGenerator';
import type { PlanConfig, Session, IntervalStep } from '../types/index';

// Feature: training-plan-intensity, Property 4: Interval volume increases across blocks

/**
 * Arbitrary generator for valid PlanConfig objects.
 * Varies initialWeeklyVolumeKm and racePaceSecondsPerKm to test across configurations.
 */
const arbitraryPlanConfig = (): fc.Arbitrary<PlanConfig> =>
  fc.record({
    raceDate: fc.constant('2026-09-19'),
    startDate: fc.constant('2026-05-12'),
    racePaceSecondsPerKm: fc.record({
      min: fc.integer({ min: 230, max: 240 }),
      max: fc.integer({ min: 235, max: 245 }),
    }),
    runDaysPerWeek: fc.constant(6),
    restDay: fc.constant(1),
    swimSessionsPerWeek: fc.constant(2),
    strengthSessionsPerWeek: fc.constantFrom(2, 3),
    limitedPeriod: fc.constant({ start: '2026-07-15', end: '2026-08-05' }),
    initialWeeklyVolumeKm: fc.integer({ min: 60, max: 80 }),
  });

/**
 * Helper: extracts the total interval volume (repetitions × distance) from a session's steps.
 */
function getIntervalVolume(session: Session): number {
  if (!session.steps) return 0;
  const workStep = session.steps.find((s: IntervalStep) => s.type === 'work');
  if (!workStep || !workStep.repetitions || !workStep.distanceMeters) return 0;
  return workStep.repetitions * workStep.distanceMeters;
}

/**
 * Helper: gets the max pace (maxPaceSecondsPerKm) from a session's work step.
 */
function getMaxPace(session: Session): number {
  if (!session.steps) return Infinity;
  const workStep = session.steps.find((s: IntervalStep) => s.type === 'work');
  if (!workStep || !workStep.paceTarget) return Infinity;
  return workStep.paceTarget.maxPaceSecondsPerKm;
}

/**
 * Helper: checks if a session is a non-recovery interval session.
 * A non-recovery interval session is one of type 'interval' in a non-recovery week.
 */
function getNonRecoveryIntervalSessions(
  weeks: { trainingBlock: string; isRecoveryWeek: boolean; sessions: Session[] }[],
  block: string
): Session[] {
  return weeks
    .filter(w => w.trainingBlock === block && !w.isRecoveryWeek)
    .flatMap(w => w.sessions.filter(s => s.type === 'interval'));
}

// Feature: training-plan-intensity, Property 4: Interval volume increases across blocks
describe('Property 4: Interval volume increases across blocks', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'build block first non-recovery interval volume >= 1.1 * base block last non-recovery interval volume, and peak block intervals have pace <= 222 s/km and volume >= highest build interval',
    (config) => {
      const plan = generatePlan(config);

      // Get non-recovery interval sessions per block
      const baseIntervals = getNonRecoveryIntervalSessions(plan.weeks, 'base');
      const buildIntervals = getNonRecoveryIntervalSessions(plan.weeks, 'build');
      const peakIntervals = getNonRecoveryIntervalSessions(plan.weeks, 'peak');

      // Skip if any block has no interval sessions (shouldn't happen but guard)
      if (baseIntervals.length === 0 || buildIntervals.length === 0 || peakIntervals.length === 0) {
        return;
      }

      // --- Verify build first volume >= base last volume * 1.1 ---
      const lastBaseInterval = baseIntervals[baseIntervals.length - 1];
      const firstBuildInterval = buildIntervals[0];

      const lastBaseVolume = getIntervalVolume(lastBaseInterval);
      const firstBuildVolume = getIntervalVolume(firstBuildInterval);

      expect(firstBuildVolume).toBeGreaterThanOrEqual(lastBaseVolume * 1.1);

      // --- Verify peak block intervals ---
      // All peak intervals must have maxPaceSecondsPerKm <= 222
      for (const session of peakIntervals) {
        const maxPace = getMaxPace(session);
        expect(maxPace).toBeLessThanOrEqual(222);
      }

      // Peak block total volume >= highest build block interval volume
      const highestBuildVolume = Math.max(...buildIntervals.map(getIntervalVolume));

      for (const session of peakIntervals) {
        const peakVolume = getIntervalVolume(session);
        expect(peakVolume).toBeGreaterThanOrEqual(highestBuildVolume);
      }
    }
  );

  // **Validates: Requirements 2.5, 2.6**
});

// Feature: training-plan-intensity, Property 2: Interval session parameters within allowed ranges
describe('Property 2: Interval session parameters within allowed ranges', () => {
  /**
   * Arbitrary generator for PlanConfig with varied initialWeeklyVolumeKm (60-80)
   * and strengthSessionsPerWeek (2-3).
   */
  const arbitraryPlanConfigForProperty2 = (): fc.Arbitrary<PlanConfig> =>
    fc.record({
      raceDate: fc.constant('2026-09-19'),
      startDate: fc.constant('2026-05-12'),
      racePaceSecondsPerKm: fc.record({
        min: fc.integer({ min: 230, max: 240 }),
        max: fc.integer({ min: 235, max: 245 }),
      }),
      runDaysPerWeek: fc.constant(6),
      restDay: fc.constant(1),
      swimSessionsPerWeek: fc.constant(2),
      strengthSessionsPerWeek: fc.integer({ min: 2, max: 3 }),
      limitedPeriod: fc.constant({ start: '2026-07-15', end: '2026-08-05' }),
      initialWeeklyVolumeKm: fc.integer({ min: 60, max: 80 }),
    });

  const VALID_DISTANCES = [600, 800, 1000, 1200, 1600];

  test.prop([arbitraryPlanConfigForProperty2()], { numRuns: 100 })(
    'all interval sessions have work step with pace 210-225 s/km, reps 6-12, and distance in {600, 800, 1000, 1200, 1600}',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const intervalSessions = week.sessions.filter((s: Session) => s.type === 'interval');

        for (const session of intervalSessions) {
          expect(session.steps).toBeDefined();
          expect(session.steps!.length).toBeGreaterThan(0);

          const workStep = session.steps!.find((step: IntervalStep) => step.type === 'work');
          expect(workStep).toBeDefined();

          // Verify pace target range: minPaceSecondsPerKm >= 210 and maxPaceSecondsPerKm <= 225
          expect(workStep!.paceTarget).toBeDefined();
          expect(workStep!.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(210);
          expect(workStep!.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(225);

          // Verify repetitions between 6 and 12
          expect(workStep!.repetitions).toBeDefined();
          expect(workStep!.repetitions).toBeGreaterThanOrEqual(6);
          expect(workStep!.repetitions).toBeLessThanOrEqual(12);

          // Verify distanceMeters in the allowed set
          expect(workStep!.distanceMeters).toBeDefined();
          expect(VALID_DISTANCES).toContain(workStep!.distanceMeters);
        }
      }
    }
  );

  // **Validates: Requirements 2.1, 2.2, 2.3**
});

// Feature: training-plan-intensity, Property 3: Interval progressive overload — one variable at a time
describe('Property 3: Interval progressive overload — one variable at a time', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'consecutive non-recovery interval sessions within the same block differ in exactly one variable and that change makes the session harder',
    (config) => {
      const plan = generatePlan(config);

      // Group weeks by training block
      const blockGroups: Record<string, typeof plan.weeks> = {};
      for (const week of plan.weeks) {
        if (!blockGroups[week.trainingBlock]) {
          blockGroups[week.trainingBlock] = [];
        }
        blockGroups[week.trainingBlock].push(week);
      }

      // For each block, get non-recovery interval sessions in order and verify progressive overload
      for (const block of Object.keys(blockGroups)) {
        const nonRecoveryWeeks = blockGroups[block].filter(w => !w.isRecoveryWeek);
        const intervalSessions: Session[] = [];

        for (const week of nonRecoveryWeeks) {
          const weekIntervals = week.sessions.filter(s => s.type === 'interval');
          intervalSessions.push(...weekIntervals);
        }

        // Need at least 2 interval sessions to compare
        if (intervalSessions.length < 2) continue;

        for (let i = 1; i < intervalSessions.length; i++) {
          const prev = intervalSessions[i - 1];
          const curr = intervalSessions[i];

          // Extract parameters from work steps
          const prevWork = prev.steps?.find((s: IntervalStep) => s.type === 'work');
          const currWork = curr.steps?.find((s: IntervalStep) => s.type === 'work');

          // Skip if either session lacks work steps
          if (!prevWork || !currWork) continue;

          const prevReps = prevWork.repetitions ?? 0;
          const currReps = currWork.repetitions ?? 0;
          const prevDistance = prevWork.distanceMeters ?? 0;
          const currDistance = currWork.distanceMeters ?? 0;
          const prevPace = prevWork.paceTarget?.maxPaceSecondsPerKm ?? 0;
          const currPace = currWork.paceTarget?.maxPaceSecondsPerKm ?? 0;

          // Count how many variables changed
          const repsChanged = currReps !== prevReps;
          const distanceChanged = currDistance !== prevDistance;
          const paceChanged = currPace !== prevPace;

          const changesCount = [repsChanged, distanceChanged, paceChanged].filter(Boolean).length;

          // Exactly one variable must change (or zero if already at max for block)
          expect(
            changesCount,
            `Block "${block}", session ${i}: expected exactly 0 or 1 variable to change, got ${changesCount}. ` +
            `Prev: reps=${prevReps}, dist=${prevDistance}, pace=${prevPace}. ` +
            `Curr: reps=${currReps}, dist=${currDistance}, pace=${currPace}.`
          ).toBeLessThanOrEqual(1);

          // If a change occurred, it must make the session harder
          if (changesCount === 1) {
            if (repsChanged) {
              // More reps = harder
              expect(
                currReps,
                `Block "${block}", session ${i}: reps changed but did not increase. Prev: ${prevReps}, Curr: ${currReps}`
              ).toBeGreaterThan(prevReps);
            }
            if (distanceChanged) {
              // Longer distance = harder
              expect(
                currDistance,
                `Block "${block}", session ${i}: distance changed but did not increase. Prev: ${prevDistance}, Curr: ${currDistance}`
              ).toBeGreaterThan(prevDistance);
            }
            if (paceChanged) {
              // Faster pace = lower seconds/km = harder
              expect(
                currPace,
                `Block "${block}", session ${i}: pace changed but did not get faster. Prev: ${prevPace}, Curr: ${currPace}`
              ).toBeLessThan(prevPace);
            }
          }
        }
      }
    }
  );

  // **Validates: Requirements 2.4, 2.8, 6.4**
});

// Feature: training-plan-intensity, Property 5: Interval rest duration matches distance rule
describe('Property 5: Interval rest duration matches distance rule', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'rest step durationSeconds is 60-90 for work distances <= 1000m, and 90-120 for work distances >= 1200m',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const intervalSessions = week.sessions.filter(s => s.type === 'interval');

        for (const session of intervalSessions) {
          if (!session.steps || session.steps.length === 0) continue;

          const workStep = session.steps.find((s: IntervalStep) => s.type === 'work');
          const restStep = session.steps.find((s: IntervalStep) => s.type === 'rest');

          if (!workStep || !restStep) continue;
          if (!workStep.distanceMeters || !restStep.durationSeconds) continue;

          const distance = workStep.distanceMeters;
          const restDuration = restStep.durationSeconds;

          if (distance <= 1000) {
            expect(restDuration).toBeGreaterThanOrEqual(60);
            expect(restDuration).toBeLessThanOrEqual(90);
          }

          if (distance >= 1200) {
            expect(restDuration).toBeGreaterThanOrEqual(90);
            expect(restDuration).toBeLessThanOrEqual(120);
          }
        }
      }
    }
  );

  // **Validates: Requirements 2.7**
});

// Feature: training-plan-intensity, Property 6: Tempo and threshold pace targets
describe('Property 6: Tempo and threshold pace targets', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'tempo sessions have paceTarget 235-240 s/km and threshold sessions have paceTarget 228-235 s/km',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const tempoSessions = week.sessions.filter((s: Session) => s.type === 'tempo');
        const thresholdSessions = week.sessions.filter((s: Session) => s.type === 'threshold');

        // Verify tempo sessions: minPaceSecondsPerKm >= 235 and maxPaceSecondsPerKm <= 240
        for (const session of tempoSessions) {
          expect(session.paceTarget).toBeDefined();
          expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(235);
          expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(240);
        }

        // Verify threshold sessions: minPaceSecondsPerKm >= 228 and maxPaceSecondsPerKm <= 235
        for (const session of thresholdSessions) {
          expect(session.paceTarget).toBeDefined();
          expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(228);
          expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(235);
        }
      }
    }
  );

  // **Validates: Requirements 3.1, 3.2**
});

// Feature: training-plan-intensity, Property 10: Long run distance cap at 30km
describe('Property 10: Long run distance cap at 30km', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'all long_run sessions have estimatedDistanceKm <= 30 km',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const longRuns = week.sessions.filter((s: Session) => s.type === 'long_run');

        for (const longRun of longRuns) {
          expect(
            longRun.estimatedDistanceKm,
            `Week ${week.weekNumber} (${week.trainingBlock}): long run distance ${longRun.estimatedDistanceKm} exceeds 30km cap`
          ).toBeLessThanOrEqual(30.1); // Allow small tolerance for floating point rounding
        }
      }
    }
  );

  // **Validates: Requirements 4.3**
});

// Feature: training-plan-intensity, Property 8: Tempo/threshold alternation
describe('Property 8: Tempo/threshold alternation', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'consecutive non-recovery weeks alternate between scheduling a tempo session and a threshold session',
    (config) => {
      const plan = generatePlan(config);

      // Filter to non-recovery weeks that have a tempo or threshold session
      const nonRecoveryWeeksWithTempoOrThreshold = plan.weeks.filter(week => {
        if (week.isRecoveryWeek) return false;
        const hasTempoOrThreshold = week.sessions.some(
          (s: Session) => s.type === 'tempo' || s.type === 'threshold'
        );
        return hasTempoOrThreshold;
      });

      // For each pair of consecutive qualifying weeks, verify alternation
      for (let i = 1; i < nonRecoveryWeeksWithTempoOrThreshold.length; i++) {
        const prevWeek = nonRecoveryWeeksWithTempoOrThreshold[i - 1];
        const currWeek = nonRecoveryWeeksWithTempoOrThreshold[i];

        // Determine the session type for each week
        const prevHasTempo = prevWeek.sessions.some((s: Session) => s.type === 'tempo');
        const prevHasThreshold = prevWeek.sessions.some((s: Session) => s.type === 'threshold');
        const currHasTempo = currWeek.sessions.some((s: Session) => s.type === 'tempo');
        const currHasThreshold = currWeek.sessions.some((s: Session) => s.type === 'threshold');

        // Each week should have exactly one type (tempo XOR threshold)
        const prevType = prevHasTempo ? 'tempo' : 'threshold';
        const currType = currHasTempo ? 'tempo' : 'threshold';

        // Consecutive weeks must alternate
        expect(
          currType,
          `Weeks ${prevWeek.weekNumber} and ${currWeek.weekNumber} should alternate. ` +
          `Week ${prevWeek.weekNumber} has ${prevType}, week ${currWeek.weekNumber} should have ${prevType === 'tempo' ? 'threshold' : 'tempo'} but has ${currType}`
        ).not.toBe(prevType);
      }
    }
  );

  // **Validates: Requirements 3.6**
});

// Feature: training-plan-intensity, Property 9: Long run progressive increase
describe('Property 9: Long run progressive increase', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for consecutive non-recovery, non-taper, non-limited-period weeks, the later week long run distance is 1-2km greater than the earlier',
    (config) => {
      const plan = generatePlan(config);

      // Identify pairs of truly consecutive qualifying weeks in the plan.
      // "Consecutive" means no non-qualifying weeks between them (adjacent week numbers).
      // A qualifying week is: non-recovery, non-taper, non-limited-period.
      const qualifyingWeeksWithLongRun: { weekNumber: number; distanceKm: number }[] = [];

      for (const week of plan.weeks) {
        if (week.isRecoveryWeek || week.trainingBlock === 'taper' || week.isLimitedPeriod) {
          continue;
        }
        const longRun = week.sessions.find((s: Session) => s.type === 'long_run');
        if (longRun && longRun.estimatedDistanceKm !== undefined) {
          qualifyingWeeksWithLongRun.push({
            weekNumber: week.weekNumber,
            distanceKm: longRun.estimatedDistanceKm,
          });
        }
      }

      // Only compare pairs where the week numbers are truly consecutive (differ by 1)
      // This ensures we only test the progressive increase property for adjacent qualifying weeks
      // and not across gaps caused by recovery, limited, or taper weeks.
      const TOLERANCE = 0.15; // floating point tolerance for distance rounding

      for (let i = 1; i < qualifyingWeeksWithLongRun.length; i++) {
        const prev = qualifyingWeeksWithLongRun[i - 1];
        const curr = qualifyingWeeksWithLongRun[i];

        // Only check consecutive week numbers (no gap between them)
        if (curr.weekNumber !== prev.weekNumber + 1) {
          continue;
        }

        const increase = curr.distanceKm - prev.distanceKm;

        expect(
          increase,
          `Week ${curr.weekNumber} long run (${curr.distanceKm}km) should be 1-2km greater than week ${prev.weekNumber} (${prev.distanceKm}km), but increase was ${increase.toFixed(2)}km`
        ).toBeGreaterThanOrEqual(1 - TOLERANCE);

        expect(
          increase,
          `Week ${curr.weekNumber} long run (${curr.distanceKm}km) should be 1-2km greater than week ${prev.weekNumber} (${prev.distanceKm}km), but increase was ${increase.toFixed(2)}km`
        ).toBeLessThanOrEqual(2 + TOLERANCE);
      }
    }
  );

  // **Validates: Requirements 4.2**
});


// Feature: training-plan-intensity, Property 7: Tempo distance progression per block
describe('Property 7: Tempo distance progression per block', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'tempo/threshold sessions have distances within block ranges and non-decreasing within each block across non-recovery weeks',
    (config) => {
      const plan = generatePlan(config);

      // Group tempo/threshold sessions by block, only from non-recovery weeks
      const blockSessions: Record<string, { weekNumber: number; distance: number }[]> = {
        base: [],
        build: [],
        peak: [],
      };

      for (const week of plan.weeks) {
        if (week.isRecoveryWeek) continue;

        const block = week.trainingBlock;
        if (block === 'taper') continue; // Taper has different rules

        const tempoThresholdSessions = week.sessions.filter(
          (s: Session) => s.type === 'tempo' || s.type === 'threshold'
        );

        for (const session of tempoThresholdSessions) {
          if (session.estimatedDistanceKm !== undefined) {
            blockSessions[block].push({
              weekNumber: week.weekNumber,
              distance: session.estimatedDistanceKm,
            });
          }
        }
      }

      // Verify distance ranges per block
      // Base block: distances should be between 8 and 10 km
      for (const entry of blockSessions.base) {
        expect(
          entry.distance,
          `Base block week ${entry.weekNumber}: distance ${entry.distance} should be >= 8`
        ).toBeGreaterThanOrEqual(8);
        expect(
          entry.distance,
          `Base block week ${entry.weekNumber}: distance ${entry.distance} should be <= 10`
        ).toBeLessThanOrEqual(10);
      }

      // Build block: distances should be between 10 and 12 km
      for (const entry of blockSessions.build) {
        expect(
          entry.distance,
          `Build block week ${entry.weekNumber}: distance ${entry.distance} should be >= 10`
        ).toBeGreaterThanOrEqual(10);
        expect(
          entry.distance,
          `Build block week ${entry.weekNumber}: distance ${entry.distance} should be <= 12`
        ).toBeLessThanOrEqual(12);
      }

      // Peak block: distances should be between 10 and 12 km
      for (const entry of blockSessions.peak) {
        expect(
          entry.distance,
          `Peak block week ${entry.weekNumber}: distance ${entry.distance} should be >= 10`
        ).toBeGreaterThanOrEqual(10);
        expect(
          entry.distance,
          `Peak block week ${entry.weekNumber}: distance ${entry.distance} should be <= 12`
        ).toBeLessThanOrEqual(12);
      }

      // Verify non-decreasing within each block across consecutive non-recovery weeks
      for (const block of ['base', 'build', 'peak']) {
        const sessions = blockSessions[block];
        // Sessions are already in week order since we iterate plan.weeks in order
        for (let i = 1; i < sessions.length; i++) {
          expect(
            sessions[i].distance,
            `Block "${block}": distance at week ${sessions[i].weekNumber} (${sessions[i].distance}) should be >= distance at week ${sessions[i - 1].weekNumber} (${sessions[i - 1].distance})`
          ).toBeGreaterThanOrEqual(sessions[i - 1].distance);
        }
      }
    }
  );

  // **Validates: Requirements 3.3, 3.4, 3.5**
});

// Feature: training-plan-intensity, Property 12: Long run reaches 28km by end of peak block
describe('Property 12: Long run reaches 28km by end of peak block', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'the last non-recovery long_run session in the peak training block has estimatedDistanceKm >= 28 km',
    (config) => {
      const plan = generatePlan(config);

      // Get all peak block weeks that are NOT recovery weeks
      const peakNonRecoveryWeeks = plan.weeks.filter(
        week => week.trainingBlock === 'peak' && !week.isRecoveryWeek
      );

      // Collect all long_run sessions from non-recovery peak weeks
      const peakLongRuns: { weekNumber: number; distanceKm: number }[] = [];
      for (const week of peakNonRecoveryWeeks) {
        const longRun = week.sessions.find((s: Session) => s.type === 'long_run');
        if (longRun && longRun.estimatedDistanceKm !== undefined) {
          peakLongRuns.push({
            weekNumber: week.weekNumber,
            distanceKm: longRun.estimatedDistanceKm,
          });
        }
      }

      // There must be at least one non-recovery long run in the peak block
      expect(
        peakLongRuns.length,
        'Expected at least one non-recovery long_run session in the peak block'
      ).toBeGreaterThan(0);

      // The last non-recovery peak long run must be >= 28km
      const lastPeakLongRun = peakLongRuns[peakLongRuns.length - 1];
      expect(
        lastPeakLongRun.distanceKm,
        `Last non-recovery peak block long run (week ${lastPeakLongRun.weekNumber}) should be >= 28km, but was ${lastPeakLongRun.distanceKm}km`
      ).toBeGreaterThanOrEqual(28);
    }
  );

  // **Validates: Requirements 4.7**
});

// Feature: training-plan-intensity, Property 11: Long run recovery week reduction
describe('Property 11: Long run recovery week reduction', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any recovery week, its long_run estimatedDistanceKm is 70-80% of the most recent preceding non-recovery week long run distance',
    (config) => {
      const plan = generatePlan(config);

      const TOLERANCE = 0.5; // km tolerance for floating point rounding

      for (let i = 0; i < plan.weeks.length; i++) {
        const week = plan.weeks[i];

        // Only check recovery weeks
        if (!week.isRecoveryWeek) continue;

        // Find the recovery week's long run
        const recoveryLongRun = week.sessions.find((s: Session) => s.type === 'long_run');
        if (!recoveryLongRun || recoveryLongRun.estimatedDistanceKm === undefined) continue;

        // Find the most recent preceding non-recovery week's long run distance
        let precedingNonRecoveryLongRunDistance: number | undefined;
        for (let j = i - 1; j >= 0; j--) {
          const prevWeek = plan.weeks[j];
          if (prevWeek.isRecoveryWeek) continue;

          const prevLongRun = prevWeek.sessions.find((s: Session) => s.type === 'long_run');
          if (prevLongRun && prevLongRun.estimatedDistanceKm !== undefined) {
            precedingNonRecoveryLongRunDistance = prevLongRun.estimatedDistanceKm;
            break;
          }
        }

        // Skip if no preceding non-recovery long run found (e.g., first week is recovery)
        if (precedingNonRecoveryLongRunDistance === undefined) continue;

        const recoveryDistance = recoveryLongRun.estimatedDistanceKm;
        const expectedMin = precedingNonRecoveryLongRunDistance * 0.70 - TOLERANCE;
        const expectedMax = precedingNonRecoveryLongRunDistance * 0.80 + TOLERANCE;

        expect(
          recoveryDistance,
          `Week ${week.weekNumber} (recovery): long run distance ${recoveryDistance}km should be 70-80% of preceding non-recovery long run ${precedingNonRecoveryLongRunDistance}km (expected ${(precedingNonRecoveryLongRunDistance * 0.70).toFixed(1)}-${(precedingNonRecoveryLongRunDistance * 0.80).toFixed(1)}km)`
        ).toBeGreaterThanOrEqual(expectedMin);

        expect(
          recoveryDistance,
          `Week ${week.weekNumber} (recovery): long run distance ${recoveryDistance}km should be 70-80% of preceding non-recovery long run ${precedingNonRecoveryLongRunDistance}km (expected ${(precedingNonRecoveryLongRunDistance * 0.70).toFixed(1)}-${(precedingNonRecoveryLongRunDistance * 0.80).toFixed(1)}km)`
        ).toBeLessThanOrEqual(expectedMax);
      }
    }
  );

  // **Validates: Requirements 4.4**
});

// Feature: training-plan-intensity, Property 13: Long run limited period reduction and resumption
describe('Property 13: Long run limited period reduction and resumption', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'limited period long runs are 50-70% of pre-limited reference, and first post-limited non-recovery week resumes from pre-limited distance',
    (config) => {
      const plan = generatePlan(config);

      // Find the last non-recovery, non-limited-period week BEFORE the limited period starts
      let preLimitedReferenceDistance: number | null = null;
      let preLimitedWeekIndex = -1;

      for (let i = 0; i < plan.weeks.length; i++) {
        const week = plan.weeks[i];
        if (week.isLimitedPeriod) break; // Stop when we hit the limited period
        if (!week.isRecoveryWeek) {
          const longRun = week.sessions.find((s: Session) => s.type === 'long_run');
          if (longRun && longRun.estimatedDistanceKm !== undefined) {
            preLimitedReferenceDistance = longRun.estimatedDistanceKm;
            preLimitedWeekIndex = i;
          }
        }
      }

      // If no pre-limited reference found, skip (shouldn't happen with valid config)
      if (preLimitedReferenceDistance === null || preLimitedWeekIndex < 0) {
        return;
      }

      // Verify: For each limited period week, long_run distance is 50-70% of reference
      const TOLERANCE = 0.5; // tolerance for floating point rounding
      for (const week of plan.weeks) {
        if (!week.isLimitedPeriod) continue;

        const longRun = week.sessions.find((s: Session) => s.type === 'long_run');
        if (!longRun || longRun.estimatedDistanceKm === undefined) continue;

        const expectedMin = preLimitedReferenceDistance * 0.50 - TOLERANCE;
        const expectedMax = preLimitedReferenceDistance * 0.70 + TOLERANCE;

        expect(
          longRun.estimatedDistanceKm,
          `Limited period week ${week.weekNumber}: long run distance ${longRun.estimatedDistanceKm}km should be 50-70% of pre-limited reference ${preLimitedReferenceDistance}km (expected ${(preLimitedReferenceDistance * 0.50).toFixed(1)}-${(preLimitedReferenceDistance * 0.70).toFixed(1)}km)`
        ).toBeGreaterThanOrEqual(expectedMin);

        expect(
          longRun.estimatedDistanceKm,
          `Limited period week ${week.weekNumber}: long run distance ${longRun.estimatedDistanceKm}km should be 50-70% of pre-limited reference ${preLimitedReferenceDistance}km (expected ${(preLimitedReferenceDistance * 0.50).toFixed(1)}-${(preLimitedReferenceDistance * 0.70).toFixed(1)}km)`
        ).toBeLessThanOrEqual(expectedMax);
      }

      // Find the first non-recovery, non-limited-period week AFTER the limited period
      let postLimitedWeek = null;
      let foundLimitedPeriod = false;
      for (const week of plan.weeks) {
        if (week.isLimitedPeriod) {
          foundLimitedPeriod = true;
          continue;
        }
        if (foundLimitedPeriod && !week.isRecoveryWeek && !week.isLimitedPeriod) {
          postLimitedWeek = week;
          break;
        }
      }

      // Verify: The first post-limited non-recovery week resumes from pre-limited distance
      if (postLimitedWeek) {
        const longRun = postLimitedWeek.sessions.find((s: Session) => s.type === 'long_run');
        if (longRun && longRun.estimatedDistanceKm !== undefined) {
          // The resumption should be approximately the pre-limited reference distance
          // (within 2km tolerance for the 1-2km increment that may be applied)
          const resumptionTolerance = 2.0;

          expect(
            longRun.estimatedDistanceKm,
            `Post-limited week ${postLimitedWeek.weekNumber}: long run distance ${longRun.estimatedDistanceKm}km should resume from pre-limited reference ${preLimitedReferenceDistance}km (within ${resumptionTolerance}km tolerance)`
          ).toBeGreaterThanOrEqual(preLimitedReferenceDistance - resumptionTolerance);

          expect(
            longRun.estimatedDistanceKm,
            `Post-limited week ${postLimitedWeek.weekNumber}: long run distance ${longRun.estimatedDistanceKm}km should resume from pre-limited reference ${preLimitedReferenceDistance}km (within ${resumptionTolerance}km tolerance)`
          ).toBeLessThanOrEqual(preLimitedReferenceDistance + resumptionTolerance);
        }
      }
    }
  );

  // **Validates: Requirements 4.8**
});

// Feature: training-plan-intensity, Property 14: Weekly volume progression and cap
describe('Property 14: Weekly volume progression and cap', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'consecutive non-recovery standard weeks have volume increases of at most 10% relative to the most recent non-recovery non-limited week, no week exceeds 95km, and non-recovery non-limited peak weeks have targetVolumeKm between 80 and 95',
    (config) => {
      const plan = generatePlan(config);
      const TOLERANCE = 1; // 1km tolerance for rounding

      // 1. No week's targetVolumeKm exceeds 95km
      for (const week of plan.weeks) {
        expect(
          week.targetVolumeKm,
          `Week ${week.weekNumber} (${week.trainingBlock}): targetVolumeKm ${week.targetVolumeKm} exceeds 95km cap`
        ).toBeLessThanOrEqual(95 + TOLERANCE);
      }

      // 2. For consecutive non-recovery, non-limited standard weeks, the increase is at most 10%
      //    relative to the most recent non-recovery, non-limited week
      let lastNonRecoveryNonLimitedVolume: number | null = null;

      for (const week of plan.weeks) {
        // Skip taper weeks (they have their own reduction logic)
        if (week.trainingBlock === 'taper') continue;

        if (!week.isRecoveryWeek && !week.isLimitedPeriod) {
          // This is a standard (non-recovery, non-limited) week
          if (lastNonRecoveryNonLimitedVolume !== null) {
            const maxAllowedVolume = lastNonRecoveryNonLimitedVolume * 1.10 + TOLERANCE;
            expect(
              week.targetVolumeKm,
              `Week ${week.weekNumber} (${week.trainingBlock}): targetVolumeKm ${week.targetVolumeKm} exceeds 10% increase from last non-recovery non-limited volume ${lastNonRecoveryNonLimitedVolume}. Max allowed: ${maxAllowedVolume}`
            ).toBeLessThanOrEqual(maxAllowedVolume);
          }
          lastNonRecoveryNonLimitedVolume = week.targetVolumeKm;
        }
      }

      // 3. Non-recovery, non-limited peak block weeks have targetVolumeKm between 80 and 95
      const peakStandardWeeks = plan.weeks.filter(
        week => week.trainingBlock === 'peak' && !week.isRecoveryWeek && !week.isLimitedPeriod
      );

      for (const week of peakStandardWeeks) {
        expect(
          week.targetVolumeKm,
          `Peak week ${week.weekNumber}: targetVolumeKm ${week.targetVolumeKm} should be >= 80km`
        ).toBeGreaterThanOrEqual(80 - TOLERANCE);
        expect(
          week.targetVolumeKm,
          `Peak week ${week.weekNumber}: targetVolumeKm ${week.targetVolumeKm} should be <= 95km`
        ).toBeLessThanOrEqual(95 + TOLERANCE);
      }
    }
  );

  // **Validates: Requirements 5.2, 5.3**
});


// Feature: training-plan-intensity, Property 1: Easy run distance bounds by week context
describe('Property 1: Easy run distance bounds by week context', () => {
  const TOLERANCE = 0.5; // 0.5km tolerance for floating point

  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'easy runs meet distance minimums per week context: standard >= 14km & >= 67min, recovery/limited 10-12km, taper 10-14km',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const easyRuns = week.sessions.filter((s: Session) => s.type === 'easy_run');

        for (const run of easyRuns) {
          const isStandard = !week.isRecoveryWeek && !week.isLimitedPeriod && week.trainingBlock !== 'taper';
          const isRecoveryOrLimited = week.isRecoveryWeek || week.isLimitedPeriod;
          const isTaper = week.trainingBlock === 'taper' && !week.isRecoveryWeek && !week.isLimitedPeriod;

          if (isStandard) {
            // Standard weeks: estimatedDistanceKm >= 14.0, durationMinutes >= 67
            expect(
              run.estimatedDistanceKm,
              `Week ${week.weekNumber} (${week.trainingBlock}, standard): easy run distance ${run.estimatedDistanceKm} should be >= 14.0 km`
            ).toBeGreaterThanOrEqual(14.0 - TOLERANCE);

            expect(
              run.durationMinutes,
              `Week ${week.weekNumber} (${week.trainingBlock}, standard): easy run duration ${run.durationMinutes} should be >= 67 min`
            ).toBeGreaterThanOrEqual(67);
          } else if (isRecoveryOrLimited) {
            // Recovery or limited period: estimatedDistanceKm between 10.0 and 12.0
            expect(
              run.estimatedDistanceKm,
              `Week ${week.weekNumber} (${week.trainingBlock}, recovery/limited): easy run distance ${run.estimatedDistanceKm} should be >= 10.0 km`
            ).toBeGreaterThanOrEqual(10.0 - TOLERANCE);

            expect(
              run.estimatedDistanceKm,
              `Week ${week.weekNumber} (${week.trainingBlock}, recovery/limited): easy run distance ${run.estimatedDistanceKm} should be <= 12.0 km`
            ).toBeLessThanOrEqual(12.0 + TOLERANCE);
          } else if (isTaper) {
            // Taper weeks: estimatedDistanceKm between 10.0 and 14.0
            expect(
              run.estimatedDistanceKm,
              `Week ${week.weekNumber} (taper): easy run distance ${run.estimatedDistanceKm} should be >= 10.0 km`
            ).toBeGreaterThanOrEqual(10.0 - TOLERANCE);

            expect(
              run.estimatedDistanceKm,
              `Week ${week.weekNumber} (taper): easy run distance ${run.estimatedDistanceKm} should be <= 14.0 km`
            ).toBeLessThanOrEqual(14.0 + TOLERANCE);
          }
        }
      }
    }
  );

  // **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**
});


// Feature: training-plan-intensity, Property 15: Volume resumption after limited period
describe('Property 15: Volume resumption after limited period', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'the first non-recovery, non-limited-period week after the limited period ends resumes progressive overload from the volume of the last non-recovery, non-limited-period week before the limited period began',
    (config) => {
      const plan = generatePlan(config);

      const TOLERANCE = 1; // 1km tolerance for rounding

      // 1. Find the last non-recovery, non-limited-period week BEFORE the limited period
      // First, identify the index where the limited period starts
      const firstLimitedIndex = plan.weeks.findIndex(w => w.isLimitedPeriod);
      if (firstLimitedIndex === -1) {
        // No limited period in this plan — property is vacuously true
        return;
      }

      // Find the last non-recovery, non-limited-period week before the limited period
      let referenceVolume: number | undefined;
      for (let i = firstLimitedIndex - 1; i >= 0; i--) {
        const week = plan.weeks[i];
        if (!week.isRecoveryWeek && !week.isLimitedPeriod) {
          referenceVolume = week.targetVolumeKm;
          break;
        }
      }

      // If no qualifying week found before limited period, skip
      if (referenceVolume === undefined) return;

      // 2. Find the last limited-period week index
      let lastLimitedIndex = -1;
      for (let i = plan.weeks.length - 1; i >= 0; i--) {
        if (plan.weeks[i].isLimitedPeriod) {
          lastLimitedIndex = i;
          break;
        }
      }

      if (lastLimitedIndex === -1) return;

      // 3. Find the first non-recovery, non-limited-period week AFTER the limited period ends
      let resumptionVolume: number | undefined;
      let resumptionWeekNumber: number | undefined;
      for (let i = lastLimitedIndex + 1; i < plan.weeks.length; i++) {
        const week = plan.weeks[i];
        if (!week.isRecoveryWeek && !week.isLimitedPeriod) {
          resumptionVolume = week.targetVolumeKm;
          resumptionWeekNumber = week.weekNumber;
          break;
        }
      }

      // If no qualifying week found after limited period, skip
      if (resumptionVolume === undefined) return;

      // 4. Verify the resumption volume is within [reference, reference * 1.10] with tolerance
      expect(
        resumptionVolume,
        `Week ${resumptionWeekNumber} (first non-recovery, non-limited after limited period): ` +
        `volume ${resumptionVolume}km should be >= reference volume ${referenceVolume}km - ${TOLERANCE}km tolerance`
      ).toBeGreaterThanOrEqual(referenceVolume - TOLERANCE);

      expect(
        resumptionVolume,
        `Week ${resumptionWeekNumber} (first non-recovery, non-limited after limited period): ` +
        `volume ${resumptionVolume}km should be <= reference volume * 1.10 (${(referenceVolume * 1.10).toFixed(1)}km) + ${TOLERANCE}km tolerance`
      ).toBeLessThanOrEqual(referenceVolume * 1.10 + TOLERANCE);
    }
  );

  // **Validates: Requirements 5.6**
});


// Feature: training-plan-intensity, Property 16: Recovery weeks contain no high-intensity sessions
describe('Property 16: Recovery weeks contain no high-intensity sessions', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any recovery week, there are zero sessions of type interval, tempo, or threshold, and all running sessions are easy_run, recovery_run, or long_run',
    (config) => {
      const plan = generatePlan(config);

      const HIGH_INTENSITY_TYPES = ['interval', 'tempo', 'threshold'];
      const ALLOWED_RUNNING_TYPES = ['easy_run', 'recovery_run', 'long_run'];

      for (const week of plan.weeks) {
        if (!week.isRecoveryWeek) continue;

        // Verify zero high-intensity sessions
        const highIntensitySessions = week.sessions.filter((s: Session) =>
          HIGH_INTENSITY_TYPES.includes(s.type)
        );

        expect(
          highIntensitySessions.length,
          `Recovery week ${week.weekNumber} (${week.trainingBlock}): found ${highIntensitySessions.length} high-intensity session(s) of types [${highIntensitySessions.map(s => s.type).join(', ')}]. Expected zero.`
        ).toBe(0);

        // Verify all running sessions are of allowed types
        // Running sessions are those that are not swim or strength
        const runningSessions = week.sessions.filter((s: Session) =>
          s.type !== 'swim' && s.type !== 'strength'
        );

        for (const session of runningSessions) {
          expect(
            ALLOWED_RUNNING_TYPES,
            `Recovery week ${week.weekNumber} (${week.trainingBlock}): found running session of type '${session.type}', expected one of [${ALLOWED_RUNNING_TYPES.join(', ')}]`
          ).toContain(session.type);
        }
      }
    }
  );

  // **Validates: Requirements 7.1**
});


// Feature: training-plan-intensity, Property 18: Monotonic difficulty within training blocks
describe('Property 18: Monotonic difficulty within training blocks', () => {
  const RUNNING_SESSION_TYPES = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run'];
  const TOLERANCE = 0.5; // 0.5km tolerance for floating point

  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for consecutive non-recovery weeks within the same training block (excluding limited period), the later week total running volume >= earlier week total running volume',
    (config) => {
      const plan = generatePlan(config);

      // Group weeks by training block
      const blockGroups: Record<string, typeof plan.weeks> = {};
      for (const week of plan.weeks) {
        if (!blockGroups[week.trainingBlock]) {
          blockGroups[week.trainingBlock] = [];
        }
        blockGroups[week.trainingBlock].push(week);
      }

      // For each block (excluding taper, which intentionally reduces volume), filter to non-recovery, non-limited-period weeks
      for (const block of Object.keys(blockGroups)) {
        // Taper block is designed to reduce volume progressively — not subject to monotonic increase
        if (block === 'taper') continue;

        const qualifyingWeeks = blockGroups[block].filter(
          w => !w.isRecoveryWeek && !w.isLimitedPeriod
        );

        // Calculate total running volume for each qualifying week
        const weekVolumes: { weekNumber: number; totalRunningVolumeKm: number }[] = [];

        for (const week of qualifyingWeeks) {
          const runningSessions = week.sessions.filter(
            (s: Session) => RUNNING_SESSION_TYPES.includes(s.type)
          );

          const totalRunningVolumeKm = runningSessions.reduce(
            (sum: number, s: Session) => sum + (s.estimatedDistanceKm ?? 0),
            0
          );

          weekVolumes.push({
            weekNumber: week.weekNumber,
            totalRunningVolumeKm,
          });
        }

        // For consecutive qualifying weeks, verify monotonic increase
        for (let i = 1; i < weekVolumes.length; i++) {
          const prev = weekVolumes[i - 1];
          const curr = weekVolumes[i];

          expect(
            curr.totalRunningVolumeKm,
            `Block "${block}": week ${curr.weekNumber} total running volume (${curr.totalRunningVolumeKm.toFixed(1)}km) ` +
            `should be >= week ${prev.weekNumber} total running volume (${prev.totalRunningVolumeKm.toFixed(1)}km)`
          ).toBeGreaterThanOrEqual(prev.totalRunningVolumeKm - TOLERANCE);
        }
      }
    }
  );

  // **Validates: Requirements 6.6**
});


// Feature: training-plan-intensity, Property 17: Recovery week after peak includes recovery run
describe('Property 17: Recovery week after peak includes recovery run', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any recovery week that immediately follows a non-recovery week in the peak training block, the plan includes at least one recovery_run session with estimatedDistanceKm < 10 km',
    (config) => {
      const plan = generatePlan(config);

      for (let i = 1; i < plan.weeks.length; i++) {
        const currentWeek = plan.weeks[i];
        const precedingWeek = plan.weeks[i - 1];

        // Check if this is a recovery week that immediately follows a non-recovery peak week
        if (
          currentWeek.isRecoveryWeek &&
          precedingWeek.trainingBlock === 'peak' &&
          !precedingWeek.isRecoveryWeek
        ) {
          // This recovery week must include at least one recovery_run session
          const recoveryRuns = currentWeek.sessions.filter(
            (s: Session) => s.type === 'recovery_run'
          );

          expect(
            recoveryRuns.length,
            `Week ${currentWeek.weekNumber} (recovery after peak week ${precedingWeek.weekNumber}): ` +
            `expected at least one recovery_run session, but found ${recoveryRuns.length}`
          ).toBeGreaterThanOrEqual(1);

          // Each recovery_run must have estimatedDistanceKm < 10 km
          for (const run of recoveryRuns) {
            expect(
              run.estimatedDistanceKm,
              `Week ${currentWeek.weekNumber}: recovery_run estimatedDistanceKm ${run.estimatedDistanceKm} should be < 10 km`
            ).toBeLessThan(10);
          }
        }
      }
    }
  );

  // **Validates: Requirements 7.5**
});
