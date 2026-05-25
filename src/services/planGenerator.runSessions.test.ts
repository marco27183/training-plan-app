import { describe, it, expect } from 'vitest';
import {
  scheduleRunningSessions,
  calculateLongRunDuration,
  generateIntervalSteps,
} from './planGenerator';
import { PlanConfig, WeekPlan } from '../types/index';

const defaultConfig: PlanConfig = {
  raceDate: '2026-09-19',
  startDate: '2026-05-12',
  racePaceSecondsPerKm: { min: 235, max: 240 },
  runDaysPerWeek: 6,
  restDay: 1, // Tuesday
  swimSessionsPerWeek: 2,
  strengthSessionsPerWeek: 3,
  limitedPeriod: { start: '2026-07-15', end: '2026-08-05' },
  initialWeeklyVolumeKm: 60,
};

function makeWeekPlan(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 5,
    startDate: '2026-06-08', // A Monday
    endDate: '2026-06-14',   // Sunday
    trainingBlock: 'build',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 65,
    sessions: [],
    ...overrides,
  };
}

describe('scheduleRunningSessions', () => {
  describe('standard week', () => {
    it('should schedule exactly 6 running sessions', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      expect(sessions).toHaveLength(6);
    });

    it('should not schedule any session on Tuesday', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      for (const session of sessions) {
        const date = new Date(session.scheduledDate);
        // getUTCDay(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
        expect(date.getUTCDay()).not.toBe(2); // Not Tuesday
      }
    });

    it('should include at least 3 easy runs', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const easyRuns = sessions.filter(s => s.type === 'easy_run' || s.type === 'recovery_run');
      expect(easyRuns.length).toBeGreaterThanOrEqual(3);
    });

    it('should include exactly 1 interval session', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const intervals = sessions.filter(s => s.type === 'interval');
      expect(intervals).toHaveLength(1);
    });

    it('should include exactly 1 tempo session', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const tempos = sessions.filter(s => s.type === 'tempo' || s.type === 'threshold');
      expect(tempos).toHaveLength(1);
    });

    it('should include exactly 1 long run', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const longRuns = sessions.filter(s => s.type === 'long_run');
      expect(longRuns).toHaveLength(1);
    });

    it('should assign correct pace targets to easy runs', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const easyRuns = sessions.filter(s => s.type === 'easy_run');
      for (const session of easyRuns) {
        expect(session.paceTarget).toBeDefined();
        expect(session.paceTarget!.minPaceSecondsPerKm).toBe(270);
        expect(session.paceTarget!.maxPaceSecondsPerKm).toBe(300);
      }
    });

    it('should assign correct pace targets to interval sessions', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const interval = sessions.find(s => s.type === 'interval')!;
      expect(interval.paceTarget).toBeDefined();
      // Build block pace range: 215-220 s/km (3:35-3:40)
      expect(interval.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(210);
      expect(interval.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(225);
    });

    it('should assign correct pace targets to tempo sessions', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      // weekNumber 5 is odd, so it produces a threshold session
      const tempoOrThreshold = sessions.find(s => s.type === 'tempo' || s.type === 'threshold')!;
      expect(tempoOrThreshold.paceTarget).toBeDefined();
      // Threshold pace: 228-235 s/km
      expect(tempoOrThreshold.paceTarget!.minPaceSecondsPerKm).toBe(228);
      expect(tempoOrThreshold.paceTarget!.maxPaceSecondsPerKm).toBe(235);
    });

    it('should assign correct pace targets to long run', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const longRun = sessions.find(s => s.type === 'long_run')!;
      expect(longRun.paceTarget).toBeDefined();
      expect(longRun.paceTarget!.minPaceSecondsPerKm).toBe(280);
      expect(longRun.paceTarget!.maxPaceSecondsPerKm).toBe(310);
    });

    it('should include strides on at least 2 easy runs', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const withStrides = sessions.filter(s => s.strides && s.strides.count > 0);
      expect(withStrides.length).toBeGreaterThanOrEqual(2);
    });

    it('should have strides count between 4 and 8', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const withStrides = sessions.filter(s => s.strides);
      for (const session of withStrides) {
        expect(session.strides!.count).toBeGreaterThanOrEqual(4);
        expect(session.strides!.count).toBeLessThanOrEqual(8);
      }
    });

    it('should have strides distance between 80 and 100 meters', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const withStrides = sessions.filter(s => s.strides);
      for (const session of withStrides) {
        expect(session.strides!.distanceMeters).toBeGreaterThanOrEqual(80);
        expect(session.strides!.distanceMeters).toBeLessThanOrEqual(100);
      }
    });

    it('should set all sessions as not completed', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      for (const session of sessions) {
        expect(session.isCompleted).toBe(false);
      }
    });

    it('should assign unique IDs to all sessions', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const ids = sessions.map(s => s.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('should set originalDate equal to scheduledDate', () => {
      const week = makeWeekPlan();
      const sessions = scheduleRunningSessions(week, defaultConfig);
      for (const session of sessions) {
        expect(session.originalDate).toBe(session.scheduledDate);
      }
    });
  });

  describe('recovery week', () => {
    it('should schedule exactly 6 running sessions', () => {
      const week = makeWeekPlan({ isRecoveryWeek: true });
      const sessions = scheduleRunningSessions(week, defaultConfig);
      expect(sessions).toHaveLength(6);
    });

    it('should not include interval sessions', () => {
      const week = makeWeekPlan({ isRecoveryWeek: true });
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const intervals = sessions.filter(s => s.type === 'interval');
      expect(intervals).toHaveLength(0);
    });

    it('should not include tempo sessions', () => {
      const week = makeWeekPlan({ isRecoveryWeek: true });
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const tempos = sessions.filter(s => s.type === 'tempo' || s.type === 'threshold');
      expect(tempos).toHaveLength(0);
    });

    it('should include 1 long run at reduced duration', () => {
      const week = makeWeekPlan({ isRecoveryWeek: true, weekNumber: 6 });
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const longRuns = sessions.filter(s => s.type === 'long_run');
      expect(longRuns).toHaveLength(1);

      // Recovery long run should be shorter than standard
      const standardDuration = calculateLongRunDuration(6, false);
      expect(longRuns[0].durationMinutes).toBeLessThan(standardDuration);
    });

    it('should have 5 easy runs replacing intervals and tempo', () => {
      const week = makeWeekPlan({ isRecoveryWeek: true });
      const sessions = scheduleRunningSessions(week, defaultConfig);
      const easyRuns = sessions.filter(s => s.type === 'easy_run' || s.type === 'recovery_run');
      expect(easyRuns).toHaveLength(5);
    });

    it('should not schedule any session on Tuesday', () => {
      const week = makeWeekPlan({ isRecoveryWeek: true });
      const sessions = scheduleRunningSessions(week, defaultConfig);
      for (const session of sessions) {
        const date = new Date(session.scheduledDate);
        expect(date.getUTCDay()).not.toBe(2);
      }
    });
  });
});

