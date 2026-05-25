import { describe, it, expect } from 'vitest';
import { skipWeek, shiftSessionsForward } from './scheduleAdjuster';
import type { TrainingPlan, Session, WeekPlan } from '../types';

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2026-03-02',
    scheduledDate: '2026-03-02',
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

function makeWeek(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 1,
    startDate: '2026-03-02',
    endDate: '2026-03-08',
    trainingBlock: 'base',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 30,
    sessions: [
      makeSession({ id: 's1', scheduledDate: '2026-03-02', weekNumber: 1 }),
      makeSession({ id: 's2', scheduledDate: '2026-03-04', weekNumber: 1 }),
    ],
    ...overrides,
  };
}

function makePlan(overrides: Partial<TrainingPlan> = {}): TrainingPlan {
  return {
    id: 'plan-1',
    raceDate: '2026-06-01',
    startDate: '2026-03-02',
    weeks: [
      makeWeek({ weekNumber: 1, startDate: '2026-03-02', endDate: '2026-03-08' }),
      makeWeek({
        weekNumber: 2,
        startDate: '2026-03-09',
        endDate: '2026-03-15',
        sessions: [
          makeSession({ id: 's3', scheduledDate: '2026-03-09', weekNumber: 2 }),
          makeSession({ id: 's4', scheduledDate: '2026-03-11', weekNumber: 2 }),
        ],
      }),
      makeWeek({
        weekNumber: 3,
        startDate: '2026-03-16',
        endDate: '2026-03-22',
        sessions: [
          makeSession({ id: 's5', scheduledDate: '2026-03-16', weekNumber: 3 }),
          makeSession({ id: 's6', scheduledDate: '2026-03-18', weekNumber: 3 }),
        ],
      }),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    lastModifiedAt: '2026-01-01T00:00:00.000Z',
    version: 1,
    ...overrides,
  };
}

describe('skipWeek', () => {
  it('marks all sessions in the skipped week as completed', () => {
    const plan = makePlan();
    const { updatedPlan } = skipWeek(plan, {
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: false,
    });

    const skippedWeek = updatedPlan.weeks.find((w) => w.weekNumber === 1)!;
    expect(skippedWeek.sessions.every((s) => s.isCompleted)).toBe(true);
  });

  it('produces a PlanAdjustment with the specified reason', () => {
    const plan = makePlan();
    const { adjustment } = skipWeek(plan, {
      weekNumber: 2,
      reason: 'injury',
      shiftRemaining: false,
    });

    expect(adjustment.reason).toBe('injury');
    expect(adjustment.planId).toBe('plan-1');
    expect(adjustment.skippedWeeks).toEqual([2]);
  });

  it('shifts subsequent weeks forward by 7 days when shiftRemaining is true', () => {
    const plan = makePlan();
    const { updatedPlan } = skipWeek(plan, {
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: true,
    });

    // Week 2 should be shifted forward by 7 days
    const week2 = updatedPlan.weeks.find((w) => w.weekNumber === 2)!;
    expect(week2.startDate).toBe('2026-03-16');
    expect(week2.endDate).toBe('2026-03-22');
    expect(week2.sessions[0].scheduledDate).toBe('2026-03-16');
    expect(week2.sessions[1].scheduledDate).toBe('2026-03-18');

    // Week 3 should also be shifted forward by 7 days
    const week3 = updatedPlan.weeks.find((w) => w.weekNumber === 3)!;
    expect(week3.startDate).toBe('2026-03-23');
    expect(week3.sessions[0].scheduledDate).toBe('2026-03-23');
  });

  it('preserves subsequent week dates when shiftRemaining is false', () => {
    const plan = makePlan();
    const { updatedPlan } = skipWeek(plan, {
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: false,
    });

    const week2 = updatedPlan.weeks.find((w) => w.weekNumber === 2)!;
    expect(week2.startDate).toBe('2026-03-09');
    expect(week2.sessions[0].scheduledDate).toBe('2026-03-09');
  });

  it('generates a race date conflict warning when shifted sessions exceed raceDate', () => {
    // Create a plan where the last week is close to the race date
    const plan = makePlan({
      raceDate: '2026-03-20',
    });

    const { warning } = skipWeek(plan, {
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: true,
    });

    expect(warning).toBeDefined();
    expect(warning).toContain('exceed race date');
  });

  it('does not generate a warning when shifted sessions do not exceed raceDate', () => {
    const plan = makePlan({
      raceDate: '2026-12-31',
    });

    const { warning } = skipWeek(plan, {
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: true,
    });

    expect(warning).toBeUndefined();
  });
});

describe('shiftSessionsForward', () => {
  it('shifts all sessions on or after fromDate forward by N days', () => {
    const plan = makePlan();
    const result = shiftSessionsForward(plan, '2026-03-09', 3);

    // Week 1 sessions should be unchanged (before fromDate)
    const week1 = result.weeks.find((w) => w.weekNumber === 1)!;
    expect(week1.sessions[0].scheduledDate).toBe('2026-03-02');
    expect(week1.sessions[1].scheduledDate).toBe('2026-03-04');

    // Week 2 sessions should be shifted forward by 3 days
    const week2 = result.weeks.find((w) => w.weekNumber === 2)!;
    expect(week2.sessions[0].scheduledDate).toBe('2026-03-12');
    expect(week2.sessions[1].scheduledDate).toBe('2026-03-14');
  });

  it('shifts entire weeks when all sessions are after fromDate', () => {
    const plan = makePlan();
    const result = shiftSessionsForward(plan, '2026-03-16', 7);

    const week3 = result.weeks.find((w) => w.weekNumber === 3)!;
    expect(week3.startDate).toBe('2026-03-23');
    expect(week3.endDate).toBe('2026-03-29');
    expect(week3.sessions[0].scheduledDate).toBe('2026-03-23');
    expect(week3.sessions[1].scheduledDate).toBe('2026-03-25');
  });

  it('handles partial week overlap correctly', () => {
    const plan = makePlan();
    // fromDate is in the middle of week 1
    const result = shiftSessionsForward(plan, '2026-03-04', 2);

    const week1 = result.weeks.find((w) => w.weekNumber === 1)!;
    // First session (March 2) should be unchanged
    expect(week1.sessions[0].scheduledDate).toBe('2026-03-02');
    // Second session (March 4) should be shifted
    expect(week1.sessions[1].scheduledDate).toBe('2026-03-06');
  });

  it('leaves weeks entirely before fromDate unchanged', () => {
    const plan = makePlan();
    const result = shiftSessionsForward(plan, '2026-03-16', 5);

    const week1 = result.weeks.find((w) => w.weekNumber === 1)!;
    expect(week1.startDate).toBe('2026-03-02');
    expect(week1.endDate).toBe('2026-03-08');

    const week2 = result.weeks.find((w) => w.weekNumber === 2)!;
    expect(week2.startDate).toBe('2026-03-09');
    expect(week2.endDate).toBe('2026-03-15');
  });
});
