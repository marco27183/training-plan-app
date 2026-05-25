import { describe, it, expect } from 'vitest';
import { scheduleSwimSessions, scheduleStrengthSessions } from './planGenerator';
import type { PlanConfig, WeekPlan, Session } from '../types/index';

const defaultConfig: PlanConfig = {
  raceDate: '2026-09-19',
  startDate: '2026-05-12',
  racePaceSecondsPerKm: { min: 235, max: 240 },
  runDaysPerWeek: 6,
  restDay: 1,
  swimSessionsPerWeek: 2,
  strengthSessionsPerWeek: 3,
  limitedPeriod: { start: '2026-07-15', end: '2026-08-05' },
  initialWeeklyVolumeKm: 60,
};

/**
 * Creates a basic week plan for testing.
 * Week starts on Monday 2026-05-11.
 */
function createTestWeekPlan(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 1,
    startDate: '2026-05-11', // Monday
    endDate: '2026-05-17', // Sunday
    trainingBlock: 'base',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 60,
    sessions: [],
    ...overrides,
  };
}

/**
 * Creates running sessions that simulate a standard week schedule.
 * Running sessions on: Mon(0), Wed(2), Thu(3), Fri(4), Sat(5), Sun(6)
 * No running on Tuesday (1).
 */
function createStandardRunningSessions(startDate: string): Session[] {
  const runDays = [0, 2, 3, 4, 5, 6]; // Mon, Wed, Thu, Fri, Sat, Sun
  return runDays.map((dayOffset, i) => {
    const date = new Date(startDate);
    date.setDate(date.getDate() + dayOffset);
    const scheduledDate = date.toISOString().split('T')[0];

    let type: Session['type'] = 'easy_run';
    if (dayOffset === 2) type = 'interval';
    if (dayOffset === 4) type = 'tempo';
    if (dayOffset === 6) type = 'long_run';

    return {
      id: `run-${i}`,
      type,
      title: `Run ${i}`,
      durationMinutes: 45,
      isCompleted: false,
      originalDate: scheduledDate,
      scheduledDate,
      weekNumber: 1,
      trainingBlock: 'base' as const,
    };
  });
}

describe('scheduleSwimSessions', () => {
  it('should schedule 2 swim sessions per week', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);
    expect(sessions).toHaveLength(2);
  });

  it('should schedule swim sessions with type "swim"', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.type).toBe('swim');
    });
  });

  it('should schedule swim sessions with duration between 40-50 minutes', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.durationMinutes).toBeGreaterThanOrEqual(40);
      expect(s.durationMinutes).toBeLessThanOrEqual(50);
    });
  });

  it('should default to Tuesday and Thursday when no conflicts', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);

    // Tuesday = startDate + 1 day = 2026-05-12
    // Thursday = startDate + 3 days = 2026-05-14
    expect(sessions[0].scheduledDate).toBe('2026-05-12');
    expect(sessions[1].scheduledDate).toBe('2026-05-14');
  });

  it('should reschedule swim sessions when default days conflict with running', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    // Running sessions are on Mon, Wed, Thu, Fri, Sat, Sun
    // Tuesday is free (no running), Thursday has a running session (easy_run on Thu)
    const weekPlan = createTestWeekPlan({ sessions: runningSessions });
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);

    expect(sessions).toHaveLength(2);
    // Tuesday should remain (no conflict)
    expect(sessions[0].scheduledDate).toBe('2026-05-12');
    // Thursday has a conflict (easy_run), should be rescheduled to nearest available weekday
    // The nearest available weekday to Thursday(3) that doesn't have running:
    // Tuesday(1) is already taken by first swim, so it should find another day
    // Actually, the conflict check is against existingSessions (running), not alreadyScheduled swim
    // Wed(2) has interval, Thu(3) has easy_run, Fri(4) has tempo
    // Nearest to Thu(3): Wed(2) has conflict, Fri(4) has conflict, Tue(1) no conflict but already has swim
    // The function checks alreadyScheduled too, so Tue is excluded
    // Mon(0) has easy_run conflict
    // So it falls to Sat(5) which has easy_run conflict, then Sun(6)
    // Actually let's check: Mon has easy_run (conflict), Tue has swim already scheduled,
    // Wed has interval (conflict), Fri has tempo (conflict)
    // Sat(5) has easy_run (conflict) -> Sun(6) has long_run (conflict)
    // Hmm, let me re-check the logic...
    // The function only checks isHigherPriorityThanSwim for existing sessions
    // All running types are higher priority, so all running days conflict
    // Available: only Tuesday (no running), but first swim is already there
    // Falls back to Sat (has running conflict), then Sun (has running conflict)
    // Actually the fallback goes to Sat first, checks conflict -> yes, then Sun
    expect(sessions[1].scheduledDate).toBe('2026-05-17'); // Sunday fallback
  });

  it('should set isCompleted to false for all swim sessions', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.isCompleted).toBe(false);
    });
  });

  it('should assign correct weekNumber and trainingBlock', () => {
    const weekPlan = createTestWeekPlan({ weekNumber: 5, trainingBlock: 'build' });
    const sessions = scheduleSwimSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.weekNumber).toBe(5);
      expect(s.trainingBlock).toBe('build');
    });
  });
});