describe('calculateLongRunDuration', () => {
  it('should start at 90 minutes for week 1', () => {
    const duration = calculateLongRunDuration(1, false);
    expect(duration).toBe(90);
  });

  it('should not exceed 120 minutes', () => {
    for (let week = 1; week <= 19; week++) {
      const duration = calculateLongRunDuration(week, false);
      expect(duration).toBeLessThanOrEqual(120);
    }
  });

  it('should increase by at most 10 minutes per week', () => {
    for (let week = 2; week <= 19; week++) {
      const prev = calculateLongRunDuration(week - 1, false);
      const curr = calculateLongRunDuration(week, false);
      expect(curr - prev).toBeLessThanOrEqual(10);
    }
  });

  it('should be reduced for recovery weeks', () => {
    for (let week = 1; week <= 19; week++) {
      const standard = calculateLongRunDuration(week, false);
      const recovery = calculateLongRunDuration(week, true);
      expect(recovery).toBeLessThan(standard);
    }
  });
});

describe('generateIntervalSteps', () => {
  it('should return work and rest steps', () => {
    const steps = generateIntervalSteps(1, 'base', 0);
    const workSteps = steps.filter(s => s.type === 'work');
    const restSteps = steps.filter(s => s.type === 'rest');
    expect(workSteps.length).toBeGreaterThanOrEqual(1);
    expect(restSteps.length).toBeGreaterThanOrEqual(1);
  });

  it('should have repetitions between 6 and 12', () => {
    const blocks: Array<'base' | 'build' | 'peak' | 'taper'> = ['base', 'build', 'peak', 'taper'];
    for (const block of blocks) {
      const steps = generateIntervalSteps(1, block, 0);
      const workStep = steps.find(s => s.type === 'work')!;
      expect(workStep.repetitions).toBeGreaterThanOrEqual(6);
      expect(workStep.repetitions).toBeLessThanOrEqual(12);
    }
  });

  it('should have distance from DISTANCE_LADDER (600-1600m)', () => {
    const validDistances = [600, 800, 1000, 1200, 1600];
    const blocks: Array<'base' | 'build' | 'peak' | 'taper'> = ['base', 'build', 'peak', 'taper'];
    for (const block of blocks) {
      const steps = generateIntervalSteps(1, block, 0);
      const workStep = steps.find(s => s.type === 'work')!;
      expect(validDistances).toContain(workStep.distanceMeters);
    }
  });

  it('should have rest intervals between 60 and 120 seconds', () => {
    const blocks: Array<'base' | 'build' | 'peak' | 'taper'> = ['base', 'build', 'peak', 'taper'];
    for (const block of blocks) {
      const steps = generateIntervalSteps(1, block, 0);
      const restStep = steps.find(s => s.type === 'rest')!;
      expect(restStep.durationSeconds).toBeGreaterThanOrEqual(60);
      expect(restStep.durationSeconds).toBeLessThanOrEqual(120);
    }
  });

  it('should have correct pace target on work steps for base block', () => {
    const steps = generateIntervalSteps(1, 'base', 0);
    const workStep = steps.find(s => s.type === 'work')!;
    expect(workStep.paceTarget).toBeDefined();
    expect(workStep.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(210);
    expect(workStep.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(225);
  });

  it('should start base block at 8x800m @ 3:40/km', () => {
    const steps = generateIntervalSteps(1, 'base', 0);
    const workStep = steps.find(s => s.type === 'work')!;
    expect(workStep.repetitions).toBe(8);
    expect(workStep.distanceMeters).toBe(800);
    expect(workStep.paceTarget!.maxPaceSecondsPerKm).toBe(220); // 3:40/km
  });

  it('should progress with one variable at a time from previous interval', () => {
    const previousInterval = { repetitions: 8, distanceMeters: 800, paceSecondsPerKm: 220, restSeconds: 75 };
    const steps = generateIntervalSteps(2, 'base', 1, previousInterval);
    const workStep = steps.find(s => s.type === 'work')!;
    // Should advance reps (first priority) from 8 to 10
    expect(workStep.repetitions).toBe(10);
    expect(workStep.distanceMeters).toBe(800); // distance unchanged
  });

  it('should set rest to 75s (midpoint of 60-90) for distances <= 1000m', () => {
    // Base block starts at 800m which is <= 1000m
    const steps = generateIntervalSteps(1, 'base', 0);
    const workStep = steps.find(s => s.type === 'work')!;
    const restStep = steps.find(s => s.type === 'rest')!;
    expect(workStep.distanceMeters).toBeLessThanOrEqual(1000);
    expect(restStep.durationSeconds).toBe(75); // midpoint of [60, 90]
  });

  it('should set rest to 105s (midpoint of 90-120) for distances >= 1200m', () => {
    // Force a session with 1200m distance by providing previousInterval at max reps with 1000m
    const previousInterval = { repetitions: 12, distanceMeters: 1000, paceSecondsPerKm: 220, restSeconds: 75 };
    const steps = generateIntervalSteps(3, 'base', 2, previousInterval);
    const workStep = steps.find(s => s.type === 'work')!;
    const restStep = steps.find(s => s.type === 'rest')!;
    expect(workStep.distanceMeters).toBeGreaterThanOrEqual(1200);
    expect(restStep.durationSeconds).toBe(105); // midpoint of [90, 120]
  });

  it('should use restSecondsShort for 1000m distance', () => {
    // Build block starts at 1000m (startDistanceIndex: 2)
    const steps = generateIntervalSteps(1, 'build', 0);
    const workStep = steps.find(s => s.type === 'work')!;
    const restStep = steps.find(s => s.type === 'rest')!;
    expect(workStep.distanceMeters).toBe(1000);
    expect(restStep.durationSeconds).toBe(75); // midpoint of restSecondsShort [60, 90]
  });
});
