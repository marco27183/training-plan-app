import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { generatePlan } from './planGenerator';
import type { PlanConfig, WeekPlan, Session } from '../types/index';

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

/**
 * Helper: checks if a session type is a running type.
 */
function isRunningSession(session: Session): boolean {
  return (
    session.type === 'easy_run' ||
    session.type === 'long_run' ||
    session.type === 'interval' ||
    session.type === 'tempo' ||
    session.type === 'threshold' ||
    session.type === 'recovery_run'
  );
}

/**
 * Helper: gets standard weeks (not limited period, not recovery).
 */
function getStandardWeeks(plan: { weeks: WeekPlan[] }): WeekPlan[] {
  return plan.weeks.filter((w) => !w.isLimitedPeriod && !w.isRecoveryWeek);
}

/**
 * Helper: gets standard non-recovery weeks (not limited period, not recovery).
 */
function getStandardNonRecoveryWeeks(plan: { weeks: WeekPlan[] }): WeekPlan[] {
  return plan.weeks.filter((w) => !w.isLimitedPeriod && !w.isRecoveryWeek);
}

/**
 * Helper: gets running sessions from a week.
 */
function getRunningSessionsFromWeek(week: WeekPlan): Session[] {
  return week.sessions.filter(isRunningSession);
}

// Feature: half-marathon-training-planner, Property 13: Six running sessions per standard week
describe('Property 13: Six running sessions per standard week', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any standard week (not limited period, not recovery), count of running sessions should equal 6',
    (config) => {
      const plan = generatePlan(config);
      const standardWeeks = getStandardWeeks(plan);

      for (const week of standardWeeks) {
        const runningSessions = getRunningSessionsFromWeek(week);
        expect(runningSessions).toHaveLength(6);
      }
    }
  );

  // **Validates: Requirements 6.6**
});

// Feature: half-marathon-training-planner, Property 14: No running sessions on Tuesdays
describe('Property 14: No running sessions on Tuesdays', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any running session, the day of week of scheduledDate should not be Tuesday',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const runningSessions = getRunningSessionsFromWeek(week);
        for (const session of runningSessions) {
          const date = new Date(session.scheduledDate);
          // getUTCDay(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
          expect(date.getUTCDay()).not.toBe(2);
        }
      }
    }
  );

  // **Validates: Requirements 6.7**
});

// Feature: half-marathon-training-planner, Property 15: Race pace targets within range
describe('Property 15: Race pace targets within range', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any tempo or threshold session, paceTarget should be within correct range for session type',
    (config) => {
      const plan = generatePlan(config);

      for (const week of plan.weeks) {
        const tempoSessions = week.sessions.filter(
          (s) => s.type === 'tempo' || s.type === 'threshold'
        );
        for (const session of tempoSessions) {
          expect(session.paceTarget).toBeDefined();
          if (session.type === 'tempo') {
            // Tempo pace: 235-240 s/km
            expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(235);
            expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(240);
          } else {
            // Threshold pace: 228-235 s/km
            expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(228);
            expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(235);
          }
        }
      }
    }
  );

  // **Validates: Requirements 6.8**
});

// Feature: half-marathon-training-planner, Property 16: Easy run count and pace
describe('Property 16: Easy run count and pace', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any standard week, at least 3 easy_run or recovery_run sessions with pace in range 270-300 s/km',
    (config) => {
      const plan = generatePlan(config);
      const standardWeeks = getStandardWeeks(plan);

      for (const week of standardWeeks) {
        const easyRuns = week.sessions.filter(
          (s) => s.type === 'easy_run' || s.type === 'recovery_run'
        );
        expect(easyRuns.length).toBeGreaterThanOrEqual(3);

        for (const session of easyRuns) {
          expect(session.paceTarget).toBeDefined();
          expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(270);
          expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(300);
        }
      }
    }
  );

  // **Validates: Requirements 7.1**
});

// Feature: half-marathon-training-planner, Property 17: Interval session parameters
describe('Property 17: Interval session parameters', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any standard non-recovery week, at least 1 interval session with valid repetitions, distance, work pace, and rest intervals',
    (config) => {
      const plan = generatePlan(config);
      const standardWeeks = getStandardNonRecoveryWeeks(plan);

      for (const week of standardWeeks) {
        const intervalSessions = week.sessions.filter((s) => s.type === 'interval');
        expect(intervalSessions.length).toBeGreaterThanOrEqual(1);

        for (const session of intervalSessions) {
          expect(session.steps).toBeDefined();
          expect(session.steps!.length).toBeGreaterThanOrEqual(1);

          const workStep = session.steps!.find((s) => s.type === 'work');
          const restStep = session.steps!.find((s) => s.type === 'rest');

          expect(workStep).toBeDefined();
          expect(restStep).toBeDefined();

          // Repetitions in [6, 12] (updated for intensity spec)
          expect(workStep!.repetitions).toBeGreaterThanOrEqual(6);
          expect(workStep!.repetitions).toBeLessThanOrEqual(12);

          // Step distance in [400, 1600] meters
          expect(workStep!.distanceMeters).toBeGreaterThanOrEqual(400);
          expect(workStep!.distanceMeters).toBeLessThanOrEqual(1600);

          // Work pace in [210, 230] s/km
          expect(workStep!.paceTarget).toBeDefined();
          expect(workStep!.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(210);
          expect(workStep!.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(230);

          // Rest intervals 60-120s
          expect(restStep!.durationSeconds).toBeGreaterThanOrEqual(60);
          expect(restStep!.durationSeconds).toBeLessThanOrEqual(120);
        }
      }
    }
  );

  // **Validates: Requirements 7.2**
});