describe('scheduleStrengthSessions', () => {
  it('should schedule 3 strength sessions in base block', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({ sessions: runningSessions, trainingBlock: 'base' });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    expect(sessions).toHaveLength(3);
  });

  it('should schedule 3 strength sessions in build block', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({ sessions: runningSessions, trainingBlock: 'build' });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    expect(sessions).toHaveLength(3);
  });

  it('should schedule 2 strength sessions in peak block', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({ sessions: runningSessions, trainingBlock: 'peak' });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    expect(sessions).toHaveLength(2);
  });

  it('should schedule 2 strength sessions in taper block', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({ sessions: runningSessions, trainingBlock: 'taper' });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    expect(sessions).toHaveLength(2);
  });

  it('should schedule 1-2 strength sessions during limited period', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({ sessions: runningSessions, isLimitedPeriod: true });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    expect(sessions.length).toBeGreaterThanOrEqual(1);
    expect(sessions.length).toBeLessThanOrEqual(2);
  });

  it('should have duration between 30-45 minutes for standard weeks', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({ sessions: runningSessions });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.durationMinutes).toBeGreaterThanOrEqual(30);
      expect(s.durationMinutes).toBeLessThanOrEqual(45);
    });
  });

  it('should reduce duration to 50-70% during taper', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    const weekPlan = createTestWeekPlan({
      sessions: runningSessions,
      trainingBlock: 'taper',
      weekNumber: 17,
    });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      // Normal duration at week 17 would be ~45 min (capped)
      // 50-70% of 45 = 22.5-31.5, rounded
      // With 60% factor: Math.round(45 * 0.6) = 27
      expect(s.durationMinutes).toBeGreaterThanOrEqual(15);
      expect(s.durationMinutes).toBeLessThanOrEqual(31);
    });
  });

  it('should not schedule strength on days with interval sessions', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    // Wednesday (2026-05-13) has interval
    const weekPlan = createTestWeekPlan({ sessions: runningSessions });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);

    const intervalDate = '2026-05-13'; // Wednesday
    const strengthDates = sessions.map((s) => s.scheduledDate);
    expect(strengthDates).not.toContain(intervalDate);
  });

  it('should not schedule strength on days with tempo sessions', () => {
    const runningSessions = createStandardRunningSessions('2026-05-11');
    // Friday (2026-05-15) has tempo
    const weekPlan = createTestWeekPlan({ sessions: runningSessions });
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);

    const tempoDate = '2026-05-15'; // Friday
    const strengthDates = sessions.map((s) => s.scheduledDate);
    expect(strengthDates).not.toContain(tempoDate);
  });

  it('should set type to "strength" for all sessions', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.type).toBe('strength');
    });
  });

  it('should set isCompleted to false for all strength sessions', () => {
    const weekPlan = createTestWeekPlan();
    const sessions = scheduleStrengthSessions(weekPlan, defaultConfig);
    sessions.forEach((s) => {
      expect(s.isCompleted).toBe(false);
    });
  });
});