// Feature: half-marathon-training-planner, Property 18: Tempo session parameters
describe('Property 18: Tempo session parameters', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any standard non-recovery week, at least 1 tempo/threshold session with correct pace targets',
    (config) => {
      const plan = generatePlan(config);
      const standardWeeks = getStandardNonRecoveryWeeks(plan);

      for (const week of standardWeeks) {
        const tempoSessions = week.sessions.filter(
          (s) => s.type === 'tempo' || s.type === 'threshold'
        );
        expect(tempoSessions.length).toBeGreaterThanOrEqual(1);

        for (const session of tempoSessions) {
          expect(session.paceTarget).toBeDefined();
          if (session.type === 'tempo') {
            // Tempo pace: 235-240 s/km
            expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(235);
            expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(240);
          } else {
            // Threshold pace: 228-235 s/km
            expect(session.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(228);
            expect(session.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(235);
          }
        }
      }
    }
  );

  // **Validates: Requirements 7.3**
});

// Feature: half-marathon-training-planner, Property 19: Long run progression
describe('Property 19: Long run progression', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any week, exactly 1 long_run with pace in [280,310] s/km; across consecutive non-recovery weeks, duration increases by at most 10 min/week',
    (config) => {
      const plan = generatePlan(config);

      // Check each week has exactly 1 long run with correct pace
      for (const week of plan.weeks) {
        const longRuns = week.sessions.filter((s) => s.type === 'long_run');
        expect(longRuns).toHaveLength(1);

        const longRun = longRuns[0];
        expect(longRun.paceTarget).toBeDefined();
        expect(longRun.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(280);
        expect(longRun.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(310);
      }

      // Check progression: across consecutive non-recovery weeks, duration increases by at most 10 min
      // Exclude transitions from limited period (where distance jumps back to pre-limited level)
      const nonRecoveryWeeks = plan.weeks.filter((w) => !w.isRecoveryWeek);
      for (let i = 1; i < nonRecoveryWeeks.length; i++) {
        const prevWeek = nonRecoveryWeeks[i - 1];
        const currWeek = nonRecoveryWeeks[i];
        
        // Skip comparison when transitioning out of limited period (distance resumes from pre-limited)
        if (prevWeek.isLimitedPeriod && !currWeek.isLimitedPeriod) continue;
        // Skip comparison when transitioning into limited period (distance drops)
        if (!prevWeek.isLimitedPeriod && currWeek.isLimitedPeriod) continue;
        
        const prevLongRun = prevWeek.sessions.find((s) => s.type === 'long_run')!;
        const currLongRun = currWeek.sessions.find((s) => s.type === 'long_run')!;

        const increase = currLongRun.durationMinutes - prevLongRun.durationMinutes;
        expect(increase).toBeLessThanOrEqual(10);
      }
    }
  );

  // **Validates: Requirements 7.4**
});

// Feature: half-marathon-training-planner, Property 20: Strides inclusion
describe('Property 20: Strides inclusion', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any standard week, at least 2 easy_run sessions should include strides with count in [4,8] and distance in [80,100]m',
    (config) => {
      const plan = generatePlan(config);
      const standardWeeks = getStandardWeeks(plan);

      for (const week of standardWeeks) {
        const easyRunsWithStrides = week.sessions.filter(
          (s) => s.type === 'easy_run' && s.strides && s.strides.count > 0
        );
        expect(easyRunsWithStrides.length).toBeGreaterThanOrEqual(2);

        for (const session of easyRunsWithStrides) {
          expect(session.strides!.count).toBeGreaterThanOrEqual(4);
          expect(session.strides!.count).toBeLessThanOrEqual(8);
          expect(session.strides!.distanceMeters).toBeGreaterThanOrEqual(80);
          expect(session.strides!.distanceMeters).toBeLessThanOrEqual(100);
        }
      }
    }
  );

  // **Validates: Requirements 7.5**
});

// Feature: half-marathon-training-planner, Property 21: Recovery week constraints
describe('Property 21: Recovery week constraints', () => {
  test.prop([arbitraryPlanConfig()], { numRuns: 100 })(
    'for any recovery week, no interval or tempo/threshold sessions; volume is 70-80% of preceding week',
    (config) => {
      const plan = generatePlan(config);

      for (let i = 0; i < plan.weeks.length; i++) {
        const week = plan.weeks[i];
        if (!week.isRecoveryWeek) continue;

        // No interval sessions
        const intervalSessions = week.sessions.filter((s) => s.type === 'interval');
        expect(intervalSessions).toHaveLength(0);

        // No tempo/threshold sessions
        const tempoSessions = week.sessions.filter(
          (s) => s.type === 'tempo' || s.type === 'threshold'
        );
        expect(tempoSessions).toHaveLength(0);

        // Volume is 70-80% of preceding week
        if (i > 0) {
          const precedingWeek = plan.weeks[i - 1];
          const minExpected = precedingWeek.targetVolumeKm * 0.7 - 0.5;
          const maxExpected = precedingWeek.targetVolumeKm * 0.8 + 0.5;

          expect(week.targetVolumeKm).toBeGreaterThanOrEqual(minExpected);
          expect(week.targetVolumeKm).toBeLessThanOrEqual(maxExpected);
        }
      }
    }
  );

  // **Validates: Requirements 7.6**
});
